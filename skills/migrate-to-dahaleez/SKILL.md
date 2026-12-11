---
name: migrate-to-dahaleez
description: Migrate a JavaScript or TypeScript project to dahaleez-oxlint-config through a passing baseline and a one-rule-per-commit ratchet. Use when adopting the preset in an existing project, or when a version upgrade turns on rules the code does not pass yet.
---

# Migrate to dahaleez-oxlint-config

The migration is a **baseline** followed by a **ratchet**. The baseline is one
passing commit that adopts the preset with every failing rule switched off. The
ratchet turns those rules back on one per commit, each with its fixes, until
none are left off by accident.

For an upgrade, skip to step 3: the baseline holds the rules the new version
added.

## 1. Survey

Find the commands the project's CI runs for lint, type-check, format and tests,
and the files each one covers. Pick the entry from the package README:
`typescript()`, `react()`, `effect()`, or `react()` with `effect()` for a React
app on an Effect backend.

Done when you can name each CI command, the files it covers, and the entry
you picked.

## 2. Configure

Install the preset with its peers (`oxlint`, `tsrs`) and write
`oxlint.config.ts` at the project root:

```ts
import { react } from "dahaleez-oxlint-config/react"
import { defineConfig } from "oxlint"

const BASELINE_OFF = {} as const

export default defineConfig({
  extends: [react()],
  env: react().env,
  rules: { ...BASELINE_OFF },
})
```

Things the config does not tell you:

- oxlint reads `env` only from the root config, so copy it from the entry.
  Without it, `eslint/no-undef` reports `window` and `process` in JavaScript
  files.
- `effect()` bans running Effects and wiring Layers outside composition roots,
  and Promise code outside Promise zones. Set `roots` (the entrypoints that run
  the program) and `promiseZones` (framework route handlers, the hook that
  bridges React to Effect) now. Otherwise the baseline switches off rules that
  only needed the right paths.
- A nested `oxlint.config.ts` replaces the one above it. In a monorepo, each
  workspace config extends an entry itself.
- Library modules (Vitest, TanStack Query, Tailwind, i18n) turn on from the
  `package.json` files between the directory oxlint runs in and the repo root.
  A workspace whose dependencies the root does not declare needs oxlint run
  from that workspace, or the module forced on in its config
  (`typescript({ vitest: true })`). `react({ i18n: false })` forces one off.

Carry forward the old linter's project-specific rules, ignore patterns and file
overrides where oxlint has an equivalent. Then remove the old linter's config
and dependencies, and point the lint script and CI at `oxlint`. Keep the
project's own type-check command: `options.typeCheck` reports compiler errors
in the lint run, but the type-check command stays the authority until the two
agree.

Done when `oxlint` lints the files CI covers and exits with diagnostics, not a
configuration error.

## 3. Baseline

Tally the findings per rule:

```sh
oxlint --format json | node -e 'const { diagnostics } = JSON.parse(require("fs").readFileSync(0, "utf8")); const counts = {}; for (const { code } of diagnostics) counts[code] = (counts[code] ?? 0) + 1; console.log(counts)'
```

Add every failing rule to `BASELINE_OFF` as `"off"`, using its config id
(`typescript(no-unsafe-call)` is `"typescript/no-unsafe-call"`,
`@dahaleez/effect(no-raw-globals)` is `"@dahaleez/effect/no-raw-globals"`).
Two kinds of finding are not rules and cannot go in `BASELINE_OFF`:

- Compiler errors (`typescript(TS2322)`): fix them, or pass `typeCheck: false`
  to the entry (`react({ typeCheck: false })`) and add turning it back on to
  the ratchet.
- Unused disable directives (no rule code, "Unused oxlint-disable
  directive"): delete the directive.

Done when lint exits 0 over the same files CI covers, and type-check and tests
pass. Commit the dependency, config and CI changes as the baseline.

## 4. Ratchet

Take the rules in `BASELINE_OFF` from fewest findings to most. For each one:

1. Delete its line from `BASELINE_OFF` and run `oxlint --fix`, which applies
   the rule's safe fixes.
2. Fix what remains by its message. Every message names the fix.
3. Run lint, type-check and the tests that cover the changed code.
4. Commit the config line and its fixes together.

When a rule genuinely does not fit the project, keep it off on purpose instead.
Move it to the project's `rules`, or to an `overrides` entry scoped to the files
that need it. Record the reason in the pull request. A single legitimate
exception takes an inline `// oxlint-disable-next-line <rule> -- <reason>` at
that line. The reason needs at least 12 characters besides spaces.

Keep prose comments only for business decisions. Use a single
`// business-decision:` line when a policy needs explanation. Remove technical
narration instead of relabeling it.

Done when `BASELINE_OFF` is gone and `typeCheck` is back on. Explain any
exceptions in the pull request.

## 5. Review

Open one pull request holding the baseline and every ratchet commit. List the
rules kept off with their reasons, and the lint, type-check and test results.
Keep the commits separate through review so each rule is reviewed with its
fixes, then squash on merge.
