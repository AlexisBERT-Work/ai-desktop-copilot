---
paths:
  - 'packages/agent-runtime/**'
  - 'scripts/latency-bench.mjs'
---

# Agent runtime (Node)

## Latence

C'est le problème n° 1 du produit (2026-10-08 : premier token passé de 19-47 s
à 1-2 s). Chacune de ces règles est gardée par un test :

- Prompt système stable : rien qui varie d'un tour à l'autre (heure, fenêtre,
  souvenirs, plan). Ça va dans `buildTurnContext`, préfixé au dernier message ;
  la moindre variation en tête fait relire tout le prompt à Ollama.
- Un seul `num_ctx` (`CONFIG.numCtx`, appliqué par `OllamaClient`) : en passer
  un autre au modèle de chat le fait recharger (~12 s, deux fois).
- Tout appel LLM de fond passe par `complete({ background: true })` ou
  `scheduler.schedule()` : il attend le calme et cède le GPU à l'utilisateur.
- Outils : noyau en tête, dans l'ordre d'enregistrement ; un mot qui ne désigne
  aucun outil va dans `STOPWORDS` (`llm/selectTools.ts`).
- Mesurer avant et après : `node scripts/latency-bench.mjs` (proxy qui
  chronomètre chaque appel à Ollama, par le vrai protocole de l'agent).

## Nouvel outil

Suivre `CONTRIBUTING.md` § « Adding a new tool » : classe qui étend `BaseTool`,
`argsSchema` zod comme source unique, entrée de permission, registration dans
`registerTools.ts`, test, puis doc dans `docs/CAPACITES.md` (qui donne aussi la
légende des niveaux de risque). Tout argument qui est un chemin va dans
`pathArgs` : le moteur de permissions ne vérifie que les chemins déclarés, et
`registerTools.test.ts` échoue sur un argument `path`, `dir`, `file`, `vault`…
non déclaré.

## Helpers partagés : importer au lieu de recopier

C'est la raison d'être du refactoring d'août 2026.

- `lib/runProcess` (jamais `promisify(execFile)`)
- `lib/http` : `httpRequest`/`httpGet`/`postJson`/`fetchJson`, délai et taille
  bornés ; jamais de `fetch` nu
- `lib/persistence` : `writeFileAtomic`, `readJsonFile`/`writeJsonFile`,
  `SqliteFile` pour tout store sql.js
- `lib/dataDir`, `lib/readableText`, `lib/discord`
- `llm/completion` : `complete`, `extractJsonObject`, `extractJsonArray`
- `llm/LlmScheduler` : priorité au premier plan (voir « Latence »)
- `memory/embedding` : `TolerantEmbedder`, `cosineSimilarity`
- `news/*` pour le vocabulaire « presse », `news/supabaseRest` pour tout appel
  Supabase
- `config.ts` : `envString` (variable vide = absente)
- `lifecycle.ts` : `onShutdown` pour tout ce qui doit s'arrêter proprement
- `tools/base/testResult` : `expectOk`/`expectFail` dans les tests

Le code de domaine n'importe rien de `tools/` : les outils sont des points
d'appel, le vocabulaire partagé vit dans `news/`, `llm/` ou `lib/`.
