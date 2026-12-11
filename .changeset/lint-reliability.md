---
"dahaleez-oxlint-config": minor
---

Add eight checks to the presets. React checks listener cleanup and animation frame cancellation. The Query and Tailwind modules flag unstable query clients, rest destructuring of query results and dynamically assembled class names. Vitest flags retries, excessive timeouts and polling without a completion signal.

All entries now require blank lines between logical blocks. Run `oxlint --fix` to insert them or set `scope` to `"top-level"` to check only the module body. Enable `@dahaleez/typescript/no-module-mocking` explicitly to forbid whole-module mocks.
