---
paths:
  - 'apps/desktop/src/**'
---

# Front desktop (React)

- L'UI n'appelle jamais un sidecar directement : tout passe par l'IPC Tauri, et
  `invoke()` ne s'importe que dans `src/shared/api/` (ESLint le bloque ailleurs).
- Helpers à réutiliser : `shared/ui/tokens.ts` (`FIELD`/`OPTION`/`LABEL`/`BTN_*`),
  `features/news/supabaseCrud.ts` (`makeTableCrud`),
  `features/dailies/useCrudConsole.ts` (machine à états des consoles admin).
