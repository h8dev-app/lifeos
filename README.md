# LifeOS

Application de bureau local-first (Tauri v2 + Svelte 5) qui suit habitudes, tâches, notes et activité.
Elle tourne en fond et s'affiche en plein écran par-dessus tout avec un raccourci ; `Échap` la ferme.

État : **v1 complète** (jalons 1 à 7) : overlay, raccourci, `--toggle`, SQLite, catégories, commandes slash, tâches, notes Markdown, IA pour le texte libre, activité ActivityWatch + GitHub, panneau Claude Code, tableau de bord avec séries.

## Agenda

Vue **semaine** (heures, glisser un rendez-vous pour le déplacer, clic sur un créneau vide pour en créer un) et vue **mois** (clic sur un jour = sa semaine).
- **Rendez-vous** (📅) et **pense-bêtes** (📌), avec lieu, détails et **rappel** par notification système (aucun, à l'heure, 5 min, 15 min, 1 h, la veille ; pense-bête sans heure → 9 h).
- Chaque jour montre aussi : les **tâches** à échéance (cochables), les **notes** modifiées ce jour-là, tes **saisies** d'habitudes.
- Un rendez-vous peut avoir une **note de compte rendu** (catégorie « Agenda » dans Notes).
- L'accueil affiche l'agenda du jour et celui de demain.
- Les rappels ne marchent que si LifeOS tourne (en fond, c'est le cas après le démarrage de la session). Un rappel manqué de plus d'une heure n'est pas affiché.

## Bilan hebdomadaire

Chaque lundi (au premier affichage de LifeOS), le bilan de la semaine passée est créé dans Notes : `bilan-2026-s48.md`.
- Les chiffres (entrées par catégorie, totaux de distance/durée/montant, tâches, temps d'ordinateur, séries) sont calculés par LifeOS.
- L'IA choisie dans les Réglages écrit seulement le texte : en bref, points forts, à améliorer, 3 objectifs en cases à cocher.
- À la main : `/bilan` (semaine en cours) ou `/bilan -1` (semaine dernière). Relancer remplace la note de la même semaine.
- Désactivable dans Réglages. Avec Ollama (`qwen2.5:3b`) la rédaction prend 1 à 2 min sur processeur et reste approximative ; un modèle Anthropic écrit mieux.

## Tableau de bord

Heure et date, séries en cours (« 🔥 3 jours de sport », en pointillés si la série attend l'entrée du jour), tâches du jour, dernières entrées, temps actif par appli (top 5), barre de saisie en bas.

## Saisie rapide

Tape `/` dans la barre : la liste des commandes s'affiche (↑ ↓, `Tab` ou `Entrée` pour compléter). Une fois la commande choisie, sa syntaxe et ses paramètres s'affichent, avec des suggestions pour `#catégorie`, `@date` et `!priorité`. `/help` (ou le bouton `?`) ouvre l'aide complète, `/help tache` le détail d'une commande. Barre vide + ↑ ↓ : saisies précédentes.

| Commande | Enregistre |
|---|---|
| `/sport course 5km 28min` | activité, distance, durée (`1h20`, `500m` acceptés) |
| `/commande ubereats 18€` | service, montant (`18,50€`, `18.5 €`) |
| `/cuisine pâtes carbo` | plat |
| `/devoirs maths 45min exercices p.12` | matière, durée, note |
| `/cat lecture icone:book-open livre:texte pages:nombre` | crée la catégorie `/lecture` (icône [Lucide](https://lucide.dev)) |
| `/tache rendre le dossier #Cours !haute @vendredi` | tâche (catégorie, priorité `!haute`/`!moyenne`/`!basse` et échéance optionnelles) |
| `/projet LifeOS @31/12` | crée le projet (ou l'ouvre s'il existe) ; `/projet` seul ouvre l'onglet Projets |
| `/tache corriger le login +lifeos` | tâche rattachée au projet `lifeos` (aussi `/rdv … +lifeos`, `/memo … +lifeos`) |
| `/note Réunion BTS #Cours` | crée la note dans la catégorie Cours et l'ouvre (`/note` seul ouvre la vue Notes) |
| `/rdv Dentiste @demain 14h30 *Cabinet_Dupont` | rendez-vous (heure ou plage `9h-10h30`, lieu `*…` optionnel) |
| `/memo payer le loyer @vendredi` | pense-bête sur la journée (ou à une heure : `/memo appeler maman 18h`) |
| `/help` · `/help rdv` | aide des commandes et raccourcis |
| `/bilan` · `/bilan -1` | bilan de la semaine en cours / dernière, enregistré dans Notes |
| `/claude ~/projets/lifeos` | ouvre le panneau Claude Code dans ce dossier (`~/projets` par défaut) |

Types de champs pour `/cat` : `texte`, `distance`, `durée`, `euros`, `nombre`.
Survole une entrée récente pour la supprimer (×).

Échéances : `@auj`, `@demain`, `@après-demain`, `@lundi`…`@dimanche` (le prochain, aujourd'hui inclus), `@28/11`, `@28/11/2026`, `@2026-11-28`.

Vues : `Ctrl+1` Accueil, `Ctrl+2` Tâches, `Ctrl+3` Agenda, `Ctrl+4` Notes, `Ctrl+5` Activité, `Ctrl+6` Claude, `Ctrl+7` Réglages.

- **Activité** : temps actif par application (clic = détail par titre de fenêtre) et fil de la journée qui mélange saisies, pushs GitHub et activité. `←` / `→` pour changer de jour.

### Panneau Claude Code

`/claude [dossier]` ou l'onglet Claude lance le CLI officiel `claude` (déjà installé par toi) en mode interactif dans un terminal intégré, comme le terminal de VS Code. C'est toi qui tapes.

- Dans le terminal, `Échap` va à Claude (pour l'interrompre). `Maj+Échap` ferme l'overlay ; la session continue en fond.
- Changer de vue ou masquer l'overlay ne coupe pas la session. « Fermer la session » ou quitter LifeOS l'arrête.
- LifeOS ne lance que `claude` sans argument (jamais `-p` ni mode headless) et ne lit aucun identifiant Claude.
- Si `claude` est introuvable : message avec le lien d'installation officiel.

### Texte libre (IA)

Tout ce qui ne commence pas par `/` part vers l'IA choisie dans les Réglages, par ex. « j'ai couru 5 km ce matin en 28 min ».
L'IA propose une entrée (catégorie, valeurs, heure) : `Entrée` pour l'enregistrer, `Échap` pour l'annuler. Rien n'est enregistré sans confirmation.
Si l'IA est indisponible, seules les commandes `/…` marchent.

- **Tâches** : kanban À faire / En cours / Fait.
  - Glisser une carte d'une colonne à l'autre ; chaque colonne est triée par priorité (🔴 haute, 🟠 moyenne, ⚪ basse) puis échéance. Clic sur la pastille = changer la priorité.
  - Catégories libres avec couleur (filtre en haut, « ＋ Catégorie », × pour supprimer).
  - Clic sur une carte = la modifier (titre, priorité, statut, échéance, catégorie, suppression).
  - « Fait » montre les 7 derniers jours.
- **Sélection multiple** (tâches et notes) : case à cocher au survol, ou `Ctrl`/`Maj`+clic. Barre d'actions : changer de statut, priorité, catégorie, déplacer, supprimer. `Échap` annule la sélection.
- **Notes** : fichiers `.md` dans le dossier `notes/` (modifiables avec n'importe quel éditeur), rangés par **catégorie** = sous-dossier (`notes/Cours/…`). Les bilans vont dans `Bilans`.
  - « ＋ Nouvelle note » demande un nom et une catégorie (existante ou nouvelle).
  - Cartes avec aperçu du texte, filtre par catégorie, recherche plein texte.
  - Dans une note : changer de catégorie, Écrire/Aperçu (`Ctrl+E`), corbeille, fermer (✕ ou `Échap`). Sauvegarde automatique.
  - Une note supprimée part dans `notes/.trash/`.

## Prérequis

- Node.js 22+ et npm
- Rust stable (`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`)
- **Fedora** :
  ```sh
  sudo dnf install webkit2gtk4.1-devel gtk3-devel libappindicator-gtk3-devel \
    librsvg2-devel openssl-devel libsoup3-devel javascriptcoregtk4.1-devel libxdo-devel
  ```
- **Windows 11** : Microsoft C++ Build Tools (« Développement Desktop en C++ ») et WebView2 (déjà présent sur Windows 11).

## Lancer en développement

```sh
npm install
npm run tauri dev
```

L'appli démarre **cachée** : icône dans la zone de notification. Un clic gauche dessus affiche ou masque l'overlay.

## Tests

```sh
npm test                  # Vitest (logique TypeScript)
npm run check             # vérification des types
cd src-tauri && cargo test
```

## Build

```sh
npm run tauri build                     # tous les formats de la plateforme
npx tauri build --bundles rpm           # Fedora seulement
```

Installation sur Fedora :

```sh
sudo dnf install ./src-tauri/target/release/bundle/rpm/LifeOS-0.4.1-1.x86_64.rpm
```

Puis lance « LifeOS » une fois depuis le menu des applications : le démarrage automatique s'active (désactivable dans Réglages).
Pense à faire pointer le raccourci GNOME vers `lifeos --toggle`.

> La version de dev (`npm run tauri dev`) et la version installée partagent la même base et la même instance unique : quitte l'une avant de lancer l'autre.

- Windows : `src-tauri/target/release/bundle/nsis/*.exe` et `msi/*.msi`
- Fedora : `src-tauri/target/release/bundle/rpm/*.rpm`

La CI GitHub (`.github/workflows/build.yml`) construit les deux à chaque push.

## Afficher l'overlay

| Moyen | Windows | Fedora (Wayland) |
|---|---|---|
| `Ctrl+Alt+Espace` (raccourci de l'appli) | oui | non, GNOME bloque les raccourcis globaux des applis |
| Raccourci GNOME qui lance `lifeos --toggle` | — | oui |
| Clic sur l'icône du tray | oui | oui (voir note) |

`lifeos --toggle` envoie le signal à l'instance déjà lancée (plugin `single-instance`). Si aucune instance ne tourne, il la démarre et affiche l'overlay.

### Raccourci GNOME

Paramètres → Clavier → Raccourcis clavier → Afficher et personnaliser → Raccourcis personnalisés → `+` :

- Nom : `LifeOS`
- Commande : `lifeos --toggle` (appli installée via le `.rpm`)
  ou, en dev : `/chemin/vers/lifeos/src-tauri/target/debug/lifeos --toggle`
- Raccourci : `Ctrl+Alt+Espace`

Même chose en ligne de commande (remplace la commande si besoin) :

```sh
P=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/lifeos/
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings "['$P']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:$P name 'LifeOS'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:$P command 'lifeos --toggle'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:$P binding '<Control><Alt>space'
```

Attention : la première commande **remplace** la liste des raccourcis personnalisés existants. Si tu en as déjà, ajoute `'$P'` à la liste actuelle (`gsettings get org.gnome.settings-daemon.plugins.media-keys custom-keybindings`).

### Note tray sous GNOME

GNOME n'affiche pas d'icônes de tray par défaut. Installe l'extension « AppIndicator and KStatusNotifierItem Support » (`sudo dnf install gnome-shell-extension-appindicator`, puis active-la dans Extensions).

## Configurer l'IA

### Ollama (par défaut, gratuit, local)

```sh
curl -fsSL https://ollama.com/install.sh | sh   # Fedora/Linux ; Windows : installeur sur ollama.com
ollama pull qwen2.5:3b                          # ~2 Go
```

Ollama doit tourner sur `http://localhost:11434` (service lancé par l'installeur). Autre modèle : Réglages → Modèles.

### Anthropic / OpenAI (ta propre clé)

Réglages → Clés API → colle la clé → Enregistrer, puis choisis le fournisseur.
La clé va dans le trousseau système (Secret Service sous Fedora, Gestionnaire d'identifiants sous Windows). Le code JavaScript ne peut jamais la relire : seul Rust l'ajoute aux requêtes, et uniquement vers `api.anthropic.com` / `api.openai.com`.

Modèle Anthropic par défaut : `claude-opus-5-5`. `claude-haiku-5-5` coûte environ 40× moins cher et suffit pour cette tâche.

Test du prompt contre Ollama (optionnel) : `LIVE_OLLAMA=1 npx vitest run ollama.live`.

## Configurer l'activité

### ActivityWatch

LifeOS lit le serveur ActivityWatch local (`http://localhost:5600`) : fenêtre active et inactivité. Rien n'est copié dans la base, tout est lu en direct. Sans ActivityWatch, la vue Activité affiche un message et montre quand même les saisies.

Téléchargement : https://activitywatch.net/downloads/

**GNOME Wayland** : le suivi des fenêtres d'origine ne voit pas les applis Wayland. Il faut `awatcher` (https://github.com/2e3s/awatcher) avec l'extension GNOME qu'il demande, à la place de `aw-watcher-window` / `aw-watcher-afk`. LifeOS lit les deux de la même façon.

### GitHub

Réglages → GitHub → ton pseudo. Les pushs publics sont ajoutés à la catégorie **Code** toutes les 10 minutes (et au lancement), sans doublon.
Depuis 2025, GitHub ne donne plus le nombre de commits dans ses événements : LifeOS le récupère via l'API de comparaison pour les nouveaux pushs (10 max par synchro).
Optionnel : un token GitHub (Réglages → Clés API), stocké dans le trousseau, augmente la limite de 60 à 5 000 requêtes/heure.

## Démarrage automatique

Activé automatiquement au premier lancement d'un **build de release** (pas en dev) :

- Windows : clé `HKCU\…\Run`
- Fedora : `~/.config/autostart/LifeOS.desktop`

## Données utilisateur

- Windows : `%APPDATA%\com.henri.lifeos\`
- Fedora : `~/.local/share/com.henri.lifeos/`

Contenu : `lifeos.db` (SQLite), `notes/` (fichiers Markdown), `settings.json` (réglages non sensibles). Les clés API sont dans le trousseau système, pas dans ce dossier.

## Apparence

Réglages → Apparence : style **Sobre** ou **Liquid glass**, thème (Auto, Graphite, Nuit, Forêt, Clair, Sable), couleur d'accent, fond **Transparent** (les fenêtres restent visibles derrière LifeOS) ou **Fond d'écran**, voile, opacité et flou des panneaux.

Icônes : [Lucide](https://lucide.dev) (licence ISC).

## Widgets d'écran

Un bloc de l'accueil (agenda, tâches, horloge…) peut rester affiché en petite fenêtre, toujours au premier plan, pendant que LifeOS est masqué : bouton « épingler » en haut à droite du bloc, ou Réglages → Widgets d'écran. On le déplace par son titre, on le redimensionne par le coin ; sa place est gardée. Les widgets se cachent quand l'overlay s'ouvre.

Sous GNOME Wayland, chaque widget tourne dans son propre processus via XWayland : Wayland ne permet pas à une appli de garder une fenêtre au premier plan ni de choisir sa position.

## Projets

Onglet Projets (Ctrl+3) : une carte par projet (avancement, jalon suivant, tâches en retard, temps passé sur 7 jours). La fiche d'un projet regroupe ses jalons, ses tâches, ses rendez-vous, ses notes (un dossier de Notes par projet), le temps passé (fenêtres ActivityWatch dont le titre contient un mot-clé du projet), les derniers commits de son dépôt GitHub, et un bouton qui ouvre Claude dans son dossier.

## Accueil personnalisable

Bouton « Ajouter un bloc » sur l'accueil : horloge, agenda (jour, 3 jours, semaine), tâches filtrées (du jour, toutes, en retard ; par projet ou catégorie), projet, projets en cours, notes récentes (par dossier), note épinglée, post-it, séries et journal des habitudes, temps d'écran. Plusieurs blocs du même type sont possibles. Le bouton réglages d'un bloc permet de le renommer et de choisir son contenu ; « Disposer » pour le déplacer et le redimensionner. Chaque bloc peut aussi être épinglé sur l'écran.

## Types de projet et backlog

À la création d'un projet, un modèle (Développement, Sport, Études, Perso, Vide) donne ses modules ; on peut ensuite en ajouter, en retirer, les renommer et les réordonner (« Modifier »). Modules : backlog, tâches, jalons, objectifs chiffrés (calculés avec les habitudes, ex. 100 km avec /sport), habitudes suivies, agenda, notes, temps passé, GitHub, liens, dossier & Claude.

La fiche d'un projet montre une carte par module (l'essentiel et un lien « Ouvrir ») ; chaque module a sa page.

Backlog (projets de développement) : user stories avec récit « En tant que …, je veux …, afin de … », critères d'acceptation, priorité MoSCoW, temps de travail estimé (1 h, ½ journée, 1 journée… une journée = 7 h), date de début facultative, statut et dépendances. Onglet **Planning** : les stories sur une frise, dans l'ordre conseillé (chacune après celles dont elle dépend, puis par priorité), longueur = temps estimé au rythme choisi (heures par jour sur le projet, week-ends ou non), et une jauge de charge par jour qui montre quand des stories s'empilent. Onglet **Tableau** : création et édition rapide. Une story peut devenir une tâche du projet.

## Classeur de cours et examens

Projets de type **Cours** : un classeur à anneaux par projet. Un intercalaire coloré par matière, les notes de cours comme pages (deux par deux, les pages tournent en 3D, flèches ← → ou clic sur un intercalaire). La vue **Ranger** classe les notes par matière (glisser-déposer, plusieurs à la fois). Le module **Examens** : date, heure, matière, notes de cours liées, compte à rebours, note obtenue ; « Réviser » ouvre le classeur sur les pages liées. Un projet de cours plus ancien passe au classeur en un clic (bandeau sur sa fiche), sans changer ses notes.
