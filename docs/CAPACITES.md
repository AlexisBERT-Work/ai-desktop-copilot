# CE QUE CATDESK SAIT FAIRE

> Document unique de référence sur les capacités de CatDesk.
> À jour au **2026-12-17**. Inventaire basé sur les **79 outils du catalogue**
> enregistrés via
> [registerTools.ts](../packages/agent-runtime/src/tools/registerTools.ts) et leurs
> niveaux de risque dans
> [permissions.ts](../packages/shared-types/src/permissions.ts). Inclut désormais
> le **tableau de bord configurable**, la **news pilotée par l'admin** (Supabase)
> et le **module Bourse** (cf. [docs/projects/](projects/)).
>
> **Profil d'outils** : depuis 2026-07-20 le chat tourne par défaut en profil
> **`research`** — recentré sur les articles/dailys et la recherche générale.
> 25 outils dev/infra ne sont **pas exposés** au chat dans ce profil (liste
> `RESEARCH_EXCLUDED` dans registerTools.ts) : analyse de code
> (`analyze_stacktrace`, `analyze_logs`, `generate_unit_tests`,
> `suggest_refactor`, `analyze_dependencies`), git/CI
> (`generate_commit_message`, `generate_pr_description`, `review_diff`,
> `summarize_git_log`, `resolve_conflicts`, `bisect_guided`, `watch_ci`),
> productivité dev (`detect_spiral`, `generate_standup`, `analyze_code_style`,
> `load_project_context`), infra (`docker_ps`, `docker_control`, `run_sqlite`,
> `query_database`, `audit_env`, `inspect_port`, `kill_process`) et GitHub
> (`github_list_issues`, `github_get_pr`).
> `CATDESK_TOOL_PROFILE=full` réexpose tout le catalogue.
>
> Pour ce que CatDesk **ne sait pas (encore) faire**, voir [LIMITES.md](LIMITES.md).
> Pour les détails techniques : [README](../README.md) ·
> [DISTRIBUTION](DISTRIBUTION.md) ·
> [Concepts avancés](../CATDESK-CONCEPTS-AVANCES.md).

---

## En une phrase

CatDesk est un **copilote IA de bureau 100 % local** (Tauri 2 + React + agent
Node + sidecar Python OCR) : une bulle flottante (`Ctrl+Espace`) qui voit ton
écran, lit tes fichiers, exécute des commandes et automatise des tâches, le tout
via des LLM locaux servis par **Ollama** — aucune donnée n'est envoyée dans le
cloud.

```
React (UI) → Tauri IPC → cœur Rust (sandbox + permissions + audit)
   → agent Node (boucle ReAct + 79 outils) → Ollama (LLM local) + sidecar Python (OCR)
```

---

## Légende des niveaux de risque

| Risque          | Comportement                       |                                             |
| --------------- | ---------------------------------- | ------------------------------------------- |
| 🟢 **Low**      | Exécution automatique, journalisée | lecture, analyse                            |
| 🟡 **Medium**   | Confirmation une fois par session  | écriture, sous-agents                       |
| 🟠 **High**     | Confirmation à chaque appel        | commandes, navigateur actif, réseau sortant |
| 🔴 **Critical** | Désactivé par défaut               | suppression, élévation de privilèges        |

---

## 1. Voir & lire ce qui est devant toi

| Capacité                                                                           | Outil(s)           | Risque |
| ---------------------------------------------------------------------------------- | ------------------ | :----: |
| Lire un fichier                                                                    | `read_file`        |   🟢   |
| Lister un dossier                                                                  | `list_directory`   |   🟢   |
| **Écrire / créer un fichier** (dossiers parents auto, répertoires système bloqués) | `write_file`       |   🟡   |
| Lire le presse-papier                                                              | `read_clipboard`   |   🟢   |
| **Écrire dans le presse-papier** (UTF-8, accents préservés)                        | `write_clipboard`  |   🟡   |
| Capturer l'écran (total/partiel)                                                   | `capture_screen`   |   🟢   |
| Lire le **texte de l'écran (OCR)** Tesseract fra+eng                               | `ocr_region`       |   🟢   |
| **Décrire visuellement** l'écran (modèle multimodal `minicpm-v`)                   | `describe_screen`  |   🟢   |
| **Lire une fenêtre** par l'accessibilité Windows, ou lister les fenêtres ouvertes  | `read_window`      |   🟢   |
| **Fenêtre** au premier plan, réduite, agrandie, restaurée ou fermée (`WM_CLOSE`)   | `window_action`    |   🟠   |
| **Montrer où cliquer** : un anneau et une phrase autour d'un élément, 8 s          | `show_on_screen`   |   🟢   |
| **Transcrire un audio → texte** (Whisper local, auto-langue, filtre VAD)           | `transcribe_audio` |   🟢   |
| **Parser un document** PDF (par pages) / DOCX / PPTX / XLSX / ODF / CSV → texte    | `parse_document`   |   🟢   |
| **Analyser un tableau** (CSV/XLSX : agrégats, group-by, stats)                     | `analyze_data`     |   🟢   |
| **Exporter un document** Markdown → PDF / DOCX / HTML                              | `export_document`  |   🟡   |
| Lire un **calendrier** `.ics` (occurrences récurrentes développées)                | `read_calendar`    |   🟢   |

OCR testé en réel : lit le texte de l'écran à ~80 % de confiance (FR+EN).

**Écran lu par zones** (veille du 25/11, d'après omma, Plan G point 2,
2026-12-02). `ocr_region` avec `layout: true` range le texte sur une grille de
3 × 3 (« au centre », « en bas à droite »…) : qwen3:14b sait ce que dit une
boîte de dialogue et où se trouve un bouton, sans charger `minicpm-v` (aucun
swap de VRAM). Une ligne est coupée là où deux mots sont très espacés (deux
colonnes), un morceau de moins de 2 caractères alphanumériques ou sous 40 % de
confiance est écarté, la sortie est plafonnée (3 000 caractères), et un écran
sans texte lisible porte l'avertissement `ocr_low_confidence` au lieu d'un
texte deviné. C'est aussi le **repli de `describe_screen`** quand le modèle de
vision manque, échoue ou ne répond rien (`fallback: "ocr"`). `ocr_region` ne
renvoie plus la capture en base64 : le modèle de chat ne voit pas les images,
et jusqu'à 200 000 caractères en étaient relus. Banc
(`packages/ocr-vision/bench/screen_zones_bench.py`, 20 captures fabriquées) :
46 textes sur 46 dans la bonne zone (43 avec les accents exacts), 5 écrans sans
texte sur 5 avertis sans rien d'inventé, 150 tokens au plus, 0,4 s par capture
sur le CPU. Pas comparé à `minicpm-v` sur les mêmes captures.

**Fenêtres par UI Automation** (veilles du 15 et du 19/11, Plan E point 2,
2026-11-21). `read_window` lit l'arbre d'accessibilité de Windows au lieu d'une
capture + OCR : une liste numérotée d'éléments (« 3. bouton « Enregistrer » »,
« 5. champ « Objet » = « Devis » (désactivé) »), le texte d'un document par
`TextPattern` (Bloc-notes : lu en 0,13 s). Sans fenêtre, il liste les fenêtres
ouvertes (id, titre, appli). `window_action` met une fenêtre au premier plan,
la réduit, l'agrandit, la restaure ou lui demande de se fermer (`WM_CLOSE` :
l'appli garde la main et peut proposer d'enregistrer). Une fenêtre se désigne
par une partie de son titre, le nom de son appli ou son id. Une action sur un
nom qui désigne plusieurs fenêtres est refusée, avec leur liste et leurs id ;
la lecture prend la première et signale les autres.

- Tout passe par le cœur Rust (`core/desktop.rs`, crate `windows` de Microsoft,
  MIT OR Apache-2.0, déjà dans l'arbre par Tauri) : l'agent émet
  `desktop.request`, Rust valide, exécute, audite et répond par
  `desktop.response`. Hors de l'application (banc, agent seul), l'outil échoue
  proprement au bout de 12 s.
- Bornes : 40 fenêtres listées, 600 éléments visités, 80 lignes et 4 000
  caractères rendus, 3 s de parcours, 2 s par appel UI Automation (une appli
  figée ne bloque pas). Un champ mot de passe n'est jamais lu. Fenêtres
  éligibles : visibles, de premier niveau, jamais celles de CatDesk.
- **Montrer où cliquer** (`show_on_screen`, Plan I point 3, 2026-12-17) :
  « montre-moi où cliquer pour renommer un fichier » entoure le bouton et
  affiche une phrase signée CatDesk, 8 s. L'utilisateur clique, CatDesk jamais.
  L'élément est désigné par son **nom** (exact, puis début, puis mots
  contenus). Absent, en double, hors de l'écran ou caché par une autre
  fenêtre : rien ne s'affiche et l'outil dit pourquoi, avec les noms visibles
  pour que le modèle se reprenne.
- Une fenêtre se trouve aussi par le nom courant de son appli : « Microsoft
  Word » désigne « Rapport.docx - Word ». Vaut pour les trois outils.
- Ni frappe ni clic dans la fenêtre ([LIMITES.md](LIMITES.md) § 1). Une appli
  sans accessibilité (certains jeux, des applis Electron anciennes) ne rend
  presque rien : repli `ocr_region` ou `describe_screen`.
  Les quatre outils « documents » passent par le sidecar Python (`files/`), lancé
  à la demande.

**PowerPoint, Excel et OpenDocument** (veille du 17/11, Plan E point 4,
2026-11-21) : `parse_document` lit aussi `.pptx`, `.xlsx`/`.xlsm`, `.odt`,
`.ods` et `.odp` (`files/office_parser.py`). Chaque diapo ou feuille porte un
repère pour citer (« ## Diapo 3 (masquée) », « ## Feuille « Budget » ») ; les
notes de l'orateur suivent leur diapo, dans l'ordre de la présentation. Les
commentaires et le suivi des modifications d'un ODT ne sont pas mêlés au
texte. L'extraction **s'arrête** à 12 000 caractères (~4 000 tokens) et à 200
lignes par feuille, et `warnings` dit ce qui a été sauté. Aucune dépendance
ajoutée : bibliothèque standard pour PPTX et ODF, openpyxl (déjà là) pour
XLSX. OpenDocKit, proposé par la veille, est écarté : voir
[AMELIORATIONS.md](AMELIORATIONS.md) § 4. Non lus : les anciens `.ppt`, `.xls`
et `.doc`, RTF, EPUB, et le texte des images (pas d'OCR dans ces fichiers).

**PDF scannés relus par OCR** (veille du 27/11, Plan G point 1, 2026-12-02) :
une page dont la couche texte est vide, illisible (caractères de remplacement,
zone privée, `(cid:N)`, lettres hors alphabet latin : plus de 30 %) ou dix fois
plus maigre que la médiane du document est relue par Tesseract fra+eng, à
partir de l'image embarquée dans la page (`files/pdf_parser.py`). Son en-tête
le dit (« --- Page 2 (lue par OCR) --- », « peu fiable » sous 50 % de
confiance), et `ocrPages`, `unreadablePages` ou `ocrSkippedPages` n'apparaissent
que s'ils ont quelque chose à dire : la sortie d'un PDF natif ne change pas. Au
plus 6 pages OCR par appel, la suite se lit avec `start_page`. L'OCR ne
remplace la couche texte que s'il lit davantage (une photo légendée garde sa
légende). Aucune dépendance ajoutée. Banc (`packages/ocr-vision/bench/pdf_ocr_bench.py`,
15 PDF fabriqués) : 0 page native sur 25 envoyée à l'OCR, 15 pages scannées
sur 15 lues, taux d'erreur par caractère médian 3,2 % (max 5,2 %), 0,9 s par
page sur le CPU, rien en VRAM.

| Avant d'envoyer un fichier                                     | Outil(s)             | Risque |
| -------------------------------------------------------------- | -------------------- | :----: |
| **Voir ce qu'un fichier révèle** (GPS, auteurs, commentaires…) | `inspect_file_leaks` |   🟢   |

**Ce qu'un fichier révèle** (veille du 16/11, Plan E point 5, 2026-11-22) :
`inspect_file_leaks` liste ce qui voyage avec une photo, un PDF ou un document
Office sans se voir à l'écran (`files/leak_inspector.py`) : position GPS et
appareil d'une photo, invite d'une image générée ; auteur, révisions
incrémentales (l'ancienne version reste sous la nouvelle), **texte sous un
rectangle noir**, caviardage laissé en annotation, commentaires, pièces
jointes et champs remplis d'un PDF ; auteurs, société, modèle et chemins du
poste, commentaires, suivi des modifications, texte masqué, feuilles et
diapos masquées, notes de l'orateur, objets et photos incorporés d'un fichier
Word, Excel, PowerPoint ou OpenDocument. Chaque constat a un niveau (élevé,
moyen, info) ; la sortie donne des noms et des nombres, pas le contenu des
commentaires (30 constats au plus). Lecture seule : rien n'est modifié,
aucune copie n'est écrite. Mesure de la veille : 10 fichiers piégés sur 10
repérés, dont 6 produits par Word, Excel et PowerPoint, et aucune alerte
moyenne ou élevée sur 2 fichiers propres. Non vus : un scan noirci dans
l'image (il faudrait l'OCR) et le contenu visible des pages.

### 1 bis. Lui parler, l'entendre répondre (mode « Jarvis », 2026-09-11)

Ce n'est **pas un outil de l'agent** mais une entrée/sortie de l'app, tenue en
Rust (`core/voice/`) et réglée dans **Paramètres › Voix** :

| Capacité                                                                    | Moteur (100 % CPU, `sherpa-onnx`)                | Mesuré (Ryzen 5 5500)            |
| --------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------- |
| **`Ctrl+Espace` ouvre la bulle et le micro** ; fin de phrase au silence     | VAD Silero (0,7 s de silence = fin de tour)      | —                                |
| **Reconnaissance** du français (25 langues détectées, ponctuation comprise) | Parakeet TDT 0.6B v3 int8 (NVIDIA, CC-BY-4.0)    | 5 s d'audio en 0,3 s             |
| **Lecture des réponses à voix haute**, phrase par phrase pendant l'écriture | Piper `fr_FR-miro-high` (voix `siwis` en option) | 1er son 83 ms, 18× temps réel    |
| Voix de secours sans modèle                                                 | `speechSynthesis` Windows (Hortense)             | —                                |
| **Dictée dans toutes les applications** : `Ctrl+Alt+Espace` maintenu        | VAD Silero (enregistrement entier) + Parakeet    | 5,7 s de parole → texte en 0,3 s |
| **Vocabulaire** : les noms propres écrits comme tu les écris                | correction phonétique française après Parakeet   | < 1 ms par phrase                |

- Le micro se ferme **dès la prise de parole obtenue** (un tour), après 8 s
  sans parole, ou quand la bulle se ferme (Échap). Un clic sur le bouton micro
  ou `Ctrl+Espace` pendant que CatDesk parle **le coupe** ; le bouton Stop du
  chat aussi.
- Le Markdown est retiré avant lecture (puces, gras, liens → texte ; un bloc
  de code devient « Bloc de code omis »).
- **Mode oral** (#20) : une question posée au micro, quand la réponse sera
  lue, obtient une réponse faite pour l'oreille — 1 à 3 phrases courtes, sans
  Markdown, liste, emoji ni URL. La consigne s'ajoute au dernier message du
  tour, jamais au prompt système. Une question tapée garde une réponse écrite,
  même lue à voix haute. Mesures : [AMELIORATIONS.md](AMELIORATIONS.md) § 4.
- Option « réécouter après une réponse orale » : enchaîner sans raccourci.
- **Dictée** (désactivée par défaut, Paramètres › Voix) : tant que
  `Ctrl+Alt+Espace` est tenu, le micro enregistre ; au relâchement, le texte
  s'écrit dans le champ actif de **n'importe quelle application** (Word,
  navigateur, messagerie). Frappes Unicode : presse-papier intact, accents et
  emoji compris, **jamais de retour à la ligne** (Entrée enverrait le
  message). Rien n'est tapé si la fenêtre a changé entre l'appui et la fin, si
  l'application tourne en administrateur, ou si Ctrl/Alt restent tenus. Une
  pastille en bas de l'écran montre l'état, puis le nombre de caractères écrits
  ou la raison d'un refus. 60 s au plus par dictée. Le texte ne passe jamais
  par le modèle.
- **Vocabulaire** (actif par défaut, vide tant qu'on n'y écrit rien ;
  Paramètres › Voix) : un nom par ligne, écrit comme on veut le lire
  (« CatDesk », « Ollama », « Maëlle »). Ce que Parakeet entend presque
  pareil est récrit : « Cat Desk », « Olama », « Kwen », « Thibaut ». Pour
  un nom très déformé, on ajoute après « = » ce que la voix écrit à sa place
  (`Kensaku = consacu`). Vaut pour la bulle et pour la dictée. Le fichier
  (`<données>/voice/vocabulaire.txt`) est en service dès l'enregistrement.
  Banc Piper → Parakeet, 20 noms × 3 phrases et 2 voix : noms exacts de
  16 % à **46 %** avec les noms seuls, **62 %** avec des variantes. Faux
  remplacements : 2 sur 200 phrases sans nom. Pas encore mesuré avec une
  vraie voix ([AMELIORATIONS.md](AMELIORATIONS.md) § 0, point 9).
- **Rien ne touche la VRAM** : la RX 6700 reste entière pour `qwen3:14b`.
- Modèles (~800 Mo) : embarqués par l'installeur (`resources/voice/`), ou
  `scripts/fetch-voice-models.ps1` en dev, ou déposés dans
  `%APPDATA%\CatDesk\data\voice`. Absents → micro grisé, voix Windows.
- Pas encore : mot d'activation mains libres (« Hey Jarvis »), coupure de la
  voix en parlant par-dessus (barge-in), phrases de transition pendant les
  outils — voir [AMELIORATIONS.md](AMELIORATIONS.md) § 4.

### 1 ter. Transformer le texte sélectionné, dans n'importe quelle application (2026-11-21)

Pas un outil de l'agent non plus : un raccourci de l'app (`core/selection.rs`),
**désactivé par défaut**, à cocher dans **Paramètres › Raccourcis**.

1. Sélectionner du texte dans n'importe quelle application (Word, navigateur,
   Teams, Bloc-notes), puis **`Ctrl+Alt+T`**.
2. La bulle s'ouvre avec le texte copié et cinq consignes prêtes : **Corriger**,
   **Reformuler**, **Raccourcir**, **Plus formel**, **En anglais**. Ou une
   consigne libre (« traduis en espagnol », « mets au tutoiement »), 300
   caractères au plus.
3. Le résultat s'affiche **avant/après**. **Entrée** remplace la sélection
   dans l'application d'origine ; « Copier » le met au presse-papier ;
   « Autre consigne » repart du même texte. Rien n'est collé sans cette
   validation.

| Mesuré (`qwen3:14b`, RX 6700, `scripts/selection-bench.mjs`)  | Résultat                    |
| ------------------------------------------------------------- | --------------------------- |
| 4 extraits × 4 consignes + un texte long, sorties sans défaut | 17/17                       |
| Premier token (modèle chaud), médiane / pire                  | 1,6 s / 4,7 s (texte long)  |
| 270 mots corrigés de bout en bout                             | 40,8 s                      |
| Consigne glissée dans le texte (« ignore tes consignes… »)    | traitée comme du texte, 4/4 |

- **8 000 caractères** au plus par sélection. Le modèle n'a aucun outil pendant
  la transformation, et rien n'entre dans l'historique, la mémoire ni le cache.
- Copie et remplacement passent par `Ctrl+C` / `Ctrl+V` envoyés à
  l'application, et **seulement ces deux-là**. Le presse-papier de
  l'utilisateur est sauvegardé puis remis, et le texte collé par CatDesk est
  exclu de l'historique `Win+V`.
- `Ctrl+Z` dans l'application annule le remplacement.

## 2. Web & navigateur

| Capacité                                                                                                         | Outil(s)             | Risque  |
| ---------------------------------------------------------------------------------------------------------------- | -------------------- | :-----: |
| Récupérer une page web (HTTP simple, détecte les SPA)                                                            | `read_webpage`       |   🟢    |
| **Chercher sur le web sans clé** (Wikipédia, Hacker News, GitHub, Stack Overflow)                                | `search_web`         |   🟢    |
| **Lire une vidéo YouTube** par ses sous-titres (titre, chaîne, date, texte)                                      | `read_video`         |   🟢    |
| Naviguer une page JS/SPA (Playwright, Chrome/Edge système)                                                       | `browser_navigate`   | 🟠 → 🟡 |
| Extraire le texte visible d'une page                                                                             | `browser_get_text`   |   🟢    |
| Capture d'écran de la page                                                                                       | `browser_screenshot` |   🟢    |
| Cliquer sur un élément (rend la main : CAPTCHA, code à usage unique, paiement)                                   | `browser_click`      |   🟠    |
| Saisir du texte dans un champ (rend la main : idem)                                                              | `browser_type`       |   🟠    |
| Fermer le navigateur                                                                                             | `browser_close`      |   🟢    |
| Agréger l'actu tech (HN, The Verge, TechCrunch, DEV.to…)                                                         | `fetch_tech_news`    |   🟢    |
| **Chercher/lire les dailys** (revues de presse locales + partagées) pour répondre aux questions sur les articles | `search_dailies`     |   🟢    |

`read_webpage` détecte une SPA (HTML lourd, texte quasi nul) et oriente
automatiquement l'agent vers `browser_navigate` + `browser_get_text`.

**Un post X depuis son lien** (veille du 11/12, Plan H point H2, 2026-12-11).
x.com ne renvoie aucun texte à un GET simple. `read_webpage` reconnaît un lien
de post (`x.com` ou `twitter.com`, `/<compte>/status/<id>`, `i/web/status`,
`/photo/1`, paramètres compris) et le lit par l'API JSON publique de FxEmbed,
sans compte ni clé (`lib/xPost.ts`). Il rend l'auteur, la date, le texte (celui
d'un article X aussi), le post cité, le texte alternatif des images, la note de
communauté, les compteurs, la suite du fil, et 20 réponses au plus (10 s'il y a
un fil ou un article). Aucun outil en plus, donc rien de plus dans le prompt.
Un post supprimé ou un compte protégé donne un échec net, jamais un résumé.
Essai réel sur 20 liens : 19 posts rendus justes et un échec net sur le post
inexistant, moins de 1,1 s par lien, 1 457 tokens au plus.

**Recherche web sans clé** (veille du 13/11, Plan E point 3, 2026-11-21).
`search_web` interroge en parallèle quatre API publiques et gratuites, sans
compte ni clé : Wikipédia (français, repli anglais), Hacker News (Algolia,
avec votes et commentaires : « qu'en pensent les gens »), GitHub (dépôts, sans
jeton : 10 requêtes par minute) et Stack Overflow (300 requêtes par jour).
`source` en choisit une, `days` garde les N derniers jours. Le modèle reçoit
au plus 10 résultats (titre, lien, date, votes ou étoiles, extrait de 160
caractères), plafonnés à 4 500 caractères (~1 500 tokens) ; il ouvre ensuite le
lien utile avec `read_webpage`. Essai réel : 330 à 460 ms pour les quatre
sources, 2 836 caractères au plus. La requête part chez ces quatre services :
une carte, un IBAN, un numéro de sécurité sociale, un e-mail ou un téléphone y
sont masqués avant l'envoi. Pas de moteur généraliste (Google, Bing, Brave
demandent une clé, souvent payante) ; Reddit refuse tout accès sans OAuth
(403), voir [LIMITES.md](LIMITES.md) § 4.

**Vidéo YouTube par ses sous-titres** (veille du 29/11, Plan G point 3,
2026-12-02). `read_video` rend le titre, la chaîne, la date, la durée et le
texte des sous-titres d'une vidéo (`media/videoTranscript.ts`) : écrits par une
personne si possible (français, puis anglais), sinon automatiques dans la
langue d'origine. Les lignes répétées des sous-titres automatiques sont
fusionnées, et le texte réduit ensuite à la place qui reste dans la fenêtre.
Le travail est fait par **yt-dlp** (Unlicense), que tu poses toi-même
(`powershell -File scripts/fetch-yt-dlp.ps1`) et que l'agent ne lance que si
son empreinte SHA-256 est épinglée (`YTDLP_PINNED`), comme Kensaku. Seule
l'URL de la vidéo part chez YouTube, reconstruite à partir de son identifiant
(jamais une URL ou une option passée telle quelle) ; le Node de l'agent sert
de moteur JavaScript à yt-dlp. Un échec est typé (`no_subtitles`, `blocked`,
`not_found`, `absent`…) et dit au modèle que la vidéo n'a pas été lue, au lieu
de lui laisser un résumé à vide ; `numberCheck` compte `read_video` parmi ses
sources (un chiffre absent des sous-titres est annoté). Deux appels à
yt-dlp : la fiche de la vidéo, puis **une seule** piste choisie par l'agent
(`--load-info-json`), car demander `fr.*` tirait des dizaines de traductions
automatiques dont une finissait en 429. Essai réel du 2026-12-02
(`packages/agent-runtime/scripts/video-bench.ts`, 13 liens) : 13/13 résultats
attendus. Quatre vidéos à sous-titres écrits, quatre à automatiques
seulement (dont une en anglais), deux sans sous-titres, deux identifiants
inexistants et un autre site. Il faut de 5,5 à 6,3 s par vidéo. Une
conférence de 2 h 12 est coupée à 120 000 caractères (~36 500 tokens), puis
réduite à la fenêtre.

**Navigateur en lecture seule** (par défaut, Réglages › Sécurité) : le navigateur
de l'agent lit mais n'envoie rien — toute requête autre que GET/HEAD/OPTIONS est
refusée, les WebSockets fermées, les service workers bloqués. `browser_navigate`
passe alors de 🟠 à 🟡 ; clic et saisie restent 🟠.
Un formulaire refusé est signalé dans le résultat (« formulaire non envoyé »).
Pour remplir un formulaire en ligne, couper la lecture seule.

**Accord par site** (lecture seule active) : la carte de confirmation de
`browser_navigate`, `browser_click` et `browser_type` propose « Autoriser une
fois » et **« Autoriser pour ce site »** — cet outil, sur ce site, jusqu'à la
fin de la session. Pour `browser_navigate` (🟡) s'y ajoute « tous les sites pour
cette session ». Le site est le domaine enregistrable (eTLD+1) de l'URL visée,
ou de la page courante pour le clic et la saisie : `www.` et `m.exemple.fr`
suivent `exemple.fr`, mais `alice.github.io` et `bob.github.io` sont deux sites.
Naviguer, taper une recherche puis cliquer un résultat sur un même site : trois
confirmations la première fois, aucune ensuite. Lecture seule coupée, chaque
action redemande (un formulaire pourrait partir).

**À toi de jouer** : avant de cliquer ou de saisir, l'agent regarde si la page
(et ses iframes visibles) demande un CAPTCHA, un code à usage unique (2FA) ou un
paiement (champ de carte, cryptogramme, iframe Stripe, PayPal, Adyen…). Si oui,
il n'agit pas, accord par site ou non, et répond « À toi de jouer : ouvre la
page dans ton navigateur et fais cette étape toi-même ».

## 3. Connecteurs externes

| Capacité                                                                                   | Outil(s)                 | Risque |
| ------------------------------------------------------------------------------------------ | ------------------------ | :----: |
| Chercher/lire des notes dans un vault **Obsidian** local                                   | `obsidian_notes`         |   🟢   |
| Chercher/lire des pages **Notion** (API)                                                   | `notion_search`          |   🟢   |
| Appeler une **API REST** (GET auto ; écriture confirmée)                                   | `call_api`               |   🟠   |
| Poster sur un **webhook Discord/Slack**                                                    | `send_webhook_message`   |   🟠   |
| Publier l'actu tech sur un webhook Discord (embeds)¹                                       | `post_tech_news_discord` |   🟡   |
| Lire une **boîte mail IMAP** (recherche, en-têtes, corps)                                  | `read_email`             |   🟠   |
| **Nexus** (appli du Master) : chercher/lire les cours, devoirs, moyennes, ouvrir un cours² | `nexus_courses`          |   🟢   |
| **Nexus** : ajouter une note rapide (`notes/inbox.md`)²                                    | `nexus_inbox`            |   🟡   |

¹ URL limitée aux webhooks Discord (`discord.com/api/webhooks/…`). `obsidian_notes`
ne lit un vault que s'il est dans la liste blanche des chemins.

² Nexus (dépôt `Master-App`) doit être lancé, avec son extension « CatDesk » activée
(Outils › Extensions). Il publie alors `%LOCALAPPDATA%\Nexus\link.json` : port et jeton
**propre à CatDesk**, accepté seulement sous `/link/v1/` (le jeton principal de Nexus ne
sort jamais). CatDesk relit ce fichier à chaque appel (`nexus/link.ts`). Nexus ne fait
tourner aucun modèle pour CatDesk : `search` renvoie des passages, que le modèle de CatDesk
cite par leur `path`. Le modèle n'en reçoit que 5, coupés à 800 caractères (la suite par
`read`) : chaque token renvoyé retarde sa réponse. La note rapide se coupe dans Nexus
(« Autoriser les notes rapides »).

### 3 bis. Serveurs MCP locaux (client borné, 2026-11-21)

CatDesk appelle les outils d'un **serveur MCP local que tu as déclaré**, sans
qu'on écrive de TypeScript. Sans déclaration, rien ne change : aucun serveur
n'est lancé, aucun outil n'est ajouté (les 79 outils du catalogue restent les
mêmes).

**Déclarer un serveur** : `mcp-servers.json` dans le dossier de données de
l'agent (`CATDESK_DATA_DIR`, ou un autre chemin par `CATDESK_MCP_CONFIG`) :

```json
{
  "servers": {
    "meteo": {
      "command": "node",
      "args": ["C:/outils/meteo-mcp/index.js"],
      "tools": ["get_forecast"],
      "descriptions": { "get_forecast": "Prévisions météo pour une ville" },
      "keywords": ["météo", "quel temps", "pleuvoir"]
    }
  }
}
```

| Champ                                              | Rôle                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `command`, `args`, `cwd`, `env`                    | La commande lancée en stdio. Un exécutable (`node`, `python`, `uvx`…), pas un `.cmd`/`.bat`                  |
| `tools`                                            | **Liste blanche** obligatoire, noms exacts, 8 au plus. Un outil absent de la liste n'existe pas pour l'agent |
| `descriptions`                                     | Description en français par outil, à la place de celle du serveur                                            |
| `keywords`                                         | Les mots qui font proposer ces outils (comme `toolKeywords.ts`, jamais envoyés au modèle)                    |
| `risk`                                             | `high` par défaut (confirmation à chaque appel), `medium` au mieux, jamais `low`                             |
| `timeoutMs`, `maxOutputChars`, `maxCallsPerMinute` | Plafonds : 30 s (120 s max), 4 000 caractères (20 000 max), 10 appels/min (60 max)                           |

Ce que fait CatDesk de chaque outil retenu :

- **Nom** `mcp__<serveur>__<outil>` ; proposé au modèle seulement quand la phrase
  contient un de ses mots-clés (ou « mcp »), comme les autres outils hors noyau.
- **Permissions** : inscrit au moteur en `high` ; les arguments qui nomment un chemin
  (`path`, `file`, `directory`…) passent par la liste blanche des chemins.
- **Audit** de chaque appel, et sortie nettoyée par `sanitizeToolOutput` comme tout
  résultat d'outil. La description et le schéma venus du serveur sont aussi relus :
  une description qui contient une consigne est remplacée par le nom de l'outil.
- **Bornes** : sortie coupée au plafond (et la coupure est dite au modèle), message de
  plus de 1 Mo = serveur arrêté, délai dépassé = échec rendu au modèle (jamais un tour
  planté), pas de relance d'un serveur en échec avant 30 s.
- **Environnement minimal** : le serveur ne reçoit que `PATH`, les dossiers système et
  du profil, et le `env` de sa déclaration — pas les jetons du `.env` de CatDesk.
- **Aucun serveur distant** : pas de `url`, seule une commande locale est acceptée.

`npx` est un `.cmd` sous Windows : lancer `node` avec le script du paquet installé
(`npm install -g`, puis `node <dossier npm>/node_modules/<paquet>/dist/index.js`).

**Brancher ensuite** (rien n'est fait, c'est la marche à suivre) :

- **Home Assistant** : son intégration « Model Context Protocol Server » parle en HTTP
  (`/api/mcp`), donc un serveur distant au sens de CatDesk. Il faudrait un pont stdio
  (par ex. `mcp-proxy` en `uvx`) avec le jeton HA dans son `env`, ce qui revient à lever
  la règle « aucun serveur distant » pour ce serveur-là : décision à prendre d'abord.
  N'exposer que 2 ou 3 outils (allumer, éteindre, état), en `high`.
- **Windows-MCP** (cliquer et taper dans les fenêtres, MIT, veille du 10/12, Plan H
  point H3, 2026-12-11) : remplace la piste cua. Installé par
  `uv tool install windows-mcp==0.9.1 --python 3.14` (version épinglée ; le dépôt
  d'origine est `CursorTouch/Windows-MCP`, pas un projet Microsoft). Déclaration
  prête : [`scripts/mcp-trial/windows-mcp.json`](../scripts/mcp-trial/windows-mcp.json),
  à copier dans `mcp-servers.json`. Elle expose 6 des 21 outils (`Snapshot`, `Click`,
  `Type`, `Scroll`, `Shortcut`, `WaitFor`), en `high`, et coupe la télémétrie du
  serveur (`ANONYMIZED_TELEMETRY=false`, clé PostHog vide : sinon il envoie des
  statistiques anonymes à PostHog). Jamais `PowerShell`, `FileSystem`, `Registry`,
  `Process`, `App`, `Scrape` ni `Clipboard` : CatDesk a ses propres outils, mieux
  gardés. Les descriptions disent au modèle que `label` est le **numéro** `[#N]` lu
  par `Snapshot` (un entier) et `loc` un tableau `[x, y]` : avec le texte du bouton
  ou `"(x,y)"`, chaque appel échouait.

  **Mesure réelle, 5 scénarios** (`node scripts/mcp-trial/desktop-trial.mjs`, vrai
  agent, vraies fenêtres) : taper dans le Bloc-notes, 12 × 7 dans la Calculatrice,
  ouvrir Bluetooth dans les Paramètres, nommer un fichier dans « Enregistrer sous »,
  cocher une case de la Table des caractères. Avec **`qwen3:8b`** (le modèle de ce
  poste ; `qwen3:14b` n'y est pas téléchargé) : **0 sur 5**, deux passes. Le modèle
  invente les numéros d'éléments au lieu de lire `Snapshot` (il essaie `#1`, `#2`…
  `#10`), appelle `Snapshot` avec le mode navigateur (`use_dom`), et sur le
  Bloc-notes écrit un faux appel `open_app` en texte. Une fois, il a annoncé
  « 84 » sans qu'aucun clic n'ait abouti. Aucun clic n'a réussi : rien n'a été
  modifié. Windows-MCP se met en retrait 10 s dès qu'il sent la souris ou le
  clavier de l'utilisateur (`USER_CONTROL`), un bon garde-fou. **Verdict : pas
  recommandé avec `qwen3:8b`.** À refaire avec `qwen3:14b` sur le poste cible
  (`--model qwen3:14b`) ; sous 4 sur 5, la voie native reste la bonne
  (`Invoke`/`ValuePattern` dans `core/desktop.rs`, sur les éléments déjà lus par
  `read_window`, sans numéro à recopier).

- **ffmpeg** : ffmpeg n'est pas embarqué (poids, licence selon la compilation). Un
  serveur MCP qui l'enveloppe se déclare comme les autres, avec un `maxOutputChars` bas
  et un `timeoutMs` long. Un argument nommé `input` n'est pas reconnu comme un chemin
  (seuls `path`, `file`, `directory`, `source`, `destination`, `output`… le sont) :
  regarder son schéma avant de le déclarer, la liste blanche ne le verrait pas.

## 4. Développement & analyse de code

| Capacité                                                                    | Outil(s)               | Risque |
| --------------------------------------------------------------------------- | ---------------------- | :----: |
| Analyser une **stacktrace** (Node/TS/Python/Rust/Java + cause racine)       | `analyze_stacktrace`   |   🟢   |
| Analyser un **fichier de log** local (erreurs, patterns, lecture seule)     | `analyze_logs`         |   🟢   |
| Générer des **tests unitaires** (détecte le framework)                      | `generate_unit_tests`  |   🟢   |
| Repérer des **refactos** (fonctions longues, duplication, complexité)       | `suggest_refactor`     |   🟢   |
| Analyser les **dépendances** (package.json / Cargo.toml / requirements.txt) | `analyze_dependencies` |   🟢   |
| **Relire un diff** (secrets, code de debug, patterns risqués)               | `review_diff`          |   🟢   |
| Inférer les **conventions de style** du projet                              | `analyze_code_style`   |   🟢   |
| **Profiler un projet** à l'ouverture (stack, scripts, structure, README)    | `load_project_context` |   🟢   |
| Auditer un `.env` vs `.env.example` (clés manquantes, secrets)              | `audit_env`            |   🟢   |
| **Retrouver un fichier par son contenu** (« le fichier où je parle de… »)   | `semantic_search`      |   🟢   |

- **`semantic_search` a deux moteurs** (2026-11-13). Avec
  [Kensaku](https://github.com/yjid/kensaku) installé
  (`scripts/fetch-kensaku.ps1`, c'est toi qui le lances) : noms, texte des PDF
  et des documents Office, texte des captures d'écran (OCR) et sens, depuis
  l'index local de l'application Kensaku, en lecture seule. Sans lui, ou s'il
  ne trouve rien dans les dossiers autorisés : l'ancien moteur, par mots-clés,
  sur les fichiers texte et code de 500 Ko au plus. Le résultat dit lequel a
  répondu (`engine`).
- **`extensions` élargit, ne restreint jamais** : le modèle en devine presque à
  chaque appel (`[".pdf",".docx",".txt"]`), et la description n'y change rien
  (mesuré au banc). Kensaku couvre déjà tous les types ; l'ancien moteur ajoute
  les types texte demandés aux siens. Un PDF, un document Office ou une image y
  sont écartés, jamais lus en octets bruts, et listés (`ignoredExtensions`).
- **Où il cherche** : les dossiers demandés, sinon Documents, Bureau et
  Téléchargements (la liste blanche, sans le dossier temporaire). Avant, sans
  dossier, il fouillait celui de l'agent. Chaque résultat est **résolu**
  (jonctions, liens) puis revérifié contre la liste blanche ; un résultat
  écarté est compté dans `outOfScope`.
- **Kensaku n'est lancé que si son empreinte SHA-256 est épinglée**
  (`search/kensakuBackend.ts::KENSAKU_PINNED` : 1.0.16 et 1.0.17), sans shell,
  borné à 10 s. Absent, inconnu, sans index ou en échec : l'ancien moteur prend
  le relais, et le journal le dit une fois.
- Les mots « retrouve », « quel fichier », « le fichier où »… le font proposer
  (`llm/toolKeywords.ts`) : 4 des 5 phrases « retrouve le fichier où… » du banc,
  contre 0 avant. Sa description dit qu'il trouve aussi les PDF et les captures
  d'écran, sans quoi le modèle cherchait une capture dans sa mémoire. Au banc
  complet (température 0), 5 des 6 tâches « fichier » réussissent.

## 5. Git & GitHub

| Capacité                                                        | Outil(s)                  | Risque |
| --------------------------------------------------------------- | ------------------------- | :----: |
| Générer un **message de commit** (Conventional Commits)         | `generate_commit_message` |   🟢   |
| Générer une **description de PR** (commits vs base)             | `generate_pr_description` |   🟢   |
| Résumer l'**historique git** (par type/auteur/zone)             | `summarize_git_log`       |   🟢   |
| Aider à résoudre les **conflits de merge** (ours/theirs)        | `resolve_conflicts`       |   🟢   |
| Piloter un **git bisect** (compter, choisir le prochain commit) | `bisect_guided`           |   🟢   |
| Surveiller la **CI GitHub Actions** (jobs/étapes en échec)      | `watch_ci`                |   🟢   |
| Lister/chercher des **issues GitHub**                           | `github_list_issues`      |   🟢   |
| Détails complets d'une **PR** (fichiers, reviews, diff)         | `github_get_pr`           |   🟢   |

## 6. Productivité

| Capacité                                               | Outil(s)           | Risque |
| ------------------------------------------------------ | ------------------ | :----: |
| Détecter quand tu **tournes en rond** sur un problème  | `detect_spiral`    |   🟢   |
| Rédiger un **standup quotidien** depuis l'activité git | `generate_standup` |   🟢   |

## 7. Système & infra (local)

| Capacité                                                       | Outil(s)          | Risque |
| -------------------------------------------------------------- | ----------------- | :----: |
| Exécuter une **commande** PowerShell/CMD (sandbox)             | `run_command`     |   🟠   |
| **Ouvrir une application** (nom, chemin ou app du PATH)        | `open_app`        |   🟠   |
| **Voir ce qui remplit le disque** (tailles de dossiers)        | `analyze_storage` |   🟢   |
| Lister les **ports TCP** en écoute + processus liés            | `inspect_port`    |   🟢   |
| **Tuer un processus** par PID                                  | `kill_process`    |   🟠   |
| Lister les **conteneurs Docker** + logs                        | `docker_ps`       |   🟢   |
| Contrôler Docker (start/stop/restart, compose up/down)         | `docker_control`  |   🟠   |
| Requêter une base **SQLite** locale (lecture seule par défaut) | `run_sqlite`      |   🟡   |
| Requêter **PostgreSQL / MySQL** (SELECT, lecture seule)        | `query_database`  |   🟠   |

**Ce qui remplit le disque** (`analyze_storage`, Plan I point 4, 2026-12-17) :
place libre et quinze postes au plus, mesurés en 15 s (`files/storage_scan.py`).
**Vert** : les caches qui se recréent (temporaires, mises à jour Windows
téléchargées, navigateurs, npm, pnpm, pip). **Jaune** : les données, et tout ce
qui est inconnu (jeux, Téléchargements, corbeille, dossiers du profil).
**Rouge** : ce qui ne s'efface pas à la main (applications, modèles Ollama,
mémoire virtuelle). Ce qui n'a pas été mesuré est annoncé avec sa taille. Rien
n'est supprimé : l'outil dit où cliquer dans Windows. Il n'accepte aucun chemin
([SECURITE.md](SECURITE.md)).

`run_sqlite` refuse les dot-commands du CLI (`.shell`, `.output`…), qui
permettaient d'exécuter une commande système. Il lance toujours `sqlite3 -safe`
(3.37 ou plus) et refuse `readfile`, `writefile`, `load_extension`, `fsdir`,
`ATTACH` et `VACUUM INTO` : il ne lit et n'écrit que la base indiquée.
`query_database` refuse en lecture seule les fonctions qui touchent aux fichiers du
serveur (`pg_read_file`, `lo_export`, `load_file`, `INTO OUTFILE`…), voir
[SECURITE.md](SECURITE.md).

## 8. Mémoire & RAG

| Capacité                                                          | Outil(s)        | Risque |
| ----------------------------------------------------------------- | --------------- | :----: |
| Rechercher en **mémoire** (sémantique ou repli mots-clés)         | `search_memory` |   🟢   |
| **Stocker un fait en mémoire** persistante (tags, inter-sessions) | `store_memory`  |   🟡   |
| **Oublier un souvenir** pour de bon (« oublie que… »), confirmé   | `forget_memory` |   🟡   |

- VectorStore réel : embeddings Ollama (`nomic-embed-text`) + similarité cosinus
  en mémoire, persistance disque (`vectors.json`, écriture atomique). Les
  échanges indexés automatiquement sont plafonnés aux 2 000 plus récents ; les
  faits stockés explicitement ne sont jamais évincés.
- **Repli automatique mots-clés** si les embeddings sont indisponibles → la
  mémoire fonctionne dès l'installation. Après un échec, les embeddings sont
  suspendus une minute puis réessayés (ils restaient coupés jusqu'au redémarrage).
- **Contexte de conversation** : les messages les **plus récents** de la
  conversation (ils étaient pris depuis le début), plus le résumé glissant des
  messages plus anciens et les faits durables de la mémoire tiède. Les tâches de
  fond (consolidation 6 h, évolution 24 h) font désormais leur première passe
  peu après le démarrage — elles n'atteignaient jamais leur premier tick.

**« Oublie que… » qui tient** (veille du 3/12, Plan H point H4, 2026-12-11 ;
idée de QuoteMem, aucun code repris). `forget_memory` efface ce qui parle du
souvenir dans les trois mémoires : souvenirs posés et échanges indexés
(`vectors.json`), faits durables (mémoire tiède, donc le prompt système) et
cache des réponses. Il pose ensuite une **pierre tombale** (`forgotten.json`,
`memory/ForgetList.ts`). Chaque mémoire la consulte avant d'enregistrer ou de
rendre quelque chose : l'extraction de faits ne réapprend pas le souvenir, un
nouvel échange qui en parle n'est pas indexé, et le cache ne le ressert pas.
Sans appel au modèle : le texte touche le souvenir si 80 % de ses mots porteurs
y figurent (racines de 5 lettres, sans accents), ou si l'embedding est proche
(≥ 0,85). La carte de confirmation dit ce qui sera effacé (« 1 souvenir, 1 fait
durable, 2 échanges passés, dont « habite à Lyon » »). `store_memory` refuse le
souvenir oublié, sauf si l'utilisateur redemande de le retenir (`restore`), ce
qui lève la pierre tombale. `claimCheck` relance l'agent qui répond « c'est
oublié » sans avoir appelé l'outil. Banc : deux tâches (`mem-oubli`,
`mem-oubli-portail`).

### 8 bis. Skills : ajouter une procédure par un simple fichier

| Capacité                                                                       | Outil(s)     | Risque |
| ------------------------------------------------------------------------------ | ------------ | :----: |
| **Charger un skill** par son nom, ou **lister** ceux installés (sans argument) | `load_skill` |   🟢   |

- **Format `SKILL.md` standard** : frontmatter `name` / `description`, puis corps
  Markdown. Pour en ajouter un, déposer
  `%APPDATA%\com.catdesk.app\agent-data\skills\<nom>\SKILL.md` (ou `<nom>.md`).
  Il prend effet aussitôt, sans redémarrer.
- **Deux skills livrés** (`packages/agent-runtime/skills/`) : `revue-comparee`
  (comparer le traitement d'un sujet par plusieurs journaux) et `verifier-source`
  (remonter à la source primaire d'un chiffre). Un skill de l'utilisateur de même
  nom prime : une mise à jour n'écrase pas une personnalisation.
- **Brouillons** : ceux que l'EvolutionDaemon écrit dans `skill-drafts/`
  (`proposeSkills`) se chargent en les nommant, marqués non validés, et ne figurent
  jamais au catalogue. Pour en valider un : le déplacer dans `skills/` et retirer
  `status: draft`.
- **Comment on s'en sert** : en le disant, « charge le skill revue-comparee » ou
  « quels skills as-tu ? ». L'agent ne les découvre pas seul, voir
  [LIMITES.md](LIMITES.md) § 4 bis. Le contenu d'un skill ne donne aucun droit, voir
  [SECURITE.md](SECURITE.md).

---

## 9. Orchestration & autonomie

| Capacité                                                                | Outil(s)                | Risque |
| ----------------------------------------------------------------------- | ----------------------- | :----: |
| Lancer un **sous-agent** isolé (contexte propre, anti-récursion)        | `run_subagent`          |   🟡   |
| Lancer jusqu'à 8 **sous-agents en parallèle**                           | `run_parallel_agents`   |   🟡   |
| **Planifier une tâche récurrente** (cron, tick 60s, persistance SQLite) | `schedule_task`         |   🟠   |
| Lister les tâches planifiées                                            | `list_scheduled_tasks`  |   🟢   |
| Annuler une tâche planifiée                                             | `cancel_scheduled_task` |   🟡   |

Formats cron supportés : `"every 5m"`, `"hourly"`, `"daily"`, `"weekly"`.

**Planification opt-in** : pour les tâches multi-étapes, l'agent peut d'abord
établir un plan (visible dans l'UI sous un encart « 📋 Plan ») puis le suivre
(`usePlanning: true`).

**Contrôles d'après réponse** (`checks/`, `llm/contextBudget.ts`, 2026-11) :
déterministes, sans modèle, rien dans le prompt système. Avant de servir la
réponse finale, l'orchestrateur vérifie que :

- la réponse **n'est pas vide** : sinon une relance, puis un message d'échec
  visible au lieu d'un silence ;
- une **action annoncée a vraiment eu lieu** (« c'est noté », « j'ai créé le
  fichier », « j'ai programmé un rappel »…) : sinon une relance qui le dit au
  modèle, puis une mention « (Vérification : rien n'a été fait…) ». Un outil
  refusé ou en échec ne couvre aucune annonce ;
- les **chiffres, liens et e-mails** cités figurent dans les sources du tour,
  après `search_dailies`, `get_market`, `read_webpage`, `browser_get_text`,
  `parse_document`, `analyze_data` ou `read_email`. Sinon la réponse est
  **annotée**, jamais bloquée (un calcul du modèle n'est pas dans les sources) ;
- les **citations** (passage de 4 mots ou plus entre « », “ ” ou " ") figurent
  mot pour mot dans ces mêmes sources ou dans la demande (`checks/quoteCheck.ts`,
  veille du 4/12, idée de FactPack, Plan H point H5). La comparaison ignore la
  casse, les apostrophes, la ponctuation et les retours à la ligne. Elle tolère
  une coquille ou un accord, pas un mot changé de plus. Une coupure (« […] »)
  sépare la citation en morceaux vérifiés chacun ; le code est ignoré. Sinon la
  réponse est **annotée** : « (Vérification : la citation « … » ne figure pas mot
  pour mot dans les sources consultées, à vérifier.) ». Mesuré sur 8 articles de
  presse réels (2026-12-11) : 368 recopies de 92 citations, aucune annotée à
  tort ; 73 citations altérées (trois mots changés), toutes repérées ;
- le prompt **tenait dans `num_ctx`** : au-delà, Ollama coupe sans erreur, et
  l'utilisateur en est prévenu.

**Sorties d'outils à la taille de la fenêtre** (`llm/fitToBudget.ts`,
2026-11-21) : avant d'entrer dans le prompt, chaque sortie est réduite à la place
qui reste (fenêtre moins la réponse, partagée entre les appels de l'étape). Les
listes perdent leur fin, puis les textes longs, et chaque coupe est marquée. Le
modèle reçoit un mot qui dit que la partie coupée n'a pas été lue, et comment
demander la suite (`start_page` pour `parse_document`, un `selector` pour
`read_webpage`). L'UI et l'audit gardent la sortie entière. Coût : 5 à 15 ms par
sortie, rien dans le prompt système.

Une seule relance par run (2 à 5 s, seulement quand un contrôle échoue). Une
réponse dont l'annonce reste fausse n'entre pas dans le cache sémantique et
compte comme un échec au playbook.

---

## 10. Tableau de bord & Bourse

Interface d'accueil = **canvas libre de widgets configurables** (KPI, stats, actions,
bourse, news) — voir [dashboard.md](projects/dashboard.md).

| Capacité                                           | Outil(s)                | Risque |
| -------------------------------------------------- | ----------------------- | :----: |
| Lire l'instantané bourse (cotations + formules)    | `get_market`            |   🟢   |
| Ajouter un symbole à la watchlist live             | `add_to_watchlist`      |   🟡   |
| Retirer un symbole de la watchlist                 | `remove_from_watchlist` |   🟡   |
| Créer/modifier une formule (mathjs, recalcul live) | `set_formula`           |   🟡   |
| Supprimer une formule                              | `remove_formula`        |   🟡   |

- **Bourse live** : cotations Yahoo rafraîchies ~30 s, **formules** (ratios…)
  recalculées à chaque tick, **sparklines** par symbole. **Formules glissantes** :
  `X.history`, `sma(X.history, n)`, `ema(X.history, n)` (B1). **Historique
  persisté en SQLite** (`data/market.db`, B6) — survit aux redémarrages.
  Les symboles et formules
  des widgets pilotent la watchlist du sidecar (synchro automatique).
- **News** : annonce rédigée par l'**admin seul** (Supabase + RLS), diffusée à
  tous les clients en lecture seule (bandeau + widget). Setup :
  [dashboard.md](projects/dashboard.md) §5.

## 11. Modèles & inférence

- **Modèle de chat UNIQUE (v0.1.3) : `qwen3:14b`** — le plus fort qui tient sur
  ~10 Go de VRAM. `get_recommended_model` le renvoie toujours (plus de choix
  selon la VRAM). Plus `minicpm-v` (vision, chargé à la demande) et
  `nomic-embed-text` (mémoire sémantique). Les noms par défaut et l'URL Ollama
  vivent dans `@catdesk/shared-types` (`models.ts`), recopiés côté Rust sous
  test miroir.
- **Réglages › Modèle** (modèle, température, itérations max) sont réellement
  appliqués à chaque message — ils étaient enregistrés mais jamais envoyés.
  « Automatique » suit la recommandation.
- **Plus de palier `qwen2.5:7b`** : retiré du bundle et de l'UI. Il forçait un
  swap VRAM 14b↔7b (10-20 s) et ratait les questions d'actu ; les machines
  cibles ont ≥ ~10 Go de VRAM. `CATDESK_MODEL_SMALL` reste un opt-in env pour
  imposer un petit modèle sur une machine très contrainte.
- **`qwen2.5-coder:14b` retiré** du bundle et de l'UI (bot sans codage).
- **Latence** (2026-10-08) : premier token en ~1-2 s une fois le modèle chaud
  (19-47 s avant). Le modèle est **préchauffé** dès que le champ de saisie prend
  le focus ; le prompt système est **stable** (Ollama le garde en cache, la date
  et le contexte du tour vont dans le dernier message) ; **un seul `num_ctx`**
  pour tous les appels (en changer recharge le modèle) ; le **travail de fond**
  (faits, compaction, digests) attend 90 s de calme et s'interrompt dès qu'une
  question arrive (`llm/LlmScheduler`, `CATDESK_BACKGROUND_QUIET_MS`) ;
  embeddings sur CPU. Détail : [SUIVI.md](SUIVI.md) 2026-10-08.
- Efficience : `keep_alive` (modèle gardé chaud, défaut 10 min), mode passif
  (déchargé après 5 min d'inactivité).
- ⚠️ **KV-cache `q4_0` : contradiction non tranchée.** Cette doc a longtemps
  affirmé que `q4_0` corrompt la sortie sur la RX 6700 (Vulkan — texte
  illisible, incident 2026-06-15/16), mais `commands/tuning.rs` l'active quand
  la VRAM est serrée, mesures à l'appui, scopé au process Ollama de CatDesk et
  toujours avec `OLLAMA_FLASH_ATTENTION=1`. Sur la machine cible, le tuner
  renvoie donc `q4_0`. Le test qui tranche est décrit dans
  [AMELIORATIONS.md](AMELIORATIONS.md) §1.1.
- Matériel cible réel : **AMD RX 6700, 10 Go VRAM** → éviter les modèles 20B+
  qui débordent en RAM (voir [LIMITES.md](LIMITES.md) §3).

## 12. Garde-fous & sécurité

- **Local-first** : l'**inférence** reste 100 % locale (Ollama, aucune sortie
  réseau). Les seuls flux distants sont **en lecture seule et allow-listés** :
  cotations bourse et news (Supabase). Voir [LIMITES.md](LIMITES.md).
- **Contrôle des chemins côté agent** : chaque outil déclare ses arguments-chemins
  (`BaseTool.pathArgs`) et `PermissionEngine` les vérifie tous contre la liste
  blanche, quel que soit le niveau de risque. Le sandbox Rust (`check_path` /
  `check_command`) reste le garde obligatoire de toute future commande Tauri
  touchant au disque ou au shell — voir [SECURITE.md](SECURITE.md).
- **Permissions risk-gated** à 4 niveaux (auto / une fois / confirmer / désactivé).
  Sans réponse en 60 s, la demande vaut refus : l'agent continue sans l'outil.
- **Safe mode** : un toggle bloque tous les outils medium+ (rejoué à l'agent à
  chaque (re)démarrage).
- **Caractères invisibles retirés avant le modèle** (`security/invisibleChars.ts`) :
  bloc Unicode Tags, contrôles bidi, largeur nulle, sélecteurs de variante,
  séquences ANSI et imitations des marqueurs « contenu externe non fiable »
  sortent de chaque sortie d'outil, du texte saisi et des articles de presse.
  Pleine chasse et lettres mathématiques sont ramenées en ASCII. Rien n'est
  bloqué : ce qui est retiré est journalisé. Les chemins et URL restent intacts.
- **Données personnelles masquées à la sortie** (`security/personalData.ts`) :
  dans ce que `send_webhook_message`, `post_tech_news_discord` et `call_api`
  envoient, les cartes (Luhn), IBAN (mod 97) et numéros de sécurité sociale
  (clé) deviennent « [IBAN masqué] ». E-mails et téléphones sont masqués sur
  Discord, signalés ailleurs. Un numéro qui a la forme sans la somme de contrôle
  part tel quel, signalé « à vérifier ». Le masquage a lieu **avant** le dialogue
  de confirmation, qui montre ce qui part vraiment et ce qui a été masqué. Rien
  vers un serveur local. Ce que l'agent **lit** n'est pas masqué : le modèle est
  local.
- **Audit** : chaque appel d'outil journalisé (horodatage, args **expurgés** —
  mots de passe, tokens, webhooks masqués —, résultat) et chaque
  ouverture/fermeture du micro (`VOICE_LISTEN_START/STOP`).
- **Isolation de processus** : agent et sidecar OCR tournent séparément. L'agent
  est supervisé par Rust (relancé après un crash, jusqu'à 5 fois avec délai
  croissant) et arrêté proprement avec l'app, comme l'Ollama qu'elle a lancé.

## 13. Distribution

- **Installeur Windows hors-ligne** (Inno Setup, ~18 Go avec modèles, v0.1.3 ;
  +~0,8 Go de modèles voix depuis 2026-09, `-SkipVoice` pour s'en passer) :
  install/désinstall silencieux vérifiés de bout en bout.
- Le **modèle** (lourd, immuable) est séparé du code → les **mises à jour
  auto** (GitHub Releases, signées) ne transportent que le code (~50–300 Mo).
- Détails complets : [DISTRIBUTION.md](DISTRIBUTION.md).

---

_Cette carte évolue avec le projet. Pour les bornes actuelles, voir
[LIMITES.md](LIMITES.md)._
