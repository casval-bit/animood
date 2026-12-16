// Les publications du fil et du forum gardent une COPIE du titre et de l'affiche de l'animé cité (anime_title, anime_image) :
// rien dans ces copies ne dit si l'animé est pour adultes. On le demande donc à anime_cache, par paquets, et on retient la réponse.
// Un animé pour adultes cité par une publication n'est ni nommé ni montré (règle : utils/adultContent.js).
// Tant que la réponse n'est pas là (ou si le réseau échoue), rien n'est caché : une publication ne peut pas citer un titre
// adulte depuis que les recherches de l'appli les écartent, seules de très anciennes publications sont concernées.
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { sb } from "../api/supabase.js";
import { isAdultAnime } from "./adultContent.js";

const known = new Map();          // mal_id → true (pour adultes) / false
const queue = new Set();          // mal_id à demander au prochain envoi
const listeners = new Set();
let timer = null;
let version = 0;

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { version++; listeners.forEach(fn => fn()); };

// Une demande à anime_cache pour au plus 100 animés (de quoi décider : classement, genres, thèmes, titres)
async function lookup(chunk) {
  const rows = await sb.query(`anime_cache?mal_id=in.(${chunk.join(",")})&select=mal_id,title,title_en,title_jp,genres,themes,rating`, { adult: true });
  const adult = new Set((Array.isArray(rows) ? rows : []).filter(isAdultAnime).map(r => Number(r.mal_id)));
  chunk.forEach(id => known.set(id, adult.has(id)));
  emit();
}

function flush() {
  timer = null;
  const ids = [...queue];
  queue.clear();
  for(let i = 0; i < ids.length; i += 100) lookup(ids.slice(i, i + 100)).catch(() => { /* réseau : on redemandera au prochain affichage */ });
}

/** Pour un écran qui veut savoir AVANT d'afficher : l'ensemble des animés pour adultes parmi ces numéros (vide si la base ne répond pas). */
export async function findAdultIds(ids) {
  const want = [...new Set((ids || []).map(Number).filter(n => n > 0))];
  const todo = want.filter(id => !known.has(id));
  for(let i = 0; i < todo.length; i += 100) {
    try { await lookup(todo.slice(i, i + 100)); } catch { /* réseau : rien n'est caché */ }
  }
  return new Set(want.filter(isAdultId));
}

/** Demande (une seule fois) si cet animé est pour adultes. Les demandes faites au même moment partent dans la même requête. */
export function wantAdultId(id) {
  const n = Number(id);
  if(!(n > 0) || known.has(n) || queue.has(n)) return;
  queue.add(n);
  if(!timer) timer = setTimeout(flush, 30);
}

/** Cet animé est-il connu comme pour adultes ? (faux tant que la réponse n'est pas arrivée) */
export const isAdultId = (id) => known.get(Number(id)) === true;

/** Un animé cité par une publication : vrai si c'est un titre pour adultes (à ne pas nommer, ni montrer). */
export function useAdultId(id) {
  const n = Number(id) || 0;
  useEffect(() => { if(n) wantAdultId(n); }, [n]);
  return useSyncExternalStore(subscribe, () => (n ? known.get(n) === true : false));
}

/** Plusieurs animés d'un coup : l'ensemble de ceux qui sont pour adultes. */
export function useAdultIdSet(ids) {
  const key = [...new Set((ids || []).map(Number).filter(n => n > 0))].sort((a, b) => a - b).join(",");
  useEffect(() => { key.split(",").filter(Boolean).forEach(wantAdultId); }, [key]);
  const v = useSyncExternalStore(subscribe, () => version);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => new Set(key.split(",").filter(Boolean).map(Number).filter(isAdultId)), [key, v]);
}

/** Pour les tests : repart de zéro. */
export function resetAdultIds() { known.clear(); queue.clear(); if(timer) { clearTimeout(timer); timer = null; } emit(); }
