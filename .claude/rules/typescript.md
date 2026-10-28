---
paths:
  - '**/*.{ts,tsx}'
---

# Conventions TypeScript

- `strict`, plus `exactOptionalPropertyTypes` et `noUncheckedIndexedAccess`.
- Pas de `any` en production : `unknown`, puis restreindre.
- Pattern Result pour les opérations faillibles : jamais d'exception qui
  traverse une frontière de module. `ToolResult` est une union discriminée :
  `if (result.success)` suffit à restreindre.
- Exports nommés uniquement (sauf les composants React).
- Tests Vitest à côté du module : `MyModule.test.ts` près de `MyModule.ts`.
