---
"dahaleez-oxlint-config": minor
---

Enable cyclomatic complexity alongside cognitive complexity in all presets.
Each limit defaults to 20. Use `complexity: { cognitive: 15, cyclomatic: 10 }`
to adjust them independently or set either to `false` to disable it.

Cognitive complexity now reports the largest contributing lines, counts
labeled jumps and boolean operator changes, and skips generated files.
Function parameters and class initializers no longer add to the enclosing
function's score.
