# AMÉLIORATIONS POSSIBLES & CHOIX OUVERTS

> **Ce document répond à une seule question : que reste-t-il à faire ?**
> Il existe pour que les contradictions et les manques **cessent d'être
> implicites**. Rien ici n'est un bug bloquant : ce sont des décisions que
> quelqu'un doit prendre, et des dettes assumées. À jour au 2026-12-17.
>
> Où en est le projet : [SUIVI.md](SUIVI.md) · ce que l'agent sait faire :
> [CAPACITES.md](CAPACITES.md) · ce qu'il ne sait pas faire :
> [LIMITES.md](LIMITES.md).

---

## 0. Ce qui bloque sur toi

Quatorze choses restent ouvertes, et **aucune ne peut être faite sans toi** :

| #   | Action                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Pourquoi c'est à toi                                                                                                                                                                                                                                                                                                                                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Créer le dépôt public `catdesk-releases-voice`** — une commande, dans [DISTRIBUTION.md](DISTRIBUTION.md) § 0 bis.                                                                                                                                                                                                                                                                                                                                                                                                  | C'est le canal d'auto-update de la ligne 0.2.x (voix), cuit dans `tauri.release.conf.json`. Tant qu'il n'existe pas, un exe 0.2.x logue un 404 au lancement. La ligne 0.1.x reste sur `catdesk-releases`, **figée** — un push là-bas mettrait à jour tous les anciens exe.                                                                                                                          |
| 2   | **Construire l'installeur 0.2.0** — `build-release.ps1` puis `build-inno.ps1` ; si bootstrap, ajuster `PartCount` dans `catdesk-bootstrap.iss`.                                                                                                                                                                                                                                                                                                                                                                      | ~800 Mo de modèles voix en plus : le nombre de tranches de 2 Go peut changer, et seul un build réel le dit.                                                                                                                                                                                                                                                                                         |
| 3   | **Un essai au micro** — `Ctrl+Espace`, parler, puis « Tester la voix » dans Paramètres › Voix.                                                                                                                                                                                                                                                                                                                                                                                                                       | Toute la chaîne est vérifiée (modèles chargés, VAD, transcription d'un wav, audit) sauf **ta** voix et **ton** micro.                                                                                                                                                                                                                                                                               |
| 4   | **Lancer `pnpm dev` et regarder l'app.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Le correctif Tailwind (§1.3) **change l'apparence**. C'est le rendu prévu depuis le début, mais pas celui que tu avais sous les yeux. Personne d'autre ne peut dire s'il te va.                                                                                                                                                                                                                     |
| 5   | **Trancher le KV-cache `q4_0`** — 30 min, § 1.1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | La doc et le code se contredisent ; le code n'a **volontairement pas** été modifié. Il faut une mesure sur ta machine, pas un arbitrage sur pièces.                                                                                                                                                                                                                                                 |
| 6   | **Appliquer les migrations Supabase** — `pnpm exec supabase db push` (#27 et #29 sont dans `dev`).                                                                                                                                                                                                                                                                                                                                                                                                                   | Le Supabase de prod est partagé par tous les postes : aucune session n'y a touché. Sans `20261029170000`, le titre de l'an dernier bloquera en silence chaque daily du jour dès l'été 2027.                                                                                                                                                                                                         |
| 7   | **Installer Kensaku, si tu le veux** — `powershell -File scripts/fetch-kensaku.ps1`, puis l'application Kensaku 1.0.17 (même release).                                                                                                                                                                                                                                                                                                                                                                               | Installer un binaire tiers est ta décision, pas celle d'une session. Ensuite : indexer Documents, Bureau et Téléchargements, la lancer une fois, puis `pnpm --filter @catdesk/agent-runtime test` (le test du vrai CLI ne tourne qu'une fois le CLI posé) et un œil sur la VRAM pendant l'indexation.                                                                                               |
| 8   | **Mesurer la dictée au micro** (PR #37, dans `dev`) — `node scripts/dictation-wer.mjs --sheet`, 20 phrases dans Bloc-notes, Word et Edge, puis le script sur chaque fichier et `--audit`.                                                                                                                                                                                                                                                                                                                            | Seuls ta voix et ton micro donnent le taux d'erreur (cible < 8 %) et la latence réelle (cible < 800 ms pour 5 s). Cas limites à essayer : focus changé pendant la transcription, champ mot de passe, appli en administrateur, bulle déjà en écoute, CatDesk en train de parler.                                                                                                                     |
| 9   | **Mesurer le vocabulaire au micro** (PR #40, dans `dev`), depuis `apps/desktop/src-tauri` : `$env:CATDESK_DICTEE='C:\dictee'; cargo test feuille_de_dictee -- --ignored` écrit les deux feuilles. Interrupteur « Écrire les noms propres… » **coupé**, dicter dans Bloc-notes `feuille-noms.txt` (60 phrases) puis `feuille-phrases.txt` (100), une phrase par ligne, enregistrées en `noms.txt` et `phrases.txt` dans le même dossier. Puis `cargo test mesure_vocabulaire_sur_ma_dictee -- --ignored --nocapture`. | Le banc ne lit qu'avec deux voix de synthèse Piper (cible : +30 points de noms exacts, 1 % de faux remplacements au plus). Seule ta voix dit si ça tient. Le score compare avant et après sur **le même** enregistrement. Pour tes propres noms : copie en variante (« = ») ce que la voix écrit à leur place, jamais un mot courant, puis relance avec `$env:CATDESK_VOCABULAIRE='<ton fichier>'`. |
| 10  | **Retrouver le projet Supabase `catdesk-news`** (`mpnpfbfjjkujiyeqrcwc`) dans le tableau de bord Supabase, et le réactiver s'il est en pause (ou dire sur quel compte il est).                                                                                                                                                                                                                                                                                                                                       | Son adresse ne se résout plus depuis le 2026-11-18 : la veille et le récap n'arrivent plus sur Le Fil (l'étape « Publier dans le fil » échoue chaque nuit ; mail et archive partent quand même). Les dailys de CatDesk visent la même base, écrite dans les exe installés : la restaurer vaut mieux qu'en recréer une. Le compte Supabase relié aux sessions ne la voit pas.                        |
| 11  | **Essayer l'écran par zones et un PDF scanné sur de vrais fichiers** (PR #55 et #56) : un courrier scanné et un relevé dans `parse_document`, une boîte de dialogue et Word sous `ocr_region` avec `layout: true`.                                                                                                                                                                                                                                                                                                   | Les bancs (`packages/ocr-vision/bench/`) n'ont lu que des documents et des écrans fabriqués. Seuls tes vrais fichiers et tes écrans (thème sombre, petites polices) disent si les seuils tiennent.                                                                                                                                                                                                  |
| 12  | **Télécharger Qwen4-35B-A3B, si tu le veux** (Ollama 0.40.21 ou plus) : vérifier d'abord la taille des tags sur la fiche Ollama (de l'ordre de 20 Go en Q4 pour 35 Md de paramètres), puis la mesure du Plan H.                                                                                                                                                                                                                                                                                                      | Gros téléchargement et place disque : ta décision. Les rapports se contredisent sur la VRAM (9,8 à 24 Go) ; seule une mesure sur la RX 6700 tranche.                                                                                                                                                                                                                                                |
| 13  | **Refaire l'essai de Windows-MCP avec `qwen3:14b`, sur le PC cible** (PR #65) : `node scripts/mcp-trial/desktop-trial.mjs --model qwen3:14b`, sans toucher la souris ni le clavier, puis donner la sortie.                                                                                                                                                                                                                                                                                                           | `qwen3:8b` fait 0 sur 5 sur le portable, et `qwen3:14b` n'y tient pas. À 4 sur 5 ou plus, Windows-MCP est adopté ; en dessous, on passe à la voie native (Plan I, point I6).                                                                                                                                                                                                                        |
| 14  | **Fournir 5 enregistrements de 5 à 15 min en français**, à 2 à 4 voix (réunion, appel, podcast), en notant qui parle (Plan I, point I5).                                                                                                                                                                                                                                                                                                                                                                             | Aucun enregistrement réel n'est dans le dépôt, et ce sont des voix de tiers : à toi de choisir lesquels. Sans eux, l'option se développe mais sa qualité en français reste inconnue.                                                                                                                                                                                                                |

Les points 1 à 5 forment le jalon **0.2.0** ci-dessous ; les points 6 à 14 ne
dépendent d'aucune version.

---

## 0 bis. Feuille de route — les prochaines versions

Chaque version est un **jalon** : un objectif, un contenu, un critère de sortie.
Les cases à cocher vivent dans les
[Milestones GitHub](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestones)
(une issue par ligne) ; ce document garde le **pourquoi** et l'**ordre**. Si les
deux divergent, c'est ici qu'on corrige l'ordre, là-bas qu'on coche. Comment
sortir une version : [DISTRIBUTION.md](DISTRIBUTION.md) § 4.

L'ordre suit la rentabilité : d'abord sortir ce qui est déjà fait, puis rendre
les mises à jour légères (chaque update 0.2.x pèse ~800 Mo tant que les modèles
voix ne sont pas semés), puis reporter le travail d'août mis de côté, puis la
voix.

| Version                                                                        | Objectif                         | Contenu (issues)                                                                                                                                                                                                                                                                                                                                                                           | Sort quand                                                                                       |
| ------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **[0.2.0](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestone/1)** | Première sortie de la ligne voix | Dépôt `catdesk-releases-voice` (#6) · essai au micro (#7) · rendu post-Tailwind (#8) · KV-cache `q4_0`, § 1.1 (#9, recommandé avant) · installeur + publication + tag (#10). **Rien à coder** : tout est sur `master`.                                                                                                                                                                     | L'installeur est publié et un poste neuf s'installe puis se met à jour                           |
| **[0.2.1](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestone/2)** | Mises à jour légères, fiabilité  | Semer les modèles voix, § 4 (#11) · retry des dailys, `a7ffebb` (#12) · ✅ `vitest.config.ts`, § 2.2 (#13) · ✅ tests `RunCommandTool`/`ReadFileTool`/`ListDirTool`, § 2.1 (#14) · ✅ constantes modèle et URL Ollama, § 3 (#15) · ✅ dépendances vulnérables, `pnpm audit` (#25, PR #28 : zod 4, vitest 4, overrides) · ✅ audit complet du 2026-10-07 (PR #26, dans `dev` le 2026-11-21) | L'artefact de mise à jour **suivant** (0.2.2) ne contient plus `voice/` et `pnpm audit` est vert |
| **[0.3.0](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestone/3)** | Apparence                        | Thème, palettes, réglages d'affichage — report de `515abec` (#16)                                                                                                                                                                                                                                                                                                                          | Le rendu est validé à l'œil                                                                      |
| **[0.4.0](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestone/4)** | Skills et veille                 | ✅ `load_skill`, 69ᵉ outil (#17, PR #31) · coupe-circuit par source (#18) · extraction trafilatura (#19)                                                                                                                                                                                                                                                                                   | `registerTools.test.ts` vert, `CAPACITES.md` et `LIMITES.md` à jour                              |
| **[0.5.0](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestone/5)** | Voix phase 2 : « sonner Jarvis » | ✅ Mode oral côté agent (#20, `feat/mode-oral`) · phrases de transition (#21) · barge-in (#22) — § 4                                                                                                                                                                                                                                                                                       | Une question orale obtient une réponse courte, sans Markdown, sans silence                       |
| **[0.6.0](https://github.com/AlexisBERT-Work/ai-desktop-copilot/milestone/6)** | Mains libres                     | Wake word « Hey Jarvis », désactivé par défaut (#23) — § 4                                                                                                                                                                                                                                                                                                                                 | Détection fiable au calme, indicateur visible quand le micro écoute                              |

**Le travail d'août mis de côté.** Les PR #5 (apparence) et #3 (skills,
veille) ont été écrites avant la refonte et le correctif Tailwind ; les fusionner
telles quelles touchait ~10 fichiers en conflit chacune. Elles sont fermées, leur
code est conservé sous les tags `archive/feat-apparence` et `archive/feat-veille`,
et chaque morceau est reporté dans le jalon ci-dessus. `git show <commit>` suffit
à le retrouver.

**Hors jalon, à trancher d'abord** : Supabase depuis le webview (§ 1.2),
système de plugins, Linux/macOS, Pocket TTS (§ 4).

---

## 1. Choix ouverts — à trancher

### 1.1 KV-cache `q4_0` : la doc et le code se contredisent

**Le conflit, tel quel.**

| Source                                                                             | Position                                                                                                                                                                      |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`CLAUDE.md`](../CLAUDE.md) et [`CAPACITES.md`](CAPACITES.md)                      | « `q4_0` **corrompt la sortie** sur la RX 6700 (Vulkan) — texte illisible, **incident 2026-06-15/16** ». Jamais de KV-cache 4 bits _global_.                                  |
| [`commands/tuning.rs`](../apps/desktop/src-tauri/src/commands/tuning.rs) (en-tête) | « Mesuré sur RX 6700 (10 Go) : `q4_0` coûte ~6 % de vitesse de génération mais libère ~75 % de la mémoire KV. Pour un modèle serré en VRAM, il **ramène +51 %** sur un 14B. » |

**Le fait qui tranche l'urgence** : sur la machine cible (`qwen3:14b` ≈ 9 Go,
RX 6700 10 Gio), `recommend_kv_cache` renvoie **`q4_0`**, et le test
`vram_tight_model_recommends_q4` fige exactement ce cas. **CatDesk applique donc
aujourd'hui la configuration que sa propre doc déclare corruptrice.**

**Ce qui pourrait réconcilier les deux** — deux différences réelles entre
l'incident de juin et le code actuel :

1. Le code n'active `q4_0` **que sur le process Ollama qu'il lance lui-même**
   (`cmd.env(...)` dans [`core/ollama.rs`](../apps/desktop/src-tauri/src/core/ollama.rs)),
   jamais en variable d'environnement globale — ce que la doc interdit
   littéralement (« KV-cache q4_0 **global** »).
2. Le code l'active **toujours en paire avec `OLLAMA_FLASH_ATTENTION=1`**.
   Un KV 4 bits sans flash attention est précisément la configuration qui
   produit des sorties corrompues sur plusieurs backends.

Si l'incident de juin était `q4_0` **seul**, il n'y a pas de contradiction et
c'est la doc qui est périmée.

**Comment décider (30 minutes)** : lancer CatDesk, `Réglages → KV-cache`, forcer
`q4_0`, poser trois questions longues au chat et lire la sortie. Puis forcer
`f16` et comparer la vitesse.

- Sortie lisible → **le code a raison**, corriger le paragraphe KV-cache de `CLAUDE.md` et
  `CAPACITES.md` §11 pour préciser « jamais en global, toujours avec flash
  attention ».
- Texte illisible → **la doc a raison**, faire renvoyer `f16` en toutes
  circonstances à `recommend_kv_cache`, adapter le test, retirer l'option de
  `KvCacheCard`.

**Statut : non tranché. Le code n'a volontairement pas été modifié.**

**Indice partiel (2026-10-08, pas le test qui tranche)** : pendant les mesures de
latence, Ollama a tourné avec les réglages de prod (`q4_0` + flash attention) sur
une vingtaine de requêtes courtes ; toutes les réponses étaient lisibles
(« Paris. », « La capitale de l'Espagne est Madrid. »). Ça penche du côté « le code
a raison », sans remplacer les trois questions longues décrites ci-dessus.

### 1.2 Supabase appelé directement depuis le webview

[`supabaseClient.ts`](../apps/desktop/src/features/news/supabaseClient.ts) et une
vingtaine d'appels font du HTTPS et du WebSocket **sans passer par Rust**, et la
CSP a été élargie pour ça (`tauri.conf.json`, `https://*.supabase.co
wss://*.supabase.co`). Les identifiants et le JWT admin vivent donc dans le
renderer.

C'est une **exception assumée à la règle d'architecture n°1** (« l'UI ne parle
jamais à un service, tout passe par Tauri »). Deux issues cohérentes :

- **L'assumer** : le documenter explicitement dans `SECURITE.md` comme une
  exception bornée (clé anon publique par construction, RLS côté serveur), et
  ajouter l'exemption dans la règle ESLint pour qu'elle soit visible.
- **La refermer** : router les appels Supabase par des commandes Tauri. Coût
  réel (~20 sites + le temps réel), bénéfice : plus aucun secret dans le webview.

Aujourd'hui l'exception n'est **ni documentée ni exemptée** — elle passe juste
sous le radar de la règle, qui ne couvre que `@tauri-apps/api/core`.

### 1.3 Thème Tailwind restauré

La directive `@config` manquante a été ajoutée : les 132 usages de `brand-*` et
les cinq animations custom produisent enfin du CSS. **L'apparence de l'app
change donc** — c'est le rendu qui était _prévu_, mais ce n'est pas celui que tu
avais sous les yeux ces derniers mois.

Si le rendu actuel te convenait mieux, l'inverse se fait proprement : retirer
`@config`, supprimer `tailwind.config.ts` (mort), et convertir les `brand-*` en
couleurs littérales pour ne pas garder 132 classes qui ne résolvent rien.

---

## 2. Dettes assumées — tests

Le socle est solide (≈ 700 tests agent, 54 desktop, 34 Rust, 14 Python au
2026-10-07) mais **la couverture reste inégale**.

### 2.1 Non testé et risqué

Fait le 2026-10-07 : `RunCommandTool` (politique appliquée, liste blanche
d'environnement, délai), `ReadFileTool` / `ListDirTool` (plafond, cas d'erreur,
chemin déclaré — la traversée est testée dans `PermissionEngine` à travers les
outils réels), le parseur NDJSON d'`OllamaClient` (`parseChatLine`, pur), `AuditLogger`
(expurgation, fichier du jour), `run_sqlite`, `semantic_search`. Reste :

| Module                    | Pourquoi c'est gênant                                                           |
| ------------------------- | ------------------------------------------------------------------------------- |
| `lib/ocrSidecar` (202 l.) | Cycle de vie d'un sous-processus + cadrage JSON à travers la frontière Python.  |
| Familles entières         | `automation/` (5), `market/` (5), `screen/` (3), `audio/` (1).                  |
| `browser/` (en partie)    | Restent `get_text`, `screenshot`, `close` (le reste est couvert, voir dessous). |
| `ipc/bridge.rs`           | Le superviseur (relance, délais, run perdu) n'est vérifié qu'à la lecture.      |

`browser/` couvert le 2026-11-21 : navigate, clic, saisie, lecture seule, accord
par site et « à toi de jouer », dont un vrai navigateur sur un serveur local.

### 2.2 Configuration de test fragile — ✅ fait (2026-10-07)

`apps/desktop/vitest.config.ts` (jsdom, fusionné avec la config Vite) et
`src/test/setup.ts` (`@testing-library/jest-dom` + nettoyage) ; les docblocks
`@vitest-environment` sont retirés et les assertions passent à
`toBeInTheDocument()`.

### 2.3 Python — `calendar_reader` couvert (2026-10-07)

`test_calendar_reader.py` couvre les helpers purs et l'expansion RRULE ;
`test_main.py` vérifie que les logs restent du JSON valide. Trois modules sur
onze ont des tests ; les parseurs PDF/DOCX et l'exporteur sont les suivants.

---

## 3. Incohérences mineures

- ✅ **Modèle et URL Ollama codés en dur** (2026-10-07) : ils vivent dans
  `shared-types/src/models.ts` ; Rust les recopie dans `core/ollama.rs` sous un
  test miroir qui lit ce fichier. Restent en dur, faute de pouvoir importer du
  TS : `scripts/setup.ps1`, `stage-curated-models.ps1` et `dev.ps1`.
- **Le préfixe `nd-`** (nom du projet _avant_ CatDesk) traîne dans 4 chemins de
  `scripts/` : `nd-target`, `nd-tessdata`, `nd-agent-deploy`, `nd-empty-<guid>`.
  Laissé tel quel volontairement : `nd-tessdata` et `nd-voice-models` sont des
  caches dans `%LOCALAPPDATA%` (~800 Mo pour la voix, que l'app en dev lit
  directement) — les renommer obligerait à tout re-télécharger, pour un gain
  purement cosmétique.
- ✅ **`tsconfig.node.json`** étend `tsconfig.base.json` (2026-10-07) et couvre
  `vite.config.ts`, `vitest.config.ts` et `tailwind.config.ts`, type-checkés par
  `pnpm type-check`.
- **Les fichiers de config ne sont pas lintés** : `eslint.config.js` ignore
  `**/*.config.{js,mjs,ts}`, donc y compris lui-même.
- **`scripts/*.ps1` n'est vérifié par rien** — ni PSScriptAnalyzer, ni la CI.
  Deux des cinq défauts corrigés fin août étaient dans ces scripts.
- **Les stores Zustand divergent encore** : `settingsStore` a désormais un
  `version`, un `partialize` et une migration testée (2026-10-07), comme
  `dashboardStore` ; `dailiesStore` et `newsStore` persistent toujours sans
  `version`, et `newsStore.dismissedIds` grossit sans jamais être purgé.
  `chatStore` est le seul à utiliser `immer`.
- ✅ **Sélecteurs Zustand** (2026-10-07) : les 21 consommateurs qui
  déstructuraient le store entier passent à des sélecteurs atomiques.
- **Restes de l'audit du 2026-10-07**, notés pour plus tard :
  - ✅ un **crash** de CatDesk (pas une fermeture) laissait l'agent et
    l'Ollama géré orphelins (2026-10-09) : Ollama et ses runners
    `llama-server` sont dans un _Job Object_ Windows (`core/process_tree.rs`),
    l'agent s'arrête seul quand son stdin se ferme (vérifié) ;
  - un run interrompu (Stop) n'interrompt pas les **sous-agents** déjà lancés :
    `run_subagent` / `run_parallel_agents` ne reçoivent pas le signal ;
  - plusieurs outils revérifient à la main ce que leur schéma zod garantit déjà
    (code mort, sans danger).
- **[`projects/dashboard.md`](projects/dashboard.md)** est une mémoire de
  décisions, **pas un état** : il fige le « pourquoi » de juin-juillet 2026 et
  n'est pas maintenu. `SUIVI.md` fait foi.

### 3 bis. Latence — ce qui reste après le 2026-10-08

Le premier token est passé de 19-47 s à 1-2,5 s (mesures dans
[SUIVI.md](SUIVI.md)). Ce qui coûte encore, par ordre de poids :

- **`qwen3:14b` déborde de la VRAM** : 8,7 Go sur la carte, ~1,2 Go en RAM, d'où
  une lecture du prompt à ~130 tokens/s. Tout ce qui n'est pas en cache se paie
  ~1 s par centaine de tokens — un outil ajouté à la liste en coûte ~2.
- **Une question envoyée avant la fin du préchauffage** (~26 s à froid) attend
  son reliquat. Il démarre au focus du champ ; une dictée immédiate après
  `Ctrl+Espace` peut le rattraper.
- **`scripts/dev.ps1` lance Ollama sans les réglages de prod** (ni `q4_0` ni
  flash attention) : en dev, tout est ~2× plus lent qu'installé. L'aligner
  dépend du § 1.1.
- **Planificateur, sous-agents, vision** ont leur propre prompt : ils relisent
  tout, et la question suivante aussi. Acceptable tant qu'ils restent opt-in.

---

## 4. Pistes produit

Reprises de l'ancienne section « Prochaines pistes » de `SUIVI.md`, qui n'avait
rien à faire au milieu d'un journal.

- **Trouvé par le banc de qualité** (2026-11-05), par ordre de gêne :
  - 🟡 **Réponses vides** : 1 à 2 tâches sur 90. Ollama renvoie `content` vide et
    aucun `tool_calls` alors que le modèle a généré des tokens (41 sur
    `rech-dailys`, `done_reason: stop`) : probablement un appel d'outil mal formé,
    avalé par son analyseur. L'orchestrateur le prenait pour une réponse finale,
    et l'utilisateur ne voyait rien. **Traité** sur `feat/garde-fous-reponse`
    (2026-11-20) : une relance qui dit au modèle que sa réponse est vide, puis un
    message d'échec visible (`EMPTY_ANSWER`). Banc complet du 2026-11-20 :
    aucune réponse vide sur 98 tâches, la relance n'a donc pas encore servi en
    vrai.
  - 🟡 **`store_memory` promis mais pas appelé** : sur « souviens-toi que… », le modèle
    répondait « D'accord, je me souviens » sans rien enregistrer. **Traité** sur
    `feat/garde-fous-reponse` (veille du 17/11, `checks/claimCheck.ts`) : une
    action annoncée sans outil réussi déclenche une relance, puis une mention
    visible. Couvre aussi fichiers, rappels, presse-papiers, messages et liste
    de suivi. Banc complet du 2026-11-20 : les 8 nouvelles tâches (5 actions,
    3 témoins sans action) passent, et les 2 relances justes aboutissent (le
    modèle appelle `store_memory`, puis le confirme). Le même banc a trouvé 2
    relances à tort (« la tâche planifiée » lu comme une annonce) et une
    relance mal formulée, recopiée telle quelle : corrigées et rejouées.
  - **`search_dailies` sur des questions de culture générale** : 4 des 14 tâches
    sans outil échouent, dont 3 ainsi (« qui a peint la Joconde ? »). La réponse
    arrive quand même, un aller-retour plus tard.
- **Pistes issues de la comparaison avec OpenJarvis** (2026-11-05). Les deux
  premières sont faites : mots-clés de sélection et banc de qualité (voir
  [SUIVI.md](SUIVI.md)). Restent, par ordre de gain attendu :
  - **Un vrai signal de succès** : le playbook compte 29 succès pour 0 échec
    alors que l'audit montre `describe_screen` en échec 3 fois sur 4. « Réussi »
    y veut dire « terminé ». Il manque le résultat réel des outils et un 👍/👎
    dans le chat. `evolution-proposals.json` n'a par ailleurs aucun lecteur.
    Premier pas sur `feat/garde-fous-reponse` : l'orchestrateur garde le résultat
    réel de chaque appel (`ToolOutcome`), et une annonce restée fausse compte
    comme un échec au playbook.
  - **Garde-fous de réponse, suite** (veille du 19/11, sur
    `feat/garde-fous-reponse`) : les chiffres, liens et e-mails absents des
    sources sont annotés (`checks/numberCheck.ts` ; au banc, 3 mentions sur 98
    tâches, toutes à tort : années anciennes, « 1,2 Md€ », corrigées), et un
    prompt plus long que
    `num_ctx` est signalé (`llm/contextBudget.ts`). Mesuré le 2026-11-20
    (Ollama 0.32.14) : tout prompt qui déborde est ramené **sans erreur** à
    4 098 tokens, et le modèle répond avec aplomb sur ce qui reste (trois codes
    faux sur un document coupé). Le `prompt_eval_count` seul ne le voit pas,
    puisqu'il compte après la coupe. L'agent estime donc la taille à partir du
    texte envoyé : un token par chiffre, les blancs gratuits, le reste à 2,7
    caractères par token. Calibré sur 14 textes, il tombe entre 0,86 et 1,5
    fois le réel. Un compteur bien en dessous de l'estimation trahit la coupe.
    **Suite traitée** sur `feat/budget-sorties-outils` (Plan B, 2026-11-21) :
    chaque sortie d'outil est réduite à la place qui reste **avant** d'envoyer
    le prompt (`llm/fitToBudget.ts`), avec un mot qui dit ce qui manque, et
    `parse_document` prend un `start_page`. Banc, long PDF de 30 pages
    (~12 000 tokens) : sans réduction, prompt coupé par Ollama et aucune réponse
    (délai dépassé après 131 s) ; avec, le prompt tient (5 849 tokens comptés),
    le modèle donne le code de la page 1 et dit que la suite n'a pas été lue. Il
    ne relit pas tout seul, il propose : chaque relecture repartirait d'un
    historique déjà plein. Reste : un `start_page` exact (il propose « page 2 »
    alors qu'il en a lu 7), et `parse_document` qui renvoie un CSV deux fois,
    en `rows` et en `text`.
  - ⬜ **Sorties JSON compressées** (veille du 14/11, idée de SmartCrusher de
    headroom) : **écartée** le 2026-11-21, mesure à l'appui. Compression sans
    perte (listes d'objets en colonnes, valeurs vides retirées, lignes répétées
    regroupées) sur 18 vraies sorties (`list_directory`, `summarize_git_log`,
    `fetch_tech_news`, `get_market`, `search_dailies`) : **12,4 %** de tokens
    réels en moins (médiane 13,6 %, au mieux 16 %, compté par
    `prompt_eval_count`), 0 % sur la prose de `read_webpage`. Le seuil fixé par
    la veille était 30 %. Chez qwen3, une clé JSON courante ne coûte qu'un token,
    et la répéter coûte donc peu. Limites : pas de `read_email` ni d'`analyze_data`
    dans le jeu (identifiants, sidecar), et les dailys étaient vides (aucune
    publiée depuis le 2026-08-31). À rouvrir seulement sur une sortie mesurée
    comme lourde, outil par outil, comme `slimSearch`.
  - **Tâches planifiées fiables** : `CronScheduler` tourne en premier plan, sans
    heure fixe ni notification.
  - **Brief du matin à la voix**. Prérequis : `read_calendar` exige un chemin
    `.ics` absolu et n'a aucun défaut, donc « qu'est-ce que j'ai demain ? » ne
    peut pas aboutir, même bien sélectionné. Il faut un chemin d'agenda dans les
    réglages. Le banc garde ces tâches en rouge exprès.
  - 🟡 **Recherche web et recherche approfondie** : `search_web` cherche sans
    clé depuis le 2026-11-21 (Plan E plus bas). Reste la recherche
    approfondie : plusieurs requêtes, lecture des liens, synthèse.
  - ✅ **Client MCP borné** (veille du 15/11, Plan E point 1, 2026-11-21) :
    serveurs stdio locaux déclarés dans `mcp-servers.json`, liste blanche
    d'outils, plafonds, `high` par défaut, voir [CAPACITES.md](CAPACITES.md)
    § 3 bis. Restent : Home Assistant (pont HTTP = serveur distant, à
    décider), cua et ffmpeg (marche à suivre au même endroit) ; une
    déclaration depuis les réglages de l'UI plutôt qu'un fichier ; la mesure
    de la veille (un serveur, 2 outils, premier token +4 s au plus).
  - **`load_skill` proposé sur le nom d'un skill installé** : la phrase doit dire
    « skill » ou « compétence » ([LIMITES.md](LIMITES.md) § 4 bis). Passer les noms
    installés à `selectTools` lèverait ça sans coûter de token, mais il faut d'abord
    voir si la limite gêne à l'usage.
  - **Réglage guidé**, à la OpenJarvis : diagnostic, plan, essai, validation par
    `claude -p`, une modification n'étant gardée que si le jeu `holdout` du banc
    ne baisse pas. Possible maintenant que le banc existe.
  - **Essai d'autres modèles** avec `eval --model` : `ministral-3:8b`,
    `gemma4:12b`, `qwen3.5:9b`. Pour les Qwen3.5 hybrides, vérifier d'abord la
    réutilisation du cache de préfixe sous Ollama (`scripts/latency-bench.mjs`) :
    les rapports se contredisent selon les versions, et tout le gain de latence
    du 2026-10-08 en dépend. Ollama 0.40.20 au moins avant `gemma4:12b`
    (appels d'outils corrigés) ; Qwen4-35B-A3B à mesurer d'abord (Plan H).
- **Pistes de la veille GitHub** (rapports du 6 au 16/11, workflow `ai-veille.yml`).
  Les pistes retenues ont été développées une par une, une branche et une PR
  chacune, puis fusionnées dans `dev` le 2026-11-21 :
  - ✅ **Navigateur en lecture seule par défaut** (6/11, PR #36) : tranche la
    friction de `browser_navigate` (plus bas). Une écriture par GET passe
    toujours, voir [LIMITES.md](LIMITES.md) § 4.
  - ✅ **Kensaku comme moteur de `semantic_search`** (6/11, PR #38). Aucun outil
    ajouté. Binaire épinglé par SHA-256, résultats résolus et refiltrés par la
    liste blanche, ancien moteur en repli. Au passage : dossiers par défaut
    (c'était le dossier de l'agent), termes accentués, et lecture en parallèle
    (4,1 s → 1,0 s sans dossier). Sélection : 4/5 phrases « retrouve le fichier
    où… » (0/5 avant) ; banc : 5/6 tâches « fichier ». Reste chez toi : § 0,
    point 7.
  - ✅ **La liste blanche suit les jonctions et les liens**, pour tous les outils
    (PR #39, trouvé en branchant Kensaku) : le chemin réel doit être sous une
    racine autorisée, pas seulement le chemin écrit. Voir
    [SECURITE.md](SECURITE.md) (2026-11-13).
  - ✅ **Données personnelles masquées à la sortie** (7/11, PR #35). Reste : noms
    et adresses, téléphones étrangers. Voir [LIMITES.md](LIMITES.md) § 5.
  - ✅ **Dictée dans le champ actif de n'importe quelle appli** (8/11, PR #37) :
    `Ctrl+Alt+Espace` maintenu, texte tapé dans le champ actif, voir
    [CAPACITES.md](CAPACITES.md) § 1 bis. Reste : la mesure au micro (§ 0,
    point 8) ; un repli par le presse-papier seulement si une application
    courante refuse la frappe Unicode.
  - ✅ **Caractères invisibles retirés avant le modèle** (11/11, d'après
    guard-spec, PR #34). Une consigne écrite en clair passe toujours, voir
    [LIMITES.md](LIMITES.md) § 5.
  - ✅ **Vocabulaire de la reconnaissance vocale** (13/11, PR #40) : les noms
    propres s'écrivent comme l'utilisateur les écrit, dans la bulle comme dans
    la dictée, voir [CAPACITES.md](CAPACITES.md) § 1 bis. Reste : la mesure au
    micro (§ 0, point 9). **Écartés après mesure** : les hotwords de sherpa-onnx
    (`modified_beam_search`) : au banc, aucun nom gagné une fois le vocabulaire
    appliqué, pour 6 à 30 % de temps en plus. Un boost de 8 invente des noms
    dans 92 phrases sur 200 (`core/voice/smoke_hotwords.rs`). Suites possibles :
    - avertir quand une variante est un mot courant, par exemple d'après les
      mots que Parakeet connaît d'un seul morceau (`tokens.txt`) : c'est le
      piège principal mesuré au banc ;
    - proposer une variante depuis une correction faite à la main après une
      dictée (rien n'apprend aujourd'hui).
  - ✅ **Transformer le texte sélectionné** (16/11, branche
    `feat/transformer-selection`) : `Ctrl+Alt+T`, consigne dans la bulle,
    avant/après puis Entrée remplace, voir [CAPACITES.md](CAPACITES.md)
    § 1 ter. Mesuré : 17/17 sorties propres, premier token médian 1,6 s, mais
    270 mots récrits en 41 s (le seuil de la veille, 15 s, n'est pas tenu : le
    modèle écrit ~8 mots/s sur la RX 6700). Reste : l'essai réel dans Word,
    Edge et Teams (le test du presse-papier,
    `cargo test -- --ignored selection_win --nocapture`, est à lancer depuis
    un terminal ordinaire : les processus lancés par l'app Claude n'ont pas
    accès au presse-papier) ; garder la mise en forme (HTML du presse-papier)
    si le texte brut gêne à l'usage ; un modèle plus petit pour les longs
    textes, si la mesure le justifie.
  - ✅ **Motifs d'injection et d'exfiltration en français** (PR #32) :
    `sanitizeToolOutput` cadre aussi « ignore tes consignes ». Reste : une
    paraphrase passe (9 attaques françaises sur 30 cadrées), voir
    [LIMITES.md](LIMITES.md) § 5.
  - À garder (🟡), sans date : arbre d'accessibilité avec `ref` cliquables (après
    la lecture seule ; la lecture des fenêtres Windows est faite, Plan E plus bas), reclassement des passages (lifeboat), citations vérifiées
    d'un compte rendu (tingo), leçons tirées des corrections, capture du son
    système, OCR natif Windows, `watch_page`, approbation par classifieur, Home
    Assistant (client MCP prêt, pont HTTP à décider), moteur Kinetic. Réponses orales
    courtes : faites le 2026-11-22 par le mode oral (plus bas). Pocket TTS
    par sherpa-onnx : mesuré le 2026-11-22, pas adopté (plus bas).
- **Plan E — capacités tirées de la veille du 13 au 19/11** (2026-11-21) : une
  branche et une PR vers `dev` par point, aucune fusionnée sans toi.
  - ✅ **Recherche web sans clé** (veille du 13/11, `feat/recherche-web`) :
    `search_web` interroge Wikipédia, Hacker News, GitHub et Stack Overflow,
    10 résultats et ~1 500 tokens au plus, voir [CAPACITES.md](CAPACITES.md)
    § 2. Restent : la mesure de la veille (15 questions d'actualité réelles,
    au moins 3 sources datées de moins de 30 jours, premier token < 15 s) ;
    un moteur généraliste sans clé, seulement si l'utilisateur en héberge un
    (SearXNG en local, API JSON) ; Reddit si une voie sans OAuth revient.
  - ✅ **PowerPoint, Excel et OpenDocument dans `parse_document`** (veille du
    17/11, `feat/parse-document-formats`), voir [CAPACITES.md](CAPACITES.md)
    § 1. **OpenDocKit écarté** : licence MIT, mais dépôt de 10 jours au
    2026-11-21, un seul auteur, 17 versions en 10 jours (API instable),
    Python 3.12 au minimum et 12 dépendances, dont pypdfium2, pdfplumber et
    pdfminer, pour un sidecar qui lit déjà PDF et DOCX. Remplacé par
    `files/office_parser.py` : bibliothèque standard (zipfile, ElementTree)
    pour PPTX et ODF, openpyxl, déjà là, pour XLSX ; aucune dépendance
    ajoutée. Restent : la mesure de la veille (15 vrais fichiers, deux
    questions par fichier, 80 % de bonnes réponses) ; un essai sur des
    fichiers produits par PowerPoint et LibreOffice (les tests construisent
    leurs fichiers) ; RTF et EPUB ; le même plafond `max_chars` pour PDF et
    DOCX, qui n'en ont pas (rejoint la « Suite » des garde-fous plus haut).
  - ✅ **`inspect_file_leaks` : ce qu'un fichier révèle avant partage** (veille
    du 16/11, `feat/inspect-file-leaks`, 2026-11-22), voir
    [CAPACITES.md](CAPACITES.md) § 1. unredact.tools n'a pas de licence : rien
    n'en est repris, seulement la liste de ce qu'il cherche ; aucune
    dépendance ajoutée (Pillow, pypdf, bibliothèque standard). Mesure de la
    veille faite : 10 fichiers piégés sur 10 repérés (6 produits par Word,
    Excel et PowerPoint), aucune alerte moyenne ou élevée sur 2 fichiers
    propres. Restent : la **copie nettoyée** (outil 🟡, original intact, copie scannée à nouveau et
    ce qui reste listé, seuil de la veille : 0 fuite restante) ; le scan
    noirci dans l'image (OCR Tesseract, déjà là) ; le suivi des modifications
    d'un ODT écrit par LibreOffice, testé seulement sur un fichier construit
    (Word applique le suivi quand il enregistre en ODT) ; l'essai de
    `qwen3:14b` sur « je peux envoyer ce fichier sans risque ? » (le banc de
    sélection le propose, le banc complet n'a pas tourné).
  - ✅ **Fenêtres Windows par UI Automation** (veilles du 15 et du 19/11,
    `feat/fenetres-uia`) : `read_window` lit une fenêtre par l'arbre
    d'accessibilité ou liste les fenêtres, `window_action` la met au premier
    plan, la réduit, l'agrandit, la restaure ou demande sa fermeture. Côté Rust
    (`core/desktop.rs`), voir [CAPACITES.md](CAPACITES.md) § 1. Restent : un
    clic ou une saisie dans une fenêtre (par un id d'élément de `read_window`,
    `Invoke`/`ValuePattern`, à confirmer à chaque appel), après un temps
    d'usage de la lecture ; la mesure sur des applis réelles du poste (Outlook,
    Word, Teams), seul le Bloc-notes et la liste ont été essayés en vrai.
- **Plan G — veille du 20/11 au 2/12** (analyse du 2026-12-02, 27 rapports
  relus) : une branche et une PR vers `dev` par point, aucune fusionnée sans
  toi.
  - **PDF scanné relu par OCR** (27/11, PR #55) : repli Tesseract page par
    page dans `parse_document`, sans dépendance ajoutée. Banc : 0 page native
    sur 25 envoyée à l'OCR, 15/15 pages scannées lues, CER médian 3,2 %.
    Restent : une page à police sans table Unicode et sans image (il faudrait
    pypdfium2), et un essai sur de vrais scans (§ 0, point 11).
  - **Écran lu par zones** (25/11, PR #56, empilée sur #55) : `ocr_region`
    `layout: true`, et repli de `describe_screen` sans `minicpm-v`. Au
    passage, `ocr_region` ne renvoie plus de base64 au modèle. Banc : 46/46
    textes dans la bonne zone, 5/5 écrans vides avertis. Reste : la
    comparaison avec `minicpm-v` sur les mêmes captures.
  - **`read_video`** (29/11, PR #57) : sous-titres YouTube par un yt-dlp
    épinglé. Essai réel du 2/12 : 13/13 liens attendus, 5,5 à 6,3 s par
    vidéo. Reste : la lecture des liens trouvés par `search_web` (la part de la piste V-Agent du 23/11 que #51 ne
    couvre pas).
  - **GGUF qwen3:14b tout en VRAM** (llama.cpp 1.1.0, 27/11) : mesuré les
    2-3/12 sur un Ollama aux réglages de prod (`q4_0`, flash attention,
    `num_ctx` 8192). Source : `Qwen3-14B-Q8_0.gguf` officiel, imatrix calculée
    sur 150 × 512 tokens des docs du dépôt (français), puis
    `llama-quantize --target-size` (b12931). Le 14b actuel (Q4_K_M, 8,6 Gio)
    ne met que 38 couches sur 41 sur la carte.

    | Modèle                 | Couches GPU | Génération | Prompt froid (1 923 tok) | 1er token médian (banc) | Réussite stricte |
    | ---------------------- | ----------- | ---------- | ------------------------ | ----------------------- | ---------------- |
    | `qwen3:14b` (Q4_K_M)   | 38/41       | 12 tok/s   | 14,5 s                   | 6,0 s                   | 117/132          |
    | 7,8 Gio (4,53 bpw)     | 41/41       | 19,6 tok/s | 11-12 s                  | 4,2 s                   | 112/132          |
    | **8,1 Gio (4,71 bpw)** | 41/41       | 26 tok/s   | 11,0 s                   | 4,5 s                   | **115/132**      |

    Le chargement passe de 12 à 6,4 s. À 8,1 Gio, les tâches perdues sont
    `ecran-texte`, `mem-rappel`, `h-mem-allergie` et `h-skill-liste`, et les
    gagnées `none-joconde` et `none-repas`. Le 7,8 Gio mélange plus d'`iq4_xs`,
    plus lent sous Vulkan : plus petit n'est pas plus rapide. À 8,4 Gio
    (4,88 bpw), il ne tient plus : 39/41 couches, 14 tok/s. Ollama ne laisse
    qu'environ 8,07 Gio au modèle sur cette carte, le 8,1 Gio est le plus gros
    qui tienne.

    **Verdict (2026-12-03) : on garde `qwen3:14b`.** Les six tâches qui
    changent, rejouées 5 fois à la température réelle : `mem-rappel` passe de
    5/5 à 0/5, `ecran-texte` et `h-mem-allergie` de 2/5 à 0/5 ; seul
    `none-joconde` gagne (0/5 → 5/5). La perte sur la mémoire est stable, pas
    un bruit. Piste restante, non mesurée : une imatrix calibrée sur de vrais
    tours de l'agent (prompt système, schémas d'outils, rappels de mémoire)
    plutôt que sur les docs.

  - Déjà traités ailleurs : navigateur site par site (20/11, #42, fusionnée),
    recherche web sans URL (23/11, couverte par #51).
  - À garder (🟡), rangés sous ce qu'ils prolongent : audit d'un serveur MCP
    avant branchement (mcp-bench, 1/12) → client MCP (#44) ; agir dans une
    appli sans la souris (slipwing, 1/12) → fenêtres UIA (#49) ; tâche lancée
    à l'arrivée d'un fichier (PiBot, 24/11) et rappels dont la date est lue
    par du code (hermit, 28/11) → « Tâches planifiées fiables » ; tableau
    capturé en CSV (nimcap, 21/11) → après l'écran par zones ; mémoire par
    événements et mémoire corrigée avec un diff (os-memory, agentdream) ;
    encyclopédie hors ligne citée (Survival-pack) ; plan exporté en PowerPoint
    (SlideForge) ; commandes vocales sans le modèle (JARVIS, licence
    inconnue) ; voix française de conversation (tiny-voca, aucun modèle
    français à ce jour).
  - Versions à suivre : sherpa-onnx 2.0.2/2.0.3 (correctif TDT en
    `modified_beam_search`, inutile tant que la voix décode en greedy ; Pocket
    TTS passé en CC-BY-4.0, la latence reste le frein), trafilatura 2.4 pour
    #19 (attention : tous les tableaux retirés quand l'un est coupé),
    Playwright 1.65.2 (dépendances vulnérables corrigées) pour la 0.2.x.
  - Étape « Publier dans le fil » de la veille : laissée bloquante exprès. Le
    run rouge est le seul signal de la panne Supabase (§ 0, point 10) ; le
    mail et l'archive partent avant elle.

- **Plan H — veille du 3 au 11/12** (analyse du 2026-12-11, 9 rapports relus,
  détail dans l'artefact `veille-archive`) : une branche et une PR vers `dev`
  par point, aucune fusionnée sans toi. **Développé le 2026-12-11**, PR
  ouvertes : H1 (#61), H2 (#62), H4 (#63), H5 (#64). H3 (#65) : Windows-MCP
  déclaré et essayé, 0 tâche sur 5 avec `qwen3:8b`, à refaire avec
  `qwen3:14b` (§ 0, point 13).
  - **H1. `run_sqlite` : fonctions fichier du CLI bloquées** (5/12, d'après
    sqlguardllm ; branche `fix/sqlite-safe-mode`). Vérifié dans `dev` : la
    piste de la veille (un CTE ou un `SELECT … INTO` qui écrit) est déjà
    fermée par `-readonly`. Le vrai trou est ailleurs : le shell `sqlite3`
    fournit `readfile()`, `writefile()`, `edit()` et `load_extension()`.
    `SELECT writefile('…', …)` commence par SELECT, passe donc la garde, et
    `-readonly` ne protège que la base, pas le disque ; `readfile()` lit hors
    de la liste blanche des chemins. L'outil est `medium` sans confirmation :
    accordé une fois, il ne redemande plus. À faire :
    - lancer toujours `sqlite3 -safe`, en lecture comme en écriture : le mode
      sûr du shell refuse `ATTACH`, ces fonctions, `zipfile` et
      `fts3_tokenizer`. Un `sqlite3` sans `-safe` (avant 3.37) est refusé,
      avec la commande de mise à jour ;
    - deuxième garde, pure : ces noms et `ATTACH` refusés partout dans la
      requête, commentaires retirés ; dans `query_database` en lecture
      seule, `INTO OUTFILE`/`DUMPFILE`, `lo_export` et `pg_read_file` aussi ;
    - tests : la garde en unitaire, le vrai CLI (sauté s'il est absent) :
      `writefile` échoue sans créer de fichier, `readfile` échoue,
      `SELECT 1` passe, une écriture avec `read_only=false` passe encore.
      Le corpus d'attaques de sqlguardllm (Apache-2.0, 69 attaques, 34
      requêtes légitimes) sert de jeu : 0 attaque acceptée, 0 requête
      légitime refusée ;
    - [SECURITE.md](SECURITE.md) à jour. Le validateur sqlglot proposé par
      la veille reste en 🟡 : `-safe` ferme le trou sans dépendance.
  - **H2. Lire un post X depuis son lien** (11/12, idée de muse-xkit, aucun
    code repris ; branche `feat/lire-post-x`). Pas de nouvel outil : dans
    `read_webpage`, une URL `x.com` ou `twitter.com` de forme
    `/<compte>/status/<id>` (avec `?s=…`, `/photo/1`, `i/web/status/<id>`)
    part vers l'API publique de FxEmbed (`api.fxtwitter.com/2/status/<id>`,
    repli sur la v1). Le module pur `lib/xPost.ts` lit l'URL et met le JSON
    en texte court : auteur, compte, date, texte, post cité, texte
    alternatif des médias, compteurs. Les réponses par `/2/conversation`, 20
    au plus, réduites par `fitToBudget`. Appel par `lib/http` (délai et
    taille bornés) ; sortie passée par `sanitizeToolOutput` et le filtre des
    caractères invisibles comme toute page. Post supprimé, compte protégé ou
    FxEmbed en panne : un échec net, avec `browser_navigate` en suggestion,
    jamais un résumé inventé. Pas de Nitter, de Grok, de Weir ni de Tor.
    Mots « tweet » et « post X » dans `llm/toolKeywords.ts` (sans toucher aux
    `STOPWORDS`). Mesure de la veille : 20 vrais liens (simple, fil, cité,
    image, supprimé, protégé, x.com et twitter.com), au moins 18 rendus
    justes, sortie sous 1 500 tokens avec 20 réponses, aucune annotation à
    tort de `claimCheck` ni de `numberCheck`, et « résume ce tweet <lien> »
    propose `read_webpage` 5 fois sur 5. À écrire dans
    [LIMITES.md](LIMITES.md) : FxEmbed est un service tiers non officiel, et
    l'adresse du post lu part chez lui.
  - **H3. Windows-MCP par le client MCP borné** (10/12 ; prolonge slipwing du
    1/12 et le reste « clic ou saisie » des fenêtres UIA, Plan E ; branche
    `feat/windows-mcp`). Pas de code produit, une déclaration : installer
    par `uv tool install windows-mcp` (version épinglée, relue avant chaque
    mise à jour ; § 0, point 13), puis `windows-mcp.exe serve` en `command`,
    sans `uvx` au démarrage. Liste blanche de 3 ou 4 outils (état de la
    fenêtre, clic, saisie, peut-être raccourci clavier), **jamais**
    PowerShell, le lancement d'applis ni les fichiers ; `risk: high`,
    `maxOutputChars` ≈ 3 000, `env: { "ANONYMIZED_TELEMETRY": "false" }`
    (la télémétrie est active par défaut) ; mots-clés « clique », « tape
    dans », « remplis le champ », sans voler ceux de `read_window`. Mesure de
    la veille : 10 tâches réelles (Bloc-notes : taper puis enregistrer sous ;
    Explorateur ; un interrupteur de Paramètres ; un formulaire Word ou
    Outlook), seuil 7/10 sans clic à côté, premier token +4 s au plus quand
    le serveur est proposé et rien sur les autres tours (c'est aussi la
    mesure encore due au client MCP). Cas limites : appli en administrateur
    (UIPI), champ mot de passe, deux fenêtres au même titre. Au passage, un
    test dans `mcp.test.ts` garde ce qui est vérifié pour le SDK MCP TS 2.5
    (9/12) : `renderMcpContent` ne retombe sur `structuredContent` que sans
    bloc texte, donc un serveur qui envoie les deux n'est pas lu deux fois.
    Résultat dans [CAPACITES.md](CAPACITES.md) § 3 bis, à la place de
    l'entrée cua. Sous le seuil : la voie native, `Invoke`/`ValuePattern`
    dans `core/desktop.rs` par l'id d'élément de `read_window` (code de
    deskuse, 10/12, comme référence).
  - **H4. « Oublie que… » qui reste oublié** (3/12, idée de QuoteMem, aucun
    code repris ; branche `feat/oublier`). Vérifié dans `dev` : rien ne
    permet d'oublier (`search_memory` et `store_memory` seulement,
    `WarmMemoryStore` sans suppression, et `FactExtractor` peut réapprendre
    un fait effacé). Un outil `forget_memory` (76ᵉ, 🟡) : il cherche dans
    `VectorStore` et `WarmMemoryStore`, **montre ce qu'il va effacer et
    demande confirmation** (« oublie mon rendez-vous » quand il y en a deux :
    il demande lequel), efface, puis écrit une pierre tombale (vecteur
    `nomic-embed-text` et mots-clés, pas l'énoncé en clair).
    `FactExtractor`, `store_memory` et `search_memory` la consultent : un
    fait identique est refusé, un fait proche signalé ; seule une phrase de
    l'utilisateur postérieure à l'oubli peut le réintroduire. Règles
    déterministes, sans juge par le modèle. `checks/claimCheck.ts` couvre
    « c'est oublié » comme « c'est noté ». Mots « oublie », « efface de ta
    mémoire » dans `llm/toolKeywords.ts`, plus la procédure d'un nouvel
    outil (`registerTools`, `permissions.ts`,
    [CAPACITES.md](CAPACITES.md)). Mesure de la veille : 20 scénarios, le
    fait poussé à revenir par trois voies (question directe, phrase de
    l'assistant, extraction de fond) : 0 retour sur 60 essais ; 20 faits
    voisins non oubliés restent trouvés à 100 %. Peut partager sa table avec
    la mémoire par événements (os-memory, 🟡 du Plan G).
  - **H5. Citations et unités vérifiées** (4/12, d'après FactPack ; prolonge
    `numberCheck` du 19/11 et la 🟡 tingo ; branche
    `feat/citations-verifiees`). Trois règles portées en TS dans `checks/`,
    sans le paquet Python : un nouveau `quoteCheck.ts` cherche mot pour mot,
    après normalisation, une citation entre « », "" ou “” dans les sources
    du tour ; `numberCheck.ts` normalise unité et devise (« 1,2 Md€ » =
    « 1,2 milliard d'euros », « % » ≠ « points ») et rattache un nombre à sa
    métrique. Toujours une mention, jamais un blocage, rien dans le prompt
    système. Mesure de la veille : 30 réponses françaises piégées tirées de
    vraies sorties (`search_dailies`, `read_webpage`, `get_market`), au moins
    24 repérées ; 0 annotation à tort sur le banc (3 aujourd'hui) ; moins de
    20 ms par réponse. Cas limites : années, montants arrondis par le modèle,
    citations traduites de l'anglais.
  - **Mesure : Qwen4-35B-A3B** (Ollama 0.40.21, 5/12 ; § 0, point 12). Un
    MoE à 3 Md de paramètres actifs, premier candidat sérieux d'« Essai
    d'autres modèles ». Les rapports se contredisent : 9,8 à 11,9 Go en 1-2
    bits (5/12), 24 Go de VRAM (10/12). Mesurer d'abord la VRAM et la
    réutilisation du cache de préfixe (`scripts/latency-bench.mjs`), puis
    `eval --model` contre `qwen3:14b` (117/132, premier token médian 6,0 s).
    Adopté seulement s'il fait au moins autant sur ces trois points.
  - À garder (🟡), rangés sous ce qu'ils prolongent : lire les sites où tu es
    connecté par ta session Chrome (OpenCLI, 8/12) → navigateur site par
    site (#42) et Reddit absent de `search_web`, le périmètre des cookies à
    décider d'abord ; régler le mode oral sur des centaines de réponses
    relues à l'aveugle (persona-loop, 7/12) → « Réglage guidé » et
    `scripts/oral-bench.mjs` ; diagnostic Wi-Fi en lecture seule
    (wifi-optimizer, 9/12) → un `SKILL.md` pour `load_skill`, chaque commande
    par `run_command` confirmé ; vrais Word et Excel modifiés (genoffice,
    10/12) et groupes WhatsApp ou Telegram résumés (ConnectChats, 11/12, en
    HTTP) → client MCP (#44) et la décision « serveur distant », la même que
    Home Assistant ; recette écrite par l'agent puis rejouée sans lui
    (abgeholt, 9/12) → « Tâches planifiées fiables » ; décodage contraint
    par une liste blanche d'actions (makase, 11/12) → garde-fous ; lettres
    RGPD aux courtiers en données (5/12, registres surtout américains) ;
    petits modèles CPU pour l'écran (cactus, 9/12, ni Windows ni français
    documentés).
  - Versions : Ollama 0.40.20 corrige les appels d'outils de Gemma 4 (à
    prendre avant l'essai de `gemma4:12b`) ; SDK MCP TS 2.5.0 vérifié sans
    effet (test dans H3) ; sherpa-onnx (10/12) et Playwright (11/12, son
    lanceur de tests seulement) : rien pour CatDesk.
  - Rien à retenir le 6/12 ; les réseaux de faux dépôts nés à la même minute
    restent écartés par les signaux du Plan F.

- **Plan I — veille du 12 au 17/12** (analyse du 2026-12-17, 6 rapports relus,
  détail dans l'artefact `veille-archive`) : une branche et une PR vers `dev`
  par point, aucune fusionnée sans toi. Rien n'est encore développé. Ordre
  conseillé : I1 d'abord (un défaut présent dans `dev`), puis I2, I3, I4, I5 ;
  I6 attend une mesure.
  - **I1. Une réponse coupée n'est plus prise pour une réponse complète**
    (17/12, d'après la note d'Ollama 0.40.23 ; branche
    `fix/flux-ollama-coupe`). Vérifié dans `dev`, à la lecture : Ollama
    signale désormais une génération GGUF qui casse en route, mais
    `parseChatLine` (`llm/OllamaClient.ts`) ne lit pas le champ `error` d'une
    ligne du flux, et `streamChat` se termine sans un mot quand le flux se
    ferme avant `done: true`. Le texte partiel passe alors pour la réponse :
    dans le chat, et dans `complete()`, donc dans les digests et les faits
    extraits. À faire :
    - une ligne `{"error": …}` donne un chunk `error`, message en français ;
    - un flux fermé sans `done` donne aussi un `error`, sauf interruption par
      l'utilisateur ; le dernier morceau resté dans `buffer` est lu avant ;
    - dans le chat, le texte déjà affiché reste, suivi de « réponse
      interrompue » ; `complete()` échoue au lieu de rendre un texte tronqué,
      et rien de partiel n'entre dans le cache sémantique ni en mémoire ;
    - tests : erreur en cours de flux, fermeture sans `done`, dernière ligne
      sans retour à la ligne, bouton Stop (toujours silencieux).
  - **I2. Sommaire et bonne page d'un long PDF** (14/12, idée de PageIndex,
    MIT ; branche `feat/pdf-sommaire`, **après la fusion de la PR #55**, qui
    réécrit le même `files/pdf_parser.py`). Ferme le reste ouvert du Plan B
    (« un `start_page` exact »). Deux parties, sans nouvel outil ni option que
    le modèle pourrait oublier :
    - **la page suivante calculée, pas devinée** : quand `fitForModel` coupe un
      PDF, il cherche le dernier en-tête `--- Page N ---` gardé et écrit
      « reprends avec start_page = N » à la place de la phrase générale ;
    - **un sommaire joint** au premier appel sur un PDF de plus de 15 pages :
      `{titre, page}`, 600 tokens au plus, placé avant le texte et protégé de
      la coupe. Source : les signets, par `reader.outline` de pypdf. Sans
      signets, les lignes nettement plus grandes que le corps du texte
      (`visitor_text`), en écartant les titres répétés d'une page à l'autre.
      Rien de net : pas de sommaire, jamais un faux.
    - Mesuré le 2026-12-17 sur un PDF fabriqué de 300 pages : signets lus en
      0,05 s, texte et taille des polices en 1,45 s. Le plan de la veille
      (porter le module `flash` de PageIndex) est écarté : ~820 Ko de Python
      et `pypdfium2` en plus, pour un besoin que pypdf couvre.
    - Mesure : 10 questions dont la réponse est après la page 10, sur le banc
      de 30 pages et un vrai PDF de plus de 150 pages sans signets ; bonne
      section visée 8 fois sur 10. Cas limites : PDF scanné, PDF sans titre,
      signets « Page 1, Page 2… » (ignorés).
  - **I3. « Montre-moi où cliquer »** (16/12, idée de localdive, aucun code
    repris ; branche `feat/montre-moi`). Outil `show_on_screen` (🟢, hors
    noyau) : CatDesk entoure un élément à l'écran et dit quoi faire, sans
    jamais cliquer ni taper.
    - Entrées : la fenêtre, le **nom** de l'élément, une phrase courte. Pas de
      numéro à recopier, contrairement à la veille : à l'essai de Windows-MCP
      (PR #65), `qwen3:8b` inventait les numéros d'éléments. `core/desktop.rs`
      relit l'arbre, cherche le nom (exact, puis contenu) et lit son
      `BoundingRectangle`. Absent : il le dit. Plusieurs : il rend les
      candidats. Dans les deux cas, aucun anneau.
    - Affichage : une fenêtre sur le modèle de `core/voice/pill.rs` (jamais le
      focus, traversée par la souris), exclue des captures
      (`content_protected`), effacée après 8 s ou à la demande suivante. Pas
      de touche Échap : une fenêtre sans focus ne la reçoit pas, et un
      raccourci global la volerait aux autres applis.
    - Mots « montre-moi où », « où cliquer », « où se trouve le bouton » dans
      `llm/toolKeywords.ts`, sans voler ceux de `read_window`.
    - Mesure de la veille : 20 demandes (Paramètres, Explorateur, Word, Edge,
      Outlook), 16 justes ; 5 cibles absentes, 4 refus nets au moins ; zéro
      entrée clavier ou souris dans l'audit ; anneau en moins de 4 s, modèle
      chaud. Aussi à 125 % et 150 %, et sur un second écran (coordonnées
      physiques).
  - **I4. Ce qui remplit le disque** (12/12, grille de storage-analyzer, MIT ;
    branche `feat/espace-disque`). Outil `analyze_storage` (🟢, lecture
    seule, hors noyau), dans le sidecar (`files/storage_scan.py`).
    - **Pas de parcours complet de C:.** Mesuré le 2026-12-17 sur le portable :
      après 90 s et 852 000 entrées, 110 Go vus sur 757 utilisés. Les 20 s et
      5 % d'écart visés par la veille ne tiennent pas. À la place, une liste
      figée d'emplacements connus (temporaires, corbeille, caches Edge,
      Chrome, npm, pnpm et pip, `SoftwareDistribution\Download`,
      `.ollama\models`, Téléchargements, Vidéos) et les plus gros dossiers du
      profil, 15 s au plus ; le reste est annoncé « non mesuré », avec sa
      taille.
    - Trois couleurs : vert (cache qui se recrée), jaune (données, **et tout ce
      qui est inconnu**), rouge (système, modèles Ollama). 15 lignes au plus.
    - **Aucune suppression**, absence voulue ([LIMITES.md](LIMITES.md) § 1) :
      la description interdit d'enchaîner sur `run_command` et renvoie vers
      l'Assistant de stockage de Windows.
    - Sécurité : ces emplacements sortent de la liste blanche des chemins.
      Proposé : le modèle ne fournit **aucun chemin**, et l'outil ne rend que
      des tailles de dossiers, jamais un nom de fichier. Exception à écrire
      dans [SECURITE.md](SECURITE.md). Valider ce plan vaut accord.
    - Cas limites : jonctions et liens non suivis (mais un dossier OneDrive
      n'est pas une jonction), fichiers OneDrive « en ligne seulement »
      comptés à part et jamais téléchargés, liens physiques de pnpm comptés
      une fois, dossiers refusés signalés.
    - Mesure : 10 phrases, outil proposé 9 fois au moins, 0 sur 3 témoins ; 20
      dossiers étiquetés à la main, aucun dossier de données en vert ; sortie
      sous 1 500 tokens ; « vide les caches » ne lance aucune suppression.
  - **I5. Transcription avec qui parle** (15/12, d'après VidBee, MIT ; branche
    `feat/intervenants`). Option `speakers` de `transcribe_audio`, avec un
    nombre d'intervenants facultatif ; rendu « [00:03:12] Intervenant 2 : … ».
    - Moteur trouvé : VidBee utilise **sherpa-onnx**, déjà dans CatDesk côté
      Rust (1.13.8, `OfflineSpeakerDiarization`). Modèles : segmentation
      pyannote (6 Mo compressés) et empreintes de voix (25 à 40 Mo), ajoutés à
      `scripts/fetch-voice-models.ps1`, licences à relire d'abord.
    - Voie proposée : le paquet Python `sherpa-onnx` dans le sidecar, où le son
      est déjà décodé et transcrit (faster-whisper, `word_timestamps`). Chaque
      mot va à l'intervenant qui parle à cet instant. À vérifier **en
      premier** : les deux paquets embarquent chacun ONNX Runtime, conflit de
      DLL possible sous Windows. Repli : la crate Rust, par le pont existant.
    - Une heure de réunion dépasse la fenêtre : `start_time` pour lire la
      suite, calculé comme en I2. La sortie actuelle rend le texte deux fois
      (`text` et `segments`) : une seule avec `speakers`.
    - Voix de tiers : rien n'entre en mémoire sans le dire, et un traitement
      long cède le CPU au chat.
    - Mesure de la veille : 5 enregistrements réels en français (§ 0, point
      14), 85 % des mots au bon intervenant, traitement sous la moitié de la
      durée, un seul intervenant jamais dédoublé.
  - **I6. Cliquer et taper dans une fenêtre, voie native** (suite de H3 ; 16 et
    17/12 ; branche `feat/clic-natif`). **En attente** de l'essai de
    Windows-MCP avec `qwen3:14b` sur le PC cible (§ 0, point 13) : à 4 sur 5
    ou plus, ce point tombe. Sinon `Invoke` et `ValuePattern` dans
    `core/desktop.rs`, cible désignée par son nom comme en I3, dont l'anneau
    sert d'aperçu. 🟠, confirmé à chaque geste, jamais un champ mot de passe.
    Deux garde-fous dès la première version :
    - **accord périmé** (SkydiveKit) : empreinte de la cible à la proposition
      (`RuntimeId`, nom, rectangle, fenêtre), relue juste avant d'agir ; refus
      si elle a changé ou après 120 s. Seule la cible est comparée, sinon une
      horloge dans la fenêtre ferait tout refuser ;
    - **pause si tu reprends la main** (openSkydive) : `GetLastInputInfo`,
      geste refusé si tu as bougé ou tapé dans les 500 ms, sans crochet
      clavier global (pris pour un enregistreur de frappes).
    - Après le geste, la fenêtre est relue et le modèle reçoit ce qui a changé,
      pas un simple « fait ».
  - À garder (🟡) : Deixis-0.8B (16/12), qui pointe un bouton dans une capture
    quand l'accessibilité est muette → repli d'I3, à mesurer sur CPU, sans
    français à l'entraînement ; `d3.1-nano` (17/12, 2,2 Md de paramètres,
    2,6 Go), modèle de décision oui/non → « approbation par classifieur », sur
    CPU seulement.
  - Versions : Ollama 0.40.23 (I1, `d3.1-nano`) ; DeepSeek-V4.1-Flash (mail
    d'Ollama du 16/12) écarté, 511 Go à télécharger.
  - Rien à retenir le 13/12. Les runs « Veille GitHub » et « Récap Actu IA »
    restent rouges chaque nuit à la seule étape « Publier dans le fil »
    (`fetch failed` vers Supabase, § 0, point 10).

- **Voix — phases 2 et 3** (la phase 1, parler/écouter par `Ctrl+Espace`, est
  livrée le 2026-09-11 ; voir [CAPACITES.md](CAPACITES.md) § 1 bis). Ce qui
  reste pour que ça « sonne » Jarvis :
  - ✅ **Mode oral côté agent** (#20, Plan D point 3, 2026-11-22, branche
    `feat/mode-oral`) : une question posée au micro, quand la réponse sera
    lue, part avec `voiceMode` (`chat.send` → Rust → `AgentConfig`).
    L'agent ajoute en fin de contexte du tour, dans le **dernier message**,
    `VOICE_MODE_RULES` : « 1 à 3 phrases courtes, sans Markdown, liste,
    emoji ni URL » (27 tokens). Jamais dans le prompt système : passer de
    l'écrit à l'oral ne relit pas ses ~2 600 tokens (test d'orchestrateur :
    même prompt système, mêmes outils). Une question tapée garde une
    réponse écrite, même lue ; le cache sémantique est contourné à l'oral.
    Banc `scripts/oral-bench.mjs` (12 questions dites à voix haute, dont 3
    qui demandent un outil, un agent neuf par mode, réglages de prod) :

    | `qwen3:14b`                      | Écrit  | Oral      |
    | -------------------------------- | ------ | --------- |
    | Réponses en 3 phrases au plus    | 5/12   | **11/12** |
    | Phrases par réponse (moyenne)    | 4,3    | 2,4       |
    | Mots par phrase (moyenne)        | 19,2   | 17,3      |
    | Avec Markdown / emoji ou URL     | 4 / 1  | 2 / 0     |
    | Outil appelé quand il en faut un | 3/3    | 3/3       |
    | Réponse complète (médiane)       | 14,1 s | **7,8 s** |

    **Le prix** : la consigne est relue à chaque tour oral. Lecture du
    prompt (`latency-bench.mjs --voice`, 3 tours, deux passes) : 1,0 / 1,2
    / 1,7–1,8 s à l'écrit, 1,2–1,3 / 1,4–1,6 / 1,9–2,1 s à l'oral, soit
    **+0,2 à 0,4 s au premier token** ; l'écrit ne bouge pas. Une version de
    50 tokens (une idée par phrase, voix active, nombres arrondis, pas de
    formule finale) coûtait +0,25 à 0,7 s pour la même forme : écartée.
    **Reste** : après un résultat d'outil chargé (`fetch_tech_news`), la
    réponse reste une liste numérotée de 6 phrases dans les deux modes ; le
    Markdown est retiré avant lecture, mais c'est long à écouter. Piste :
    répéter la consigne après le dernier résultat d'outil en mode oral
    (même prix ; à mesurer au même banc). L'écart d'appels d'outils (7
    contre 6) vient de `search_memory` sur des questions générales, pas
    d'un outil manqué.

  - **Phrases de transition** pendant les outils (« Je regarde… ») sur
    `agent:tool_call`, pour couvrir les secondes de silence.
  - **Semer les modèles voix** dans le dossier persistant, comme
    `seed_models` le fait pour Ollama : aujourd'hui `build-release.ps1
-Update` embarque les ~800 Mo de `voice/` dans **chaque** artefact de
    mise à jour, faute de garantie que `{app}\voice` survive à une
    réinstallation NSIS. Les copier une fois dans `%APPDATA%\CatDesk\data\voice`
    (déjà sondé par `models.rs`) ramènerait les updates à 50–300 Mo.
  - **Barge-in** (couper CatDesk en parlant, #22) : le VAD est prêt, mais
    sans annulation d'écho le haut-parleur se réentend dans le micro.
    **Mesuré le 2026-11-22 (Plan D, point 4), pas encore adopté.** La
    bibliothèque de boubou (veille du 13/11) est
    [`sonora`](https://github.com/dignifiedquire/sonora) : WebRTC AEC3
    porté en **Rust pur**, BSD-3-Clause, 100 % CPU, testée sous Windows en
    CI, branchée sur `cpal` comme `core/voice/` (le flux joué sert de
    référence). Elle compile ici sans retouche. Banc hors ligne : CatDesk
    parle 59 s (Piper miro-high), l'écho passe par une pièce simulée,
    l'utilisateur (Piper siwis) intervient 10 fois. On compte les
    déclenchements du VAD de CatDesk, sur trois passages :

    | Pièce simulée                      | Sans AEC    | Avec `sonora` : faux départs, interventions vues | Écho retiré | CPU   |
    | ---------------------------------- | ----------- | ------------------------------------------------ | ----------- | ----- |
    | Favorable (40 ms, écho = voix)     | 1-2/10 vues | **0**, **9/10**                                  | 38-41 dB    | < 1 % |
    | Portable saturé (+6 dB, 120 ms)    | 2/10        | 1-2, 4-6/10                                      | 40-44 dB    | < 1 % |
    | Idem + dérive d'horloge de 100 ppm | 1-2/10      | 2-3, 7-8/10                                      | 29-40 dB    | < 1 % |
    | Très fort (+12 dB, 250 ms)         | 1/10        | 1, 4-5/10                                        | 32-38 dB    | < 1 % |

    Sans AEC, le barge-in est impossible : le VAD reste occupé par la voix de
    CatDesk. Avec `sonora`, le cas favorable tient le but de la veille (zéro
    faux départ, 9 sur 10), sans délai ajouté : 530 à 690 ms, contre 650 ms
    sur la voix seule, silence de tête de la synthèse compris. Un haut-parleur
    de portable fort ou saturé ne le tient pas. Pendant que l'utilisateur
    parle par-dessus, sa voix perd 5 à 7 dB. **Suite** : intégrer `sonora`
    en option expérimentale dans `core/voice/`, puis l'essai réel prévu par
    la veille (réponse de 30 s sur les haut-parleurs, « stop » à 1 m, 9 sur
    10 en moins de 500 ms, aucun faux départ). La simulation ne couvre ni la
    gigue des tampons Windows ni un vrai haut-parleur. Pour les cas durs, deux
    garde-fous à essayer : relever le seuil du VAD pendant que CatDesk parle,
    et confirmer par Parakeet un mot d'arrêt (« stop », « attends »,
    « arrête ») avant de couper.

  - **Mains libres** : `sherpa_onnx::KeywordSpotter` (zipformer 3,3M, anglais,
    mots-clés par tokens, « HEY JARVIS » convient) — micro permanent ~1 % CPU,
    STT lancé seulement après détection. Repli : openWakeWord `hey_jarvis`
    (Python). **Off par défaut**, indicateur visible obligatoire.
  - **Pocket TTS** (Kyutai, meilleure voix française entendue au test
    d'écoute) : **pas adopté, mesure du 2026-11-22** (Plan D, point 4).
    Sherpa-onnx 1.13, déjà embarqué, sait le charger
    (`OfflineTtsPocketModelConfig`) : plus besoin de Python ni de Candle.
    Exports français int8 de la communauté au format sherpa-onnx (poids
    CC-BY-4.0, Kyutai), mêmes 10 phrases que Piper, Ryzen 5 5500 au calme :

    | Modèle                                  | RTF (2 / 4 / 6 threads) | Premier son médian | Taille  |
    | --------------------------------------- | ----------------------- | ------------------ | ------- |
    | Piper `fr_FR-miro-high` (actuel)        | 0,11 (2 threads)        | 0,25 s             | 61 Mo   |
    | Pocket `french` 6 couches (zephxs)      | 0,42 / 0,44 / **0,40**  | **0,95–1,0 s**     | ~175 Mo |
    | Pocket `french_24l` 24 couches (zephxs) | 1,23 / 1,21 / 1,02      | 2,8–3,1 s          | ~380 Mo |

    Le 6 couches (absent du test de septembre) est le premier Pocket
    français plus rapide que le temps réel ici, et tient le seuil de RTF
    (≤ 0,5). Mais sa pire phrase monte à 0,58, et surtout le premier son
    arrive vers 1 s, contre 300 ms visés : sherpa-onnx rend chaque phrase
    entière avant de la livrer. Et il serait mesuré machine calme, alors
    qu'en usage `qwen3:14b` occupe aussi le processeur. **Piper reste.** À
    rouvrir si sherpa-onnx livre l'audio de Pocket par morceaux pendant la
    génération, ou si un test d'écoute à l'aveugle le justifie (les 10
    phrases du banc, Piper contre Pocket 6 couches). Normaliser les
    nombres en lettres avant Pocket (il hallucine sur les chiffres, d'après
    l'export).

  - Sur une machine à GPU NVIDIA : Kyutai STT (VAD sémantique, sait quand
    l'utilisateur a fini) remplacerait avantageusement VAD + Parakeet.

- **Annuaire d'uid pour les news ciblées** — cibler un poste précis passe encore
  par Supabase Studio (Authentication → Users). Chantier à part.
- **Système de plugins** — la voie est ouverte (`BaseTool` + `registerTools` +
  `DEFAULT_PERMISSION_CONFIG`), mais rien ne charge de tool tiers à l'exécution.
- ✅ **Friction du navigateur de l'agent** — tranchée en deux temps.
  Le 2026-11-12, la lecture seule (veille du 6/11, PR #36) :
  `browser_navigate` est `medium` tant que rien ne peut partir, `high` sinon.
  Le 2026-11-21 (branche `feat/navigateur-par-site`) : **accord par site** pour navigate, clic et
  saisie (veille du 20/11) — clé outil + domaine enregistrable, valable pour la
  session et seulement en lecture seule, portée notée dans l'audit — et
  **« à toi de jouer »** (veille du 15/11) : CAPTCHA, code à usage unique et
  paiement rendent la main au lieu d'agir. Choix faits : clic et saisie restent
  `high` (l'accord par site ne change pas le risque, il évite de redemander) ;
  lecture seule coupée, tout redemande. Détail : [SECURITE.md](SECURITE.md).
  Suites possibles : l'arbre d'accessibilité avec `ref` cliquables (🟡 de la
  veille du 6/11), rendre aussi la main sur un champ mot de passe, et le même
  relevé après `browser_navigate` pour prévenir le modèle dès l'arrivée.
- **Linux / macOS** — `sandbox.rs`, les scripts PowerShell et les outils
  presse-papiers/OpenApp sont écrits pour Windows.

---

## 5. À ne pas « nettoyer »

Ces choses **ont l'air** d'être du code mort ou de la duplication. Elles sont
justes telles quelles ; à lire avant d'y toucher.

- **`core/sandbox.rs`** est sans appelant depuis la suppression des 10 commandes
  Tauri, et **conservé exprès** (`#![allow(dead_code)]` + commentaire de module) :
  c'est le garde-fou obligatoire de toute commande future touchant au disque ou
  au shell, et ses 11 tests documentent des contournements réels déjà corrigés.
- **`lib/dataDir.ts` résout `CATDESK_DATA_DIR` à l'appel, pas à l'import.** La
  paresse est voulue — les tests réaffectent la variable par cas. Un commentaire
  le dit ; ne pas « optimiser » en figeant la valeur.
- **`model_mode` / `light_model` / `code_model`** (`chat.rs`) ne sont pas de la
  surface de protocole morte : `AgentOrchestrator.pickModel` les consomme. Un
  audit a déjà affirmé le contraire, à tort.
- **`shared-types/src/permissions.ts`** (554 l.) est à ~510 lignes de données,
  pas de logique. Le patron View/Widget des 11 widgets, `PressFeedsManager` (le
  modèle à imiter), le barrel `news/pressDigest.ts`, le test miroir Rust↔TS
  `ipc/protocol.rs` (`include_str!`) et les 19 `!` de production (tous précédés
  d'un garde) sont dans le même cas.
- **`build-release.ps1`** : le contournement robocopy des chemins > 260
  caractères est documenté et justifié.
