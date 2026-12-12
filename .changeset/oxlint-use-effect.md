---
"dahaleez-oxlint-config": patch
---

Run all nine `@dahaleez/use-effect` rules through the same Oxlint plugin API as the other presets. Existing rule names and overrides still work. The rules recognize aliased React imports, ignore shadowed hooks and count state declarations independently of JSX reads.
