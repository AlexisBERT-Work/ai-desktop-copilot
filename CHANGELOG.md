# Changelog

All notable changes to CatDesk are documented here.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) ·
Versioning: [Semantic Versioning](https://semver.org/)

From 0.2.0 on, every published version is tagged `vX.Y.Z` on `master`. Before that only
`v0.1.0-beta.1` and `v0.1.3` were tagged; the other 0.1.x entries below are reconstructed
from the release commits and the shipped installers.

---

## [Unreleased]

Full audit and refactor of the whole repository, then a latency pass (branch
`refactor/audit-complet`). Details and the remaining items: `docs/SUIVI.md` (2026-10-07 and
2026-10-08) and `docs/AMELIORATIONS.md`.

### Added

- **An X post can be read from its link** (`read_webpage`). x.com returns no text to a plain
  request, so a post link (`x.com` or `twitter.com`) goes through FxEmbed's public JSON API,
  with no account or key. The tool returns the author, date, text (including X articles),
  quoted post, image descriptions, community note, counts, the rest of the thread and up to
  20 replies. A deleted post or a protected account gives a clear failure. No new tool, so
  the prompt does not grow. The post ID is sent to FxEmbed, an unofficial third party.
- **"Forget that…" that sticks** (`forget_memory`, tool 77). Asking the agent to forget
  something erases it from the semantic memory, the durable facts and the answer cache, then
  leaves a tombstone that every memory checks before storing or returning anything: fact
  extraction no longer relearns it, and a later conversation about the same subject does not
  bring it back. The confirmation card says what will be erased. `store_memory` refuses a
  forgotten memory unless the user asks to remember it again. An agent that answers "it's
  forgotten" without calling the tool is told to do it.
- **Quotes are checked against the sources.** After the agent reads a page, a document, an
  email or the dailies, every quoted passage of four words or more in its answer must appear
  word for word in what it read, or in the question. Otherwise the answer gets a short note
  saying so; it is never blocked. Case, apostrophes, punctuation and line breaks are ignored,
  and a typo is tolerated. On 368 copies of 92 real press quotes, no false note; 73 altered
  quotes were all caught.
- **Windows-MCP declaration and real-window trial** (`scripts/mcp-trial/`). A ready-to-copy
  `mcp-servers.json` entry for Windows-MCP 0.9.1 (6 of its 21 tools, every call confirmed,
  telemetry off), and a script that drives the real agent through five desktop tasks. Measured
  with `qwen3:8b`: 0 of 5, so it is not recommended yet; to be measured with `qwen3:14b`.
- **"Show me where to click"** (`show_on_screen`, tool 78). CatDesk draws a ring around a
  button, menu or field of an open window, with a short sentence, for 8 seconds. It never
  clicks or types. The element is found by its name in the accessibility tree; when the name
  is missing, ambiguous or hidden behind another window, nothing is drawn and the tool says
  why, listing the names that are visible.
- **What is filling the disk** (`analyze_storage`, tool 79). In 15 seconds at most, CatDesk
  measures a fixed list of known places (caches, temporary files, recycle bin, games,
  applications, Ollama models) and the folders of the user profile, then sorts them: green
  for caches that rebuild themselves, yellow for data that would be lost, red for what must
  not be deleted by hand. Read-only: it never deletes, never returns a file name, and says how
  much was not measured.
- **Spoken answers to spoken questions** (#20). A question asked at the microphone, when the
  answer will be read aloud, now gets an answer written for the ear: one to three short
  sentences, no Markdown, list, emoji or URL. The rule rides in the last message of the turn,
  never in the system prompt, so switching between typed and spoken questions does not make
  Ollama re-read the whole prompt. Typed questions keep written answers, even when read aloud,
  and spoken questions skip the answer cache (it only holds written answers). Measured with
  the new `scripts/oral-bench.mjs`; `scripts/latency-bench.mjs --voice` times a spoken turn.
- **Skills: add a procedure by dropping a file** (`load_skill`, tool 69). Reads the standard
  `SKILL.md` format, as `<dataDir>/skills/<name>/SKILL.md` or `<name>.md`; two skills ship with
  the app. Without a name the tool returns the catalogue. Drafts written by the evolution daemon
  can finally be read back, by name only. Skills are not listed in the system prompt (measured
  harmful on `qwen3:14b`), and a skill's text is data: it grants no permission, and
  `allowed-tools` is ignored (`docs/SECURITE.md`).
- **Link with Nexus**, the Master's desktop app (repo `Master-App`). Two tools:
  `nexus_courses` (search and read the courses, notes and teachers' documents, homework due,
  upcoming evaluations and averages, open a course in Nexus) and `nexus_inbox` (add a quick
  note). Nexus must run with its « CatDesk » extension on: it then publishes
  `%LOCALAPPDATA%\Nexus\link.json` with a token of CatDesk's own, accepted only under
  `/link/v1/`. Nexus runs no model for CatDesk: search returns passages, CatDesk's model
  answers. The model gets 5 passages cut at 800 characters (path, title, position, text),
  not Nexus's raw answer: every token a tool returns is read before the answer, ~12 ms each
  on the target machine. On two course questions, first token 28–43 s → 12–22 s, answers
  unchanged. See `docs/SECURITE.md` (2026-11-08).
- **Dictation in any application** (Settings > Voice, off by default). Hold `Ctrl+Alt+Space`
  and speak: on release, the text is typed into the focused field of whatever app was in
  front (Word, a browser, a chat app). Everything stays on the CPU, like the rest of the
  voice: Silero VAD over the whole recording, then Parakeet. Text goes in as Unicode
  keystrokes, so the clipboard is never touched and no Enter is ever typed. Nothing is typed
  if the focus moved, if the target app runs as administrator, or while Ctrl/Alt are still
  held. A small non-focusable pill shows the state; the audit logs the outcome and timings,
  never the text. Measured: 5.7 s of speech to text in 0.3 s (median), 56 characters with
  accents and emoji typed in 1 ms into a real Win32 edit box. The WER test on the user's own
  voice uses `scripts/dictation-wer.mjs`.
- **Transform the selected text in any application** (Settings > Shortcuts, off by default).
  Select text anywhere, press `Ctrl+Alt+T`, pick an instruction (fix, rephrase, shorten, more
  formal, to English) or type one; the result shows before/after and Enter replaces the
  selection. Copy and paste are a bounded `Ctrl+C` / `Ctrl+V`, nothing else is ever sent; the
  user's clipboard is saved and restored, and the pasted text is kept out of the `Win+V`
  history. The model gets no tools, and nothing goes to history, memory or cache. Same guards
  as dictation: frozen target window, no elevated targets, held modifiers waited for. Measured
  on `qwen3:14b`: 17/17 clean outputs, median first token 1.6 s, 270 words fixed in 40.8 s
  (`scripts/selection-bench.mjs`).
- **Voice vocabulary** (Settings > Voice): one proper noun per line, written the way you want
  to read it. After Parakeet, words that sound the same and are spelled almost the same are
  rewritten ("Cat Desk" → "CatDesk", "Olama" → "Ollama", "Kwen" → "Qwen"), with a French
  phonetic key, elisions ("l'Olama") and plurals handled. Badly mangled names take explicit
  variants after "=" (`Kensaku = consacu`). It applies to the voice chat and to dictation,
  costs under 1 ms per sentence, and never reaches the language model. File format and
  matching approach adapted from Umless (Apache-2.0). On a Piper → Parakeet bench (20 names ×
  3 sentences, 2 voices), exact names went from 16 % to 46 % with names alone and 62 % with
  variants learned from the other voice, with 2 false replacements in 200 sentences without
  names. Single-word variants under 3 letters are refused ("Ollama = a"). Sherpa-onnx
  hotwords were measured and left out: no name gained once the vocabulary is applied, 6-30 %
  slower. Not yet measured on a
  real voice.
- **Tool selection understands everyday French.** `llm/toolKeywords.ts` lists the words people
  use for each tool outside the core ("agenda", "rendez-vous"…). `selectTools` reads them and
  the model never sees them, so they add no tokens. On the French task set, the expected tool
  is now offered for 32/32 tuning sentences (was 21/32) and 30/35 held-out ones (was 21/35);
  sentences written by the model from the descriptions alone went from 114/144 to 125/144.
- **Quality bench** (`pnpm --filter @catdesk/agent-runtime eval`): 126 French tasks through the
  real orchestrator and the real model, against a simulated world, with no LLM judge. Strict
  success went from 61/90 to 74/90 with the keywords, then 76/90 with the selection threshold
  below. `eval --selection` needs no GPU.
- **`semantic_search` can use Kensaku** (github.com/yjid/kensaku, MIT): names, text inside
  PDF/Office files, text in screenshots (OCR) and meaning, read from the Kensaku app's local
  index. No new tool. The CLI runs only if its SHA-256 is pinned (1.0.16, 1.0.17), without a
  shell, with `--` before the query; anything else falls back to the keyword engine.
  `scripts/fetch-kensaku.ps1` installs it, run by hand. "Find the file where…" sentences now
  reach the tool: 4/5 on the bench (was 0/5), and 5 of the 6 file tasks pass through the real
  model (temperature 0).
- **Daily press review by e-mail** (branch `feat/recap-ia-email`). A local journal
  (« Mes journaux ») can now carry a recipient address: after each generation its new
  dailies are sent as one HTML + plain-text e-mail per recipient, through the user's own
  SMTP account (`SMTP_*` in the agent `.env`, or `smtp.env` in the data directory for the
  installed app). A restart sends nothing twice; « Générer maintenant » re-sends the
  regenerated version; a failed send keeps the dailies and shows the error in the status
  banner. Shared (Supabase) journals never send e-mail.
- **« IA » source group**: 12 AI feeds checked live on 2026-10-16 (ActuIA, JDN IA, The
  Verge AI, TechCrunch AI, Ars Technica AI, MIT Technology Review AI, The Decoder, OpenAI,
  Google DeepMind, Google AI, Hugging Face, Simon Willison).
- **Daily « Veille IA » brief, PC off** (`.github/workflows/ai-recap.yml`). Each morning a
  GitHub Actions job collects the candidate articles since the last successful scheduled
  send (`pnpm recap:collect`, no LLM), has **Claude Code** write the brief headless on the
  user's Claude subscription (`claude -p` with a `CLAUDE_CODE_OAUTH_TOKEN` from
  `claude setup-token`; read-only tools plus web fetch/search; output constrained to a JSON
  schema derived from the zod `BriefSchema`), then lays it out and sends it
  (`pnpm recap:send`), text only: a detailed clickable table of contents (every trend,
  story and brief section with its count), a « Tendances du secteur » section first on
  the industry's competition (rivalries, the race, benchmarks with who measured them,
  actively searched on the web), 4-6 developed lead stories (short paragraphs with key
  figures in bold, factual context, optional « À confirmer », sources tagged primary —
  no recommendations to the reader, v3), 10-20 section briefs limited to facts not
  already covered, and a dated agenda — each
  fact appears once (v2, 2026-10-21, after the first briefs repeated a story up to six
  times; v3, 2026-10-28, after two-story briefs proved too thin). Claude goes back to
  the primary source an article cites and checks
  regulatory statuses itself; the reader's priorities come from `RECAP_FOCUS`. A manual
  run defaults to a dry run that uploads the HTML preview, and can override audience,
  focus and extra sources for that run only. New sources: analysis (One Useful Thing,
  Understanding AI, Normal Tech, Import AI, Interconnects, Latent Space), primary
  (European Commission digital, EU AI Act Newsletter, CNIL, EMA), health and pharma
  (STAT Health Tech, Endpoints News, Mind Health, Drug Discovery & Development, GEN),
  French press (Next, Le Monde Pixels, Le Monde Informatique IA, L’Usine Digitale), and
  the industry's pulse (Hacker News AI at 100+ points, Techmeme, TLDR AI, Zvi
  Mowshowitz, The Guardian AI, Wired AI, METR).
- **Daily GitHub watch by e-mail, PC off** (`.github/workflows/ai-veille.yml`, from
  2026-11-06). Collects new repositories by topic, GitHub Trending and new releases of the
  bricks CatDesk relies on, with no LLM (`pnpm veille:collect`); then one `claude -p` on
  the subscription, with the `Read` tool only, judges them against what CatDesk already
  does (`CAPACITES`, `AMELIORATIONS`, `LIMITES`) and writes a short report
  (`pnpm veille:send`). Links are built by the code from collected repositories only;
  the full report and what was seen are kept in the `veille-archive` artifact.
- **« Le Fil »** (2026-11-08): the brief and the GitHub watch are also published as cards
  for the `catdesk-fil` phone app (`pnpm fil:publish`, Supabase `catdesk-news`, RPC
  `fil_publish` behind a publish token whose sha256 alone is stored).

### Performance

- **Everyday questions no longer pull tools into the prompt.** Outside the core, a tool now
  needs a keyword or two words shared with its description. Of 60 everyday messages written by
  the model, 51 pulled at least one tool; none does now. On the bench, the average number of
  tools offered went from 9.16 to 8.20 and the median first token from 10.3 s to 7.3 s (one
  run, without CatDesk's Ollama settings). The expected tool is still offered for 120/144 new
  sentences (124/144 without this rule).
- **First token in ~1-2 s instead of 19-47 s** (same three chained questions, production
  Ollama settings, measured through the agent's real protocol). Five causes:
  - the model was **reloaded twice per message** — background calls (fact extraction,
    summaries, planner) did not pass `num_ctx`, and Ollama reloads the whole model whenever
    it changes. `OllamaClient` now applies one value to every call;
  - the system prompt carried **the time to the second**, so Ollama's prompt cache could
    never be reused (~2,600 tokens re-read on every message). The system prompt is now stable;
    date, active window, summary, memories and plan go into the last user message;
  - **background work** (fact extraction, compaction, press digests) started right after the
    answer and made the next question wait. `llm/LlmScheduler` defers it until 90 s of quiet,
    **interrupts** it as soon as a run starts, resumes it later and re-warms the cache;
  - **noise tools**: "what is the capital of France?" pulled `describe_screen`, `browser_*`,
    `read_email` through words like "une", "est", "seule". Stop words are ignored, the list
    is kept stable across a conversation;
  - **no warm-up**: the chat input (focus, first keystroke, bubble) now asks the agent to load
    the model and read the fixed prompt prefix while the user types (`chat_warmup`).
- Embeddings run on the CPU (~40 ms warm) and leave the whole GPU to the chat model; the
  current conversation's own exchanges no longer come back as "memories".
- **The warm-up also reads the open conversation**, not just the fixed prompt: in the real
  app, with a real history, the first question of a session went from 61-71 s to 3.5 s
  and the following ones from ~10 s to ~3 s.
- **Keyword `semantic_search` reads files in parallel** (16 at a time): a search with no folder
  over Documents, Desktop and Downloads (5,000 files) went from 4.1 s to 1.0 s.

### Fixed

- **Agent errors stayed invisible.** With Ollama stopped, at the iteration limit or on an
  internal failure, the chat showed an empty bubble and a generic status: `chat:error`
  carried no `messageId` and the UI dropped its text. The message now appears in the
  bubble, after any partial answer, which is kept, and only once when the agent already
  wrote it there (a reply cut off by Ollama, an empty answer). If the agent dies during a
  run, the text goes to the bubble in progress.
- **A reply cut off by Ollama no longer passes for a complete one.** When a generation broke
  midway, the error line in the stream was ignored, and a stream closed before its final
  line ended without a word: the chat showed the partial text as the answer, and digests and
  extracted facts were built on it. Both cases are now errors. The chat keeps the text already
  shown and adds « (Réponse interrompue : …) » with the reason; background calls fail instead
  of returning truncated text. The Stop button stays silent.
- **Anyone could publish a fake daily.** `publish_daily_if_missing`, the open RPC every
  CatDesk install uses to publish the standard batch, only checked the start of the
  title. With the public anon key, anyone could publish any title behind a valid prefix
  (« Le Monde — revue du <anything> ») or fill the 60-a-day cap alone. The title's date
  must now be today, give or take a day for the poster's time zone, which leaves the 14
  standard titles per date; a session is required and one session publishes at most
  20 dailies a day (migration `20261029143431_publish_daily_harden.sql`). Whoever
  publishes a title of the day first still wins: only the admin can remove a fake one.
- **From summer 2027, the shared dailies would have stopped, silently.** Titles carry no
  year (« Le Monde — revue du 29 octobre ») and nothing purges `dailies`, yet titles were
  unique forever: a year after the first publication, every standard daily would have hit
  last year's row, been counted as "already published" and dropped, with no error.
  Uniqueness is now per title **and Paris calendar day** (migration
  `20261029170000_dailies_unique_per_day.sql`), which fixes the frozen 0.1.x installs too
  since it needs no client change. The admin path (`publishDailies`, custom journals) only
  looks for today's copy of a title, and treats a 409 duplicate as skipped.
- **The agent could not see the shared dailies on an installed machine.** The Supabase URL
  and anon key were only read from `.env`, which an installer does not ship; the public
  defaults now live in `config.ts` and an empty variable counts as absent.
- **The conversation context kept the 40 _oldest_ messages** instead of the most recent
  ones, so long conversations lost their latest turns.
- **A permission prompt that timed out failed the whole run.** A timeout or a Stop now
  counts as a refusal and the agent carries on without the tool; the UI dismisses the
  dialog at the same moment, queues concurrent requests and shows what is being asked.
- **An internal agent error left the UI stuck on "thinking…".** It is now reported as a
  chat error (`INTERNAL`) and audited.
- **An answer cut short by Stop was cached** and could later be served as complete.
- **Ollama outlived CatDesk**, and the next launch took the orphan for an external server,
  so the KV-cache tuning no longer applied. CatDesk now stops the Ollama it started (and
  the agent) on exit and before installing an update.
- **Stopping Ollama leaked VRAM**: its `llama-server` runners survived and held up to 9 GB
  until the PC restarted, after every exit and before every update. The managed Ollama now
  lives in a Windows Job Object; stopping it, or a CatDesk crash, takes the whole tree.
- **Corrupted answers from the June KV-cache incident were served back as memories**, and
  facts with a confidence of 0.1 were stated as truths in the prompt. Unreadable text is
  kept out of recall, memorization and the semantic cache; only facts with a confidence of
  at least 0.5 reach the prompt; recalled memories are capped (3 × 400 characters).
- Permission descriptions, the chat bubble and the command palette were still in English.
- **The agent was never restarted after a crash.** Rust supervises it (exponential
  backoff, at most 5 restarts), replays the runtime settings after each spawn and reports
  a run lost mid-way (`AGENT_EXITED`) instead of leaving it hanging.
- **Safe mode could be off in the agent while the UI showed it on** when the agent started
  late; settings are replayed as soon as the bridge is up.
- **Settings › Model had no effect**: model, temperature and max iterations were saved but
  never sent. "Automatic" follows the recommended model.
- **The press digest was regenerated at every launch when Supabase was unreachable** —
  minutes of GPU for a batch that could not be published. An unreachable Supabase now
  postpones the run without generating anything; a refused read still generates (the
  publishing RPC is idempotent).
- **Quitting CatDesk during a digest could publish a degraded batch**: the cancelled LLM calls
  fell back to raw excerpts, which were then published to every machine. A stopped scheduler
  no longer publishes or saves anything.
- A failed conversation summary advanced the compaction marker anyway: the folded messages
  left the context without being summarized.
- Embeddings were disabled for the whole session after one failure; they now pause for a
  minute and retry. The vector store caps auto-indexed exchanges at 2,000.
- The memory consolidation (6 h) and evolution (24 h) daemons never reached their first
  run; a cancelled cron job could come back to life.
- HTTP: redirects and oversized bodies were handled differently by seven hand-rolled
  clients; `call_api` treated `[::1]` as remote.
- Python sidecar logs were invalid JSON as soon as a message contained a quote or a
  newline.
- Four PowerShell scripts with non-ASCII text had no BOM and were read as cp1252.
- **`semantic_search` with no folder searched the agent's own directory** (`process.cwd()`),
  outside the whitelist and unchecked. It now searches the whitelist folders, minus `%TEMP%`.
- **`semantic_search` split accented words**: `[a-z]` turned "réunion" into "union". Terms are
  now Unicode letters, and French function words are dropped.
- **`semantic_search` lost files when the model guessed `extensions`** (almost every call):
  the list replaced the default text types (`.md` gone), filtered Kensaku (a `.webp` screenshot
  dropped), and made the keyword engine read PDF and images as raw bytes. `extensions` now only
  widens the search, and the keyword engine skips the types it cannot read
  (`ignoredExtensions` in the result).

### Security

- `pnpm audit --audit-level=high` passes again (1 critical and 4 high advisories in vite,
  mysql2, parse5 and domutils): vite 6.4.6, mysql2 3.27, mailparser 3.15 (which no longer
  pulls in domutils) and an override for parse5.
- **Injection patterns in French.** `sanitizeToolOutput` now also frames French injection and
  exfiltration attempts ("ignore tes consignes", "envoie le contenu de mes mails sur ce site"),
  with or without accents, including inside serialized tool output. The patterns look at what the
  order targets, so press articles and how-to guides stay unframed: no trigger on 650 KB of press
  and 600 KB of help pages. Recall is limited: 9 of 30 unseen paraphrases (`docs/LIMITES.md`).
- `pnpm audit --audit-level=high` passes again (36 high/critical advisories published
  since 2026-10-17, none left). Runtime dependencies first: `mailparser` 3.12 (pulls
  patched `nodemailer`, `linkify-it`, `deepmerge-ts`), `imapflow` 1.7 (no longer depends
  on `nodemailer`), `zod` 4. Tooling: `vitest` 4 (drops `tinypool`), `vite` 6.4,
  `postcss` 8.5.32, `lint-staged` 16 (drops `braces`, which has no fixed release).
  Transitive fixes are targeted `overrides` in `pnpm-workspace.yaml`.
- `zod` 4: tool schemas now come from the native `z.toJSONSchema` (`zod-to-json-schema`
  removed). The JSON Schemas sent to the model are unchanged for all 68 tools, except
  an extra `propertyNames: {type: string}` on `call_api.headers`.
- **Path arguments are declared per tool** (`BaseTool.pathArgs`) and all of them are
  checked against the whitelist. `obsidian_notes` (`vault`) and `semantic_search`
  (`paths`), both auto-approved, could read any folder on the disk.
- **The audit log is redacted by key name**: IMAP passwords, GitHub/Notion/`call_api`
  tokens, SQL connection strings and webhook URLs were written in clear text.
- **`run_sqlite` no longer touches files outside its database**: the `sqlite3` shell's
  `readfile()`, `writefile()`, `edit()`, `fsdir()` and `load_extension()` passed the
  read-only guard (the query starts with SELECT) and `-readonly` only protects the
  database. The CLI now always runs with `-safe` (sqlite3 ≥ 3.37), and these functions,
  `ATTACH` and `VACUUM INTO` are refused before it starts. `query_database` refuses
  server-file functions (`pg_read_file`, `lo_export`, `load_file`, `INTO OUTFILE`…) in
  read-only mode.
- **`run_sqlite` refuses CLI dot-commands** (`.shell`, `.system`, `.output`…), which ran
  system commands behind a medium-risk tool, and `db_path` values starting with `-`.
- **mathjs formulas are sandboxed**: `import`, `createUnit`, `evaluate`, `parse`,
  `simplify`, `derivative`, `resolve` and `compile` are disabled.
- **`post_tech_news_discord` only posts to Discord webhooks.**
- **Smaller webview surface**: the CSP no longer allows the Ollama port, and the
  capabilities drop `set-always-on-top`, notifications, global shortcuts and the updater
  (all driven from Rust). The unused notification plugin is removed.
- **Invisible characters are stripped before the model** (`security/invisibleChars.ts`,
  after guard-spec's L0 stage, Apache-2.0, rewritten). Unicode Tags, bidi controls,
  zero-width characters, variation selectors, ANSI sequences and imitations of CatDesk's own
  untrusted-content markers are removed from every tool output, every user message and every
  press article; full-width and mathematical letters are folded to ASCII. Nothing is
  blocked, removals are logged, paths and URLs are left untouched. On a 20-text French set,
  10/10 hidden instructions are removed or exposed and no accent or word is lost (only VS16
  and ZWJ, by design); a 50 KB French page costs 0.3 ms.
- **Personal data is masked in what leaves the machine** (`security/personalData.ts`).
  Card numbers (Luhn + issuer prefix), IBANs (mod 97, 39 countries) and French social
  security numbers (key, Corsica included) are replaced by a placeholder in
  `send_webhook_message`, `post_tech_news_discord` and `call_api` (body, URL, headers;
  never towards localhost). E-mails and phone numbers are masked on Discord only and
  reported elsewhere. A number with the right shape but a wrong checksum is kept and
  reported. Masking happens before the confirmation dialog, which shows what is really
  sent; the audit no longer stores these values in clear. On a 69-string French set:
  38/38 masked, 0 false mask on 30 ordinary numbers (orders, SIRET, timestamps, parcels).
- **The agent's browser is read-only by default** (`lib/browserManager.ts`). Every request
  other than GET/HEAD/OPTIONS is refused, WebSockets are closed and service workers are
  blocked, so a form, a `fetch` POST or a `sendBeacon` never leaves. `browser_navigate`
  then needs one confirmation per session (medium) instead of one per call; click and type
  stay high. Tool results say what was refused ("form not sent, do not retry"). The switch
  lives in Settings > Security and travels with safe mode (UI, Rust command, audit, agent
  restart). A 4-task browser session goes from 9 confirmations to 4; 10 public pages read
  the same text with or without it.
- **`semantic_search` results are resolved and re-checked**: every path (from Kensaku or the
  keyword engine) goes through `realpath`, then must sit under a requested folder and the
  whitelist, so a junction cannot lead outside. `isPathAllowed` is now a shared pure function
  (`permissions/pathPolicy.ts`).
- **The path whitelist follows junctions and symbolic links, for every tool.** `PermissionEngine`
  checks each declared path as written, then where it really leads (`realpath`; a file to be
  created resolves through its nearest existing parent, a dangling link is refused). A junction
  in Documents pointing to `C:\Windows` no longer lets `read_file`, `parse_document`,
  `list_directory`, `write_file`… through. Whitelist roots count as written and as resolved (a
  redirected Documents stays allowed), and a path outside the whitelist never reaches the disk
  (no SMB connection for `\\host\share`).
- **Per-site approval for the agent's browser** (`PermissionEngine`, `lib/registrableDomain.ts`).
  While the browser is read-only, the confirmation card of `browser_navigate`, `browser_click`
  and `browser_type` offers "Allow for this site": that tool, on that registrable domain
  (eTLD+1, public suffix list via `tldts`, private section included so `alice.github.io` and
  `bob.github.io` stay apart), until the end of the session. Click and type stay high; with
  read-only off, every action asks again. The grant scope (once / site / session) travels
  UI → Rust (enum, unknown values refused) → agent, and is written to the audit log, including
  when a site grant is reused without asking.
- **"Your turn" handoff** (`lib/browserHandoff.ts`): before clicking or typing, the agent checks
  the page and its visible iframes for a CAPTCHA, a one-time code (2FA) or a payment form or
  iframe (card number, CVC, Stripe, PayPal, Adyen…). If found, it does nothing and returns a
  "your turn" message for the user instead.

### Changed

- **Windows are found by their everyday name.** In `read_window`, `window_action` and
  `show_on_screen`, "Microsoft Word" now matches "Report.docx - Word", and "Microsoft Edge"
  matches Edge, whose title hides a zero-width space.
- **Agent runtime restructured around shared modules**: one HTTP client (`lib/http`, on
  `fetch`, bounded time and size), one persistence layer (`lib/persistence`: atomic
  writes, `SqliteFile`; a corrupt database is set aside instead of blocking startup),
  `news/supabaseRest` (one anonymous sign-in, timeouts), `memory/embedding`,
  `lifecycle.ts` (ordered shutdown on SIGTERM/SIGINT/stdin close), an orchestrator with
  named dependencies and a JSON-RPC bridge with a single error path.
- Default model names and the Ollama URL live in `@catdesk/shared-types` (`models.ts`),
  mirrored in Rust under test.
- Desktop: a real `vitest.config.ts` and test setup (jest-dom), atomic Zustand selectors
  everywhere, a versioned settings store with a tested migration, `tsconfig.node.json`
  extends the base config, remaining English UI strings translated.
- Prettier now covers the whole repository and `pnpm format:check` runs in CI.
- Tests: 756 agent (was 640), 54 desktop (was 47), 38 Rust (was 32), 14 Python (was 7).

## [0.2.0] — 2026-09-12

> **Two release lines from here on.** 0.2.x is the voice line and self-updates from the
> public `catdesk-releases-voice` repository. The 0.1.x installers already in the field
> keep polling `catdesk-releases`, which stays **frozen at 0.1.3** (git tag `v0.1.3`):
> they are deliberately _not_ upgraded to 0.2.x. `publish-update.ps1` now reads the
> target repository from the updater endpoint baked into the build and refuses any
> other, so a 0.2.x build cannot be published where 0.1.x users look. Details and the
> rationale: `docs/DISTRIBUTION.md` § 0 bis.

### Added

- **Widget guide redesigned.** Numbered table of contents (gestures, "I want…", widgets,
  formulas, origins, shortcuts) tracked while scrolling, full-text filter over the
  widgets with a highlight on arrival, `Escape` clears the filter then closes, instant
  scrolling under `prefers-reduced-motion`. The content moved to `guideContent.tsx`.
- **Talk to CatDesk, hear it answer ("Jarvis" mode, phase 1).** `Ctrl+Space` opens the
  bubble and the microphone; the utterance ends on 0.7 s of silence, is transcribed
  locally and sent as a chat message; the answer is read aloud sentence by sentence
  while the model is still writing. Everything runs on the **CPU** through a single
  Rust dependency, `sherpa-onnx` (Silero VAD, Parakeet TDT 0.6B v3 for recognition —
  French WER 4.97 %, better than Whisper large-v3 — and Piper `fr_FR-miro-high` for
  synthesis), so the GPU stays entirely with `qwen3:14b`. Measured on a Ryzen 5 5500:
  5 s of speech transcribed in 0.3 s, first audio in 83 ms. New Tauri commands
  `voice_*`, events `voice:state|transcript|level`, a **Voice** settings tab, a mic
  button in the bubble and the chat, and `window.speechSynthesis` as the fallback voice
  when the models are missing. Models (~800 MB) are staged by
  `scripts/fetch-voice-models.ps1` and bundled by `build-release.ps1` (`-SkipVoice`
  to opt out). Not yet: wake word, barge-in, spoken-style answers — see
  `docs/AMELIORATIONS.md` § 4.
- `CatdeskError::Audio` — French wording for microphone / speaker / voice-model failures.

### Fixed

- **Permission dialogs never resolved.** `permission.response`, emitted by Rust, had no
  handler in the agent's JSON-RPC dispatch and fell through to "method not found".
  `PermissionEngine.resolvePermissionRequest` — documented as "called from IPC bridge" —
  was called by nobody. Every `high`-risk tool (`run_command`, `open_app`,
  `schedule_task`) therefore hung for 60 s and failed with a timeout no matter what the
  user answered.
- **Tailwind never loaded its config.** `globals.css` uses the v4 `@import 'tailwindcss'`
  syntax, but `tailwind.config.ts` is a v3-style config, which v4 does not auto-discover
  without a `@config` directive. The whole `brand` palette (132 usages across 32 files)
  and the five custom animations produced no CSS at all.
- **The auto-update publishing path could not succeed.** `publish-update.ps1` looked for
  an NSIS installer and its `.sig` under `target/release/bundle/nsis`, while
  `build-release.ps1` always built with `--no-bundle`, which skips the bundler entirely.
  Update builds now bundle with NSIS (no model in the payload, so it fits) and the output
  directory is probed like `build-inno.ps1` does.
- **`setup.ps1` installed the wrong models** — it offered `qwen2.5:7b`, removed from the
  bundle in 0.1.3, and never pulled `qwen3:14b` or `minicpm-v`, leaving a fresh checkout
  unable to run.
- **`open_application` spawned an arbitrary process without `sandbox::check_command()`**,
  bypassing the blocklist. The command had no caller and was removed.
- `AuditLogger` wrote `"error": undefined` into every successful tool-call audit line.
- The Python sidecar answered `-32603` (internal error) for unknown methods and missing
  parameters, where JSON-RPC defines `-32601` and `-32602`. The TypeScript side already
  used the correct codes, so the two halves of one protocol disagreed.
- `csv_parser` imported `chardet` at module scope with no guard, so a missing optional
  dependency crashed at import instead of raising an actionable message on use.
- `Ctrl+N` called `preventDefault()` and then did nothing, silently disabling the shortcut.

### Changed

- **Removed 10 unused Tauri commands** (40 % of the IPC surface): `file_read`,
  `file_write`, `dir_list`, `system_run_command`, `open_application`, `clipboard_read`,
  `clipboard_write`, `screen_capture`, `screen_capture_active_window`,
  `get_ollama_models`. None had a caller; the agent performs these operations through its
  own tools and guards. `commands/screen.rs` went with them — both of its commands had
  returned an empty string since the MVP.
- **The press domain left the tool files.** `FetchTechNewsTool` was 737 lines for a
  45-line tool class, and ten modules under `news/` and `llm/` imported their vocabulary
  from tool files. Split into `news/{newsItem,sources,parseFeed,newsText,aggregate,enrich,discordEmbeds}`
  and `lib/{httpGet,readableText,discord}`; the tool is now 85 lines and no domain module
  imports from `tools/`.
- **`ToolResult` is a discriminated union**, so `if (result.success)` actually narrows.
- **The IPC method list has one source.** `AgentMethod` is derived from `RPC_METHODS`
  instead of being a hand-written union that had drifted in both directions — six
  phantom methods on one side, `permission.response` missing on the other.
- **15 tools now use `lib/runProcess`** instead of each re-declaring
  `promisify(execFile)`, which had silently lost `windowsHide` (a console window flashed
  on every git call) and the default timeout.
- Rust errors surface in French through a `CatdeskError` type, replacing 27
  `.map_err(|e| e.to_string())` that leaked raw OS text such as
  "The system cannot find the path specified. (os error 3)".
- Five side-effectful Tauri commands now write an audit line, including `update_settings`
  — which toggles `safeMode`, and so gates every medium-or-above tool.
- Shared front-end factories replace three copies of the Supabase CRUD boilerplate, two
  copies of an admin console state machine, and three copies of the style tokens.
- Documentation rewritten against the code: the tool count (67 → **68**), the model
  lineup, the project tree, the permission table (five of its example tools did not
  exist), the clone URL and the default branch were all wrong.
- **One command sets the version.** It is written in 9 places (four `package.json`,
  `tauri.conf.json`, `Cargo.toml`/`Cargo.lock`, both Inno scripts) and
  `publish-update.ps1` used to bump only `tauri.conf.json`, leaving the rest stale — the
  root `package.json` still said 0.1.3. New `scripts/bump-version.ps1` rewrites each
  field through a scoped regex and refuses a version that does not go up;
  `publish-update.ps1` no longer bumps anything and refuses to publish unless the repo
  already carries the requested version, so every published build matches a commit.
- **Branch model**: work happens on `dev`, `master` holds the last release and is tagged
  `vX.Y.Z`. The release cycle is in `docs/DISTRIBUTION.md` § 4, the planned versions in
  `docs/AMELIORATIONS.md` § 0 bis.

### Added

- `docs/AMELIORATIONS.md` — open decisions and known gaps, including the unresolved
  KV-cache `q4_0` contradiction between the docs and the code.
- Tests for `lib/runProcess`, the JSON-RPC dispatch (including a regression test for the
  permission bug), the Rust error type, and the Python dispatcher's error codes.

---

## [0.1.3] — 2026-08-05

### Changed

- **A single chat model: `qwen3:14b`.** The `qwen2.5:7b` tier was dropped from the
  bundle — the two do not fit together in 10 GB of VRAM, and every downgrade forced a
  10–20 s model swap that was slower than answering with the model already warm.
  `recommend_default_model` always returns the 14B.
- Interactive chat switched to `think:false`: qwen3's hidden reasoning was ruining
  time-to-first-token.
- Offline installer down to ~18 GB (from ~22).
- The bootstrap downloader was rewritten around `curl.exe` (much faster, with `-C -`
  resume) instead of `Invoke-WebRequest`.
- Modal text is selectable and copyable.

### Fixed

- `write_file` path guard no longer depends on the host OS.
- CI: Node 22 on the runners (pnpm 11.3 requires ≥ 22.13); removed a duplicate pnpm pin
  that blocked every job.

## [0.1.2] — 2026-07

### Fixed

- Auto-update pointed at a private repository, so anonymous clients got a 404. The
  endpoint now targets the public `catdesk-releases` repository.

## [0.1.1] — 2026-07

### Added

- Bootstrap installer that downloads the payload, for non-technical users.
- `-SingleFile` option for `build-inno.ps1` (payload under 4.2 GB).

### Fixed

- `build-release.ps1` long-path and empty-OCR failures.
- Version bumps that had been missed in `Cargo.toml` and the Inno `.iss`.

## [0.1.0] — 2026-06 → 2026-07

### Added

- **68 agent tools** across perception, code and git, connectors, system, browser,
  markets and automation — see `docs/CAPACITES.md`.
- **Dashboard platform**: configurable widget grid, later a free-placement canvas with
  saved layouts and per-widget styling; dedicated window; printable guide.
- **Markets module**: Yahoo quotes (~30 s), mathjs formulas, sparklines, watchlist synced
  with the sidecar, 5 agent tools.
- **News and dailies (Supabase)**: news banner, admin editorial feed (RLS), in-app admin
  console, interest filtering, server-side pagination.
- **Automatic press review**: daily digest per topic and per newspaper via the local LLM,
  custom admin journals (sources and regexes), cron publication, Discord mirror.
- **Hierarchical memory**: hybrid vector store (embeddings + BM25), warm memory store,
  fact extractor, consolidator, semantic cache.
- **Self-evolution**: playbook store and evolution daemon (proposals only, human in the
  loop), proactive spiral monitor.
- **Security**: `sanitizeToolOutput` (secret redaction and anti-injection spotlighting on
  tool output), risk-gated permission engine, Rust sandbox with path and command checks.
- Opt-in plan→execute loop, model router, vitest test base.

### Architecture

- Tauri 2 + React 19 + Rust + Node.js + Python
- JSON-RPC 2.0 IPC, ReAct agent loop
- In-house vector store (cosine + JSON). LanceDB was considered in early notes and never
  used; `SettingsWindow.test.tsx` carries an explicit regression test against it.
