---
"dahaleez-oxlint-config": minor
---

Reserve prose comments for one-line `// business-decision:` explanations in all presets. Tool directives remain available. Set `allowTechnical: true` on `@dahaleez/typescript/no-comments` to keep the previous `// why:` and `// what:` style.

Make `@dahaleez/react/require-effect-reason` opt-in so routine effects can stay comment-free.
