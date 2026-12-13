# AniMood — guide de maintenance

Notes pour la personne qui publie le site et les applis. Pour découvrir le projet, voir le [README](../README.md).

---

## 📦 Publier

**Le site (Vercel)**
```bash
npx vercel deploy --prod
```

**L'appli de bureau** (Windows + Mac + Linux, compilée par GitHub Actions)
1. Mets le nouveau numéro dans `package.json` (ex. `"version": "14.1.0"`).
2. Lance :
   ```bash
   git tag v14.1.0
   git push origin v14.1.0
   ```
3. GitHub publie la release. La page de téléchargement et les mises à jour automatiques la trouvent seules.

> Le dépôt doit rester **public** : la page de téléchargement du site et les mises à jour automatiques de l'appli de bureau lisent les releases GitHub sans connexion.

**L'APK Android** — Rien à refaire tant que le site change. Pour un nouvel APK : PWABuilder → remplacer `public/downloads/AniMood.apk`.
> 🔒 La clé de signature Android n'est **pas** dans le dépôt. Sans elle, impossible de mettre à jour l'appli sur le Play Store : garde-la en sécurité.

**Microsoft Store** — voir [`STORE_LISEZMOI.md`](STORE_LISEZMOI.md).

---

## 🗄️ Base de données (Supabase)

Fichiers SQL dans `supabase/`, à lancer dans l'éditeur SQL de Supabase.

**Déjà appliqués** ✅
`forum_schema` · `messages_schema` · `posts_schema` · `polls_schema` · `game_schema` · `game_invites_schema` · `blocks_schema` · `profile_privacy_schema` · `badges_schema` · `anilist_sub_lists` · `anime_sync_log_schema` · `artist_cache_schema` · `opquiz_pool_schema` · `opquiz_stats_schema`

**Nouveaux (v.11.02 / v.12)** — à lancer si pas encore fait
`profile_spotlight` · `profile_frame_flags` · `streaming_regions_schema`

**Nouveau (v.14.05 · AniMood 2026)** — à lancer pour que le vote du Top 3 de la communauté fonctionne
`awards_2026_schema` (table `awards_2026` : un top 3 par membre ; **à relancer après** les étapes Sécurité si elles sont faites plus tard, pour que les règles passent en mode protégé ; relançable sans risque)

**Nouveau (v.14.07 · rapports d'erreurs)** — à lancer pour voir ce qui plante chez les visiteurs (sans lui rien ne casse : l'envoi échoue en silence)
`client_errors_schema` (table `client_errors` : les visiteurs peuvent seulement y **écrire**, toi seul lis ; lignes de plus de 30 jours supprimées chaque jour par `scripts/cleanup_game_rooms.mjs` ; retour en arrière : `drop view public.client_errors_summary; drop table public.client_errors;`)

**Sécurité** 🔐 — à faire dans l'ordre, en suivant [`supabase/SECURITE_LISEZMOI.md`](../supabase/SECURITE_LISEZMOI.md)
`security_rls_1_private` → `security_rls_2_reference` (retour en arrière : `security_rls_rollback`)

**Réglages Supabase** (Authentication → URL Configuration)
- Site URL : `https://animood.me`
- Redirect URLs : `https://animood.me/**`, `https://www.animood.me/**`, `https://animood-rho.vercel.app/**` (encore chargée par l'appli de bureau et l'APK) et `animood://**` (connexion depuis l'appli de bureau)

---

## 🎆 AniMood 2026 (fin d'année)

- **Où** : bloc sous l'en-tête (`src/components/YearEndBanner.jsx`, monté dans `src/App.jsx` : Forum du site, Forum et Jeux du bureau), podium de la communauté dans le bloc (`src/components/awards/Podium.jsx` + `useCommunityPodium.js`), fenêtre `src/components/awards/AwardsHub.jsx` (en-tête festif, gros onglets Top 3, Classement, Tierlist, Grille), entrées « 2026 » dans Jeux (bureau) et dans le panneau des mini-jeux du Forum du site (`Awards2026Entry`).
- **Fin du bloc** : `BANNER_LAST_DAY` dans `src/utils/awards2026.js` (15 janvier 2027 inclus, heure locale). Après cette date le bloc ne s'affiche plus ; l'espace reste accessible par les Jeux. Pour retirer toute la fonctionnalité, il suffit de supprimer `YearEndBanner` de `App.jsx` et les deux `Awards2026Entry`.
- **Fermeture du bloc** : mémorisée dans `sessionStorage` par pseudo (clé `animood_yearend2026_closed:<pseudo>`) → pas de retour après un rechargement ; effacée à la déconnexion (`AppProvider`) et à la fermeture de l'appli ou de l'onglet.
- **Podium du bloc** : les 3 animés en tête **au total des points** (même calcul que l'onglet Top 3 : `buildPodium` dans `src/utils/awards2026.js`, lecture `fetchCommunityPodium` dans `src/api/awards2026.js`), avec leurs affiches ; un clic sur une affiche ouvre la fenêtre. Il est relu à l'affichage du bloc, toutes les 90 s tant que la page est visible (`PODIUM_POLL_MS`), au retour sur l'onglet ou la fenêtre (si la dernière lecture a plus de 20 s) et environ 0,3 s après un vote ou un retrait de vote (`src/utils/awardsSync.js` : `Top3Panel` appelle `notifyAwardsChanged()`). Rien n'est lu quand le bloc est fermé ou hors saison. Sans la table `awards_2026`, ou en cas de panne au tout premier chargement, le bloc s'affiche sans podium (pas de message d'erreur) ; en cas de panne ensuite, le dernier podium reste affiché. Coût à surveiller : une lecture de tous les votes (pages de 1 000, 10 pages au plus) par membre et par 90 s tant que le Forum ou les Jeux sont ouverts ; si la communauté dépasse quelques milliers de votants, remplacer cette lecture par une vue SQL ou une fonction RPC qui ne renvoie que le top 3.
- **Classement complet : la liste « Anime 2026 AniMood » (v.15.06)** : onglet « Classement » de `AwardsHub` (`src/components/awards/RankingPanel.jsx`). Il liste **tous** les animés de 2026 placés dans au moins un top 3, classés au total des points : mêmes règles et mêmes égalités que le podium et que le classement « Points » de l'onglet Top 3 (n°1, puis votes, puis popularité ; calcul `buildFullRanking` dans `src/utils/awards2026.js`), donc **les trois premières lignes sont toujours le podium**. **Lecture seule, par construction** : ni poignée, ni glisser-déposer, ni champ, ni bouton qui change l'ordre ou le contenu (le seul bouton, « Mon top 3 → », change d'onglet) ; ce n'est pas une liste personnelle, elle ne bouge que quand la communauté vote. Les votes sont lus par `useAwardsData.js` en **une seule lecture** partagée avec le Top 3 (les fiches des animés votés sont lues par paquets de 150 en parallèle) ; les textes sont dans `awardsI18n.js` (`ranking*`, `fullRankingLink`, `podiumAll`, mêmes clés en français et en anglais). Accès : lien « Voir tout le classement → » sous le podium du bloc (`Podium` → `YearEndBanner` → `App.jsx`, qui ouvre la fenêtre avec `showAwards = "ranking"`), lien « Classement complet → » dans l'onglet Top 3, ou l'onglet lui-même. Ma propre place est signalée par une pastille « Mon n°k ». Quatre onglets tiennent sur un téléphone de 360 px (grille `minmax(max-content, 1fr)` et police `clamp(12px, 3.5vw, 14px)` dans `HubTabs`). Tests : section « 2 ter » de `tests/awards2026.test.mjs` (ordre, égalités, 300 animés, liste vide, source sans aucun contrôle interactif) et scénarios « classement : … » de `tests/e2e/smoke.e2e.mjs` (celui du bloc de fin d'année fige la date de la page au 13 décembre 2026 via `openApp({ now })` quand on est après le 10 janvier 2027, sinon il dépendrait du jour où il tourne : le bloc disparaît le 15 janvier).
- **Fenêtre festive** : `GameModal` (`src/components/Modal.jsx`) accepte `festive` (cadre doré, fond teinté) et `hero` (bandeau fourni par l'appelant : `HubHero` et `HubTabs` dans `AwardsHub.jsx`) ; sans `festive`, rien ne change pour les autres jeux. `Modal.jsx` doit rester à **2** calques fixes de z ≥ 300 (compté par `tests/desktopWindow.test.mjs`). Le bloc, l'en-tête de la fenêtre et sa croix sont des îlots sombres (`data-keep-bright`) : sans cela le thème clair assombrit leurs textes clairs (`scripts/palettes/lighttext.mjs`).
- **Quels animés comptent** : `year` = 2026 dans `anime_cache` (à défaut la date de début de diffusion, puis la saison), tous formats et toutes origines ; `CM`, `PV`, `Music` et le contenu adulte sont exclus (`isEligible2026`).
- **Votes** : table `awards_2026` (`supabase/awards_2026_schema.sql`), un top 3 par pseudo (1ᵉʳ = 3 points, 2ᵉ = 2, 3ᵉ = 1) ; lecture ouverte aux membres connectés (comme les votes de mood), écriture limitée à son propre pseudo une fois les étapes Sécurité faites. Classements : points, plus de n°1, ratio de n°1 (au moins 10 % des votants, entre 2 et 5 votes reçus, pour ne pas classer un animé cité une seule fois) ; « amis » = les membres que l'on suit, soi-même exclu. Calculs dans `src/utils/awards2026.js` (testés par `tests/awards2026.test.mjs`).
- **Tierlist et grille** : gardées sur l'appareil, par pseudo (`localStorage`) ; seul le vote du Top 3 est envoyé à Supabase. Export image (PNG, copie, partage) via `src/utils/posterExport.js` : l'image est dessinée en thème sombre (html2canvas ne lit pas les `oklch()` du thème clair) et `fixTextBaseline()` remet en `inline` le GIF 1×1 que html2canvas utilise pour mesurer la ligne de base des polices (le CSS de base de Tailwind le passe en `block` : tout le texte sortait ~5 px trop bas). Le test `tests/awards2026.test.mjs` vérifie que la règle reconnaît encore ce GIF si tu changes de version de html2canvas.
- **Grille : catégories et cases** (`src/components/awards/GridPanel.jsx`, `CategoryCatalog.jsx`, `src/utils/awards2026.js`) : **21 cases au départ** (`DEFAULT_GRID_KEYS` : l'anime de l'année en grande case, puis les grands prix, l'image et le son, les personnages, les genres), **33 au plus** (`MAX_GRID_CELLS` : 33 cases + les 3 places de plus que prend la grande case = 6 colonnes × 6 rangées pleines). Le **catalogue** `GRID_CATALOG` (43 catégories en 6 groupes : Les grands prix, Formats et origines, Image et son, Personnages, Genres, Ressenti ; inspiré des Crunchyroll Anime Awards et des grilles « le meilleur de l'année ») alimente le panneau « + Ajouter une catégorie » : on touche une catégorie, elle s'ajoute à la fin, celles déjà présentes sont cochées et grisées (`aria-disabled`, pas `disabled` : le bouton garde le focus du clavier, Échap continue de fermer le panneau) ; « Créer ma propre catégorie » ajoute une case libre. Chaque case garde l'identifiant de sa catégorie (`key`) ou `null` (case libre). **Une catégorie ajoutée à `GRID_CATALOG` doit avoir son nom en français ET en anglais dans `cellLabels` de `src/constants/awardsI18n.js`** (ainsi que son groupe dans `catalogGroups` si c'est un nouveau groupe) : `tests/awards2026.test.mjs` le vérifie. **Ne retire jamais une `key` du catalogue** : les cases de ceux qui l'ont perdraient leur nom (une `key` inconnue est relue comme case libre).
  - *Grande case* : `isHeroCell(grid, i)` est vrai pour la case 0 quand sa catégorie est `FEATURED_KEY` (« best », l'anime de l'année). `GridPanel` lui donne 2 colonnes × 2 rangées (`gridColumn` / `gridRow: span 2`), un cadre doré et la grande affiche (`<Poster big>` essaie `large_image` d'abord). Déplacée ailleurs dans la grille, elle redevient une case comme les autres. Tous ses styles sont écrits en ligne (pas de classes, pas de `filter`) : html2canvas les reprend tels quels dans l'image. La grille de départ compte 21 cases : avec les 3 places en plus de la grande case, 24 = rangées pleines à 3, 4 et 6 colonnes.
  - *Petite et grande grille* : deux boutons « Petite · 9 » / « Grande · 21 » au-dessus de la carte (hors de l'image). Les deux tailles partagent les **mêmes choix** : la petite n'est qu'une **vue** de la grande (`gridView(grid, size)` dans `src/utils/awards2026.js`). Elle montre les cases des catégories de `SMALL_GRID_KEYS` (l'anime de l'année en grande case, puis nouvelle série, suite, film, donghua, animation, OST, héros, héroïne), dans l'ordre de la grande : une case remplie, vidée ou renommée l'est dans les deux, et changer de taille ne perd rien. On n'y ajoute, retire ni déplace aucune case et il n'y a pas de remise à zéro (cela se fait dans la grande). Une grille presque toute personnelle (moins de 3 catégories phares) montre à la place ses 9 premières cases : la petite n'est jamais vide. 9 cases + les 3 places de la grande case = 12 : `viewColumns` la met sur 4 colonnes × 3 rangées (carte de 680 px, image portrait de 1 360 px de large à l'échelle 2 ; 3 colonnes à l'écran sur téléphone). La taille choisie est gardée par pseudo, à part de la grille (`animood_awards2026_gridsize:<pseudo>`, « grande » par défaut) : le format de la grille enregistrée (`v: 3`) n'a pas changé, donc aucune migration. L'image exportée est celle de la taille affichée (`animood-grille-2026-essentiel….png` pour la petite). Pour changer les catégories de la petite grille : `SMALL_GRID_KEYS`, en gardant 9 cases dont `best` en premier (12 places = rangées pleines) ; leurs noms FR / EN existent déjà dans `cellLabels`.
  - *Sélecteur déjà filtré* : `CATEGORY_FILTERS` (`src/utils/awards2026.js`) : Film → format « Films », ONA → « ONA », OVA → « OVA / Spéciaux », Donghua → origine « hors Japon ». `GridPanel` passe le filtre à `pickAnime()`, `AwardsHub` le transmet à `AnimePicker2026` (`initialFormat`, `initialOrigin`) ; la personne peut le retirer d'un clic (puce « 🌏 Hors Japon » ou « Tous »). « Hors Japon » = `country=neq.JP` dans `anime_cache` (`searchAnime2026({ origin })`) : un animé dont le pays n'est pas renseigné n'apparaît donc pas sous ce filtre, mais reste trouvable avec « Tous ».
  - *Sauvegarde* : `localStorage` (`animood_awards2026_grid:<pseudo>`), version `v: 3`. Une grille des versions précédentes (v1 : 9 cases, sans `v` ; v2 : les 16 cases de départ de la v.14.05 à la v.15.01) est mise à niveau **une seule fois** (`upgradeGrid`), puis réenregistrée en version 3 : une case qu'on supprime ensuite ne revient pas. Jamais touchée (exactement les cases de départ de sa version, dans l'ordre) → elle prend la disposition actuelle, chaque animé et chaque nom restent sur leur catégorie ; déjà arrangée → l'ordre ne bouge pas et les nouvelles cases de départ s'ajoutent à la suite (jamais une case de départ qu'elle avait retirée) ; entièrement personnelle → inchangée ; 33 cases au plus. Si tu changes un jour `DEFAULT_GRID_KEYS`, ajoute la liste de départ précédente à `PREVIOUS_START_KEYS` et monte `GRID_VERSION`.
  - *Colonnes* : `gridColumns(n)` = 3 jusqu'à 9 cases, 4 jusqu'à 16, 6 au-delà ; un téléphone (moins de 560 px) reste à 3 colonnes à l'écran (affiches et noms lisibles), 4 colonnes de 560 à 900 px, 6 au-dessus. Les classes Tailwind (`min-[560px]:grid-cols-4`, `min-[900px]:grid-cols-6`…) sont écrites en entier dans `GridPanel.jsx` : Tailwind ne repère que celles qu'il lit telles quelles.
  - *Image exportée* : toujours la mise en page « grand écran » (carte de 560, 680 ou 960 px, soit 1 120, 1 360 ou 1 920 px de large à l'échelle 2), **la même sur un téléphone et sur un ordinateur** (sans cela, 21 cases sur un téléphone donneraient une bande de 8 rangées de 3). `GridPanel` passe pour cela un `adjustClone` à `renderToCanvas` (`src/utils/posterExport.js`), qui ne change que la COPIE dessinée : la page affichée ne bouge pas. Le panneau du catalogue et les boutons d'édition (`data-no-export`) ne sont pas dans l'image.

---

## 🔄 Synchronisation du catalogue

- **Automatique** — GitHub Actions (`.github/workflows/`) : `sync-anime.yml` chaque semaine (nouveaux animés, moods, OP Quiz, artistes), plus `sync-daily.yml` et `sync-monthly.yml`. Ils utilisent le secret GitHub `SUPABASE_SERVICE_KEY`.
- **À la main** — `scripts/animood_sync.mjs` (clé `service_role` dans `.env`, jamais dans git) :
  ```bash
  npm run sync:weekly
  ```
  Raccourcis Windows : `run_weekly.bat`, `run_new_anime.bat`, `run_moods.bat`, `run_scores.bat`, `run_broadcast.bat`, `run_streaming.bat`, `run_streaming_regions.bat`, `run_trailers.bat`.

### Sources de données des scripts : Tenrai + AniList (plus de Jikan)

- **Tenrai** (`https://api.tenrai.org/v1`, successeur de Jikan — le service Jikan est arrêté —, mêmes chemins et même format) : scores MyAnimeList, fiches complètes des nouveaux animés, trailers, jours de diffusion. Client commun : `scripts/lib/malApi.mjs` (délai de 20 s par requête, 3 essais, et « disjoncteur » : après 6 échecs d'affilée l'API est déclarée en panne et le script passe à la suite au lieu d'attendre des minutes).
- **AniList** (GraphQL) : statuts, horaires, humeurs et **plateformes de streaming** (50 animés par requête : ~5 minutes pour toute la base, contre plus d'1 h 45 avec une requête par animé). Les animés sans plateforme chez AniList (ou si AniList est en panne) sont complétés via Tenrai (`/anime/{id}/streaming`), dans la limite de `MAL_STREAMING_MAX` par passage (250 par défaut ; `0` = pas de complément) et du budget de temps.
- **Server Key Tenrai (facultative)** : relève les limites de requêtes. Si tu en as une, ajoute-la comme secret GitHub `TENRAI_SERVER_KEY` (et `TENRAI_SERVER_KEY=…` dans `.env` pour les lancements à la main). Sans clé, tout fonctionne, un peu plus lentement (pause de 0,7 s entre requêtes ; réglable avec `TENRAI_GAP_MS`). Si la clé est **refusée** (expirée, révoquée), les scripts continuent sans clé au lieu d'échouer, et le rapport de fin le dit (« Server Key refusée ») : pense alors à la renouveler.
- **Vérifier que tout répond** : `node --env-file=.env scripts/check_tenrai.mjs` (lecture seule) teste les requêtes utilisées par les scripts sur Tenrai et sur AniList. `scripts/check_anime.mjs "titre"` compare la base avec ce que disent AniList et Tenrai en direct.
- **Temps imparti** : chaque étape des workflows a sa limite (`timeout-minutes`) et un budget interne (`SYNC_BUDGET_MIN`) : un script s'arrête proprement un peu avant d'être coupé, et le « Write summary » s'exécute toujours.
- Les colonnes `jikan_weight` / `jikan_score` de la base gardent leur nom historique (elles contiennent des valeurs MyAnimeList via Tenrai).

### Limites des API (vérifiées en novembre 2026) et ce que font les scripts

| API | Limite | Ce que font les scripts |
|---|---|---|
| **AniList** (GraphQL) | 90 requêtes/min ; la doc annonce un mode « dégradé » à **30/min**. Dépasser = 429 + **pause d'1 minute** imposée | `scripts/lib/anilistApi.mjs` : 1 requête toutes les 1,2 s, puis toutes les 2,1 s dès le premier 429 ; **50 animés par requête** quand c'est possible (plateformes, saisons, titres, statuts) |
| **Tenrai** (MyAnimeList) | avec Server Key : **300/min** et 5/s, sans limite par jour ; sans clé : 60 à 120/min et 3 à 4/s selon les sources (40 000/jour), les réponses en cache ne comptent pas | `scripts/lib/malApi.mjs` : 0,25 s avec clé, 0,7 s sans ; ralentit tout seul après un 429 |
| **AnimeThemes** | **90/min** par IP (429 + `Retry-After`) | `scripts/lib/animeThemesApi.mjs` : 0,7 s entre deux requêtes, 429 → on attend puis on recommence |
| **TMDB** (JustWatch) | ≈ 40/s (« peut changer ») | `sync_streaming_regions.mjs` : ≈ 7/s, 429 → on attend ; mention « JustWatch » obligatoire |
| **LiveChart** (RSS) | pas de limite publiée | 1 requête par jour (flux des épisodes diffusés) |

Le plus rapide pour de gros volumes : **AniList par paquets de 50** (toute la base en 4 à 7 minutes), puis Tenrai (25 animés par page dans les listes) ; une requête par animé ne sert que de secours, en petite quantité.
**Attention** : les tâches planifiées (cron) tournent avec les fichiers de la branche `main`. Tant que les workflows corrigés ne sont pas fusionnés dans `main`, il faut lancer la synchro à la main depuis la bonne branche : Actions → *Sync Anime Database* → *Run workflow* → choisir la branche.

### Images de la Tierlist (`/api/img`)

L'export PNG de la Tierlist relit les affiches : les serveurs d'images (MyAnimeList, AniList) n'autorisant pas toujours cette lecture depuis un navigateur, elles sont relayées par la fonction Vercel `api/img.js` (code partagé : `server/imageProxy.js`, aussi branché sur le serveur de développement dans `vite.config.js`). Elle n'accepte que des affiches en https venant de MyAnimeList / AniList / Kitsu (3 Mo maximum). **Après avoir mis à jour le site, redéploie sur Vercel** (`npx vercel deploy --prod`) pour que cette fonction existe ; sans elle l'export retombe sur un autre relais, puis sur le titre écrit sur la carte (plus de carrés noirs).

---

## 🎮 Mini-jeux : où est quoi

- **Règles pures** (testées par `npm test`) : `src/utils/gameRules.js` (ELO, points, fin de manche, Timeline v2, coups de l'IA), `gameSettle.js` + `roomTx.js` (qui reçoit quoi, une seule fois par partie), `undercoverOnline.js`, `cluescaleState.js`.
- **Écrans** : `src/components/DuelGames.jsx` (Chaîne, Timeline), `PartyGames.jsx` (Cluescale, Imposteur), `GameLobby.jsx` (modes, salons, invitations — le même salon pour tous les jeux), `gameUi.jsx` (briques d'interface et écran de fin). `GameSystem.jsx` ne fait que ré-exporter les composants.
- **Ce que rapporte une partie** : classée = ELO + points (victoire 20 / défaite 5 / égalité 10) ; entre amis = points seulement (10 / 3 / 5) ; contre l'IA = rien d'enregistré (le bilan reste sur l'appareil) ; abandon = l'autre gagne, celui qui part perd 10 ELO de plus (classé) et ne marque aucun point.
- Les deux joueurs d'une partie doivent avoir la **même version** : le format de l'état de Timeline a changé (`state.v`).

---

## 🃏 Carte de survol, compatibilité, onglet Stats du profil

Tout ce bloc marche **sur le site, dans l'appli de bureau et dans l'APK** (la « suite 3 » de la v.14.05 l'avait d'abord réservé à l'appli de bureau, derrière `isDesktopApp()` ; ce n'est plus le cas). **Aucun SQL à lancer** : tout lit des tables et colonnes qui existent déjà (`anime_cache`, `user_votes.voted_at`, `profiles`). Les « tickets à partager » de la « suite 3 » ont été retirés en entier (à repenser) : il n'en reste ni code, ni texte, ni test.

- **Carte des affiches** (survol à la souris, appui long au doigt) — `components/QuickCardHost.jsx` (une seule instance, chargée à la demande, montée dans `App.jsx`). Une affiche s'y signale avec `{...quickProps(anime.mal_id)}` (attribut `data-quick-anime`, `utils/quickActions.js`) : **toute nouvelle affiche doit le porter** pour avoir la carte.
  - *Souris et stylet* : arrêt d'environ 0,4 s sur l'affiche, passage d'une affiche à l'autre, délai de grâce (`utils/hoverIntent.js`).
    Une carte **écartée** (clic ailleurs, Échap, titre de la carte → fiche) ne se rouvre pas tant que la souris n'a pas bougé d'au moins 6 px (`dismiss` / `moved` de `hoverIntent.js`) : sans cela le navigateur, qui renvoie une « entrée » sur ce qui se trouve sous un pointeur immobile, la faisait réapparaître par-dessus la fiche qu'on venait d'ouvrir. La carte ne s'ouvre en outre que si l'affiche est bien sous le pointeur (`canShow`, `elementFromPoint`) : une fenêtre ouverte entre-temps la cache.
  - *Doigt* (téléphone, tablette, APK) : doigt posé environ 0,5 s sans bouger de plus de 10 px (`utils/longPress.js`, `tests/longPress.test.mjs`). La carte reste ouverte jusqu'à un toucher ailleurs, un défilement ou Échap ; un toucher bref ouvre la fiche comme avant ; le « clic » qui suit un appui long est avalé (sinon la fiche s'ouvrirait par-dessus) ; `index.css` retire sur les affiches la sélection de texte et le menu « enregistrer l'image ».
  - *Notes sur 10 partout* : la carte propose **dix étoiles, une par point** (comme la fiche de l'animé, `components/StarRating.jsx`) — jamais cinq étoiles ni demi-étoiles — et le badge de note des affiches (`StarRatingDisplay`, `components/ui.jsx`) affiche la note MyAnimeList en chiffres (« ★ 8.9 »). Un test (`tests/quickcard.test.mjs`) refuse toute rangée d'étoiles écrite à la main ou toute note ramenée sur 5.
  - Changements du profil (vu, note, statut, liste…) : `utils/quickActions.js` ; note enregistrée dans `user_votes` comme par la fiche animé : `utils/userVoteRequest.js` + `api/userVotes.js`.
  - La carte est un îlot sombre (`data-keep-bright`), lisible dans les deux thèmes, large de `min(372px, 100vw − 24px)` (étoiles plus grandes sur téléphone, `index.css`), et ne recouvre jamais l'en-tête (84 px dans l'appli de bureau : c'est aussi la zone « déplacer la fenêtre ») : `tests/desktopWindow.test.mjs` la range dans `OTHERS` (ce n'est pas une fenêtre plein écran). Tests : `tests/quickcard.test.mjs`.
- **Compatibilité entre deux membres** — bouton « 🤝 Compatibilité » du profil d'un membre (`views/UserProfileModal.jsx`) → `components/CompatibilityPanel.jsx`. Le calcul est **pur** (`utils/compatibility.js`, `tests/compatibility.test.mjs`) : moyenne pondérée de 4 ingrédients (notes 40 %, bibliothèque 20 %, genres 25 %, favoris 15 %), tirée vers 50 quand la plus petite bibliothèque a moins de 25 animés, symétrique (A↔B). Fiches des animés (genres, studios, affiches) : `api/animeMeta.js`, par lots de 100, gardées en mémoire pour la session. Textes : `constants/compatI18n.js`.
- **Onglet Stats du profil** — `views/ProfileStats.jsx`, refait dans la « suite 4 » pour se lire d'un coup d'œil. En haut, « En un coup d'œil » (une phrase et quatre chiffres), puis quatre sections dont **une seule est à l'écran à la fois** (`SectionNav` de `views/statsUi.jsx`) :
  - *Aperçu* : ta liste, formats regardés, santé de la watchlist ;
  - *Mes notes* : comment tu notes, toi face à la communauté, note moyenne par année ;
  - *Mes goûts* : genres, humeurs, créateurs préférés, grand public ou de niche ;
  - *Activité* : calendrier des notes, séries de jours, jours préférés.
  Une section n'est construite, et ses données ne sont lues, qu'à sa première ouverture. Chaque carte porte un titre, une phrase qui dit ce qu'elle montre, puis son contenu ; style calme (cartes sombres `data-hud` lisibles dans les deux thèmes, ni animation ni lueur, texte d'au moins 11,5 px, une seule teinte de barres) : briques dans `views/statsUi.jsx`, couleurs dans `views/statsTheme.js`. Les données sont lues par `views/ProfileView.jsx` (`statsData`) ; les calculs d'affichage sont dans `utils/statsView.js` (purs, `tests/statsView.test.mjs`) ; les textes dans `constants/statsViewI18n.js` (mêmes clés en français et en anglais, testé). L'ancien onglet (`StatsTab`, `ProfileStatsDesktop.jsx`) n'existe plus. Les trois cartes qui lisent des données en plus sont dans `views/ProfileStatsExtras.jsx` :
  - *calendrier d'activité* : les dates viennent de `user_votes.voted_at`, qui garde **la date de la dernière note de chaque animé** (pas l'historique complet). Lecture par pages de 1 000, 3 pages au plus donc les 3 000 notes les plus récentes (`api/voteActivity.js` + `utils/pagedRead.js`) ; jours comptés à l'heure de l'appareil ; une série en cours reste en vie jusqu'à la fin de la journée (`utils/statsExtras.js`) ;
  - *grand public ou de niche* : rang de popularité MyAnimeList (`anime_cache.popularity`) lu avec les autres fiches de l'onglet par `views/ProfileView.jsx` (`popRows`) ; échelle logarithmique du rang 30 (0 sur 100) au rang 15 000 (100 sur 100), appliquée au **rang médian** ;
  - *santé de la watchlist* : fiches des animés « à voir » (`api/animeMeta.js`) ; durée = épisodes × durée d'un épisode ; une série encore en cours de diffusion (épisodes inconnus) n'est pas comptée ; « coup rapide » = 5 h ou moins, « marathon » = 25 h ou plus.
  Textes de ces trois cartes : `constants/statsExtrasI18n.js`. Tests : `tests/statsExtras.test.mjs`.

---

## 🛟 Filet de sécurité, contrôles automatiques, liens partagés (v.14.07)

- **Page de secours** — `components/ErrorBoundary.jsx` (textes FR/EN : `constants/crashI18n.js`). Quatre formes (`variant`) : `page` (`main.jsx` : toute l'appli), `view` (un onglet : changer d'onglet efface la page de secours), `modal` (une fenêtre : « Réessayer / Fermer » dans son propre cadre), `silent` (carte de survol, bulle de messages : disparaissent sans bruit). `Modal` et `GameModal` évaluent leur contenu **à l'intérieur** de la zone protégée (composant `Content`).
  **Règle pour une nouvelle fenêtre plein écran montée dans `App.jsx`** : l'entourer de `<ErrorBoundary variant="modal" overlay onClose={…}>` à l'endroit où elle est utilisée. Une erreur levée dans le rendu du parent n'est pas attrapée par une zone placée DANS l'enfant, d'où la protection « à l'appel » ; `overlay` donne un cadre plein écran qui porte `{...overlayProps()}` (`tests/desktopWindow.test.mjs`).
- **Rapport d'erreurs** — `utils/errorReporter.js`, lancé par `main.jsx` : les erreurs non gérées (`error`, `unhandledrejection`) et les pages de secours envoient une ligne dans `client_errors` (`supabase/client_errors_schema.sql`). Anonyme : adresses e-mail et jetons masqués, page sans paramètres (`/u/bob` devient `/u/*`), 5 rapports au plus par chargement de page, une seule fois par erreur identique (empreinte `fingerprint`), bruit connu ignoré (réseau coupé, extensions du navigateur, `ResizeObserver`…). La version est le début du commit publié (`define` de `vite.config.js`), « dev » en local.
  **Les lire** : Supabase → SQL Editor → `select * from client_errors_summary limit 20;` (une ligne par erreur : combien de fois, dernière page, origine, pile d'appels). Une erreur qui revient souvent après une publication = le bug de la dernière version.
- **Garde-fou ESLint** — `npm run lint:check` compare à `eslint-baseline.json` (par fichier et par règle) et échoue si un fichier a PLUS de problèmes qu'avant. `npm run lint:baseline` réécrit la base : **seulement après avoir corrigé**, jamais pour cacher du nouveau. État à la v.14.07 : 44 avertissements (`react-hooks/*`, `react-refresh/only-export-components`) qui demandent de réorganiser des écrans entiers (ProfileView, MiniGames…) : à faire un fichier à la fois, quand personne d'autre n'y travaille.
- **Tests dans un navigateur** — `tests/e2e/` (Playwright, version exacte dans `package.json`). `npm run e2e` construit le site dans un dossier temporaire, le sert et branche une fausse base (`tests/helpers/mockDb.mjs`) : aucune connexion à Internet ni au vrai Supabase. Première fois sur un ordinateur : `npx playwright install chromium`. Un seul scénario : `E2E_ONLY="liens" npm run e2e` (PowerShell : `$env:E2E_ONLY="liens"; npm run e2e`) ; un site déjà lancé : `E2E_URL=http://localhost:5173 npm run e2e`. En cas d'échec, une capture d'écran est écrite dans `tests/e2e/out/` (ignoré par git).
  **Ajouter un scénario** : `scenario("nom", { seed, allow, guest, path, viewport, touch, now }, async ({ page, ctx, db }) => { … })` dans `tests/e2e/smoke.e2e.mjs` (`now` fige la date de la page, pour un écran qui dépend du jour). Toute erreur de la page fait échouer le scénario, sauf celles que `allow` (une expression régulière) annonce. Pour provoquer un plantage, mettre dans la fausse base une valeur que l'appli ne sait pas lire (voir les deux scénarios « plantage »).
- **Contrôle automatique GitHub** — `.github/workflows/ci.yml`, à chaque envoi et chaque pull request : travail « Tests, ESLint, build » (`npm ci`, `npm test`, palettes à jour, `npm run lint:check`, `npm run build`) puis « Tests dans un navigateur ». Pastille verte ou rouge à côté du commit ; rouge → « Details » pour lire l'erreur (les captures d'écran des échecs sont jointes, « Artifacts »). Aucun secret n'est utilisé. Les étiquettes `v*` (publication du bureau) ont leur propre workflow.
- **Liens partagés : page d'arrivée** — `utils/landing.js` + `components/Modal.jsx`. Quand l'appli s'ouvre depuis un lien (`/anime/…`, `/u/…`, `/forum/…`, `/post/…`), `App.jsx` appelle `startLanding()` ; la **première** fenêtre qui a une adresse (`<Modal url={…}>`) s'ouvre comme une **page** (fond plein, barre « AniMood · Ouvrir AniMood », décidé une seule fois à l'ouverture). Les fenêtres ouvertes ensuite, ou par-dessus, restent des fenêtres. Quand plus aucune fenêtre n'est ouverte : `endLanding()` et le titre de l'onglet repasse à `SITE_TITLE` (`utils/shareLinks.js`, **identique au `<title>` de `index.html`**, vérifié par `tests/landing.test.mjs`) : `api/share.js` envoie la page avec le titre du contenu partagé, il ne doit pas rester sur l'accueil.
  **Nouveau contenu partageable** = une adresse dans `linkPath` / `parseRoute` (`utils/shareLinks.js`) + `<Modal url={linkPath.xxx(id)}>` (la page d'arrivée vient toute seule) + `<ShareButton path={…} title={…} />` + un aperçu dans `api/share.js`.

---

## 📰 Articles AniMood (cartes du Forum et fenêtre de lecture)

- **Où** : le contenu et les dates sont dans `src/constants/editorialArticles.js` (`from` / `until` : l'article n'apparaît que dans cette fenêtre de dates ; `?articles=all` dans l'adresse force l'affichage, pour les revoir après leur fin). L'affichage est dans `src/components/EditorialArticles.jsx` : deux cartes en haut du Forum, puis la fenêtre « Lire l'article ». Les affiches et les liens vers les fiches viennent d'`anime_cache` (`fetchTitleSuggestions`), jamais de Jikan ; le fragment `must` d'un animé évite de lier la mauvaise saison.
- **Fenêtre de lecture (v.15.05)** : large (`max-w-6xl`) et **de hauteur fixe** sur ordinateur (`lg:h-[min(640px,86vh)]`), donc la même d'une section à l'autre. À gauche le titre, l'intro et les **onglets** (un onglet par section de l'article) ; à droite **une seule section à la fois**, avec en bas le mot de la fin, les sources et « En discuter sur le forum ». Chaque colonne défile seule si l'écran est bas. Sous 1024 px tout s'empile (en-tête, onglets qui défilent côte à côte, section, pied) et c'est la fenêtre entière qui défile. Onglets accessibles : `role="tablist"`, flèches, Début et Fin au clavier. Toutes les sections sont dans la page (masquées) pour que leurs affiches soient déjà chargées au changement d'onglet.
- **Taille des fiches** : à partir de `xl` (1280 px), elle dépend du nombre d'animés de la section (`TIERS` / `tierOf`) pour que chaque onglet remplisse la fenêtre : 1 ou 2 grandes fiches, 3 en liste, 4 moyennes (2 × 2), 5 et plus sur 3 colonnes compactes. Au-delà de **9 animés** par section la colonne de droite défile ; en dessous de `xl` toutes les fiches sont compactes.
- **Tests** : deux scénarios « forum : l'article… » dans `tests/e2e/smoke.e2e.mjs` (fenêtre large et basse, une section à la fois, clavier, fermeture ; version téléphone).

---

## ↕️ Listes réordonnables : glisser-déposer (v.15.06)

- **Quelles listes** : les listes perso (`profiles.custom_lists`, par exemple « Anime 2026 ») et la liste **Favoris** (`profiles.highlights`), dans l'onglet Listes du profil (`src/views/ProfileView.jsx`). Le top 5 garde son propre échange par glisser (inchangé). La **Watchlist n'est pas réordonnable** : elle est déduite des statuts (`me.statuses`), il n'en existe aucun ordre enregistré. L'ordre des listes entre elles n'est pas réordonnable non plus.
- **Comment** : `src/components/SortableGrid.jsx`, fait avec les événements « pointeur » (l'API HTML5 de glisser-déposer ne marche pas au doigt). La logique pure (place visée, défilement automatique, déplacement au clavier) est dans `src/utils/reorder.js` (`tests/reorder.test.mjs`).
  - *Souris* : on attrape l'affiche n'importe où et on la déplace de plus de 6 px ; un simple clic ouvre toujours la fiche. Les autres affiches s'écartent, une case en pointillés marque la place visée, on relâche pour déposer. Relâcher au-dessus du fond de la fenêtre ne la ferme pas (le clic de fin de glissement est avalé) ; l'affiche prend alors la case la plus proche.
  - *Doigt* (écrans où `any-pointer: coarse`, un stylet aussi) : on prend l'affiche par la **barre ⠿ sous l'affiche** (`[data-sort-handle]`, `touch-action: none`). Le reste de l'affiche continue de faire défiler la fenêtre et un appui ouvre la fiche.
  - *Clavier* : focus sur une affiche, puis **Maj + flèches** (d'une place) ou **Maj + Début / Fin** ; « place k sur n » est annoncé dans une zone `aria-live`.
  - **Échap** pendant un glissement l'annule sans fermer la fenêtre ; la fenêtre défile toute seule quand l'affiche approche de son bord haut ou bas.
  - Un contrôle placé dans une affiche (la croix de retrait par exemple) porte `data-no-drag` : il ne lance pas de glisser.
- **Enregistrement** : un seul `saveMe(…)` au dépôt, rien n'est écrit pendant le glissement (`reorderList`, `reorderHighlights` dans `ProfileView.jsx`). **Aucun changement de base** : `animeIds` et `highlights` sont déjà des tableaux ordonnés.
- **Rendre une autre liste réordonnable** : `<SortableGrid ids onReorder renderItem nameOf labels />` ; `renderItem(id, index, { sorting })` doit passer `quick={!sorting}` à `AnimePoster` (coupe la carte de survol pendant le glissement). Textes : `profileI18n.js` (`reorder*`, FR et EN, testés).
- **Affiches d'une liste** : ouvrir une liste perso charge maintenant toutes ses affiches (`openedKey` dans `ProfileView.jsx`) ; avant, seules celles déjà en cache s'affichaient et les autres restaient des cases vides.
- **Tests** : `tests/reorder.test.mjs` (logique et câblage) et trois scénarios « listes : … » de `tests/e2e/smoke.e2e.mjs` (souris, Échap, fond de la fenêtre, clavier, Favoris, téléphone par la barre ⠿).

---

## 💡 Bon à savoir

- L'appli lit les moods dans `mood_pts_v4`, mais `scripts/sync_new_moods.mjs` (workflow hebdo) écrit encore dans `mood_pts_v2`. `animood_sync.mjs --job=moods` écrit bien dans `mood_pts_v4`.
- `profiles.custom_lists` (listes créées à la main) est une fonctionnalité de la branche `main`, sans lien avec les sous-listes AniList.
- Fonctionnement du reroll du Moodboard : [`reroll-method.txt`](reroll-method.txt).
- **Appli de bureau (fenêtre sans cadre) — fenêtres et pages plein écran** : l'en-tête est une zone « déplacer la fenêtre » (`-webkit-app-region: drag`) que Chromium garde active sous une fenêtre ouverte (l'empilement ne compte pas). Tout calque posé au-dessus de l'en-tête (`position: fixed`, z-index ≥ 300) porte donc `{...overlayProps()}` sur sa racine, et `{...titleBarProps()}` sur la barre de titre d'une page plein écran (`src/utils/desktopWindow.js`) ; sans cela, un bouton placé dans les 84 px du haut ne reçoit jamais le clic. `tests/desktopWindow.test.mjs` signale tout nouveau calque non marqué. Les clics simulés de Playwright ne voient pas ce défaut (ils ignorent ces zones) : il faut un vrai clic de souris dans Electron.
