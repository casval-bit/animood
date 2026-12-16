// ─── SUPABASE CLIENT (SDK officiel) ──────────────────────────────────────────
import { createClient } from "@supabase/supabase-js";
import { isAnimeCacheRead, withAdultColumns, dropAdult } from "../utils/adultContent.js";

export const SUPABASE_URL  = import.meta.env.VITE_SUPABASE_URL  || "https://pjkvhhxwjzpmxmhdhwcp.supabase.co";
export const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBqa3ZoaHh3anpwbXhtaGRod2NwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0NDA5ODgsImV4cCI6MjA5NjAxNjk4OH0.fj3pEDLYZqHmugfWfJvVX008He7lwUDx6-avmqJl8kI";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);

// ─── SESSION → JETON ENVOYÉ À L'API REST ──────────────────────────────────────
// Les requêtes REST partent avec le jeton de l'utilisateur connecté (et non plus la clé publique) : c'est ce qui permet
// aux règles de sécurité Supabase (supabase/security_rls_*.sql) de savoir QUI fait la demande. Sans session, on retombe
// sur la clé publique, comme avant. Tant que le SQL de sécurité n'est pas exécuté, ça ne change rien au comportement.
let accessToken = null;
let tokenExpMs = 0;
let refreshing = null;
const setSession = (session) => {
  accessToken = session?.access_token || null;
  tokenExpMs = session?.expires_at ? session.expires_at * 1000 : 0;
};
supabase.auth.getSession().then(({ data }) => setSession(data?.session)).catch(() => {});
supabase.auth.onAuthStateChange((_event, session) => setSession(session)); // pas d'appel Supabase ici (interblocage possible)

// Jeton à jour avant chaque requête : si il expire dans moins d'une minute, getSession() le renouvelle.
async function freshToken() {
  if (accessToken && tokenExpMs && tokenExpMs - Date.now() < 60_000) {
    refreshing ||= supabase.auth.getSession()
      .then(({ data }) => setSession(data?.session))
      .catch(() => {})
      .finally(() => { refreshing = null; });
    await refreshing;
  }
}

// ─── GOOGLE AUTH ──────────────────────────────────────────────────────────────
// Appli de bureau : Google refuse la connexion dans une fenêtre d'appli, donc on l'ouvre dans le
// navigateur de l'utilisateur, qui revient ensuite dans l'appli par animood://auth-callback#access_token=…
const DESKTOP_AUTH_REDIRECT = "animood://auth-callback";
// Un lien animood://auth-callback n'est accepté que juste après un clic sur « Se connecter » dans l'appli :
// sinon n'importe quel site pourrait ouvrir ce lien avec les jetons d'un autre compte et y connecter l'utilisateur.
const LOGIN_WINDOW_MS = 10 * 60_000;
let desktopLoginStartedAt = 0;

export async function signInWithGoogle() {
  const desktop = typeof window !== "undefined" && window.animood?.isDesktop && window.animood.onAuthCallback;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: desktop
      ? { redirectTo: DESKTOP_AUTH_REDIRECT, skipBrowserRedirect: true }
      : { redirectTo: window.location.origin },
  });
  if(error) throw error;
  if(desktop && data?.url) {
    desktopLoginStartedAt = Date.now();
    await window.animood.openExternal(data.url);
  }
}

if (typeof window !== "undefined" && window.animood?.onAuthCallback) {
  window.animood.onAuthCallback(async (url) => {
    if (!desktopLoginStartedAt || Date.now() - desktopLoginStartedAt > LOGIN_WINDOW_MS) {
      console.warn("[AniMood] Lien de connexion ignoré : aucune connexion en cours dans l'appli");
      return;
    }
    desktopLoginStartedAt = 0; // un seul retour par connexion
    const params = new URLSearchParams(url.split("#")[1] || url.split("?")[1] || "");
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (!access_token || !refresh_token) {
      console.warn("[AniMood] Connexion annulée :", params.get("error_description") || "aucun jeton");
      return;
    }
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) console.warn("[AniMood] Connexion impossible :", error.message);
  });
}

export async function signOut() {
  await supabase.auth.signOut();
}

export function onAuthChange(callback) {
  return supabase.auth.onAuthStateChange((_event, session) => callback(session));
}

// ─── REST HELPERS ─────────────────────────────────────────────────────────────
export const sb = {
  // getter : toujours le jeton courant (les appelants font { ...sb.headers, ... } au moment de la requête)
  get headers() {
    return {
      "Content-Type": "application/json",
      "apikey": SUPABASE_ANON,
      "Authorization": `Bearer ${accessToken || SUPABASE_ANON}`,
    };
  },

  // `adult: true` (recherche, profil, fiche d'un animé) garde les titres pour adultes dans une lecture de anime_cache ; sans cela ils en sont
  // retirés ici, pour tous les écrans (règle et raisons : utils/adultContent.js). Les autres options sont celles de fetch().
  async query(path, { adult = false, ...opts } = {}) {
    await freshToken();
    const guarded = !adult && isAnimeCacheRead(path, opts);
    const url = guarded ? withAdultColumns(path) : path;
    const send = () => {
      // l'en-tête Authorization est toujours recalculé (l'appelant a pu le copier avant un renouvellement du jeton)
      const headers = { ...(opts.headers || this.headers), "Authorization": `Bearer ${accessToken || SUPABASE_ANON}` };
      return fetch(`${SUPABASE_URL}/rest/v1/${url}`, { ...opts, headers });
    };
    let r = await send();
    if(r.status === 401 && accessToken) { // jeton refusé (expiré) : on le renouvelle une fois
      try { const { data } = await supabase.auth.refreshSession(); setSession(data?.session); } catch { /* ignore */ }
      r = await send();
    }
    if(!r.ok) { const e = await r.text(); throw new Error(e); }
    if(r.status === 204 || r.headers.get("content-length") === "0") return null;
    const text = await r.text();
    if(!text) return null;
    const data = JSON.parse(text);
    return guarded ? dropAdult(data) : data;
  },

  async getProfile(username) {
    const rows = await this.query(`profiles?username=eq.${encodeURIComponent(username)}&limit=1`);
    return rows?.[0] || null;
  },
  async upsertProfile(data) {
    const row = {
      username:         data.username,
      name:             data.name,
      avatar:           data.avatar,
      bio:              data.bio || "",
      watched:          data.watched,
      statuses:         data.statuses,
      ratings:          data.ratings,
      favorites:        data.favorites,
      hidden_completed: data.hiddenCompleted || data.hidden_completed || [],
      posts:            data.posts,
      anilist_sub_lists: data.anilistSubLists || data.anilist_sub_lists || {},
      active_frame:     data.activeFrame || null,
      active_badge:     data.activeBadge || null,
      avatar_base64:    data.avatar_base64 || null,
      banner:           data.banner || null,
      highlights:        data.highlights || [],
      custom_lists:     data.customLists || [],
      pinned_list:      data.pinnedList || null,
      visibility:       data.visibility || "everyone",
      visibility_allowed: data.visibilityAllowed || data.visibility_allowed || [],
      updated_at:       data.updated_at,
    };
    return this.query("profiles?on_conflict=username", {
      method: "POST",
      headers: { ...this.headers, "Prefer": "resolution=merge-duplicates" },
      body: JSON.stringify(row),
    });
  },

  async getRecentMoodVotes(sinceISO) {
    try { return await this.query(`user_votes?select=moods,voted_at&voted_at=gte.${encodeURIComponent(sinceISO)}&limit=1000`) || []; }
    catch { return []; }
  },

  async getMoodPtsBatch(ids) {
    if(!ids.length) return {};
    try {
      const rows = await this.query(`mood_pts_v4?mal_id=in.(${ids.join(",")})&limit=${ids.length}`);
      const out = {};
      (rows||[]).forEach(r => { out[r.mal_id] = r; });
      return out;
    } catch { return {}; }
  },

  async getAllFavorites() {
    try { return await this.query(`profiles?select=favorites,highlights&limit=1000`) || []; }
    catch { return []; }
  },

  // ─── Forum threads/replies — skeleton, no reactions, no pagination ──────────
  async listThreads(limit = 20) {
    try { return await this.query(`forum_threads?anime_id=is.null&select=*&order=created_at.desc&limit=${limit}`) || []; }
    catch { return []; }
  },
  async getReplyCounts(threadIds, excludeUsernames = []) {
    if(!threadIds.length) return {};
    try {
      let url = `forum_replies?select=thread_id&thread_id=in.(${threadIds.join(",")})`;
      if(excludeUsernames.length) url += `&username=not.in.(${excludeUsernames.map(u=>encodeURIComponent(u)).join(",")})`;
      const rows = await this.query(url) || [];
      const out = {};
      rows.forEach(r => { out[r.thread_id] = (out[r.thread_id] || 0) + 1; });
      return out;
    } catch { return {}; }
  },
  // Same idea as posts.getActivityNotifications below, for forum threads: every
  // reply (from someone else) on a thread `username` started or has replied to.
  // Unlike getReplyCounts this isn't limited to whatever's on the current threads
  // list — it looks at every thread you're actually involved in.
  async getThreadActivityNotifications(username) {
    const u = encodeURIComponent(username);
    try {
      const [myThreads, myReplied] = await Promise.all([
        this.query(`forum_threads?username=eq.${u}&select=id`),
        this.query(`forum_replies?username=eq.${u}&select=thread_id`),
      ]);
      const watchedIds = [...new Set([...(myThreads||[]).map(t=>t.id), ...(myReplied||[]).map(r=>r.thread_id)])];
      if(!watchedIds.length) return [];

      const [threadRows, replyRows] = await Promise.all([
        this.query(`forum_threads?id=in.(${watchedIds.join(",")})&select=id,title,username`),
        this.query(`forum_replies?thread_id=in.(${watchedIds.join(",")})&username=neq.${u}&order=created_at.desc&select=thread_id,username,body,created_at&limit=300`),
      ]);
      const threadById = {};
      (threadRows||[]).forEach(t => { threadById[t.id] = t; });
      const repliesByThread = {};
      (replyRows||[]).forEach(r => { (repliesByThread[r.thread_id] ||= []).push(r); }); // already desc order

      return watchedIds.filter(id => repliesByThread[id]?.length).map(id => ({
        threadId: id,
        threadTitle: threadById[id]?.title || "",
        isMine: threadById[id]?.username === username,
        items: repliesByThread[id],
      }));
    } catch { return []; }
  },
  // Threads/replies where someone else typed "@username" — independent of
  // getThreadActivityNotifications above, since a mention can pull you into a
  // thread you've never started or replied to. ilike casts a wide net (plain
  // substring), then isMention re-checks the exact token so "@bob" doesn't
  // also fire for a post mentioning "@bobby".
  async getThreadMentionNotifications(username) {
    const u = encodeURIComponent(username);
    const tag = encodeURIComponent(`@${username}`);
    const isMention = txt => new RegExp(`(?:^|\\s)@${username}(?![a-zA-Z0-9_])`, "i").test(txt || "");
    try {
      const [threadRows, replyRows] = await Promise.all([
        this.query(`forum_threads?body=ilike.*${tag}*&username=neq.${u}&order=created_at.desc&select=id,title,body,username,created_at&limit=100`),
        this.query(`forum_replies?body=ilike.*${tag}*&username=neq.${u}&order=created_at.desc&select=thread_id,username,body,created_at&limit=100`),
      ]);
      const byThread = {};
      (threadRows||[]).filter(t => isMention(t.body)).forEach(t => {
        const g = (byThread[t.id] ||= { threadId: t.id, threadTitle: t.title, items: [] });
        g.items.push({ username: t.username, body: t.body, created_at: t.created_at });
      });
      (replyRows||[]).filter(r => isMention(r.body)).forEach(r => {
        const g = (byThread[r.thread_id] ||= { threadId: r.thread_id, threadTitle: null, items: [] });
        g.items.push({ username: r.username, body: r.body, created_at: r.created_at });
      });
      const missing = Object.values(byThread).filter(g => g.threadTitle === null).map(g => g.threadId);
      if(missing.length) {
        const rows = await this.query(`forum_threads?id=in.(${missing.join(",")})&select=id,title`);
        const titleById = {}; (rows||[]).forEach(r => { titleById[r.id] = r.title; });
        missing.forEach(id => { byThread[id].threadTitle = titleById[id] || ""; });
      }
      return Object.values(byThread).map(g => ({
        threadId: g.threadId,
        threadTitle: g.threadTitle || "",
        isMine: false,
        items: g.items.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)),
      }));
    } catch { return []; }
  },
  async getThreadReplies(threadId) {
    try { return await this.query(`forum_replies?thread_id=eq.${threadId}&order=created_at.asc`) || []; }
    catch { return []; }
  },
  async createThread(username, title, body, tags = [], imageUrl = null, animeId = null, animeTitle = null, animeImage = null) {
    return this.query("forum_threads", {
      method: "POST",
      headers: { ...this.headers, "Prefer": "return=representation" },
      body: JSON.stringify([{ username, title, body, tags, image_url: imageUrl, anime_id: animeId || null, anime_title: animeTitle || null, anime_image: animeImage || null, reply_count: 0, last_reply_at: null }]),
    });
  },
  async createReply(threadId, username, body) {
    const rows = await this.query("forum_replies", {
      method: "POST",
      headers: { ...this.headers, "Prefer": "return=representation" },
      body: JSON.stringify([{ thread_id: threadId, username, body }]),
    });
    // Update last_reply_at and reply_count
    this.query("forum_threads?id=eq." + threadId, {
      method: "PATCH",
      headers: { ...this.headers, "Prefer": "return=minimal" },
      body: JSON.stringify({ last_reply_at: new Date().toISOString() }),
    }).catch(()=>{});
    this.query("forum_threads?id=eq." + threadId + "&select=reply_count").then(r => {
      const count = (r?.[0]?.reply_count || 0) + 1;
      this.query("forum_threads?id=eq." + threadId, {
        method: "PATCH",
        headers: { ...this.headers, "Prefer": "return=minimal" },
        body: JSON.stringify({ reply_count: count }),
      }).catch(()=>{});
    }).catch(()=>{});
    return rows;
  },
  async toggleThreadLike(id, username) {
    const rows = await this.query(`forum_threads?id=eq.${id}&select=likes&limit=1`);
    const likes = rows?.[0]?.likes || [];
    const newLikes = likes.includes(username) ? likes.filter(u=>u!==username) : [...likes, username];
    return this.query(`forum_threads?id=eq.${id}`, {
      method: "PATCH",
      headers: { ...this.headers, "Prefer": "return=representation" },
      body: JSON.stringify({ likes: newLikes }),
    });
  },
  async toggleReplyLike(id, username) {
    const rows = await this.query(`forum_replies?id=eq.${id}&select=likes&limit=1`);
    const likes = rows?.[0]?.likes || [];
    const newLikes = likes.includes(username) ? likes.filter(u=>u!==username) : [...likes, username];
    return this.query(`forum_replies?id=eq.${id}`, {
      method: "PATCH",
      headers: { ...this.headers, "Prefer": "return=representation" },
      body: JSON.stringify({ likes: newLikes }),
    });
  },

  async getMoodPts(mal_id) {
    try {
      const rows = await this.query(`mood_pts_v4?mal_id=eq.${mal_id}&limit=1`);
      if(rows?.[0]) return rows[0];
    } catch { /* ignore */ }
    return null;
  },

  async getCommunityVotes(mal_id) {
    try {
      const rows = await this.query(`mood_community_votes?mal_id=eq.${mal_id}&limit=1`);
      return rows?.[0] || null;
    } catch { return null; }
  },

  async getUserVote(username, mal_id) {
    try {
      const rows = await this.query(`user_votes?username=eq.${encodeURIComponent(username)}&mal_id=eq.${mal_id}&limit=1`);
      return rows?.[0] || null;
    } catch { return null; }
  },
  async upsertCommunityVotes(mal_id, pts) {
    return this.query("mood_community_votes?on_conflict=mal_id", {
      method: "POST",
      headers: { ...this.headers, "Prefer": "resolution=merge-duplicates" },
      body: JSON.stringify({ mal_id, ...pts }),
    });
  },

  async getAnimeFromCache(mal_id) {
    // Une fiche se lit toujours : c'est l'écran qui décide quoi en montrer (masquée, floutée ou normale selon le réglage)
    const rows = await this.query(`anime_cache?mal_id=eq.${mal_id}&limit=1`, { adult: true });
    return rows?.[0] || null;
  },
  async searchAnimeCache(q, limit=24) {
    const enc = encodeURIComponent(q);
    return this.query(`anime_cache?title=ilike.*${enc}*&order=score.desc.nullslast&limit=${limit}`);
  },
  async getAnimeCacheByIds(ids) {
    if(!ids.length) return [];
    return this.query(`anime_cache?mal_id=in.(${ids.join(",")})&limit=${ids.length}`);
  },
  async upsertAnimeCache(row) {
    return this.query("anime_cache?on_conflict=mal_id", {
      method: "POST",
      headers: { ...this.headers, "Prefer": "resolution=merge-duplicates" },
      body: JSON.stringify(row),
    });
  },

  async upsertUserVote(username, mal_id, moods, ptsAdded) {
    return this.query("user_votes?on_conflict=username,mal_id", {
      method: "POST",
      headers: { ...this.headers, "Prefer": "resolution=merge-duplicates" },
      body: JSON.stringify({ username, mal_id, moods, pts_added: ptsAdded, voted_at: new Date().toISOString() }),
    });
  },
};

// ─── PROFILE HELPERS ──────────────────────────────────────────────────────────
export async function loadProfile(username) {
  try {
    const remote = await sb.getProfile(username);
    if(remote) {
      const profile = {
        ...remote,
        hiddenCompleted: remote.hidden_completed || remote.hiddenCompleted || [],
        anilistSubLists: remote.anilist_sub_lists || remote.anilistSubLists || {},
        activeFrame: remote.active_frame || remote.activeFrame || null,
        activeBadge: remote.active_badge || remote.activeBadge || null,
        banner: remote.banner || null,
        avatar_base64: remote.avatar_base64 || null,
        highlights: remote.highlights || [],
        customLists: remote.custom_lists || remote.customLists || [],
        pinnedList: remote.pinned_list || remote.pinnedList || null,
        visibility: remote.visibility || "everyone",
        visibilityAllowed: remote.visibility_allowed || remote.visibilityAllowed || [],
      };
      localStorage.setItem(`animood_profile_${username}`, JSON.stringify(profile));
      return profile;
    }
  } catch { /* ignore */ }
  try { return JSON.parse(localStorage.getItem(`animood_profile_${username}`)); } catch { return null; }
}

export async function saveProfile(username, data) {
  try { localStorage.setItem(`animood_profile_${username}`, JSON.stringify(data)); } catch { /* ignore */ }
  try {
    await sb.upsertProfile({ username, ...data, updated_at: new Date().toISOString() });
  } catch(e) { console.warn("Profile sync failed:", e); }
}

// ─── FOLLOWS ──────────────────────────────────────────────────────────────────
export const follows = {
  async getFollowers(username) {
    const rows = await sb.query(`follows?following=eq.${encodeURIComponent(username)}&select=follower`);
    return (rows||[]).map(r=>r.follower);
  },
  async getFollowing(username) {
    const rows = await sb.query(`follows?follower=eq.${encodeURIComponent(username)}&select=following`);
    return (rows||[]).map(r=>r.following);
  },
  // Follower / following counts for many users in one request instead of two
  // per user. Returns { [username]: { followers, following } }.
  async getCounts(usernames) {
    const counts = Object.fromEntries(usernames.map(u => [u, { followers:0, following:0 }]));
    if(!usernames.length) return counts;
    const list = usernames.map(u => encodeURIComponent(u)).join(",");
    const rows = await sb.query(`follows?or=(follower.in.(${list}),following.in.(${list}))&select=follower,following`);
    (rows||[]).forEach(r => {
      if(counts[r.follower])  counts[r.follower].following++;
      if(counts[r.following]) counts[r.following].followers++;
    });
    return counts;
  },
  async isFollowing(follower, following) {
    const rows = await sb.query(`follows?follower=eq.${encodeURIComponent(follower)}&following=eq.${encodeURIComponent(following)}&limit=1`);
    return (rows||[]).length > 0;
  },
  async follow(follower, following) {
    await sb.query("follows", {
      method:"POST",
      headers:{...sb.headers,"Prefer":"resolution=ignore-duplicates"},
      body: JSON.stringify({ follower, following }),
    });
  },
  async unfollow(follower, following) {
    await sb.query(`follows?follower=eq.${encodeURIComponent(follower)}&following=eq.${encodeURIComponent(following)}`, {
      method:"DELETE",
    });
  },
};

// ─── BLOCKS — one-directional "I don't want to see this person" ───────────────
export const blocks = {
  async getBlockedByMe(username) {
    const rows = await sb.query(`user_blocks?blocker=eq.${encodeURIComponent(username)}&select=blocked`);
    return (rows||[]).map(r=>r.blocked);
  },
  async isBlocked(blocker, blocked) {
    const rows = await sb.query(`user_blocks?blocker=eq.${encodeURIComponent(blocker)}&blocked=eq.${encodeURIComponent(blocked)}&limit=1`);
    return (rows||[]).length > 0;
  },
  async block(blocker, blocked) {
    await sb.query("user_blocks", {
      method:"POST",
      headers:{...sb.headers,"Prefer":"resolution=ignore-duplicates"},
      body: JSON.stringify({ blocker, blocked }),
    });
  },
  async unblock(blocker, blocked) {
    await sb.query(`user_blocks?blocker=eq.${encodeURIComponent(blocker)}&blocked=eq.${encodeURIComponent(blocked)}`, {
      method:"DELETE",
    });
  },
};

// ─── DIRECT MESSAGES — 1:1 chat, no group threads/attachments ─────────────────
export const dm = {
  // Distinct conversations involving `username`, each with its last message —
  // most recently active first.
  async listConversations(username) {
    const u = encodeURIComponent(username);
    let rows;
    try { rows = await sb.query(`direct_messages?or=(sender.eq.${u},recipient.eq.${u})&order=created_at.desc&limit=200`); }
    catch { return []; }
    const byPeer = new Map();
    (rows||[]).forEach(m => {
      const peer = m.sender === username ? m.recipient : m.sender;
      if(!byPeer.has(peer)) byPeer.set(peer, m); // first hit per peer = most recent (desc order)
    });
    return [...byPeer.entries()].map(([peer, lastMessage]) => ({ peer, lastMessage }));
  },
  async getThread(username, peer) {
    const u = encodeURIComponent(username), p = encodeURIComponent(peer);
    try {
      return await sb.query(`direct_messages?or=(and(sender.eq.${u},recipient.eq.${p}),and(sender.eq.${p},recipient.eq.${u}))&order=created_at.asc&limit=500`) || [];
    } catch { return []; }
  },
  async sendMessage(sender, recipient, body) {
    return sb.query("direct_messages", {
      method: "POST",
      headers: { ...sb.headers, "Prefer": "return=representation" },
      body: JSON.stringify([{ sender, recipient, body }]),
    });
  },
  // Stamps delivered_at on every message sent to `username` that their app
  // hasn't picked up yet — the "Vu" stage of receipts (arrived in the
  // recipient's inbox, thread not opened yet). Called from AppProvider's
  // background unread poll, so it happens without any user action.
  async markDelivered(username) {
    const u = encodeURIComponent(username);
    try {
      return await sb.query(`direct_messages?recipient=eq.${u}&delivered_at=is.null`, {
        method: "PATCH",
        headers: { ...sb.headers, "Prefer": "return=minimal" },
        body: JSON.stringify({ delivered_at: new Date().toISOString() }),
      });
    } catch { return null; }
  },
  // Stamps read_at on every unread message `peer` sent to `username` — the
  // server-side source of truth read receipts are built on (see AppProvider's
  // unreadPeers and the "seen" tick under the sender's last bubble).
  async markThreadRead(username, peer) {
    const u = encodeURIComponent(username), p = encodeURIComponent(peer);
    try {
      return await sb.query(`direct_messages?sender=eq.${p}&recipient=eq.${u}&read_at=is.null`, {
        method: "PATCH",
        headers: { ...sb.headers, "Prefer": "return=minimal" },
        body: JSON.stringify({ read_at: new Date().toISOString() }),
      });
    } catch { return null; }
  },
};

// ─── GAME INVITES — invite a follower/following into a private game room ──────
// See supabase/game_invites_schema.sql. Polled from AppProvider.jsx every 10s,
// surfaced in the header notification bell (Header.jsx) above activity notifs.
export const gameInvites = {
  async send(fromUser, toUser, gameType, roomId, privateCode) {
    return sb.query("game_invites", {
      method: "POST",
      headers: { ...sb.headers, "Prefer": "return=representation" },
      body: JSON.stringify([{ from_user: fromUser, to_user: toUser, game_type: gameType, room_id: roomId, private_code: privateCode || null }]),
    });
  },
  async getPending(username) {
    try {
      // Invitations de moins de 30 min : au-delà, la salle n'existe presque jamais encore (et le ménage les supprime après 24 h)
      const fresh = encodeURIComponent(new Date(Date.now() - 30 * 60_000).toISOString());
      return await sb.query(`game_invites?to_user=eq.${encodeURIComponent(username)}&status=eq.pending&created_at=gte.${fresh}&order=created_at.desc&limit=20`) || [];
    } catch { return []; }
  },
  // status: "accepted" | "declined"
  async respond(id, status) {
    return sb.query(`game_invites?id=eq.${id}`, {
      method: "PATCH",
      headers: { ...sb.headers, "Prefer": "return=minimal" },
      body: JSON.stringify({ status }),
    }).catch(() => {});
  },
};

// ─── POSTS ────────────────────────────────────────────────────────────────────
export const posts = {
  async getFeed({ limit=20, offset=0, username=null, animeId=null, following=[] }) {
    let url = `posts?select=*&order=created_at.desc&limit=${limit}&offset=${offset}`;
    if(username) url = `posts?select=*&username=eq.${encodeURIComponent(username)}&order=created_at.desc&limit=${limit}&offset=${offset}`;
    else if(animeId) url += `&anime_id=eq.${animeId}`;
    else if(following.length) url += `&username=in.(${following.map(u=>encodeURIComponent(u)).join(",")})`;
    return sb.query(url);
  },
  async create(post) {
    return sb.query("posts", {
      method:"POST",
      headers:{...sb.headers,"Prefer":"return=representation"},
      body: JSON.stringify(post),
    });
  },
  async delete(id) {
    return sb.query(`posts?id=eq.${id}`, { method:"DELETE" });
  },
  async toggleLike(id, username) {
    const rows = await sb.query(`posts?id=eq.${id}&select=likes&limit=1`);
    const likes = rows?.[0]?.likes || [];
    const newLikes = likes.includes(username) ? likes.filter(u=>u!==username) : [...likes, username];
    return sb.query(`posts?id=eq.${id}`, {
      method:"PATCH",
      headers:{...sb.headers,"Prefer":"return=representation"},
      body: JSON.stringify({ likes: newLikes }),
    });
  },
  // Every comment (from someone else) on a post `username` either wrote or has
  // commented on — the raw material for the "activity on your posts" bell.
  // Returns the full comment list per post (desc order) so the caller can work
  // out both "how many are unread" and "what's the latest one" against its own
  // last-read timestamp. Read-state itself is tracked client-side (AppProvider).
  async getActivityNotifications(username) {
    const u = encodeURIComponent(username);
    try {
      const [myPosts, myCommented] = await Promise.all([
        sb.query(`posts?username=eq.${u}&select=id`),
        sb.query(`comments?username=eq.${u}&select=post_id`),
      ]);
      const watchedIds = [...new Set([...(myPosts||[]).map(p=>p.id), ...(myCommented||[]).map(c=>c.post_id)])];
      if(!watchedIds.length) return [];

      const [postRows, commentRows] = await Promise.all([
        sb.query(`posts?id=in.(${watchedIds.join(",")})&select=id,content,username`),
        sb.query(`comments?post_id=in.(${watchedIds.join(",")})&username=neq.${u}&order=created_at.desc&select=post_id,username,content,created_at&limit=300`),
      ]);
      const postById = {};
      (postRows||[]).forEach(p => { postById[p.id] = p; });
      const commentsByPost = {};
      (commentRows||[]).forEach(c => { (commentsByPost[c.post_id] ||= []).push(c); }); // already desc order

      return watchedIds.filter(id => commentsByPost[id]?.length).map(id => ({
        postId: id,
        postContent: postById[id]?.content || "",
        isMine: postById[id]?.username === username,
        items: commentsByPost[id],
      }));
    } catch { return []; }
  },
  // Posts/comments where someone else typed "@username" — independent of
  // getActivityNotifications above, since a mention can pull you into a post
  // you've never written or commented on. ilike casts a wide net (plain
  // substring), then isMention re-checks the exact token so "@bob" doesn't
  // also fire for a post mentioning "@bobby".
  async getMentionNotifications(username) {
    const u = encodeURIComponent(username);
    const tag = encodeURIComponent(`@${username}`);
    const isMention = txt => new RegExp(`(?:^|\\s)@${username}(?![a-zA-Z0-9_])`, "i").test(txt || "");
    try {
      const [postRows, commentRows] = await Promise.all([
        sb.query(`posts?content=ilike.*${tag}*&username=neq.${u}&order=created_at.desc&select=id,content,username,created_at&limit=100`),
        sb.query(`comments?content=ilike.*${tag}*&username=neq.${u}&order=created_at.desc&select=post_id,username,content,created_at&limit=100`),
      ]);
      const byPost = {};
      (postRows||[]).filter(p => isMention(p.content)).forEach(p => {
        const g = (byPost[p.id] ||= { postId: p.id, postContent: p.content, items: [] });
        g.items.push({ username: p.username, content: p.content, created_at: p.created_at });
      });
      (commentRows||[]).filter(c => isMention(c.content)).forEach(c => {
        const g = (byPost[c.post_id] ||= { postId: c.post_id, postContent: null, items: [] });
        g.items.push({ username: c.username, content: c.content, created_at: c.created_at });
      });
      const missing = Object.values(byPost).filter(g => g.postContent === null).map(g => g.postId);
      if(missing.length) {
        const rows = await sb.query(`posts?id=in.(${missing.join(",")})&select=id,content`);
        const byId = {}; (rows||[]).forEach(r => { byId[r.id] = r.content; });
        missing.forEach(id => { byPost[id].postContent = byId[id] || ""; });
      }
      return Object.values(byPost).map(g => ({
        postId: g.postId,
        postContent: g.postContent,
        isMine: false,
        items: g.items.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)),
      }));
    } catch { return []; }
  },
};

// ─── COMMENTS ─────────────────────────────────────────────────────────────────
export const comments = {
  async getForPost(postId) {
    return sb.query(`comments?post_id=eq.${postId}&order=created_at.asc&limit=50`);
  },
  async create(comment) {
    return sb.query("comments", {
      method:"POST",
      headers:{...sb.headers,"Prefer":"return=representation"},
      body: JSON.stringify(comment),
    });
  },
  async delete(id) {
    return sb.query(`comments?id=eq.${id}`, { method:"DELETE" });
  },
  async toggleLike(id, username) {
    const rows = await sb.query(`comments?id=eq.${id}&select=likes&limit=1`);
    const likes = rows?.[0]?.likes || [];
    const newLikes = likes.includes(username) ? likes.filter(u=>u!==username) : [...likes, username];
    return sb.query(`comments?id=eq.${id}`, {
      method:"PATCH",
      headers:{...sb.headers,"Prefer":"return=representation"},
      body: JSON.stringify({ likes: newLikes }),
    });
  },
};

// ─── ANIMOOD SCORE HELPERS ────────────────────────────────────────────────────
const MAX_SCORED_BY = 3_096_001;

export function calcJikanWeight(scored_by) {
  if(!scored_by || scored_by <= 0) return 0;
  const ratio = Math.log10(scored_by + 1) / Math.log10(MAX_SCORED_BY + 1);
  return Math.round((ratio ** 2 * 1200) / 1.3);
}
