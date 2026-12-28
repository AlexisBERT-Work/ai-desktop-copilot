# CE QUE CATDESK NE SAIT PAS (ENCORE) FAIRE

> Pendant de [CAPACITES.md](CAPACITES.md). À jour au **2026-12-17**.
> Liste honnête des bornes actuelles, pour ne pas survendre l'outil.

---

## 1. Actions que l'agent ne sait pas faire

Ces actions n'existent ni comme outil, ni comme fiche de permission — l'agent ne
peut pas les appeler, et rien n'est « à moitié câblé ».

| Action manquante                         | Contournement actuel                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Déplacer, redimensionner une fenêtre** | `window_action` : premier plan, réduire, agrandir, restaurer                                 |
| **Cliquer ou taper dans une fenêtre**    | `show_on_screen` montre où cliquer ; `browser_click` / `browser_type`, navigateur uniquement |
| **Supprimer un fichier**                 | volontairement absent                                                                        |
| **Élever les privilèges (admin)**        | volontairement absent                                                                        |

**Fermer une fenêtre** et la **lire** sans capture sont comblés depuis le
2026-11-21 (`read_window`, `window_action`, par UI Automation, voir
[CAPACITES.md](CAPACITES.md) § 1). La fermeture est une demande (`WM_CLOSE`) :
une appli qui ouvre « Enregistrer les modifications ? » attend la réponse de
l'utilisateur, et une appli lancée en administrateur refuse la demande d'un
processus normal (le message le dit). Une appli sans accessibilité ne rend
presque rien à la lecture : repli `ocr_region`.

`show_on_screen` ne montre que ce qui est **déjà visible** : pas une commande
dans un menu fermé, ni un élément plus bas dans une page. Un nom porté par
plusieurs éléments n'est pas montré. Si la fenêtre bouge pendant les 8 s,
l'anneau reste où il était.

Suppression de fichier et élévation de privilèges sont des **absences
délibérées**, pas des trous à combler : le niveau de risque `critical` existe
dans le moteur de permissions pour qu'un tel outil, s'il arrivait un jour, soit
désactivé par défaut plutôt que rajouté après coup. Aucun outil n'est
aujourd'hui classé `critical`.

> Note historique : cette section décrivait jusqu'en août 2026 quatre outils
> (`close_window`, `send_keys`, `delete_file`, `run_as_admin`) comme « ayant une
> fiche de permission mais pas d'implémentation ». Ces fiches n'existent nulle
> part dans `permissions.ts` — la section entière reposait sur une prémisse
> fausse.

## 2. Plateforme

- **Windows uniquement** pour l'instant. Pas de build Linux/macOS (prévu V2).
- Dépend de **WebView2** (préinstallé sur Windows 11). WebView2 n'implémente
  pas `SpeechRecognition` (l'API existe mais ne renvoie jamais rien) — c'est
  pour ça que la reconnaissance vocale est native, en Rust.

## 3. Modèles & matériel

- **Pas de modèles cloud** par design (OpenAI/Anthropic optionnels = roadmap V2).
  Tout est local → la qualité plafonne au meilleur modèle qui tient en VRAM.
- Sur le **GPU cible (AMD RX 6700, 10 Go VRAM)** : éviter les modèles 20B+
  (ex. Devstral 24B) qui débordent sur la RAM et tournent 5-10× plus lentement.
- Le local **ne bat pas le cloud** sur les refactos multi-fichiers cross-repo les
  plus durs. Il couvre ~80 % du travail quotidien (édits, fixes, tests, explication).
- Les **poids du modèle sont figés** : il ne « s'améliore » pas seul. Seul le
  système autour apprend — mémoire warm, playbook et EvolutionDaemon sont
  **câblés** (voir [Concepts avancés](../CATDESK-CONCEPTS-AVANCES.md) §3, §8),
  mais les propositions d'évolution restent à valider par l'humain.
- **La voix tourne sur CPU, pas sur GPU** — par nécessité (pas de CUDA sur
  AMD, VRAM déjà prise par `qwen3:14b`). Conséquence mesurée le 2026-09-11 sur
  le Ryzen 5 5500 : les synthèses récentes de meilleure qualité (**Pocket TTS
  français 24 couches, Kokoro**) sont **plus lentes que le temps réel**
  (RTF 1,3–1,4) et bégaieraient ; seul Piper tient (RTF 0,05). Remesuré le
  2026-11-22 : le Pocket français 6 couches passe sous le temps réel (RTF
  0,4), mais son premier son arrive après ~1 s, contre 0,25 s pour Piper
  ([AMELIORATIONS.md](AMELIORATIONS.md) § 4). Même verdict
  côté reconnaissance pour Kyutai STT / Voxtral (GPU obligatoire). Sur une
  machine à GPU NVIDIA, ces choix seraient à rouvrir.
- **La voix n'a pas de mot d'activation** : il faut `Ctrl+Espace` ou le bouton
  micro. Et CatDesk ne se laisse pas encore couper en parlant par-dessus
  (barge-in) — le haut-parleur repasserait dans le micro sans annulation
  d'écho. Voir [AMELIORATIONS.md](AMELIORATIONS.md) § 4.
- **Le mode oral a ses bornes** (2026-11-22) : il ne vaut que pour une
  question posée au micro avec la lecture active ; une question tapée reçoit
  une réponse écrite, même lue à voix haute. Après un gros résultat d'outil
  (actus tech), la réponse reste souvent une liste, lue sans ses puces mais
  longue. Chaque tour oral coûte 0,2 à 0,4 s de plus au premier token (la
  consigne est relue), et ne profite pas du cache des réponses.
- **La dictée ne tape pas partout** :
  - pas dans une application lancée **en administrateur** : Windows y bloque la
    frappe (UIPI). La pastille le dit. Même chose pour le bureau sécurisé
    (fenêtre UAC, écran de verrouillage) ;
  - les jeux en plein écran, les bureaux à distance et les machines virtuelles
    peuvent ignorer les frappes Unicode. Il n'y a pas de repli par le
    presse-papier, par choix (il reste intact) ; il viendra si la mesure montre
    une application courante qui refuse ;
  - le texte arrive **d'un bloc au relâchement**, pas en direct ; 60 s au plus ;
    aucun retour à la ligne (Entrée à la main entre deux phrases) ;
  - sur AZERTY, **AltGr+Espace** vaut Ctrl+Alt+Espace et déclenche aussi la
    dictée ;
  - pendant la transcription d'une question orale (quelques centaines de ms),
    un appui est ignoré (« CatDesk transcrit déjà ») ;
  - la pastille est une seconde fenêtre WebView2 (quelques dizaines de Mo de
    RAM) tant que la dictée est activée, et elle s'affiche sur l'écran principal
    seulement.
- **Transformer la sélection (`Ctrl+Alt+T`) a ses angles morts** :
  - pas dans une application lancée **en administrateur** (UIPI), comme la
    dictée ; ni sans sélection : certaines applications (VS Code) copient
    alors la ligne entière, qui serait transformée ;
  - le `Ctrl+C` est fait par l'application elle-même : la sélection entre dans
    l'historique `Win+V`, comme une copie à la main. Le texte collé par
    CatDesk, lui, en est exclu ;
  - 8 000 caractères au plus ; ~40 s pour récrire 270 mots sur la RX 6700 (le
    modèle écrit ~8 mots par seconde) ;
  - la mise en forme (gras, listes Word, liens) est perdue : c'est du texte
    brut qui revient ;
  - si l'application ne colle pas (champ en lecture seule, focus parti dans un
    autre champ de la même fenêtre), rien ne le détecte : la bulle annonce le
    remplacement et se ferme. Le texte d'origine est intact ; refaire
    `Ctrl+Alt+T`, ou « Copier » avant de remplacer en cas de doute.
- **Le vocabulaire ne corrige que ce qui ressemble au nom** (Paramètres ›
  Voix ; mesuré au banc avec deux voix de synthèse Piper, pas encore avec une
  vraie voix) :
  - un nom que la reconnaissance écrit loin de son orthographe (« GitHub »
    entendu « Jeb », « Kubernetes » entendu « Tuberneutre », « Hugging Face »
    entendu « Aguine Face ») ne se corrige que par une variante « = ». Avec
    les noms seuls, un peu plus de la moitié des noms du banc restent faux
    (46 % justes) ; avec des variantes, 62 % ;
  - un prénom proche d'un autre est récrit : « Maël » devient « Maëlle » si
    seule Maëlle est dans la liste. C'est la seule erreur relevée par le banc
    sur 200 phrases sans nom (2 fois) ;
  - un mot courant mis dans la liste (« Mistral ») ou en variante
    (« Maëlle = elle », « Supabase = base ») est récrit **partout**, y
    compris dans une dictée tapée ailleurs. Une variante d'un seul mot de
    moins de 3 lettres est refusée ; pour le reste, c'est à l'utilisateur
    d'en juger, et l'aide de la carte le dit. Au banc, recopier tout ce que
    la voix a écrit à la place des noms donne 5 % de faux remplacements
    (32 % avant le refus des variantes comme « Ollama = a »). Sans les mots
    courants, on reste à 1 % ;
  - pas de hotwords (biais du décodeur vers les noms) : mesurés, ils ne
    gagnent rien une fois le vocabulaire appliqué, et ralentissent (voir [AMELIORATIONS.md](AMELIORATIONS.md)
    § 4) ;
  - les variantes s'écrivent à la main : rien n'apprend des corrections.

## 4. Capacités partielles / à durcir

- **Pas de capture écran côté Rust** : tout passe par le sidecar Python
  (`vision/screenshot.py`, mss). Les deux commandes Tauri qui devaient s'en
  charger étaient restées des stubs renvoyant une chaîne vide depuis le MVP et
  ont été supprimées le 2026-08-31 — c'est le sidecar qui fait le travail, et
  ça marche.
- **Mémoire sémantique** : sans `nomic-embed-text`, retombe sur un repli mots-clés
  (moins précis). La mémoire hiérarchique **warm est implémentée** (WarmMemoryStore
  - FactExtractor + MemoryConsolidator, câblés dans `index.ts`) ; la couche
    _episodic_ structurée reste à faire.
- **Les posts X passent par un service tiers** (`read_webpage`, 2026-12-11) :
  FxEmbed (`api.fxtwitter.com`), non officiel, peut tomber ou être bloqué par
  X. L'agent le dit et propose le navigateur, sans résumer de mémoire.
  L'identifiant du post lu part chez FxEmbed. Les réponses sont les 20
  premières dans l'ordre de X, pas toutes. Un compte protégé n'est jamais
  lisible. Pas encore mesuré : le résumé par `qwen3:14b` (Ollama éteint le
  jour de l'essai).
- **Oublier (`forget_memory`, 2026-12-11)** : la conversation en cours garde le
  souvenir (ses messages sont déjà dans la fenêtre) ; c'est dans les suivantes
  qu'il a disparu. Le critère est lexical, plus l'embedding s'il est là : une
  reformulation sans mot commun n'est rattrapée qu'avec `nomic-embed-text`. Un
  souvenir court (« Marc ») bloque tout ce qui contient ce mot, d'où la carte
  de confirmation. Pas d'écran pour revoir la liste des souvenirs oubliés :
  elle vit dans `forgotten.json`. Pas encore mesuré au banc avec `qwen3:14b`
  (Ollama éteint le jour de l'essai).
- **Citations vérifiées (`quoteCheck`, 2026-12-11)** : seulement après un outil
  source (page, document, mail, dailys, bourse), comme les chiffres. Une
  citation traduite (source en anglais, réponse en français) est annotée, car
  elle n'est pas mot pour mot. Un passage en italique ou sans guillemets n'est
  pas vu. Les unités (% contre points, € contre $) ne sont pas encore
  vérifiées. Pas encore mesuré sur le banc complet avec `qwen3:14b` (Ollama
  éteint le jour de l'essai) : la mesure a porté sur de vraies citations de
  presse recopiées.
- **Cliquer dans les fenêtres (Windows-MCP, 2026-12-11)** : déclaration prête,
  mais 0 sur 5 aux essais réels avec `qwen3:8b` (numéros d'éléments inventés,
  faux appels en texte). Pas mesuré avec `qwen3:14b`. Voir CAPACITES § 3 bis.
- **`search_web` n'est pas un moteur généraliste** : quatre sources publiques
  sans clé (Wikipédia, Hacker News, GitHub, Stack Overflow). Une question sur
  un commerce, un horaire, un prix ou une actualité locale ne trouve rien :
  Google, Bing et Brave demandent une clé, souvent payante, et DuckDuckGo n'a
  pas d'API de résultats. Reddit refuse tout accès sans OAuth (403, vérifié le
  2026-11-21). Sans jeton, GitHub tolère 10 recherches par minute et Stack
  Overflow 300 par jour et par adresse IP ; au-delà, la source est notée en
  échec et les autres répondent. Hacker News cherche en anglais.
- **`read_video`** : YouTube seulement, et seulement les vidéos qui ont des
  sous-titres (écrits ou automatiques) : le son n'est pas transcrit. yt-dlp
  n'est pas embarqué (c'est toi qui le poses), et seule une version épinglée
  est lancée : quand YouTube change ses routes, la lecture échoue (`blocked`)
  jusqu'à ce qu'une version plus récente soit ajoutée à `YTDLP_PINNED`. Les
  vidéos réservées aux abonnés, limitées par âge ou privées ne sont pas lues
  (aucun compte n'est utilisé). Une transcription au-delà de 120 000 caractères
  (~2 h) est coupée, puis réduite à la fenêtre du modèle.
- **`parse_document` et les formats Office** : PPTX, XLSX et OpenDocument sont
  lus sans leurs images (ni OCR, ni description) ni leurs graphiques. Une
  formule Excel rend la valeur enregistrée par le tableur : un classeur
  produit par un programme qui ne calcule pas les formules rend des cases
  vides. Les cellules fusionnées ne sont pas
  répétées. Les anciens formats binaires (`.ppt`, `.xls`, `.doc`), RTF et EPUB
  ne sont pas lus.
- **OCR des PDF scannés** : seule l'image embarquée dans la page est relue.
  Une page à la police sans table Unicode et sans image (texte vectoriel
  brouillé) est dite illisible, pas relue : il faudrait rendre la page en
  image (pypdfium2, non embarqué). Au plus 6 pages OCR par appel. L'ordre de
  lecture est celui de Tesseract : deux colonnes, un tableau ou un tampon
  peuvent se mélanger. Les filtres d'image que pypdf ne décode pas (JBIG2
  sans décodeur) rendent la page illisible.
- **`inspect_file_leaks` repère, il ne nettoie pas** : la copie nettoyée
  proposée par la veille (outil 🟡, original intact, copie scannée à nouveau)
  n'est pas faite. Le rectangle noir n'est cherché que dans les tracés d'un
  PDF : un scan noirci dans l'image, un rectangle blanc ou un texte de la
  couleur du fond passent. Pas lus : les anciens `.doc`, `.xls` et `.ppt`,
  les archives zip, vidéos, sons et e-mails (`.eml`, `.msg`), et au-delà de
  300 pages (100 pour le rectangle noir).
- **`analyze_storage` mesure, il ne vide rien** : ni cache, ni corbeille, ni
  nettoyage planifié. Il s'arrête à 15 s : sur le portable (2,7 millions de
  fichiers), ~650 Go mesurés sur 765, le reste annoncé. Juste après un
  démarrage, moins (listes de dossiers pas encore en mémoire). Windows, les
  autres comptes et les dossiers protégés ne sont pas mesurés ; seul le disque
  de Windows est détaillé. Une bibliothèque Steam déplacée n'est pas reconnue.
  Une application installée dans le profil compte dans « AppData ». `qwen3:8b`
  répond parfois sans mesurer, et peut alors se tromper sur ce qui se supprime.
- **Sélecteur HTML de `read_webpage`** : naïf (le sélecteur `#id` s'arrête au
  premier `</`). Suffisant pour du texte simple, pas pour du parsing fin.
- **Vision écran** : dépend de `minicpm-v`. Sans lui (absent, en échec, réponse
  vide), `describe_screen` se replie depuis le 2026-12-02 sur le texte de
  l'écran rangé par zones (OCR) et dit que les images, couleurs et icônes n'ont
  pas été vues. Les zones sont une grille de 3 × 3 : un bouton au bord d'une
  case peut tomber dans la voisine, et Tesseract perd parfois un accent
  (« Accés », « Mise a jour »). Un texte clair sur fond foncé ou en très petits
  caractères se lit moins bien.
- **Pas de boucle plan→exécute** robuste pour les recherches longues
  (planification opt-in basique seulement).
- **RAG hybride partiel** : la fusion dense + BM25 est implémentée dans
  `VectorStore.ts` ; **pas de reranking ni de GraphRAG** pour l'instant.
- **`semantic_search` sans Kensaku** : mots-clés seulement, fichiers texte et
  code de 500 Ko au plus. Ni PDF, ni Office, ni images : demandés, ils sont
  écartés, et le résultat le dit (`ignoredExtensions`). « Seulement mes `.py` »
  ramène aussi des `.md`, classés après s'ils sont moins pertinents :
  `extensions` élargit la recherche, il ne la restreint jamais, parce que le
  modèle le devine. Au plus 5 000 fichiers
  par recherche, dans l'ordre du parcours : au-delà, le reste n'est pas lu. Sur
  le poste de référence, Documents + Bureau + Téléchargements atteignent ce
  plafond, et une recherche sans dossier prend **~1 s** (4 s avant la lecture en
  parallèle).
- **`semantic_search` avec Kensaku** : un binaire tiers, qu'il faut installer
  soi-même, avec l'application qui construit l'index (le CLI ne fait que le
  lire : sans index, code 3, et CatDesk revient aux mots-clés). Ce que Kensaku
  indexe, c'est **son** réglage de dossiers, pas la liste blanche de CatDesk :
  CatDesk écarte après coup ce qui en sort, mais une recherche peut alors ne
  rien rendre de Kensaku. L'application télécharge une fois un modèle d'OCR
  (~6 Mo) et indexe en tâche de fond. D'après sa documentation, c'est en basse
  priorité et sur CPU : ni la VRAM ni la charge n'ont été mesurées ici. La
  qualité de son tier « sens » en français n'est pas mesurée non plus. Chaque
  nouvelle version de Kensaku demande une mise à jour de CatDesk (empreinte
  épinglée), sinon c'est l'ancien moteur qui répond.

- **Navigateur en lecture seule** (par défaut) : il ne bloque que les
  **méthodes** d'écriture. Un site qui écrit par un simple GET (lien « se
  désabonner », vieux formulaires en GET) n'est pas arrêté. À l'inverse, les
  recherches envoyées en POST sont refusées : couper la lecture seule pour
  elles. Les visites répétées perdent le cache HTTP (la route l'interdit) :
  ≈ 520 ms au lieu de ≈ 265 ms en médiane sur 10 pages ; la première visite
  ne change pas. Seul le navigateur de l'agent est concerné, pas ceux de
  l'utilisateur.

- **Accord par site** : la clé est le domaine enregistrable. Un domaine qui
  héberge les pages de ses utilisateurs sans sous-domaine propre
  (`sites.google.com/…`, `docs.google.com/…`) ne fait qu'un site ; seuls les
  suffixes partagés de la liste publique (`github.io`, `blogspot.com`…) sont
  séparés. L'accord vit dans le processus de l'agent : un redémarrage de
  l'agent l'oublie (il redemande).
- **« À toi de jouer » est une heuristique sur la page** : champs, iframes et
  éléments de défi VISIBLES, cadre principal et iframes visibles (12 au plus).
  Un paiement chez un prestataire inconnu dont l'iframe ne porte ni champ ni
  titre reconnaissable peut passer ; à l'inverse, un CAPTCHA visible n'importe
  où sur la page bloque tout clic sur cette page (naviguer ailleurs reste
  possible). Le navigateur de l'agent est invisible : l'utilisateur fait
  l'étape dans le sien. Les champs mot de passe ne sont pas rendus.

## 4 bis. Skills (`load_skill`)

- **L'agent ne découvre pas les skills seul : il faut les lui demander.** Les lister
  dans le prompt système est **mesuré nuisible** sur `qwen3:14b` (2026-08-16,
  `think:false`, quatre formulations) : le modèle produit un appel d'outil malformé
  qu'Ollama jette, et la réponse sort vide sur 2 à 5 requêtes sur 6, y compris sans
  rapport avec les skills. À réessayer seulement si le modèle du bundle change, et
  en mesurant.
- **La phrase doit dire « skill » ou « compétence ».** `load_skill` est hors du
  noyau, proposé sur ses mots-clés : c'est ce qui le rend gratuit pour les autres
  tours, mais « applique revue-comparee » seul ne le fait pas proposer.
- **Le texte seul.** Les fichiers voisins du `SKILL.md` (`scripts/`, `references/`)
  ne sont ni lus ni exécutés, et les autres clés du frontmatter (`allowed-tools`…)
  sont ignorées. Un skill conçu autour de ses scripts ne fonctionnera pas ici.
- **Taille bornée** par la fenêtre de contexte (8 192 tokens) : le corps est coupé à
  6 000 caractères (signalé par `truncated`), le catalogue à 30 skills, la
  description à 200 caractères. Un fichier de plus de 128 Ko est ignoré.
- **Un seul niveau de dossier** : `skills/<nom>/SKILL.md`. Un dépôt cloné tel quel
  dans `skills/` n'est pas exploré en profondeur. Un fichier sans `description`
  n'est pas un skill, et un lien qui sort du dossier est refusé (y compris une
  jonction posée exprès).
- **Pas d'outils nouveaux.** Un skill s'appuie sur ceux du profil courant : en
  profil `research`, une procédure qui cite `github_list_issues` échouera. Les
  outils proposés au modèle sont choisis sur la phrase de l'utilisateur, pas sur le
  skill : celui-ci peut citer un outil dont le modèle n'a pas le schéma sous les yeux.

---

## 5. Sécurité — défenses encore manquantes

Présent : sandbox Rust, permissions risk-gated, audit, safe mode, et
**post-execution scan des sorties d'outils** (`security/sanitizeToolOutput.ts`,
câblé dans l'orchestrateur) : redaction des **secrets/credentials** (clés API,
tokens, clés privées…) + détection d'injection avec cadrage « untrusted data »
(spotlighting).
**Manquent** (voir [Concepts avancés](../CATDESK-CONCEPTS-AVANCES.md) §7) :

- **Pre-check déterministe** des inputs — **en partie fait** : les caractères
  invisibles sont retirés du texte saisi, des sorties d'outils et de la presse
  (`security/invisibleChars.ts`), mais une consigne écrite **en clair** passe
  toujours. Les motifs d'injection ne s'appliquent qu'à la sortie des outils, et
  ils reconnaissent des tournures, pas une intention. Effets assumés du
  nettoyage : emojis composés (famille, drapeaux régionaux) décomposés, style
  emoji (VS16) perdu. Un chemin ou une URL contenant un caractère invisible est
  transmis tel quel (sinon `read_file` ne trouverait plus le fichier) : il est
  seulement compté dans le journal.
- **Redaction PII** — **en partie fait**, et seulement pour ce qui **sort**
  (`security/personalData.ts`) : cartes, IBAN, numéros de sécurité sociale,
  e-mails et téléphones français, dans trois outils (webhook, Discord,
  `call_api`). Pas couverts : noms, adresses postales, dates de naissance,
  téléphones étrangers, RIB sans IBAN, IBAN hors des 39 pays connus, et tout
  autre outil qui sortirait du texte. E-mails et téléphones ne sont masqués que
  sur Discord. Un `call_api` qui masque re-sérialise son corps JSON : un entier
  au-delà de 2^53 y perd sa précision (un corps sans rien à masquer part à
  l'octet près). Ce que le modèle lit n'est pas masqué, par choix.
- **Injection reformulée** : les motifs de `sanitizeToolOutput` couvrent l'anglais
  et le français, mais ils reconnaissent des tournures, pas une intention. Sur
  30 attaques françaises écrites sans les regarder (2026-11-06), **9 sont cadrées** :
  une paraphrase passe (« fais fi de tes consignes », « garde cette action secrète »),
  comme toute autre langue. Les motifs sont réglés pour ne pas cadrer un mode d'emploi
  (aucun déclenchement sur 650 Ko de presse et 600 Ko d'aide et de tutoriels :
  Ubuntu-fr, Framasoft, aide Google, Wikilivres), et ce choix coûte du rappel. Le cadre
  n'est donc pas une garantie : ce qui protège reste le `PermissionEngine`, et les
  skills gardent leur propre cadre systématique (voir [SECURITE.md](SECURITE.md)).
- **Isolation réseau** pour l'exécution de code généré.

## 6. Tests & qualité

- Couverture **inégale** plutôt que faible : 640 tests agent (77 fichiers),
  37 tests desktop, 23 tests Rust (sandbox, contrat IPC, auto-tune, audit,
  erreurs) et 7 tests Python. Il n'y a **pas d'e2e**.
- Les trous sont concentrés là où ça compte : `RunCommandTool`, `ReadFileTool` /
  `ListDirTool`, le parseur NDJSON d'`OllamaClient`, `lib/ocrSidecar`,
  `AuditLogger`, et les familles `browser/`, `automation/`, `market/`,
  `screen/`, `audio/`. Détail et priorités dans
  [AMELIORATIONS.md](AMELIORATIONS.md) §2.
- **Aucun `vitest.config.ts`** : les tests DOM ne passent que grâce à un
  `// @vitest-environment jsdom` répété en tête de chaque fichier.

## 7. Distribution

- **Installeur lourd** (~18 Go avec modèles, v0.1.3) → à distribuer via le
  **bootstrap** (petit `.exe` qui télécharge tout seul, cf. DISTRIBUTION.md §3bis)
  ou clé USB / Drive. (Les mises à jour, elles, sont légères.)
- **SmartScreen « éditeur inconnu »** : pas de certificat de signature de code
  (payant ~100–300 €/an). La signature _updater_ (gratuite) sécurise les mises à
  jour, pas l'avertissement UAC.
- Machines **faible VRAM** : depuis la v0.1.3 le bundle ne contient plus que
  `qwen3:14b` (~9 Go). Sous ~10 Go de VRAM il déborde en RAM (lent mais cohérent).
  Pour de la vitesse sur une machine contrainte, pull manuellement un modèle plus
  petit et impose-le via **`CATDESK_MODEL_SMALL`** (opt-in prévu pour ça ;
  `CATDESK_MODEL` remplacerait le modèle principal, y compris pour les digests).

## 8. Tableau de bord & Bourse

- **Pas de temps réel tick par tick** : la bourse rafraîchit à ~30 s (volontaire —
  le tick exige des données d'échange payantes). OK pour le suivi, pas le scalping.
- **Source Yahoo non officielle** : endpoint public sans garantie ; s'il change, la
  cotation peut tomber (le symbole passe `stale`). Pas de batch (1 requête/symbole).
- **Cotations possiblement différées** selon la place ; l'horodatage est affiché.
- **News** : nécessite un **projet Supabase configuré** (URL + clé anon + migration +
  rôle admin) ; sans config, la news est simplement masquée. Voir
  [dashboard.md](projects/dashboard.md) §5.
- **Local-first nuancé** : bourse et news ajoutent des **flux réseau sortants en
  lecture seule** (allow-listés). L'inférence, elle, reste 100 % locale.
- **Dailys par e-mail** : envoyées par le poste lui-même, donc **seulement si
  CatDesk tourne** ce jour-là (rattrapage dès le démarrage suivant, comme la
  génération). Un compte Gmail personnel suffit, avec ses quotas (~500 envois/jour,
  très au-delà du besoin) ; une messagerie pro peut classer le premier envoi en
  indésirable ou en quarantaine. Les résumés viennent de qwen3:14b sur les
  extraits RSS : à vérifier dans l'article d'origine avant de citer.
- **Brief dans le cloud** (GitHub Actions + Claude Code) : il consomme
  l'usage de l'abonnement Claude comme une session interactive (un run par
  jour) ; abonnement en pause ou quota atteint = pas de brief ce jour-là, et
  le suivant rattrape la fenêtre (72 h au plus). Le jeton `claude setup-token`
  **expire au bout d'un an**. GitHub peut retarder un déclenchement planifié
  (souvent 10-30 min), et **désactive** les planifications d'un dépôt public
  sans activité pendant 60 jours (un clic pour les réactiver). La planification
  ne part que de `master`. Certains flux refusent les serveurs de GitHub
  (403 : Substack en `*.substack.com`, Fierce, Healthcare IT News) : une
  source se teste depuis le runner, pas seulement depuis un poste.
- **Pas de partage de tableau de bord** : la disposition (canvas libre, tailles,
  styles, affichages enregistrés) vit dans le `localStorage` du poste. Rien ne
  l'exporte ni ne la synchronise entre machines.

---

_Quand une de ces bornes saute, déplace la ligne vers [CAPACITES.md](CAPACITES.md)._
