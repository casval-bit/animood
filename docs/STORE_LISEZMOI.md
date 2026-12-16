# AniMood sur le Microsoft Store — guide

L'appli de bureau peut être publiée sur le Store sous forme de paquet MSIX/AppX. Le Store **signe** le paquet lui-même :
pas de certificat à acheter. Tout se passe sur Windows.

## 1. Compte développeur (une fois)
1. https://partner.microsoft.com/dashboard → s'inscrire comme **développeur individuel** (compte Microsoft personnel).
   D'après Microsoft (sept. 2025) l'inscription des particuliers est gratuite, avec vérification d'identité (pièce d'identité + selfie).
2. **Applications et jeux → Nouveau produit → Application ou jeu → réserver le nom « AniMood »**
   (si le nom est pris, choisis-en un autre, ex. « AniMood Desktop »).

## 2. Récupérer l'identité du produit
Dans Partner Center : ton app → **Gestion des produits → Identité du produit**. Note ces 3 valeurs :
- `Package/Identity/Name`  → `identityName`
- `Package/Identity/Publisher` (commence par `CN=`) → `publisher`
- `Package/Properties/PublisherDisplayName` → `publisherDisplayName`

Colle-les dans `electron-builder.store.yml` (section `appx`, à la place des « REMPLACE… »). Ce ne sont pas des secrets.

## 3. Construire le paquet
```powershell
cd chemin\vers\animood
npm run electron:build:store
```
Le fichier `.appx` est créé dans `dist-store\`. Depuis la v12, l'appli installée **affiche le site en ligne** (`https://animood-rho.vercel.app`) :
le paquet ne contient que la coquille Electron, et le site doit donc être en ligne et à jour (déployé sur Vercel) pendant la certification et ensuite. (Ne lance jamais `npm install` ici ; si la commande dit « electron-builder introuvable », préviens-moi.)

## 4. Tester avant d'envoyer
- Mode Store sans installer : `$env:ANIMOOD_STORE=1; .\run_desktop.bat` — les plateformes perso disparaissent (voir §6) et la mise à jour automatique est coupée.
- Le « Kit de certification des applications Windows » (Windows App Cert Kit, fourni avec le SDK Windows) lance les mêmes contrôles que le Store.

## 5. Soumettre
Partner Center → ton app → **Démarrer la soumission** :
- **Packages** : envoie le `.appx`.
- **Fiche Store** : description FR + EN, au moins 1 capture d'écran (1366×768 ou plus), logo.
- **Classification d'âge** : questionnaire IARC (voir §6, point 2).
- **Politique de confidentialité** : une adresse web publique (URL) est obligatoire, car l'appli collecte des données de compte.
  Elle n'existe aujourd'hui que dans une fenêtre de l'appli : il faut une page web (ex. `https://ton-site/confidentialite`).
- **Notes pour la certification** : l'appli demande une connexion → donne un compte de démonstration que les testeurs pourront utiliser.
- Les mises à jour se font ensuite en renvoyant un nouveau paquet avec un numéro de version plus grand (`package.json` → `version`).

## 6. Points qui peuvent faire refuser l'appli (soyons francs)
1. **Plateformes de streaming perso** : une appli qui aide à accéder à des sites de streaming non officiels peut être refusée
   (règles 11.2 « droits d'auteur » et 11.8 « activité illégale »). **La version installée depuis le Store masque donc cette fonction**
   (bouton « + Ma plateforme » et section des réglages) ; l'appli téléchargée hors Store la garde.
2. **Contenu adulte** : les règles imposent un contenu de fiche compatible PEGI 12 (règle 11.1). Depuis la v.16.01 les titres pour adultes sont
   **masqués partout par défaut** (Jikan reçoit `sfw=true`, notre base les écarte) et ne peuvent apparaître que dans la recherche, sur leur fiche et dans
   un profil, si l'utilisateur choisit « Flouté » ou « Affiché » dans Paramètres → Préférences → « Contenu pour adultes » (voir `docs/MAINTENANCE.md`).
   Pour la version Store, le plus sûr est de retirer ce réglage (par exemple ne garder que `"hide"` dans `ADULT_MODES`, `src/utils/adultContent.js`, et ne plus afficher la section dans les Paramètres) ; à décider avant la soumission.
3. **Contenu des utilisateurs** (forum, messages, profils) : le Store attend signalement + modération + blocage (le blocage existe ; vérifier le signalement).
4. **Images et textes** d'animés (affiches venant de MyAnimeList/AniList) : le Store demande que tout contenu soit sous licence ou autorisé (règle 11.2).
   Le risque est réel mais rarement vérifié en pratique.
5. **Appli qui affiche un site** : depuis la v12 l'appli est une fenêtre sur le site en ligne. Les règles 10.1.2 et 10.1.4 exigent une vraie valeur
   ajoutée par rapport au site (le Store refuse parfois les simples « emballages » de sites) ; la règle 10.1.1 impose que l'éditeur soit propriétaire du site
   (c'est ton cas). Mets en avant dans la fiche ce que l'appli apporte : bouton des plateformes, lecteur de trailer intégré, notifications, mode hors-ligne.

## 7. Ce qui est déjà préparé dans le projet
- `electron-builder.store.yml` + logos de tuile `build/appx/` (générés depuis `logo-mark.png`).
- Pont `window.animood` : n'accepte plus que les appels venant d'AniMood (site officiel, serveur de développement, page hors-ligne locale).
- Mode Store : détecté automatiquement (`process.windowsStore`), mises à jour automatiques coupées (le Store s'en charge).
- Icône de la barre système corrigée dans la version installée.
