---
"dahaleez-oxlint-config": minor
---

Report explicit Vitest timeouts and test doubles that replace real behavior
as errors by default. Timeouts above 10,000 ms still produce a single error.
Flag live Effect sleeps, `flakyTest` and polling of spy history or request
counts. Enable the Vitest rules when a project declares either
`@effect/vitest` or `vitest`.
