---
paths:
  - 'apps/desktop/src-tauri/**'
  - 'packages/shared-types/src/ipc-contract.ts'
  - 'packages/shared-types/src/models.ts'
---

# Backend Tauri (Rust)

- Les commandes Tauri sont `async` et renvoient `Result<T, String>`.
- Les erreurs montrées à l'utilisateur passent par `core::error::CatdeskError`
  (en français) : `.map_err(|e| e.to_string())` laisse fuir l'anglais brut
  d'OS ou d'anyhow.
- Relais vers l'agent : `commands::forward_to_agent`. Le process agent est
  supervisé par `ipc/bridge.rs` (redémarrage avec backoff, réglages rejoués
  après chaque spawn) : un nouveau réglage runtime doit y être mémorisé
  (`remember_runtime_settings`), sinon il est perdu au redémarrage.
- HTTP vers Ollama : `core::ollama::http_client()` (délai borné), avec
  `OLLAMA_URL` / `DEFAULT_CHAT_MODEL`. Dossier de données de l'agent :
  `core::data_dir::get()`. Les enfants (agent, Ollama géré) sont arrêtés par
  `crate::stop_children()` à la sortie et avant l'installation d'une mise à jour.
- `sandbox::check_path()` / `check_command()` avant toute opération fichier ou
  shell. Aucune commande n'en fait aujourd'hui (elles ont été supprimées comme
  code mort), mais le module reste la garde obligatoire de toute nouvelle.
- `audit::log()` après qu'une opération à effet de bord a réussi.
- Deux miroirs Rust lisent un fichier TS avec `include_str!` et cassent
  `cargo test` à la moindre dérive : `ipc/protocol.rs` pour
  `shared-types/src/ipc-contract.ts`, `core/ollama.rs` pour
  `shared-types/src/models.ts`. Modifier l'un, c'est modifier l'autre.
