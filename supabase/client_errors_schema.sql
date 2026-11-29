-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- RAPPORTS D'ERREURS : ce qui plante chez les visiteurs arrive enfin dans une table
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- À exécuter UNE FOIS dans Supabase → SQL Editor. Sans ce script, rien ne casse : l'appli essaie d'envoyer ses rapports, la table
-- n'existe pas, l'envoi échoue en silence. Avec ce script, chaque erreur différente (une fois par visite, 5 au maximum) ajoute une ligne.
--
-- Qui peut quoi :
--   • tout visiteur, même sans compte (rôles anon et authenticated) : ÉCRIRE un rapport, rien d'autre (pas de lecture, pas de suppression) ;
--   • toi, dans Supabase → Table Editor (ou SQL Editor) : tout lire. Commence par la vue « client_errors_summary » : une ligne par erreur,
--     la plus récente en haut, avec le nombre de fois où elle est arrivée.
-- Contenu d'un rapport : message, début de la pile d'appels, page (chemin sans paramètres ; « /u/* » pour un profil), navigateur, plateforme,
-- langue, version de l'appli. Pas de pseudo, pas d'e-mail ni de jeton (masqués avant l'envoi), pas de notes ni de messages.
-- N'importe qui connaissant la clé publique du site peut ajouter des lignes (c'est le principe d'un rapport sans compte) : la taille de chaque
-- champ est plafonnée ci-dessous et le ménage quotidien limite ce qui peut s'accumuler.
--
-- Ménage : les lignes de plus de 30 jours sont supprimées chaque jour par scripts/cleanup_game_rooms.mjs (workflow sync-daily).
-- Retour en arrière : drop view public.client_errors_summary; drop table public.client_errors;   (rien d'autre n'en dépend)
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.client_errors (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  fingerprint text not null check (char_length(fingerprint) between 1 and 40),        -- « même erreur » (voir src/utils/errorReporter.js)
  message     text not null check (char_length(message) <= 400),
  stack       text          check (char_length(stack)   <= 3000),
  source      text not null check (char_length(source)  <= 40),                       -- boundary:page / boundary:view / boundary:modal / window.error / promise…
  path        text          check (char_length(path)    <= 200),
  user_agent  text          check (char_length(user_agent) <= 250),
  platform    text          check (char_length(platform) <= 20),                      -- web / desktop
  app_version text          check (char_length(app_version) <= 40),
  lang        text          check (char_length(lang)    <= 8),
  extra       jsonb         check (pg_column_size(extra) <= 3000)
);

create index if not exists client_errors_fp_idx      on public.client_errors (fingerprint, created_at desc);
create index if not exists client_errors_created_idx on public.client_errors (created_at desc);

alter table public.client_errors enable row level security;

-- Écriture seule : aucune règle « select », « update » ou « delete » pour anon / authenticated (ils n'ont donc aucun droit dessus)
drop policy if exists client_errors_insert on public.client_errors;
create policy client_errors_insert on public.client_errors for insert to anon, authenticated with check (true);
revoke all on public.client_errors from anon, authenticated;
grant insert on public.client_errors to anon, authenticated;

-- Synthèse : une ligne par erreur. « security_invoker » + retrait des droits : un visiteur ne peut pas la lire.
create or replace view public.client_errors_summary with (security_invoker = true) as
  select fingerprint,
         min(message)                                    as message,
         count(*)                                        as fois,
         count(distinct coalesce(user_agent, ''))        as navigateurs,
         min(created_at)                                 as premiere_fois,
         max(created_at)                                 as derniere_fois,
         (array_agg(path order by created_at desc))[1]   as derniere_page,
         (array_agg(source order by created_at desc))[1] as origine,
         (array_agg(stack order by created_at desc))[1]  as derniere_pile
  from public.client_errors
  group by fingerprint
  order by max(created_at) desc;
revoke all on public.client_errors_summary from anon, authenticated;

commit;
