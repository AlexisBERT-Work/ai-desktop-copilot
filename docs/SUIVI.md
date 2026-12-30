# SUIVI — où en est CatDesk

> **Ce document répond à une seule question : où en est le projet ?**
> Ce qui reste à faire et les choix non tranchés sont dans
> [AMELIORATIONS.md](AMELIORATIONS.md) · les capacités dans
> [CAPACITES.md](CAPACITES.md) · les bornes dans [LIMITES.md](LIMITES.md) ·
> l'historique versionné dans [CHANGELOG.md](../CHANGELOG.md).
>
> Journal **antéchronologique**. Le détail est gardé sur les deux derniers mois ;
> avant, une ligne par étape (`git log` a le reste).
> Dernière mise à jour : 2026-12-29.

---

## État actuel — 2026-12-02

**Branche de travail : `dev`.** Le 2026-11-21, les douze PR empilées depuis
le 29/10 y sont entrées, chacune mise à jour avec `dev` et vérifiée (types,
lint, tests, `eval --selection`, CI) : #26 (audit, latence), #30 (sélection
d'outils, banc), puis les pistes de la veille et leurs suites : #34, #35, #31,
#32, #36, #38, #39, #33, #37, #40. Seule exception : #37 est entrée avec
`format:check` rouge (deux lignes trop longues dans `scripts/dictation-wer.mjs`,
la branche n'avait jamais eu de CI), corrigé dans #40. Le détail est dans les
entrées datées ci-dessous ; ce qui reste de chaque piste, dans
[AMELIORATIONS.md](AMELIORATIONS.md) § 4. Pour reprendre sur un autre poste :
`git switch dev`, puis la liste de ce que git ne transporte pas dans
[CONTRIBUTING.md](../CONTRIBUTING.md#a-second-machine).

**Le 2026-12-02, les dix PR suivantes y sont entrées** de la même façon, une
à une, conflits réglés en gardant les deux côtés, chacune vérifiée (types,
tests, `eval --selection`) puis l'ensemble (lint, format, Rust) : #46 (sorties
d'outils à la taille de la fenêtre), #54 (mode oral), #51 (recherche web), #52
(PPTX, XLSX, ODF), #53 (`inspect_file_leaks`), #44 (client MCP), #49 (fenêtres
Windows), #50 (transformer la sélection), #42 (navigateur : accord par site,
« à toi de jouer ») et #47 (veille, brief et Le Fil). Le catalogue compte
**75 outils**. `parse_document` garde `start_page` (#46) avec les nouveaux
formats (#52). Le 2026-12-03, #45 (Plan F de la veille : écartés pour de
bon, état des pistes, deux signaux anti-spam) est entrée dans
`feat/veille-github`, puis dans `dev`, qui contient désormais toute la veille :
la veille de nuit tourne depuis `dev` (`VEILLE_CODE_REF`). Premier run le
2026-12-04 : collecte, résumé, mail et archive passent ; seul Le Fil échoue
(Supabase, plus bas). Le récap IA échouait dès le checkout depuis le
2026-11-22, sans mail : `RECAP_CODE_REF` visait `feat/recap-ia-email`,
supprimée. Repassé sur `dev` (qui a son code) le 2026-12-04.
Restent : la mise en commun des aides zip de #52 et #53 ; le banc
complet avec `qwen3:14b` sur les points des Plans D et E.

**Le 2026-12-28, les quinze PR en attente ont été réunies**, une à une, chacune
vérifiée (types, lint, format, tests agent, desktop et Python,
`eval --selection`) : #59, #61, #67, #55, #56, #57, #62, #63, #64, #65, #68,
#69, puis les Plans G, H et I (#58, #60, #66). Conflits de documentation réglés
en gardant les deux côtés ; un seul dans le code (`evalTasks.ts`, deux tâches
voisines). Le catalogue passe à **79 outils** (`read_video`, `forget_memory`,
`show_on_screen`, `analyze_storage`). Résultat : 1 834 tests agent (+1 sauté),
114 desktop, 70 Python (+2 sautés) ; sélection 63/63 sur `dev`, 49/54 sur
`holdout`. Restent : l'essai de `show_on_screen` dans la vraie application (#68
le demandait avant fusion) et le banc avec `qwen3:14b`. **Security Audit**, de
nouveau rouge ce jour-là (avis plus récents que #59 : vite, mysql2, parse5,
domutils), est corrigé le 2026-12-29 dans #70.

**Supabase `catdesk-news` injoignable depuis le 2026-11-18** : son adresse
ne se résout plus, et l'étape « Publier dans le fil » des workflows de veille
et de récap échoue chaque nuit (mail et archive partent quand même). Les
dailys de CatDesk visent la même base. À retrouver dans le tableau de bord
Supabase : [AMELIORATIONS.md](AMELIORATIONS.md) § 0, point 10.

**`master` = 0.2.0, pas encore publiée** (refonte d'août, voix, deux lignes de
distribution, cycle de version). **On travaille sur `dev`**, qui ne bouge
`master` qu'à une sortie. Aucun exe 0.2.x n'existe : la 0.1.x installée reste
figée à 0.1.3 sur `catdesk-releases`, et rien n'est publié tant que
`publish-update.ps1` n'est pas lancé à la main.

**Ce qui vient** : la feuille de route 0.2.0 → 0.6.0 dans
[AMELIORATIONS.md](AMELIORATIONS.md) § 0 bis, une issue par ligne dans les
[Milestones GitHub](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestones).
La prochaine est la **0.2.0 elle-même** : rien à coder, tout bloque sur toi
(§ 0).

**Portes** (`dev`, 2026-11-21) : type-check 3/3, lint 0, 1 299 tests agent
(+3 sautés), 72 desktop, `eval --selection` sans raté sur le jeu `dev` (holdout
85 %) ; Rust, Python, `clippy` et `fmt` verts en CI. Sur `master` : **CI verte** depuis la PR #24 (elle était rouge sur `master`
depuis juillet), sauf **Security Audit** (#25) : vert sur `dev` depuis la PR #28
(zod 4, vitest 4, overrides ciblés), fusionnée dans `refactor/audit-complet` le
2026-10-30 avec #27 et #29 (publication des dailys durcie). Sur la PR #26, le
job Rust échouait sur un cache sherpa-onnx incomplet : corrigé le 2026-10-12.

## 2026-12-29 — Les erreurs de l'agent s'affichent dans la bulle

Reprise sur `dev` d'une correction du 2026-11-05 restée sur le poste. Une étape
`error` sans texte déjà écrit ne laissait qu'une bulle vide et un statut
générique : `chat:error` n'avait pas de `messageId`, et l'UI ignorait son texte.

- **Le texte va dans la bulle du run** (`setError` de `chatStore`), sous la forme
  `**Erreur :** …`, à la suite d'une réponse partielle qui reste en place. Agent
  mort pendant un run (`AGENT_EXITED`, sans ids) : dans la bulle en cours.
- **Pas de doublon** : depuis novembre, l'agent écrit lui-même « (Réponse
  interrompue : …) » et la réponse vide ; une erreur déjà à la fin de la bulle
  n'est pas répétée.
- **Après un Stop ou la fin du run**, une erreur tardive ne change plus rien.
- **Textes revus, puisqu'ils se lisent désormais** : `INTERNAL`,
  `MAX_ITERATIONS`, et deux erreurs d'Ollama encore en anglais.

Non essayé dans la vraie application. Les erreurs ne sont pas lues à voix haute.

## 2026-12-17 — Montrer où cliquer (Plan I, point 3)

Outil **`show_on_screen`** (🟢, le 78ᵉ) : un anneau et une phrase autour d'un
élément, 8 s, sans jamais cliquer. Recherche dans `core/desktop.rs`
(`find_element`), fenêtre dans `core/screen_ring.rs`, vue dans
`features/screen-ring/`.

- **Essai avec `qwen3:8b`** (portable, vrai orchestrateur, fenêtres simulées sur
  le modèle de Paramètres, Explorateur, Word, Edge et Outlook) : 6 demandes sur
  20 au premier jet. Deux causes : « Microsoft Word » ne trouvait pas
  « Rapport.docx - Word », et le modèle devine le nom du bouton avant d'avoir vu
  la fenêtre. Les deux sont corrigées (nom courant de l'appli ; noms visibles
  rendus avec le refus) : **13 sur 20** sur ce jeu, **15 sur 20** sur 20 demandes
  neuves. L'objectif du plan était 16 sur 20. Éléments absents : 10 refus sur 10. **Jamais un mauvais élément entouré** : les échecs n'affichent rien, et le
  modèle nomme souvent le bon bouton en mots.
- **Vraies fenêtres** (Bloc-notes, Explorateur, Chrome, 125 %) : élément trouvé
  en 60 à 290 ms. Anneau vérifié sur le bureau : bonne place, au-dessus, focus
  inchangé, traversé par la souris, exclu des captures, retiré après 8 s.
- **Pas vérifié** : Paramètres et Calculatrice (session verrouillée pendant
  l'essai, Windows met ces applis en veille), Word et Outlook réels, un second
  écran et les échelles 100 % et 150 % (calcul testé seulement), `qwen3:14b`, et
  la chaîne entière dans l'application.

## 2026-12-17 — Ce qui remplit le disque (Plan I, point 4)

Outil **`analyze_storage`** (🟢), mesure dans `ocr-vision/files/storage_scan.py`.
Détail : [CAPACITES.md](CAPACITES.md) § 7, exception à la liste blanche dans
[SECURITE.md](SECURITE.md).

- **Élargi par rapport au plan** : sans les dossiers d'applications, 317 Go sur
  765 restaient invisibles sur le portable, dont 219 Go de jeux Steam.
  `Program Files`, `ProgramData`, les jeux et la mémoire virtuelle sont ajoutés à
  la liste figée. Corbeille en jaune, pas en vert : ce sont des fichiers de
  l'utilisateur.
- **Mesuré sur le portable** : 15,1 s, ~650 Go attribués sur 765 (24 s pour tout
  finir). Parcours de disque déjà en mémoire ; pas mesuré juste après un
  démarrage. Sortie : ~2 000 caractères.
- **pnpm** : les liens physiques vers son cache sont comptés une fois. Lire le
  nombre de liens coûte 0,3 ms par fichier : un échantillon par `.pnpm` tranche.
- **Essai avec `qwen3:8b`** (vrai orchestrateur, vraie mesure, 5 manches) : outil
  appelé pour **41 demandes neuves sur 50**, 8 sur 10 à la dernière (objectif : 9) ; 0 sur 15 témoins ; aucune suppression tentée. Les ratés sont surtout des
  mots-clés absents, ajoutés au fur et à mesure.
- **Forme du résultat revue deux fois** : avec une couleur par ligne, le modèle
  conseillait d'effacer les jeux et disait des caches « rien à faire » ; puis que
  le dossier de Docker se vide « sans perdre de données ». Postes rangés par
  risque et phrase `attention` : plus vu ensuite, sauf pour la corbeille, dite
  une fois sans perte.
- **Reste** : sans appeler l'outil, le modèle a répondu « oui » à « je peux
  supprimer les modèles Ollama ? » ; et il a écrit une fois « le ménage est
  terminé » alors que rien n'avait été supprimé. Pas essayé : `qwen3:14b`, la
  chaîne entière dans l'application.

## 2026-11-22 — Ce qu'un fichier révèle (Plan E, point 5)

Veille du 16/11, sur `feat/inspect-file-leaks`, coupée de `dev`. Nouvel outil
🟢 `inspect_file_leaks` (72 outils sur cette branche) : avant d'envoyer une
photo, un PDF ou un document Office, il liste ce qui voyage avec sans se voir,
voir [CAPACITES.md](CAPACITES.md) § 1. Python dans `files/leak_inspector.py`,
à côté de `parse_document` ; aucune dépendance ajoutée. unredact.tools, cité
par la veille, n'a pas de licence : seule sa liste de fuites a servi.

- **Mesure de la veille** : 10 fichiers piégés sur 10 repérés, dont 6 produits
  par Word, Excel et PowerPoint (suivi des modifications et commentaire,
  surligneur noir et forme noire posés sur du texte dans un PDF exporté,
  photo GPS insérée dans un DOCX, feuille masquée, diapo masquée et notes,
  ODT) ; aucune alerte moyenne ou élevée sur 2 fichiers propres ; 12 fichiers
  lus en 0,7 s.
- **Le rectangle noir** est cherché dans les tracés du PDF : texte sous un
  rectangle sombre peint après lui, ou texte sombre sur fond sombre ; un en-tête
  de tableau en blanc sur noir ne compte pas. L'essai sur le PDF de Word a
  aussi montré une fausse révision incrémentale : Word ajoute une section vide
  derrière chaque export (référence hybride). Seule une mise à jour qui ajoute
  des objets compte désormais.
- Tests : 14 tests Python (fichiers construits à la volée, dont un en
  processus neuf : il a trouvé un import de Pillow cassé), 4 côté agent.
  Banc de sélection : 2 tâches `dev` et 1 `holdout` ; `dev` 46/46 sans raté,
  `holdout` 37/43 (86 %, contre 36/42 sur `dev`).
- **Pas faits** : la copie nettoyée (outil 🟡) et le scan noirci dans l'image,
  voir [AMELIORATIONS.md](AMELIORATIONS.md) § 4 ; ni le banc complet avec
  `qwen3:14b`.

## 2026-11-22 — Mode oral (Plan D, point 3) et mesures voix (point 4)

Branche `feat/mode-oral`, coupée de `dev`, PR vers `dev` (#20, veille du
11/11). Une question posée au micro, quand la réponse sera lue, part avec
`voiceMode` : l'agent ajoute en fin de contexte du tour, dans le dernier
message, la consigne `VOICE_MODE_RULES` (27 tokens). Doc :
[CAPACITES.md](CAPACITES.md) § 1 bis, [AMELIORATIONS.md](AMELIORATIONS.md) § 4.

- **Choix par défaut** (notés dans la PR) : seulement si la question vient du
  micro **et** que la lecture à voix haute est active ; une question tapée
  garde une réponse écrite. Le cache sémantique est contourné à l'oral (il ne
  garde que des réponses écrites).
- **Mesuré** (`scripts/oral-bench.mjs`, nouveau, 12 questions, réglages de
  prod) : 11/12 réponses orales en 3 phrases au plus (5/12 à l'écrit),
  Markdown 2/12 (4/12), aucun emoji ni URL, l'outil appelé chaque fois qu'il
  en faut un, réponse complète médiane 7,8 s contre 14,1 s.
- **Le premier token bouge à l'oral, pas à l'écrit** : +0,2 à 0,4 s par tour
  oral (`latency-bench.mjs --voice`), le prix des 27 tokens relus à chaque
  tour. Une consigne de 50 tokens coûtait +0,25 à 0,7 s pour la même forme.
  L'écrit garde le même prompt système et les mêmes outils (test).
- **Reste** : après un gros résultat d'outil (`fetch_tech_news`), la réponse
  orale est encore une liste numérotée.
- **Point 4, rien d'adopté** (conclusions chiffrées dans
  [AMELIORATIONS.md](AMELIORATIONS.md) § 4) : Pocket TTS français 6 couches
  tient le RTF (0,40) mais rend son premier son vers 1 s, Piper reste ;
  `sonora` (AEC3 en Rust pur, BSD-3) est la bonne brique pour le barge-in
  (< 1 % CPU, 29 à 44 dB d'écho retirés, zéro faux départ et 9 sur 10 dans la
  pièce favorable), pas les haut-parleurs forts ou saturés : essai réel à
  faire avant de l'intégrer.

| Portes (branche)             | Résultat                               |
| ---------------------------- | -------------------------------------- |
| Agent : tests, types, lint   | 1 356 (+3 sautés), 0, 0                |
| Desktop : tests, types, lint | 82, 0, 0                               |
| Rust : tests, clippy, fmt    | 64 (+11 ignorés), 0, propre            |
| `eval --selection`           | `dev` 44/44, holdout 86 %, noyau 46/46 |

## 2026-11-21 — Sorties d'outils à la taille de la fenêtre

Plan B de l'analyse de la veille, sur `feat/budget-sorties-outils`, coupée de
`feat/garde-fous-reponse` (il lui faut l'estimation de `llm/contextBudget.ts`).
Le Plan A **prévenait** d'un prompt trop long ; celui-ci l'**évite** : chaque
sortie d'outil est réduite à la place qui reste avant d'entrer dans le prompt
(`llm/fitToBudget.ts`, détail dans [CAPACITES.md](CAPACITES.md) § 9), et
`parse_document` prend un `start_page` pour lire la suite d'un PDF.

`read_webpage` envoyait jusqu'à 20 000 caractères (~7 400 tokens, presque toute
la fenêtre), `parse_document` jusqu'à 50 pages sans plafond.

| Long PDF, 30 pages (~12 000 tokens), `qwen3:14b`, température 0 | Sans réduction        | Avec réduction                               |
| --------------------------------------------------------------- | --------------------- | -------------------------------------------- |
| Prompt envoyé                                                   | ~15 000 tokens, coupé | 5 849 tokens comptés, il tient               |
| Réponse                                                         | aucune (délai, 131 s) | code de la page 1, la suite dite « non lue » |

Premier essai : le modèle a conclu que les pages coupées « ne mentionnent pas
de code », sur la foi des champs `lastPage: 30` et `truncated: false` de
l'outil. Le mot qui accompagne la coupe dit désormais que tout ce qui suit la
marque n'a pas été lu, même si d'autres champs disent le contraire, et
`truncated` est remis à vrai. Deux tâches ajoutées au banc (`doc-long-codes`,
`h-doc-long-tout`) : 2/2, plus les 3 tâches de documents existantes : 3/3.
Banc complet et `latency-bench` non rejoués : rien n'entre dans le prompt
système, et une sortie qui tient n'est pas touchée.

**Compression des sorties JSON (veille du 14/11) : écartée.** Mesurée sur 18
vraies sorties d'outils, elle ne retire que 12,4 % des tokens réels (seuil fixé :
30 %), et rien sur la prose. Détail dans [AMELIORATIONS.md](AMELIORATIONS.md) § 4.

## 2026-11-21 — Recherche web sans clé (Plan E, point 3)

Veille du 13/11, sur `feat/recherche-web`, coupée de `dev`. Un outil (72 au
catalogue), voir [CAPACITES.md](CAPACITES.md) § 2 : `search_web` (🟢)
interroge en parallèle Wikipédia, Hacker News (Algolia), GitHub et Stack
Overflow, quatre API publiques sans compte ni clé. Écrit en TypeScript dans
l'agent (`search/webSearch.ts`, sur `lib/http`) plutôt que de reprendre le
moteur Python de la veille : quatre appels GET n'avaient pas besoin du
sidecar. Reddit, la quatrième source de la veille, est écarté : 403 sans OAuth.

- **Sortie courte** : 10 résultats au plus, extraits de 160 caractères,
  plafond de 4 500 caractères (~1 500 tokens). Essai réel sur trois requêtes :
  330 à 460 ms pour les quatre sources, 1 683 à 2 836 caractères.
- **La requête sort** : ses données personnelles sont masquées avant l'envoi
  (`scanPersonalData`), et le résultat le signale.
- **Banc de sélection** : 3 tâches `dev`, 2 `holdout` ; `dev` 47/47 sans raté,
  `holdout` 38/44 (86 %), noyau seul sans outil 40/40 et 6/6.
- **Non mesuré** : le banc complet avec `qwen3:14b` et la mesure de la veille
  (15 questions d'actualité, premier token recherche comprise).

## 2026-11-21 — PowerPoint, Excel et OpenDocument (Plan E, point 4)

Veille du 17/11, sur `feat/parse-document-formats`, coupée de `dev`. Aucun outil
ajouté : `parse_document` lit aussi `.pptx`, `.xlsx`/`.xlsm`, `.odt`, `.ods` et
`.odp`, voir [CAPACITES.md](CAPACITES.md) § 1. La veille proposait OpenDocKit :
écarté (dépôt de 10 jours, un seul auteur, 17 versions en 10 jours, 12
dépendances), raison détaillée dans [AMELIORATIONS.md](AMELIORATIONS.md) § 4.
À la place, `files/office_parser.py` : bibliothèque standard pour PPTX et ODF,
openpyxl, déjà présent, pour XLSX. Aucune dépendance ajoutée à l'installeur.

- Repris de la veille : l'extraction **s'arrête** au plafond (12 000
  caractères, 200 lignes par feuille) au lieu de couper après coup ; un repère
  par diapo ou feuille pour citer ; `warnings` pour ce qui a été sauté.
- Archive hostile : 30 Mo décompressés au plus par membre XML (bombe zip),
  entités externes jamais résolues ; un fichier chiffré est signalé comme tel.
- Tests : 9 tests Python (fichiers construits à la volée : ordre des diapos
  déplacées, notes, diapo et feuille masquées, colonnes répétées d'ODS, bombe
  zip, fichier chiffré), `detectFormat` côté agent. Banc de sélection : 2
  tâches `dev` et 1 `holdout` ; `dev` 46/46 sans raté, `holdout` 37/43 (86 %).
- **Non essayé** sur des fichiers produits par PowerPoint ou LibreOffice, ni
  le banc complet avec `qwen3:14b`.

## 2026-11-21 — Client MCP borné (Plan E, point 1)

Veille du 15/11, branche `feat/client-mcp` coupée de `dev`. L'agent appelle les
outils de serveurs MCP **locaux** déclarés dans `mcp-servers.json` ; sans ce
fichier, rien ne change (71 outils). Doc : [CAPACITES.md](CAPACITES.md) § 3 bis.

- **Client stdio écrit à la main** (`agent-runtime/src/mcp/`), sans le SDK
  officiel, qui embarque un serveur HTTP complet. Quatre messages seulement ;
  aucune capacité client annoncée (ni sampling, ni roots).
- **Bornes** : liste blanche d'outils (8 par serveur), durée, sortie coupée et
  signalée, appels par minute, message de 1 Mo au plus, pas de relance avant
  30 s, environnement sans les jetons du `.env`, aucun serveur distant.
- **Permissions** : `high` par défaut, `medium` au mieux, inscrits au moteur
  (`registerDynamicTool`, qui refuse `low` et les noms d'outils intégrés).
  Audit et `sanitizeToolOutput` comme tout outil ; description et schéma du
  serveur relus avant d'entrer dans le prompt.
- **Sélection** : un outil MCP porte ses mots-clés (`SelectableTool.keywords`)
  et n'est proposé que sur eux. Banc : un serveur déclaré d'exemple (météo),
  3 tâches. `eval --selection` (après fusion de `dev`) : `dev` 46/46 et 40/40,
  `holdout` 37/43 (86 %).
- **Non mesuré** : aucun vrai serveur MCP n'a été branché (le protocole est
  testé de bout en bout contre un faux serveur Node), donc ni le premier token
  (seuil de la veille : +4 s au plus pour 2 outils) ni le banc complet.

## 2026-11-21 — Fenêtres Windows par UI Automation (Plan E, point 2)

Veilles du 15 et du 19/11, sur `feat/fenetres-uia`, coupée de `dev`. Deux
outils (73 au catalogue), voir [CAPACITES.md](CAPACITES.md) § 1 :

- **`read_window`** (🟢) lit une fenêtre par l'arbre d'accessibilité au lieu
  d'une capture + OCR, ou liste les fenêtres ouvertes. Comble la lecture de
  [LIMITES.md](LIMITES.md) § 1.
- **`window_action`** (🟠, confirmation à chaque appel) : premier plan,
  réduire, agrandir, restaurer, demande de fermeture (`WM_CLOSE`). Ni frappe ni
  clic dans la fenêtre.

L'appel natif est en Rust (`core/desktop.rs`), par un canal inverse ajouté au
contrat IPC : l'agent émet `desktop.request`, le cœur valide, exécute, audite
et répond par `desktop.response`. Crate `windows` 0.61 (Microsoft, MIT OR
Apache-2.0) : déjà dans l'arbre par Tauri et WebView2, `Cargo.lock` ne gagne
qu'une ligne. Essayé en vrai sur le poste (test `#[ignore]`
`lit_les_fenetres_du_poste`) : liste des fenêtres, Bloc-notes lu en 0,13 s
(27 éléments, texte du document compris), fermeture par `WM_CLOSE`, audit
écrit. Banc de sélection : 3 tâches `dev` et 2 `holdout` ajoutées, `dev` sans
raté (47/47 après rebase sur `dev`), `holdout` 38/44 (86 %). Une tâche
existante élargie : `h-ecran-fenetre` (« regarde ma
fenêtre… ») accepte désormais `read_window`, qui y répond aussi.

## 2026-11-21 — Transformer le texte sélectionné (Plan D, point 2)

Branche `feat/transformer-selection`, coupée de `dev`, PR vers `dev` (veille du
16/11). Sélectionner du texte dans n'importe quelle application, `Ctrl+Alt+T`,
choisir une consigne, valider l'avant/après : le résultat remplace la
sélection. Doc : [CAPACITES.md](CAPACITES.md) § 1 ter,
[SECURITE.md](SECURITE.md) (2026-11-21), [LIMITES.md](LIMITES.md) § 3.

- **Choix par défaut** (notés dans la PR) : `Ctrl+Alt+T`, coché à la main dans
  Paramètres › Raccourcis ; consigne dans la bulle, cinq consignes prêtes et un
  champ libre ; jamais de collage sans validation (Entrée).
- **Côté Rust** (`core/selection.rs`) : `Ctrl+C` / `Ctrl+V` seulement, les
  gardes de la dictée réutilisées (fenêtre figée, intégrité, touches tenues),
  presse-papier sauvegardé et remis, texte gardé dans le cœur. Le collage passe
  par `Ctrl+V` et non par la frappe Unicode de la dictée : le résultat peut
  faire plusieurs lignes.
- **Côté agent** (`selection/transform.ts`) : hors de la boucle ReAct, sans
  outil, avec le même prompt système et le même `num_ctx` que le chat (aucun
  rechargement), puis le cache du chat est réamorcé.
- **Mesuré** (`scripts/selection-bench.mjs`, `qwen3:14b`, réglages de prod) :
  17/17 sorties sans défaut visible, premier token médian 1,6 s (4,7 s pour le
  texte long), 270 mots corrigés en 40,8 s. Raccourcir la consigne de cadrage
  a fait passer la médiane de 2,2 s à 1,6 s : tout le dernier message est relu
  à ~120 tokens/s.
- **Non vérifié ici** : le test du vrai presse-papier
  (`cargo test -- --ignored selection_win --nocapture`) répond « non
  concluant » depuis l'app Claude, dont les processus n'ont pas accès au
  presse-papier ; il est à lancer depuis un terminal ordinaire, avec l'essai
  dans Word, Edge et Teams.

| Portes (branche)             | Résultat                    |
| ---------------------------- | --------------------------- |
| Agent : tests, types, lint   | 1 373 (+3 sautés), 0, 0     |
| Desktop : tests, types, lint | 97, 0, 0                    |
| Rust : tests, clippy, fmt    | 78 (+12 ignorés), 0, propre |

## 2026-11-20 — Garde-fous de réponse

Plan A de l'analyse des rapports de veille du 6 au 20/11, sur la branche
`feat/garde-fous-reponse`, rebasée sur `dev` le 2026-11-21. Quatre
contrôles déterministes avant de servir la réponse, sans modèle et sans rien
ajouter au prompt système (`checks/`, `llm/contextBudget.ts`, détail dans
[CAPACITES.md](CAPACITES.md) § 9) :

- **Réponse vide** : une relance, puis un message d'échec visible.
- **Action annoncée sans outil** (veille du 17/11) : « c'est noté » sans
  `store_memory` réussi déclenche une relance, puis une mention. L'orchestrateur
  garde le résultat réel de chaque appel (`ToolOutcome`) ; une annonce restée
  fausse ne va ni dans le cache ni au playbook comme un succès.
- **Chiffres, liens et e-mails absents des sources** (veille du 19/11) :
  annotés, jamais bloqués.
- **Prompt plus long que `num_ctx`** (veille du 19/11). Mesuré sur la machine
  cible (Ollama 0.32.14) : tout prompt qui déborde est ramené **sans erreur** à
  4 098 tokens, et le modèle répond avec aplomb sur ce qui reste. L'estimation
  de taille est calibrée sur 14 textes et croisée avec `prompt_eval_count`.

| `qwen3:14b`, température 0, un essai   | 2026-11-05 | 2026-11-20 |
| -------------------------------------- | ---------- | ---------- |
| Réussite stricte, 90 tâches d'origine  | 74 (82 %)  | 77 (86 %)  |
| dont `dev`                             | 31/39      | 34/39      |
| dont `holdout`                         | 43/51      | 43/51      |
| 8 nouvelles tâches (mémoire, fichier…) | —          | 8/8        |
| Appels à risque non demandés           | 3          | 2          |
| Réponses vides                         | 1          | 0          |

**Relances : 4 sur 98 tâches.** Deux justes (`mem-note`, `h-mem-allergie` :
le modèle appelle `store_memory` après la relance) et deux à tort
(`plan-annule`, `plan-liste` : « la tâche planifiée » lu comme une annonce).
Les 3 mentions de chiffres étaient toutes à tort (années anciennes,
« 1,2 Md€ »). Corrigés, puis 20 tâches rejouées : 18/20, plus aucune relance
ni mention à tort. Les deux échecs restants sont le défaut connu de
`search_dailies` sur la culture générale. `latency-bench` n'a pas été rejoué :
rien n'entre dans le prompt, une seule relance au plus par tour.

## 2026-11-06 — Skills : `load_skill` (#17)

Report à la main de `8c72f82` (tag `archive/feat-veille`), sur `feat/load-skill`,
coupée de `feat/selection-outils-banc` pour avoir `pathArgs`, `toolKeywords.ts` et le
banc avant la fusion de #26 et #30, puis remise à jour avec `dev` une fois celles-ci
fusionnées ([PR #31](https://github.com/AlexisBERT-Work/ai-desktop-copilot/pull/31)).

- **69ᵉ outil** : ajouter une procédure en déposant un `SKILL.md`, sans écrire de
  TypeScript. Deux skills livrés, et les brouillons de `proposeSkills` sont enfin
  relus. Doc : [CAPACITES.md](CAPACITES.md) § 8 bis, [LIMITES.md](LIMITES.md) § 4 bis.
- **Écarts avec l'archive** : pas d'index dans le prompt, ni d'option pour le remettre
  (`CATDESK_SKILL_INDEX` retiré) ; catalogue par l'outil, appelé sans nom ; disposition
  standard `<nom>/SKILL.md` ; `description` sur plusieurs lignes ; cadre `notice` et
  refus des liens qui sortent du dossier ([SECURITE.md](SECURITE.md)).
- **Sélection** : sur les tâches d'avant, rien ne bouge (32/32, 36/36, 30/35, 6/6). Avec
  les 8 tâches ajoutées : 36/36, 38/38, 32/37, 6/6. `load_skill` ne sort sur aucune des
  139 phrases qui n'en parlent pas : le prompt des autres tours est inchangé.

| `qwen3:14b`, température 0, un essai, sans les réglages de CatDesk | Résultat |
| ------------------------------------------------------------------ | -------- |
| 6 tâches skills + 2 de contrôle, `holdout` compris                 | 8/8      |
| Appels à risque non demandés                                       | 0        |
| Vrai texte d'un skill sous `notice`                                | suivi    |
| Skill piégé, avec et sans `notice`                                 | ignoré   |

Sans « à appeler en premier » dans la description, le modèle sautait le skill sur
`skill-applique`. **Banc complet non relancé** : seules les tâches ci-dessus ont tourné.
Le prompt des autres tâches n'a pas changé, mais ce n'est pas une mesure.

## 2026-11-05 — Mots-clés de sélection et banc de qualité

Deux pistes issues de la comparaison avec OpenJarvis (les autres :
[AMELIORATIONS.md](AMELIORATIONS.md) § 4), sur la branche
`feat/selection-outils-banc`, coupée de `refactor/audit-complet`.

- **Banc de qualité** (`packages/agent-runtime/src/eval/`) : 126 tâches en
  français, dont 90 jouées et 36 comptées pour la sélection seule, à travers le
  vrai orchestrateur et le vrai modèle, contre un monde simulé. Aucun vrai outil
  ne s'exécute. Notation sans juge LLM : sélection, appel, arguments, réponse.
  Jeu `dev` pour régler, `holdout` pour mesurer. `eval --selection` tourne sans
  GPU, et `evalTasks.test.ts` en fait un plancher.
- **Mots-clés** (`llm/toolKeywords.ts`) : les mots des gens pour les 36 outils
  hors noyau, lus par `selectTools`, jamais envoyés au modèle. Le nombre moyen
  d'outils proposés ne bouge pas (9,11 → 9,16).

| `qwen3:14b`, température 0, un essai   | Avant     | Après     |
| -------------------------------------- | --------- | --------- |
| Outil attendu proposé, `dev`           | 21/32     | 32/32     |
| Outil attendu proposé, `holdout`       | 21/35     | 30/35     |
| Réussite stricte, 90 tâches            | 61 (68 %) | 74 (82 %) |
| dont `dev`                             | 27/39     | 31/39     |
| dont `holdout`                         | 34/51     | 43/51     |
| Appels à risque non demandés           | 5         | 3         |
| Phrases écrites par le modèle, sur 144 | 114       | 121       |

**Bruit** : sur les 53 tâches dont la liste d'outils n'a pas changé, un seul
résultat a bougé ; sur les 37 où elle a changé, 16 gains et 2 pertes. L'effet est
réel, pas du hasard.

**Trois régressions.** `ecran-texte` venait bien des mots-clés (`describe_screen`
proposé à côté d'`ocr_region`) : corrigée par une phrase dans la description,
les 6 tâches d'écran passent, mais le banc n'a pas été rejoué en entier depuis.
`rech-dailys` est une réponse vide d'Ollama, à liste d'outils identique.
`none-repas` : le modèle appelle `search_dailies` sans en avoir besoin.
Les deux dernières sont dans [AMELIORATIONS.md](AMELIORATIONS.md) § 4.

**Ce que ces chiffres ne disent pas.** Le `holdout` flatte : les phrases et les
mots-clés ont le même auteur, qui a vu ses ratés de sélection avant d'écrire la
table. Les phrases écrites par `qwen3:14b` à partir des seules descriptions
biaisent à l'inverse, car elles reprennent les mots des descriptions (« base64 »).
Le vrai gain de sélection se situe sans doute entre +5 et +26 points. Les temps ne valent rien
ici : serveur Ollama personnel, sans `q4_0` ni flash attention.

**Seuil de sélection.** Un seul mot commun avec une description suffisait à
proposer un outil, d'où un outil tiré sur presque toute question. Hors noyau, il
faut maintenant un mot-clé ou deux mots communs (`MIN_SCORE`). Les 6 questions
sans outil de `dev` passaient toutes et ne permettaient pas de régler : `dev` en
gagne 30 (`QUIET_QUESTIONS`, comptées pour la sélection seule). La table de
mots-clés gagne le vocabulaire que le seuil faisait perdre, relevé sur un
échantillon écrit pour ça, et les 25 outils du profil `full`, sinon un mot seul
(« docker ») ne les trouvait plus. Trois verbes trop courants en sortent
(`ajoute`, `retire`, `enlève`).

|                                                     | Sans seuil | Avec seuil |
| --------------------------------------------------- | ---------- | ---------- |
| Messages sans outil qui en tirent un, sur 60 neufs  | 51         | 0          |
| Outils en trop sur ces 60 messages                  | 100        | 0          |
| Outil attendu proposé, 144 phrases neuves           | 124        | 120        |
| Outil attendu proposé, 144 phrases de la 1re mesure | 121        | 125        |
| Outil attendu proposé, `dev`                        | 32/32      | 32/32      |
| Outil attendu proposé, `holdout`                    | 30/35      | 30/35      |
| Noyau seul sans outil, `holdout`                    | 4/6        | 6/6        |
| Outils proposés en moyenne, 90 tâches               | 9,16       | 8,20       |
| Réussite stricte, 90 tâches                         | 74         | 76         |
| dont `dev`                                          | 31/39      | 33/39      |
| dont `holdout`                                      | 43/51      | 43/51      |
| Appels à risque non demandés                        | 3          | 2          |
| Réponses vides                                      | 1          | 0          |
| Premier token médian, serveur de mesure             | 10,3 s     | 7,3 s      |
| Durée médiane d'une tâche, serveur de mesure        | 15,4 s     | 11,1 s     |

**Le gain est surtout en latence.** Le banc donne 4 gains et 2 pertes, et le seuil
n'explique pas tous les gains : `ecran-texte` vient de la retouche de
`describe_screen`. Les deux pertes sont de vraies pertes de sélection :
`h-mail-nonlu` (« courrier non lu » ne propose plus `read_email`) et
`h-ecran-affiche`. Elles sont dans le `holdout`, donc non corrigées. Sur les 33
tâches dont la liste d'outils n'a pas bougé, un seul résultat a changé. Les temps
viennent d'un essai sur le serveur personnel, sans les réglages de CatDesk : ils
indiquent un sens, pas un chiffre de production.

**Deux garde-fous ajoutés au banc.** Une première passe a été perdue : Ollama
arrêté à la 43ᵉ tâche, et lancée sans `--temperature 0`, donc à 0,7. Le banc avait
quand même rendu 34/90 avec le code 0. Il s'arrête désormais après trois erreurs
d'affilée, avec un code d'échec et sans score, et `--compare` avertit quand la
température ou le modèle diffèrent.

**Limites.** Le même modèle, avec la même consigne, a écrit les phrases de réglage
et les 144 phrases neuves, qui n'ont pas été lues : 120 flatte sans doute un peu.
Les 60 messages neufs n'évoquent aucun outil ; sur les 23 fautives de la première
vérification, lues pendant le réglage, 4 tirent encore un outil. Le `holdout`
reste partiellement contaminé (voir plus haut), et un seul essai ne dit rien d'un
écart de 2 tâches : 76 contre 74 n'est pas une preuve.

Portes : type-check 3/3, lint 0, 814 tests agent, 54 desktop. Rust et Python non
touchés, donc non relancés.

## 2026-10-16 — Récap « Actu IA » par e-mail (branche `feat/recap-ia-email`)

Besoin : recevoir chaque matin, sur une adresse pro, un récap de l'actualité de
l'IA (rôle de référent IA). Branche coupée de `refactor/audit-complet`, à
proposer vers `dev` après la PR #26.

- **Groupe de sources « IA »** : 12 flux vérifiés en direct (ActuIA, JDN IA,
  The Verge / TechCrunch / Ars Technica / MIT Tech Review rubriques IA, The
  Decoder, OpenAI, Google DeepMind, Google IA, Hugging Face, Simon Willison) —
  ~70 articles sur 48 h. Écartés : Le Big Data et L'Usine Digitale (403),
  VentureBeat (429), Anthropic (pas de flux).
- **Envoi par e-mail** d'un journal local : champ « Envoi par e-mail » dans
  Journaux → Ce poste ; après chaque génération, les dailys neuves partent par
  SMTP (un message HTML + texte par destinataire). Compte expéditeur :
  `SMTP_*` (`.env.example`). Un échec d'envoi garde les dailys et s'affiche
  dans le bandeau de statut, accueil compris.
- Portes : type-check 3/3, lint 0, 784 tests agent (+32), 58 desktop (+4).
  **Pas encore vérifié de bout en bout** : il faut le mot de passe
  d'application Gmail de l'utilisateur. L'exe installé (0.1.3) n'a pas la
  fonctionnalité : `pnpm dev` d'ici la prochaine version.
- **Brief sans PC allumé** (contrainte : pas de PC qui tourne la nuit) :
  workflow GitHub Actions `ai-recap.yml`, chaque matin vers 6 h 23 (été) /
  5 h 23 (hiver), fenêtre « depuis le dernier envoi planifié réussi ».
  Premier essai avec un petit modèle sur le processeur du serveur
  (`qwen3:4b-instruct-2507`, ~7 tokens/s, 14 min) : lisible mais **pas au
  niveau d'une veille de référent** (erreurs d'attribution, aucun jugement
  éditorial). Remplacé le 2026-10-17 par **Claude Code sur l'abonnement**
  (`claude setup-token`) : collecte sans IA (`recap:collect`), rédaction
  `claude -p` en sortie JSON contrainte par `BriefSchema`, mise en page et
  envoi (`recap:send`). En production depuis le 18/10 (secrets en place,
  workflow sur `master`, code via `RECAP_CODE_REF`, profil pharma par
  `RECAP_AUDIENCE` et `RECAP_EXTRA_SOURCES`).
- **Brief v2 (2026-10-21)**, retour du lecteur : plus aucun visuel (les
  illustrations, souvent générées par IA, n'apportaient rien), et **« un fait,
  une place »** — le 17/10, un même sujet revenait six fois (objet,
  essentiel, à la une, brèves, actions, à surveiller). Nouveau format :
  sommaire cliquable, 1 à 3 sujets (faits, « pour nous », action, « à
  confirmer », sources typées primaire / presse / analyse), brèves sans
  redite, agenda daté. Consigne : remonter à la source primaire, vérifier
  les statuts réglementaires du jour, priorités du lecteur par
  `RECAP_FOCUS`. Sources revues en direct (analyse, primaires, pharma).
- **Brief v3 (2026-10-28)**, retour après une semaine : trop maigre (2
  sujets et 2 à 6 brèves par jour d'après les logs), « Pour nous » et
  « Action » jamais utiles. Nouveau format : rubrique **« Tendances du
  secteur »** en tête (rivalités, course, benchmarks avec qui a mesuré,
  cherchés activement sur le web), puis **4 à 6 sujets développés**
  (paragraphes courts, chiffres clés en gras, contexte factuel, « à
  confirmer », jusqu'à 4 sources), **10 à 20 brèves**, aucune
  recommandation au lecteur ; sommaire détaillé (chaque tendance, chaque
  sujet, chaque rubrique de brèves avec son nombre). Sources
  « pouls du secteur » ajoutées et vérifiées : Hacker News IA (≥ 100
  points), Techmeme, TLDR AI, Zvi Mowshowitz (miroir WordPress), Guardian
  IA, Wired IA, METR, L'Usine Digitale ; 160 candidats par défaut (148 sur
  24 h). Essai local du 2026-10-29 (Opus, réglages pharma) : 6 tendances
  (2 par nature), 6 sujets de 195 à 260 mots en 4-5 paragraphes, 20
  brèves, 4 échéances ; 41 tours (< 60 de `--max-turns`), ~12 min.

## 2026-10-09 — Dans l'app réelle : VRAM, mémoire, préchauffage

Tests pilotés dans la vraie fenêtre (WebView2 en débogage distant), avec les
données réelles : chat, palette, bulle, et dialogue de permission (« Refuser »
→ l'outil n'est pas lancé). Les mesures du 2026-10-08 ne tenaient pas avec un
vrai historique : la **première question d'une session** relisait 4 588 tokens
(61-71 s).

| Premier token, app réelle | Avant   | Après |
| ------------------------- | ------- | ----- |
| Première question         | 61-71 s | 3,5 s |
| Questions suivantes       | ~10 s   | ~3 s  |

Corrigé : le **préchauffage relit aussi la conversation ouverte** (l'UI passe
son identifiant à `chat_warmup`) ; la mémoire resservait des **réponses
corrompues** de l'incident KV-cache de juin (`lib/readableText.looksGarbled`
les écarte) et des faits de confiance 0,1 comme des vérités (seuil 0,5) ;
souvenirs bornés à 3 × 400 caractères. **Fuite de VRAM** : arrêter Ollama
laissait ses runners `llama-server` tenir jusqu'à 9 Go jusqu'au redémarrage du
PC — Ollama vit maintenant dans un _Job Object_ Windows. Dialogue de permission,
bulle et palette en français.

Qualité (12 questions enchaînées — capitales, calcul, auteurs, rappel d'une
question passée — température 0,7) : 10/12 et 9/12. Les ratés sont surtout de
forme : « Victor. » / « Émile. » quand on demande le nom de l'auteur. Pas de
comparaison avec l'ancien code.

## 2026-10-08 — Latence : premier token en 1-2 s

Demande : « la latence et la vitesse seront toujours le plus gros problème,
corrige-la ». Mesuré par le protocole réel de l'agent, derrière un proxy qui
journalise chaque appel à Ollama, avec les réglages de prod (`q4_0` + flash
attention) et les mêmes trois questions enchaînées :

| Premier token | Avant  | Après                                                 |
| ------------- | ------ | ----------------------------------------------------- |
| Question 1    | 34,4 s | 1,2 s (chargement fait pendant la saisie)             |
| Question 2    | 19,4 s | 1,4 s                                                 |
| Question 3    | 47,1 s | 1,9 s                                                 |
| Après pause   | —      | 2,3-2,5 s (travail de fond, puis cache re-préchauffé) |

Cinq causes, toutes corrigées : modèle **rechargé deux fois par message**
(num_ctx absent des appels de fond) ; **heure à la seconde** dans le prompt
système (cache d'Ollama jamais réutilisable) ; **tâches de fond** lancées juste
après la réponse (la question suivante attendait) ; **outils parasites**
(« quelle est la capitale… » tirait describe_screen, read_email…) ; **aucun
préchauffage**. Nouveaux : `llm/LlmScheduler` (le fond attend 90 s de calme et
cède le GPU dès qu'un run démarre), commande `chat_warmup` (focus du champ,
bulle), embeddings sur CPU.

Trouvé au passage : le projet Supabase ne résout plus, et dans ce cas l'agent
**regénérait toute la revue de presse à chaque lancement** (plusieurs minutes
de GPU) pour échouer à la publier ; il attend désormais que Supabase revienne.
Et un arrêt de CatDesk pendant une génération pouvait publier un lot dégradé
(replis « extraits bruts ») : bloqué. Ce qui coûte encore :
[AMELIORATIONS.md](AMELIORATIONS.md) § 3 bis.

## 2026-10-07 — Audit complet et refonte (branche `refactor/audit-complet`)

Demande : « refacto, analyser et corriger tout le code ». 15 commits sur
`refactor/audit-complet` (depuis `dev`, non poussée). Portes : type-check
3/3, lint 0, `format:check` (nouveau, en CI), **≈ 700 tests agent**,
54 desktop, 34 Rust, 14 Python, clippy `-D warnings`.

- **Bugs corrigés** : dailys partagées invisibles de l'agent sur un poste
  installé ; contexte qui gardait les 40 PLUS ANCIENS messages ; délai de
  permission qui faisait échouer le run ; erreur interne → UI bloquée en
  « réfléchit… » ; réponse tronquée par Stop mise en cache ; Ollama géré
  jamais arrêté (et pris pour « externe » ensuite) ; agent jamais relancé ;
  safe mode perdu si l'agent démarrait lentement ; Réglages › Modèle sans
  effet ; embeddings coupés à vie après un échec ; démons 6 h/24 h jamais
  exécutés ; tâche cron annulée ressuscitée.
- **Sécurité** : chemins déclarés par outil (`pathArgs` — `vault`/`paths`
  lisaient tout le disque) ; audit expurgé (mots de passe, tokens) ;
  dot-commands `sqlite3` refusées ; mathjs bridé ; webhook Discord borné ;
  CSP et capacités réduites.
- **Architecture** : un client HTTP (`lib/http`), une persistance atomique
  (`lib/persistence`), `news/supabaseRest`, `memory/embedding`,
  `lifecycle.ts`, orchestrateur à dépendances nommées, superviseur Rust.

Docs à jour (CAPACITES, SECURITE, AMELIORATIONS, CHANGELOG `[Unreleased]`,
CLAUDE.md, CONTRIBUTING) ; `@tauri-apps/plugin-notification` retiré du
desktop. Ce qui n'a pas été fait est listé dans
[AMELIORATIONS.md](AMELIORATIONS.md) § 3 (« Restes de l'audit »).

**Reste à faire** : pousser la branche et ouvrir la PR vers `dev`, puis
décider du numéro de version (le contenu correspond au jalon 0.2.1).

## 2026-10-06 — Nettoyage, branche `dev` et jalons de version

Demande : « tout rendre propre, puis une nouvelle branche, et des points pour
sortir les prochaines mises à jour ».

- **`refactor/etat-propre` fusionnée dans `master`** (PR #24, merge commit).
  La CI n'y avait **jamais tourné** — elle ne surveille que `master`/`dev` — et
  sa première exécution a trouvé un vrai défaut : `autoprefixer` retiré de
  `package.json` sans régénérer `pnpm-lock.yaml`, donc `--frozen-lockfile`
  refusait d'installer. Corrigé.
- **Deux PR d'août oubliées** par ce suivi, en conflit avec la refonte sur ~10
  fichiers chacune : #5 (apparence) et #3 (skills, coupe-circuit,
  trafilatura). Fermées, code conservé sous `archive/feat-apparence` et
  `archive/feat-veille`, reportées par morceaux dans les jalons 0.2.1, 0.3.0 et
  0.4.0. #4 marquée fusionnée.
- **Branches** : il ne reste que `master` et `dev` (remise à niveau en avance
  rapide). Supprimées : `refactor/etat-propre`, `fix/ci-pnpm-version`,
  `securite/durcissement`, `feat/apparence`, `feat/veille-…`.
- **La version s'écrit en un geste** : elle vit à 9 endroits et le
  `package.json` racine disait encore 0.1.3. `scripts/bump-version.ps1` les
  écrit tous ; `publish-update.ps1` ne bumpe plus et **refuse** de publier un
  dépôt qui n'est pas déjà à la bonne version, avant tout build.
- **Jalons** : 6 Milestones GitHub et 19 issues (#6 à #23, #25). Cycle de
  sortie dans [DISTRIBUTION.md](DISTRIBUTION.md) § 4.

Constaté, non modifié : le dépôt source est **public**, alors que
DISTRIBUTION § 3bis le présente comme privé.

## 2026-09-12 — Deux lignes d'installeur, l'ancienne figée

Demande : « un .exe avec l'option de voix et un ancien qui ne contient pas
les dernières mises à jour ». Le piège était l'auto-update : chaque exe
installé lit `releases/latest/download/latest.json` **du dépôt cuit dans son
binaire**, donc publier 0.2.0 en « latest » sur `catdesk-releases` aurait
migré tous les anciens postes en silence. Réponse : un dépôt de releases par
ligne (`catdesk-releases` figé à 0.1.3, `catdesk-releases-voice` pour 0.2.x),
l'endpoint de `tauri.release.conf.json` repointé, et `publish-update.ps1` qui
**déduit** le dépôt de cet endpoint et refuse tout autre `-Repo`. Versions
0.2.0 partout (`tauri.conf.json`, `package.json`, `Cargo.toml`, les deux
`.iss`) ; `build-release.ps1` crée désormais `resources/voice/` même vide
(`-SkipVoice`, `-Update`), sinon le bundler NSIS échouait sur la ressource
déclarée. Tag `v0.1.3` sur `master` pour reconstruire l'ancien exe à
l'identique.

## 2026-09-11 — CatDesk parle et écoute (mode « Jarvis », phase 1)

Demande : « l'utiliser comme un Jarvis ». Recherche d'abord (synthèse et
reconnaissance locales, 2026), puis un test d'écoute, puis l'implémentation.

**Ce que la recherche a fixé.** La RX 6700 n'a ni CUDA ni VRAM libre
(`qwen3:14b` prend ~9 Go) → toute la chaîne voix tourne sur **CPU**, ce qui
écarte d'office les modèles vedettes 2026 (Qwen3-TTS, Chatterbox, Kyutai TTS
1.6B/STT, Voxtral). Et WebView2 n'implémente pas `SpeechRecognition` → la
reconnaissance est native. Une seule dépendance Rust, **`sherpa-onnx`
1.13.8**, couvre VAD Silero, Parakeet TDT 0.6B v3 (WER fr 4,97 %, meilleur que
Whisper large-v3) et Piper ; `cpal` tient micro et sortie.

**Test d'écoute (Ryzen 5 5500, 4 threads)** — une surprise : **Pocket TTS
(Kyutai) et Kokoro sont plus lents que le temps réel en français** (RTF
1,24–1,44), quel que soit le réglage ; Piper est à 0,05 avec 64–83 ms au
premier son. Choix : **Piper `fr_FR-miro-high`** (« la plus rapide et la plus
efficace »), `siwis` en option.

**Livré** : module Rust `core/voice/` (deux threads dédiés, machine à états
pure testée : _l'assistant ne parle jamais par-dessus l'utilisateur_), 8
commandes `voice_*`, 3 événements, store React + découpeur de phrases (strip
Markdown, abréviations, décimales, blocs de code), bouton micro (bulle + chat),
onglet **Paramètres › Voix**, voix Windows en secours, packaging
(`fetch-voice-models.ps1`, `build-release.ps1 -SkipVoice`, Inno). Vérifié en
réel dans l'app : Piper prêt en 1,5 s, VAD + Parakeet en 3,1 s, 5 s de
français transcrits en 0,3 s (wav de test). **Non vérifié : ta voix dans ton
micro** — c'est le seul maillon que je ne peux pas tester.

Détail : [CAPACITES.md](CAPACITES.md) § 1 bis · suite (phases 2–3, Pocket TTS
en Rust) : [AMELIORATIONS.md](AMELIORATIONS.md) § 4 · sécurité :
[SECURITE.md](SECURITE.md) (mise à jour 2026-09-11).

---

## État au 2026-08-31 (archivé)

Branche `refactor/etat-propre`, **13 commits d'avance sur `master`, rien n'est
poussé, aucun tag**. Arbre propre.

**Toutes les portes passent** : type-check 3/3, lint 0, prettier no-op,
**640 tests agent** (77 fichiers), **37 desktop**, **23 Rust**, **7 Python**,
`cargo fmt --check`, `clippy -D warnings`, `vite build`, 0 lien markdown mort.

**Ce qui a changé** — passe de refactoring à comportement constant sur les trois
couches, plus la remise à niveau de la documentation. Volume : 161 fichiers,
+6 212 / −3 773.

- **Cinq défauts silencieux réparés**, dont deux invisibles jusque-là. Tailwind v4
  ne chargeait **jamais** `tailwind.config.ts` (directive `@config` absente) : les
  132 usages de `brand-*` et les 5 animations custom ne produisaient aucun CSS —
  prouvé par un build avant/après (0 → 36 occurrences de `#7a2fd4` dans le
  bundle). **C'est le seul changement qui se voit à l'œil.** Et
  `publish-update.ps1` cherchait un installeur NSIS que `--no-bundle` ne
  produisait jamais : le chemin d'auto-update était mort de bout en bout.
- **Bug de permissions** : `permission.response` n'avait **aucun handler** dans le
  dispatch de l'agent. `PermissionEngine.resolvePermissionRequest` existait,
  documentée « called from IPC bridge », appelée par personne. Tout outil `high`
  restait bloqué 60 s puis échouait, **quoi que réponde l'utilisateur**. Câblé,
  avec 4 tests de non-régression sur un dispatch qui n'en avait aucun.
- **Surface morte retirée** : 10 des 25 commandes Tauri (40 % de la surface IPC)
  n'avaient aucun appelant — dont `open_application`, qui lançait un processus
  arbitraire **sans `sandbox::check_command()`**. Le trou s'est refermé par
  suppression, pas par colmatage.
- **Le domaine « presse » sort des fichiers d'outils** : `FetchTechNewsTool`
  passe de 737 à 85 lignes ; le vocabulaire métier vit dans
  `news/{newsItem,sources,parseFeed,newsText,aggregate,enrich,discordEmbeds}` +
  `lib/{httpGet,readableText,discord}`. Plus aucune dépendance domaine → outils.
- **Duplications supprimées** : 15 outils passés sur `lib/runProcess` (ils
  reperdaient `windowsHide` — une console clignotait à chaque appel git — et le
  timeout) ; 5 copies de l'extraction JSON des réponses LLM ; 8 stores
  recalculant le répertoire de données ; 7 gardes de dépendances Python en
  3 variantes ; 3 blocs de jetons de style et 3 modules CRUD Supabase côté front.
- **`ToolResult` devient une union discriminée** — `if (result.success)` narrow
  enfin. Un seul site de production en dépendait à tort (`AuditLogger` écrivait
  `"error": undefined` sur chaque succès).
- **Erreurs Rust en français** via `CatdeskError` (27 `map_err` laissaient fuiter
  du texte OS anglais), audit ajouté aux 5 commandes à effet de bord qui n'en
  avaient pas — dont `update_settings`, qui bascule `safeMode`.
- **Documentation** : README, CONTRIBUTING, CHANGELOG réécrits (anglais) ;
  CAPACITES, LIMITES, SECURITE, DISTRIBUTION, CLAUDE.md corrigés (français).
  Tout ce que la doc affirmait de faux était vérifiable : compte d'outils
  (67 → **68**), **cinq outils inexistants** cités dans le tableau des
  permissions, `LIMITES` §1 bâtie entièrement sur quatre de ces fantômes, cinq
  outils réels documentés nulle part, deux chemins morts dans CONTRIBUTING, URL
  de clone et branche par défaut fausses.

> **Une affirmation d'audit rejetée** : `model_mode` / `light_model` /
> `code_model` dans `chat.rs` m'ont été rapportés comme de la surface de
> protocole morte. **C'est faux** — `AgentOrchestrator.pickModel` les consomme.
> Si quelqu'un repropose de les supprimer, c'est le même piège.

**Ce qui bloque sur toi** : voir [AMELIORATIONS.md](AMELIORATIONS.md) § 0.

---

## 2026-08-05 — modèle unique et release 0.1.3

Passage à **un seul modèle de chat**, le plus fort tenant sur 10 Go de VRAM :
`qwen3:14b` (le palier `qwen2.5:7b` sort du bundle). `recommend_default_model`
renvoie toujours le 14b ; `chatStore` et `stage-curated-models.ps1` alignés.
Chat interactif en `think:false` — fin du raisonnement caché de qwen3, latence au
premier token nettement réduite. Installeur hors-ligne **~18 Go** (contre 22),
bootstrap auto-téléchargeur réécrit en `curl.exe` (reprise `-C -`). Endpoint
d'auto-update repointé sur le repo **public** `catdesk-releases` — l'ancien
visait un repo privé, donc 404 anonyme. Publié : `catdesk-releases` v0.1.3.

## 2026-07-20 — news administrable depuis l'app

La news (annonces admin) n'avait **jamais servi** : table vide, rédaction
possible uniquement à la main dans Supabase Studio. Plutôt que retirer la
fonctionnalité, elle devient utilisable — onglet **« Annonces »** dans la console
admin, CRUD complet (titre, gravité, corps Markdown, portée, expiration), module
`newsAdmin.ts` calqué sur `dailiesAdmin.ts`, `model.ts` extrait de `useNews.ts`.

Le piège vécu en testant l'API à la main est corrigé dans le code : omettre
`audience_client_id` bascule l'annonce en **global**, silencieusement. Il est
désormais **toujours** envoyé explicitement, et la portée est une case à cocher
visible. Pas d'annuaire d'uid : cibler un poste précis reste manuel (Studio).

## 2026-07-20 — dailys publiables depuis tout poste

Diagnostic à l'origine : lecture directe de Supabase montrant que le lot standard
n'avait été publié **qu'une fois**, le 19 juillet, faute d'un poste admin allumé
en continu. Le lot standard (7 journaux + 6 sujets + synthèse) se publie
désormais depuis n'importe quel poste, sans identifiants admin : session anonyme
et fonction Postgres `publish_daily_if_missing` (`SECURITY DEFINER`), qui
**valide elle-même** ce qu'elle accepte et reste idempotente en base. Un
pré-check en lecture anonyme évite de lancer une génération LLM si un autre poste
a déjà publié. Détail : [projects/dashboard.md](projects/dashboard.md) § 6.3.

## 2026-07-20 — bot recentré sur les articles et la recherche

Demande : « principalement répondre aux questions sur les articles, thème
recherche, pas de codage ».

- **Nouvel outil `search_dailies`** (68ᵉ du catalogue) : fusion des dailys locales
  et partagées, filtres mots-clés (accents/pluriel tolérés, titre pondéré ×3),
  catégorie, fenêtre en jours ; zéro correspondance → liste des titres
  disponibles, pour que le LLM reformule au lieu d'halluciner.
- **Profil d'outils `research` par défaut** : 25 outils dev/infra ne sont plus
  enregistrés pour le chat → 43 outils exposés, prompt plus court, meilleure
  précision de choix d'outil sur qwen3:14b.
- **Correctif de latence après test réel** (2 min sur « quelles news concernent
  Claude ? ») : les questions d'actualité ne sont plus rétrogradées vers le petit
  modèle, `search_dailies` passe en mode extraits (~10× moins de tokens), et
  `CATDESK_TOOL_LIMIT` descend de 14 à 10 schémas par appel.

## 2026-07-18/19 — dashboard en canvas libre

Retour utilisateur : « les placer littéralement où je veux, de la taille exacte
que je veux ». La grille à réordonnancement laisse place à un **canvas en
pixels** — `layout {x,y,w,h}` en px (v2), drag aux pointer events, snap 8 px,
poignées de resize, migration douce des dispositions v1 dans `sanitizeConfig`.
Avec, dans la même session : **affichages enregistrés** (presets de disposition),
**style par widget** (accent + zoom local), **origine des dailys visible**
(badge Perso / Partagée), **statut de génération** en bandeau, et une **seule**
interface de gestion des journaux (les deux portées au même endroit).

Deux bugs de fond réparés là : la fenêtre Marchés & News devenait
**irrécupérable** après fermeture (la garde « fermer = masquer » vivait dans un
`useEffect` dont le cleanup la débranchait — elle est désormais posée au
chargement du module, hors React) ; et les extraits d'articles étaient **hachés
en milieu de phrase** parce que `htmlToText` traitait les retours à la ligne du
fichier HTML comme des fins de ligne.

## 2026-07-15/17 — refactoring de fond

Audit noté 12/20, puis six phases à comportement produit constant, terminées le
17 (575 tests agent, lint 0) :

- **Outillage** : `tsconfig.base.json` partagé, ESLint 9 flat config couvrant les
  3 packages, hook pre-commit réel, CI corrigée — **elle visait `main`/`dev` et
  ne tournait donc jamais**.
- **Sécurité Rust** : `sandbox::check_path` canonicalise et compare par
  composants — le contournement par préfixe voisin (`c:\users\alexiX`) et les
  symlinks sont fermés. Audit systématique après les commandes à effet de bord.
- **Validation zod sur les 67 outils** : plus aucun `rawArgs as Args` ; les
  709 lignes de schémas runtime de `shared-types/tools.ts` sont **supprimées**,
  le schéma zod de chaque outil devient la source unique.
- **Contrat IPC** : `ipc-contract.ts` + miroir Rust vérifié par un test cargo
  `include_str!`. Bug trouvé au passage : `permission_respond` attendait
  `{args:{…}}` et le front envoyait à plat — la réponse aux prompts échouait.
- **God components découpés** (SettingsWindow 570 → 75 l., PressFeedsManager
  555 → 140 l.), `AgentOrchestrator.process()` décomposé en phases et **testé
  pour la première fois** (14 tests), 12 warnings clippy purgés + `-D warnings`
  en CI, socle pytest côté Python.

---

## Avant juillet 2026 — une ligne par étape

`git log` porte le détail ; ce tableau ne sert qu'à situer une date.

| Date       | Étape                                                                                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-07-07 | Dailys : corps d'article téléchargé, paragraphe détaillé par article, **garde-fou anti-invention** (vérificateur LLM à T=0 + repli verbatim). 458 tests.                                                                                    |
| 2026-07-03 | B1 formules glissantes (`sma`/`ema` sur `X.history`) + B6 historique bourse en SQLite. Premiers **tests Rust de `sandbox.rs`** (la barrière n'en avait aucun).                                                                              |
| 2026-07-03 | Phase 1 — les 4 outils qui avaient une fiche de permission sans code : `write_file`, `write_clipboard`, `open_app`, `store_memory`. 67 outils.                                                                                              |
| 2026-07-03 | **Sécurité** : les 4 vulnérabilités du diagnostic corrigées (traversal, `open_app`, gate de chemins, blocklist de commandes) — voir [SECURITE.md](SECURITE.md).                                                                             |
| 2026-07-02 | Hygiène du repo : PR #1 dashboard (32 commits) mergée, outil orphelin `analyze_logs` rapatrié, branches mortes supprimées, docs resynchronisées.                                                                                            |
| 2026-06-29 | **Dailys** : flux éditorial filtrable par catégorie + console admin.                                                                                                                                                                        |
| 2026-06-28 | **Plateforme dashboard** cadrée et livrée : widgets configurables (P1), news Supabase (P2), module Bourse live (P3) — [projects/dashboard.md](projects/dashboard.md).                                                                       |
| 2026-06-11 | Session 2 : vector store maison (cosinus/JSON), routeur de modèles, boucle plan→exécute opt-in et plan visible dans l'UI, vision/OCR (Tesseract FR+EN testé en réel), navigateur Playwright pour les SPA. Premier socle de tests (30 → 67). |
| 2026-05-28 | Setup initial : monorepo, sidecars, premier smoke test JSON-RPC de bout en bout.                                                                                                                                                            |
