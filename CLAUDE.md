# CatDesk

Copilote IA de bureau, local-first : Tauri 2 (Rust) + React 19, agent Node.js,
sidecar Python (OCR, vision). Monorepo pnpm + turbo.

## Vérifier

Le gate complet, celui de la CI ; tout doit passer avant une PR :

```powershell
pnpm type-check
pnpm lint
pnpm test
pnpm format:check
cargo test   --manifest-path apps/desktop/src-tauri/Cargo.toml
cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --lib --tests -- -D warnings
cargo fmt --check --manifest-path apps/desktop/src-tauri/Cargo.toml
cd packages/ocr-vision; .\.venv\Scripts\python.exe -m pytest -q
```

Un seul package ou un seul test (Vitest côté TypeScript) :

```powershell
pnpm --filter @catdesk/agent-runtime test     # ou @catdesk/desktop ; shared-types n'a que type-check et lint
pnpm --filter @catdesk/agent-runtime exec vitest run src/llm/selectTools.test.ts -t "<nom du test>"
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml <filtre>
cd packages/ocr-vision; .\.venv\Scripts\python.exe -m pytest -q test_main.py::<test>
```

`pnpm dev` lance l'app complète (Tauri + sidecars) ; Ollama doit déjà tourner
sur `http://127.0.0.1:11434`. Premier poste : `.\scripts\setup.ps1`.

## Carte des documents

Lire avant d'explorer. SUIVI donne l'état, AMELIORATIONS le reste à faire : pas
de troisième point de reprise, ce qui bloque va dans `AMELIORATIONS.md` § 0.

| Question                                     | Document                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| Où en est le projet ?                        | `docs/SUIVI.md` (§ « État actuel »)                                      |
| Que reste-t-il à faire ? Prochaine version ? | `docs/AMELIORATIONS.md` (§ 0, § 0 bis « Feuille de route ») + Milestones |
| Outils de l'agent et leurs risques           | `docs/CAPACITES.md` (référence unique)                                   |
| Limites, bornes matériel                     | `docs/LIMITES.md`                                                        |
| Sécurité (sandbox, permissions, audit)       | `docs/SECURITE.md`                                                       |
| Installeur, auto-update, sortie de version   | `docs/DISTRIBUTION.md` (§ 4 = cycle de sortie)                           |
| Techniques d'architecture agent              | `CATDESK-CONCEPTS-AVANCES.md` (référencé par le code : ne pas renommer)  |
| Dashboard, bourse, news, dailys              | `docs/projects/dashboard.md` (non maintenu) + `supabase/README.md`       |
| Workflow, conventions, ajouter un outil      | `CONTRIBUTING.md`                                                        |
| Choix de stack                               | `docs/architecture/adr-*.md`                                             |
| Historique                                   | `CHANGELOG.md`                                                           |

Pour inventorier les outils de l'agent : `packages/agent-runtime/src/tools/registerTools.ts`,
pas `index.ts` (qui n'en enregistre aucun) ni un scan de `tools/`.

## Matériel et modèles

- Machine cible : AMD RX 6700, 10 Go de VRAM. Tout choix de modèle part de là.
- `qwen3:14b` est le seul modèle de chat du bundle (chat et digests), depuis le
  tri « un seul modèle, le plus fort » de la v0.1.3. Toujours `think:false`, pour
  les sorties JSON comme pour le chat : sinon le raisonnement caché de qwen3
  plombe la latence au premier token. `qwen2.5:7b` et `qwen2.5-coder:14b` sont
  retirés ; `CATDESK_MODEL_SMALL` reste un opt-in par variable d'environnement.
- Vision : `minicpm-v` (pas llava), chargé à la demande. Embeddings :
  `nomic-embed-text`.
- Noms de modèles et URL Ollama : `shared-types/src/models.ts`, avec un miroir
  Rust testé. Ne pas les écrire en dur.
- La latence est le problème n° 1 du produit ; ses règles sont dans
  `.claude/rules/agent-runtime.md`.
- Voix : 100 % CPU, jamais de VRAM (sherpa-onnx et Piper, en Rust). Les
  alternatives écartées sont dans `docs/LIMITES.md` § 3. `SpeechRecognition` ne
  marche pas dans WebView2 : ne pas réessayer côté webview.
- KV-cache, contradiction non tranchée : cette doc dit que `q4_0` corrompt la
  sortie sur ce GPU (incident 2026-06-15/16), alors que `commands/tuning.rs`
  l'active quand la VRAM est serrée, donc sur la machine cible (mesures à
  l'appui, limité au process Ollama de CatDesk, toujours avec
  `OLLAMA_FLASH_ATTENTION=1`). Ne rien changer sans lire
  `docs/AMELIORATIONS.md` § 1.1, qui décrit le test qui tranche.

## Pièges de cet environnement

- `node_modules/.bin/` est vide (pnpm isolé) : lancer un binaire par
  `pnpm --filter <package> exec <binaire>`.
- Glob ne respecte pas `.gitignore` et ressort `node_modules/` et `.venv/` :
  préférer Grep ou `git ls-files`.
- Seul Windows PowerShell 5.1 est installé (pas de `pwsh`) : lancer les scripts
  par `powershell -File`. Un `.ps1` sans BOM y est lu en cp1252 : écrire les
  nouveaux scripts en ASCII, ou avec BOM.
- La console est en cp1252 : un `print` Python contenant une flèche Unicode
  fait planter un script de maintenance.
- Remplacements regex de masse sur du code : trois dégâts en août 2026 (virgule
  mangée, import effacé, fichier coupé au mauvais endroit). Relire le diff de
  tout remplacement automatisé.

## Versions et publication

- PR vers `dev`. `master` porte la dernière version publiable et ne bouge qu'à
  une sortie ; un tag `vX.Y.Z` marque ce qui a été publié, un tag `archive/*` le
  travail mis de côté (`CONTRIBUTING.md` § Branches).
- Pousser ne publie rien : seul `scripts/publish-update.ps1`, lancé à la main,
  touche les exe installés. Cycle de sortie : `docs/DISTRIBUTION.md` § 4.
- La version vit à 9 endroits : la changer seulement par
  `scripts/bump-version.ps1 -Version X.Y.Z`.
- Deux lignes de distribution à ne jamais croiser : 0.1.x sans voix, figée, sur
  `catdesk-releases` ; 0.2.x avec voix sur `catdesk-releases-voice`. Une release
  « latest » > 0.1.3 sur `catdesk-releases` migrerait en silence tous les
  anciens exe. `publish-update.ps1` refuse ce cas : ne pas le contourner
  (`docs/DISTRIBUTION.md` § 0 bis).

## Règles par package

Dans `.claude/rules/`, chargées seulement quand on touche les fichiers
concernés : `agent-runtime.md` (latence, nouvel outil, helpers partagés),
`desktop.md`, `rust.md`, `ocr-vision.md`, `typescript.md`.
