---
"dahaleez-oxlint-config": minor
---

Add an opt-in `dahaleez-oxlint-config/tsconfig/effect` preset for Effect
language service diagnostics. Extend it after your existing tsconfig preset
and run `effect-tsgo tsrs --noEmit` or `effect-tsgo tsc --noEmit` in CI.
Existing Oxlint and TypeScript presets keep their defaults.
