import { useState, useEffect, useCallback } from "react";
import { onAuthChange, loadProfile, saveProfile, signOut, dm, posts, sb, blocks, gameInvites as gameInvitesApi } from "../api/supabase.js";
import { DEFAULT_PROFILE } from "../constants/profile.js";
import { AppContext } from "./appContextObject.js";
import { resetBannerDismissals } from "../utils/awards2026.js";
import { readNotifPrefs, writeNotifPrefs, withNotifPref, allNotifPrefs, anyActivityNotif, DEFAULT_NOTIF_PREFS } from "../utils/notificationPrefs.js";
import { useSound } from "./SoundContext.jsx";
import { markMoodTourPending } from "../utils/moodTour.js";

function usernameFromEmail(email) {
  return email.split("@")[0].replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 20);
}

const postReadKey = (username, postId) => `animood_post_read_${username}_${postId}`;
const threadReadKey = (username, threadId) => `animood_forum_read_${username}_${threadId}`;
const postMentionReadKey = (username, postId) => `animood_mention_post_read_${username}_${postId}`;
const threadMentionReadKey = (username, threadId) => `animood_mention_thread_read_${username}_${threadId}`;
const activityReadKeyFns = {
  post: postReadKey, thread: threadReadKey,
  "post-mention": postMentionReadKey, "thread-mention": threadMentionReadKey,
};

// Le bloc de fin d'année (YearEndBanner) mémorise sa fermeture dans sessionStorage : on l'efface à la déconnexion
const clearBannerMarks = () => { try { resetBannerDismissals(window.sessionStorage); } catch { /* stockage bloqué : rien à effacer */ } };

const GUEST_KEY = "animood_guest"; // mode invité gardé d'une visite à l'autre, jusqu'à la connexion

function readGuest() {
  try { return localStorage.getItem(GUEST_KEY) === "1"; } catch { return false; }
}
function writeGuest(on) {
  try { if(on) localStorage.setItem(GUEST_KEY, "1"); else localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ }
}

// Son à l'arrivée de quelque chose de nouveau. `seen` vaut null au premier passage : ce qui est déjà là au chargement
// (ou à la connexion) ne sonne pas, seulement ce qui arrive ensuite.
function newArrivals(seen, keys) {
  const next = new Set(keys);
  return { next, fresh: !!seen && keys.some(k => !seen.has(k)) };
}

export function AppProvider({ children }) {
  const { playAlert } = useSound();
  const [session, setSession]         = useState(null);
  const [profileReady, setProfileReady] = useState(false);
  const [me, setMe]                   = useState(DEFAULT_PROFILE);
  // Invité : visite sans compte. Rien n'est enregistré (pas de pseudo, donc aucune écriture en base) ;
  // seules les tables publiques (animés, moods) sont lisibles sans connexion.
  const [guest, setGuest]             = useState(readGuest);
  // Vrai dès que Supabase a dit si une session existe (avant : on ne sait pas encore si le visiteur est connecté)
  const [authReady, setAuthReady]     = useState(false);

  useEffect(() => {
    const { data: { subscription } } = onAuthChange(async (sess) => {
      setSession(sess);
      setAuthReady(true);
      if(sess) {
        setGuest(false); writeGuest(false);
        const email    = sess.user.email;
        const username = usernameFromEmail(email);
        const name     = sess.user.user_metadata?.full_name || username;
        const avatar   = sess.user.user_metadata?.avatar_url || "🎮";
        const existing = await loadProfile(username);
        // Pas encore de profil = inscription : le Moodboard montrera son explication une fois (utils/moodTour.js)
        if(!existing) markMoodTourPending(username);
        const profile  = existing || { ...DEFAULT_PROFILE, id: username, name, avatar };
        setMe(profile);
        setProfileReady(true);
      } else {
        setProfileReady(false);
        clearBannerMarks();                  // déconnecté : le bloc de fin d'année reviendra à la prochaine connexion
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const myUsername = session ? usernameFromEmail(session.user.email) : "";

  // Persist profile on change
  useEffect(() => {
    if(session && profileReady) saveProfile(myUsername, me);
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  // Blocked users — one-directional, enforced at the UI level only (this app
  // has no per-user RLS: every request already uses the shared anon key).
  // Declared before DM/notification tracking below so both can filter blocked
  // peers out of unread counts and the activity bell, not just out of the
  // Feed/Forum/Search lists.
  const [blockedUsers, setBlockedUsers] = useState(new Set());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = myUsername ? await blocks.getBlockedByMe(myUsername).catch(()=>[]) : [];
      if(!cancelled) setBlockedUsers(new Set(list));
    })();
    return () => { cancelled = true; };
  }, [myUsername]);

  const blockUser = useCallback(async (username) => {
    if(!myUsername || username === myUsername) return;
    setBlockedUsers(prev => new Set(prev).add(username));
    try { await blocks.block(myUsername, username); }
    catch(e) { console.error(e); setBlockedUsers(prev => { const n = new Set(prev); n.delete(username); return n; }); }
  }, [myUsername]);

  const unblockUser = useCallback(async (username) => {
    if(!myUsername) return;
    setBlockedUsers(prev => { const n = new Set(prev); n.delete(username); return n; });
    try { await blocks.unblock(myUsername, username); }
    catch(e) { console.error(e); setBlockedUsers(prev => new Set(prev).add(username)); }
  }, [myUsername]);

  // Unread DM tracking — server-side source of truth via direct_messages.read_at
  // (stamped by markRead below): a conversation is unread when its last message
  // was sent to me and hasn't been marked read yet. Blocked peers are excluded
  // so a message from someone you've blocked (still deliverable — blocking is
  // enforced client-side only, see above) can't leave a stuck unread badge for
  // a conversation that's hidden from the list.
  const [unreadPeers, setUnreadPeers] = useState(new Set());

  useEffect(() => {
    if(!myUsername) return;
    let cancelled = false;
    let seen = null;
    const check = async () => {
      const convos = await dm.listConversations(myUsername);
      if(cancelled) return;
      // Anything addressed to me that reached this poll counts as delivered —
      // flips the sender's receipt from "Envoyé" to "Vu".
      dm.markDelivered(myUsername);
      const unread = new Set();
      convos.forEach(c => {
        if(c.lastMessage.sender === myUsername) return;
        if(blockedUsers.has(c.peer)) return;
        if(!c.lastMessage.read_at) unread.add(c.peer);
      });
      setUnreadPeers(unread);
      const keys = convos.filter(c => unread.has(c.peer)).map(c => `${c.peer}:${c.lastMessage.id ?? c.lastMessage.created_at}`);
      const { next, fresh } = newArrivals(seen, keys);
      seen = next;
      if(fresh) playAlert("message");
    };
    check();
    const interval = setInterval(check, 15000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [myUsername, blockedUsers, playAlert]);

  // Stamps read_at server-side (so the sender sees a "seen" tick) and drops the
  // peer from the local unread set immediately, without waiting for the next poll.
  const markRead = useCallback((peer) => {
    if(!myUsername) return;
    dm.markThreadRead(myUsername, peer);
    setUnreadPeers(prev => {
      if(!prev.has(peer)) return prev;
      const next = new Set(prev);
      next.delete(peer);
      return next;
    });
  }, [myUsername]);

  // Game invites — pending invitations to a private LinkUp/Timeline/Cluescale
  // room, sent by a follower/following from FriendInviteList (GameSystem.jsx).
  // Polled rather than derived like activityNotifications above, since these
  // are real server-side rows (game_invites), not something we can recompute
  // from existing tables.
  const [gameInvites, setGameInvites] = useState([]);

  // Réglages des notifications (Paramètres → Notifications) : commentaires / mentions / invitations, tous activés par défaut, gardés sur l'appareil.
  // Relus quand le pseudo change (connexion, changement de compte) : dérivé pendant le rendu, sans passage par un état intermédiaire.
  const [notifPrefs, setNotifPrefsState] = useState(() => ({ ...DEFAULT_NOTIF_PREFS }));
  const [notifPrefsFor, setNotifPrefsFor] = useState("");
  if(notifPrefsFor !== myUsername) {
    setNotifPrefsFor(myUsername);
    setNotifPrefsState(readNotifPrefs(typeof localStorage !== "undefined" ? localStorage : null, myUsername));
  }
  const wantComments = notifPrefs.comments, wantMentions = notifPrefs.mentions, wantInvites = notifPrefs.invites;

  useEffect(() => {
    if(!myUsername || !wantInvites) return;
    let cancelled = false;
    let seen = null;
    const check = async () => {
      const rows = await gameInvitesApi.getPending(myUsername);
      if(cancelled) return;
      setGameInvites(rows);
      const { next, fresh } = newArrivals(seen, (rows || []).map(r => String(r.id)));
      seen = next;
      if(fresh) playAlert("notify");
    };
    check();
    const interval = setInterval(check, 10000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [myUsername, wantInvites, playAlert]);

  // Removes an invite from the bell immediately (optimistic) and marks it
  // dealt with server-side — called both on decline and right before joining
  // (accept), so the invite never lingers whichever way the user resolves it.
  const dismissGameInvite = useCallback(async (id, status = "declined") => {
    setGameInvites(prev => prev.filter(inv => inv.id !== id));
    await gameInvitesApi.respond(id, status);
  }, []);

  // Activity notifications — new comments/replies (from someone else) on a Feed
  // post or Forum thread I started or took part in, PLUS any post/comment/
  // thread/reply where someone else typed "@myUsername" (regardless of whether
  // I've ever posted/commented there). All four sources feed the same list so
  // the header bell and any inline per-item badge (e.g. Forum's thread
  // rows) read from one place and never drift out of sync. Same client-side
  // last-read-timestamp approach as DMs above.
  const [activityNotifications, setActivityNotifications] = useState([]);

  // Mémoriser de nouveaux réglages (sur l'appareil) : une sorte d'alerte coupée disparaît tout de suite de la cloche
  // (les commentaires / mentions encore actifs sont recalculés par l'effet ci-dessous dès que le réglage change).
  const applyNotifPrefs = useCallback((next) => {
    if(!myUsername) return;
    writeNotifPrefs(localStorage, myUsername, next);
    setNotifPrefsState(next);
    if(!anyActivityNotif(next)) setActivityNotifications([]);
    if(!next.invites) setGameInvites([]);
  }, [myUsername]);
  const setNotifPref = useCallback((kind, enabled) => applyNotifPrefs(withNotifPref(notifPrefs, kind, enabled)), [applyNotifPrefs, notifPrefs]);
  // Tout activer / tout couper d'un coup
  const setAllNotifPrefs = useCallback((enabled) => applyNotifPrefs(allNotifPrefs(enabled)), [applyNotifPrefs]);

  // Ancien interrupteur unique (activité = commentaires + mentions), gardé pour le code qui l'utilise encore
  const notificationsEnabled = anyActivityNotif(notifPrefs);
  const setNotificationsEnabled = useCallback(
    (enabled) => applyNotifPrefs({ ...notifPrefs, comments: !!enabled, mentions: !!enabled }),
    [applyNotifPrefs, notifPrefs]);

  useEffect(() => {
    if(!myUsername || (!wantComments && !wantMentions)) return;
    let cancelled = false;
    let seen = null;
    const check = async () => {
      const none = Promise.resolve([]);   // sorte d'alerte coupée dans les Paramètres : on ne la demande même pas
      const [postNotifs, threadNotifs, postMentions, threadMentions] = await Promise.all([
        wantComments ? posts.getActivityNotifications(myUsername) : none,
        wantComments ? sb.getThreadActivityNotifications(myUsername) : none,
        wantMentions ? posts.getMentionNotifications(myUsername) : none,
        wantMentions ? sb.getThreadMentionNotifications(myUsername) : none,
      ]);
      if(cancelled) return;

      // Drop items from blocked users before anything else so a blocked
      // user's comment/reply/mention never surfaces in the bell — even when
      // it's on a post/thread of someone else's that you're not blocking.
      const toEntry = (type, id, title, isMine, items, readKey) => {
        const visible = blockedUsers.size ? items.filter(it => !blockedUsers.has(it.username)) : items;
        if(!visible.length) return null;
        const lastRead = localStorage.getItem(readKey);
        const unseen = visible.filter(it => !lastRead || new Date(it.created_at) > new Date(lastRead));
        if(!unseen.length) return null;
        return { type, id, title, isMine, count: unseen.length, lastComment: unseen[0] };
      };

      const posts_ = postNotifs
        .map(n => toEntry("post", n.postId, n.postContent, n.isMine, n.items, postReadKey(myUsername, n.postId)))
        .filter(Boolean);
      const threads_ = threadNotifs
        .map(n => toEntry("thread", n.threadId, n.threadTitle, n.isMine, n.items, threadReadKey(myUsername, n.threadId)))
        .filter(Boolean);
      const postMentions_ = postMentions
        .map(n => toEntry("post-mention", n.postId, n.postContent, n.isMine, n.items, postMentionReadKey(myUsername, n.postId)))
        .filter(Boolean);
      const threadMentions_ = threadMentions
        .map(n => toEntry("thread-mention", n.threadId, n.threadTitle, n.isMine, n.items, threadMentionReadKey(myUsername, n.threadId)))
        .filter(Boolean);

      const merged = [...posts_, ...threads_, ...postMentions_, ...threadMentions_]
        .sort((a, b) => new Date(b.lastComment.created_at) - new Date(a.lastComment.created_at));
      setActivityNotifications(merged);
      const { next, fresh } = newArrivals(seen, merged.map(n => `${n.type}:${n.id}:${n.lastComment?.created_at}`));
      seen = next;
      if(fresh) playAlert("notify");
    };
    check();
    const interval = setInterval(check, 20000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [myUsername, blockedUsers, wantComments, wantMentions, playAlert]);

  const markActivityRead = useCallback((type, id) => {
    if(!myUsername) return;
    const key = (activityReadKeyFns[type] || postReadKey)(myUsername, id);
    localStorage.setItem(key, new Date().toISOString());
    setActivityNotifications(prev => prev.filter(n => !(n.type === type && n.id === id)));
  }, [myUsername]);

  const markAllActivityRead = useCallback(() => {
    if(!myUsername) return;
    const now = new Date().toISOString();
    setActivityNotifications(prev => {
      prev.forEach(n => {
        const key = (activityReadKeyFns[n.type] || postReadKey)(myUsername, n.id);
        localStorage.setItem(key, now);
      });
      return [];
    });
  }, [myUsername]);

  // Update + persist in one call — every write path goes through here so nothing
  // can accidentally save under the wrong (or a hardcoded) username.
  const saveMe = useCallback((updated) => {
    setMe(updated);
    if(myUsername) saveProfile(myUsername, updated);
  }, [myUsername]);

  const logout = async () => { clearBannerMarks(); await signOut(); setSession(null); setProfileReady(false); };

  const enterGuest = useCallback(() => { writeGuest(true); setMe(DEFAULT_PROFILE); setGuest(true); }, []);
  // Retour à la page de connexion (bouton « Se connecter » affiché à l'invité)
  const leaveGuest = useCallback(() => { writeGuest(false); setMe(DEFAULT_PROFILE); setGuest(false); }, []);

  const ctx = {
    session, me, setMe, saveMe, myUsername, profileReady, logout,
    guest: guest && !session, enterGuest, leaveGuest, authReady,
    unreadPeers, markRead, activityNotifications, markActivityRead, markAllActivityRead,
    gameInvites, dismissGameInvite,
    notificationsEnabled, setNotificationsEnabled,
    notifPrefs, setNotifPref, setAllNotifPrefs,
    blockedUsers, blockUser, unblockUser,
  };

  return <AppContext.Provider value={ctx}>{children}</AppContext.Provider>;
}
