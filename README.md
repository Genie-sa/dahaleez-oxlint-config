# dahaleez-oxlint-config

Strict [oxlint](https://oxc.rs) configs for TypeScript, React and Effect 4,
with matching [oxfmt](https://oxc.rs/docs/guide/usage/formatter) and tsconfig
presets.

Every rule is an error. The custom rules' messages say how to fix the code.

## Install

```sh
pnpm add -D dahaleez-oxlint-config oxlint tsrs
```

You need Node 22.18 or later. `tsrs` gives oxlint the type information that
type-aware rules need.

## Use

Create `oxlint.config.ts` in the project root:

```ts
import { typescript } from "dahaleez-oxlint-config/typescript"
import { defineConfig } from "oxlint"

export default defineConfig({
  extends: [typescript()],
  env: typescript().env,
})
```

Then run `oxlint`.

Keep the `env` line. oxlint does not read `env` from an extended config, so
without it `window`, `process` and other globals are reported as undefined in
JavaScript files.

The config file must be TypeScript. oxlint's JSON config cannot load an npm
package.

## Entries

| Import | Use it for |
| --- | --- |
| `dahaleez-oxlint-config/typescript` | Any TypeScript project |
| `dahaleez-oxlint-config/react` | React web apps. Includes everything in `typescript()`. |
| `dahaleez-oxlint-config/effect` | Effect 4 code. Includes everything in `typescript()`. |

A React app with an Effect backend uses both:

```ts
import { effect } from "dahaleez-oxlint-config/effect"
import { react } from "dahaleez-oxlint-config/react"
import { defineConfig } from "oxlint"

export default defineConfig({
  extends: [react(), effect()],
  env: react().env,
})
```

The order does not matter. The Effect rules only report code that uses
Effect.

## Rules

- 413 rules with `typescript()`, 551 with `react()` and 478 with `effect()`,
  counted with every library module on. 143 of them are custom rules.
- The lint run also reports TypeScript compiler errors.
- Each entry turns off a few rules in test files, config files, `.d.ts`
  files and JavaScript files, where those rules do not fit.

The full list, with what each rule reports, is in
[docs/README.md](docs/README.md).

## Comments

All presets reject prose comments by default except a single line explaining
a business decision the code cannot convey.

```ts
// business-decision: Merchant contracts cap refunds at 30 days.
export const refundWindowDays = 30
```

Use at least 10 characters after the marker and keep the comment body within
120 characters. The rule checks the format. Reviewers assess the rationale.
Tool directives still work. Give lint suppressions an inline reason.

To keep the previous `// why:` and `// what:` style, set
`@dahaleez/typescript/no-comments` to `["error", { allowTechnical: true }]`.
The React rule `@dahaleez/react/require-effect-reason` is now opt-in.

## Library modules

Some rules only make sense with a specific library. They turn on when that
library is in your `package.json`.

| Module | Entry | Turns on with |
| --- | --- | --- |
| `@dahaleez/vitest` | all | `vitest` or `@effect/vitest` |
| `@dahaleez/query` | `react()` | `@tanstack/react-query` |
| `@dahaleez/tailwind` | `react()` | `tailwindcss` |
| `@dahaleez/i18n` | `react()` | i18next, Lingui, react-intl, use-intl, next-intl or Paraglide |

To force a module on or off, pass its option:

```ts
react({ i18n: false, tailwind: true })
```

## Options

```ts
typescript({
  vitest: true, // force the Vitest rules on or off
  typeCheck: true, // report TypeScript compiler errors (default: true)
})

react({
  reactCompiler: true, // set false if you do not use the React Compiler
  query: true,
  tailwind: true,
  i18n: true,
})

effect({
  ui: true, // check Effect UI components and test harnesses (default: true)
  // Files that start the program. Running Effects is allowed here.
  // Default: **/main.{ts,mts,cts,tsx}, **/bin/** and **/scripts/**
  roots: ["src/main.ts"],
  // Files where Promises are expected, such as framework route handlers.
  promiseZones: ["src/routes/**"],
})
```

### Function complexity

All presets check JavaScript and TypeScript functions. Each limit defaults
to 20. A score of 20 passes and 21 reports an error. Set either limit to
`false` to disable just that check.

```ts
typescript({ complexity: { cognitive: 15, cyclomatic: 10 } })
react({ complexity: { cognitive: 12, cyclomatic: false } })
```

- `@dahaleez/typescript/max-cognitive-complexity` measures how much control
  flow a reader has to keep in mind. It starts at zero and adds extra points
  for nesting. The message lists up to three of the largest contributors.
- `eslint/complexity` uses Oxlint's classic cyclomatic complexity metric.
  It starts at one and adds a point for each decision, regardless of depth.

In Effect code, each generator and callback has its own score. For example,
two nested `if` statements in an `Effect.gen` body or an `Effect.match`
handler score 3 on both measures. Neither `yield*` nor calls such as
`Effect.match` and `Effect.catchTag` add points by themselves.

For example, these functions check the same three boolean fields.

```ts
const nested = (draft: Draft): boolean => {
  if (draft.ready) {
    if (draft.reviewed) {
      if (draft.approved) {
        return true
      }
    }
  }

  return false
}

const canPublish = (draft: Draft): boolean =>
  draft.ready && draft.reviewed && draft.approved
```

| Form | Cognitive | Cyclomatic |
| --- | ---: | ---: |
| Three nested `if` statements | 6 (1 + 2 + 3) | 4 (1 + 3 decisions) |
| Three guard clauses with early returns | 3 (1 + 1 + 1) | 4 (1 + 3 decisions) |
| One chain of two `&&` operators | 1 (one run) | 3 (1 + 2 decisions) |

### Vitest

All three presets enable the [Vitest rules](docs/rules/vitest.md) when
your project declares `vitest` or `@effect/vitest`. Pass `vitest: false`
to disable the group. All five checks below report errors by default.

| Rule under `@dahaleez/vitest/` | What it flags |
| --- | --- |
| `no-fixed-wait-in-tests` | Fixed sleeps, including `Effect.sleep` in live tests |
| `no-flake-masking` | Positive retries, `flakyTest` and timeouts above 10,000 ms |
| `no-flake-masking-timeout` | Other explicit test, hook and config timeouts, including computed values |
| `no-test-doubles` | Implemented mocks, global API and prototype replacements, and `Layer.mock` |
| `no-unsignaled-poll` | Ineffective polls, repeated scheduler yields and polling spies or request counts |

An empty `vi.fn()` or a `vi.spyOn()` that observes the real implementation
is fine. Await the operation that produces the call before asserting on the
spy. Use `recorderNames` on `no-unsignaled-poll` to replace the default list
of request and call logs.

To change the timeout limit, keep both values equal so each timeout gets
one diagnostic. For example, set these entries in `rules` for a 5-second limit.

```ts
export default defineConfig({
  extends: [typescript()],
  env: typescript().env,
  rules: {
    "@dahaleez/vitest/no-flake-masking": ["error", { maxTimeoutMs: 5000 }],
    "@dahaleez/vitest/no-flake-masking-timeout": ["error", { coveredAboveMs: 5000 }],
  },
})
```

Set `no-flake-masking-timeout` to `"off"` to check only the upper limit.

### Effect UI

`effect()` includes [four Effect UI rules](docs/rules/effect-ui.md). They
recognize Effect UI imports and use `tsrs` for component definitions and
element builders from other files. No separate UI package is needed.

- Give a stateless component a `Schema.Null` model and return `null` from `init`.
- Render optional children with `visible && child`. Use a boolean condition.
- Leave a blank line between update handlers. `oxlint --fix` inserts one
  between consecutive lines when there are no intervening comments.
- Name yielded test harnesses `story`, `scene` or `play`. A prefix such as
  `guestScene` distinguishes multiple harnesses of the same kind.

Use `effect({ ui: false })` to disable just this group.

For a faster local run, set `DAHALEEZ_TYPE_AWARE=0`. The custom rules then
skip type information and check syntax only.

## Change a rule

Your own `rules` win over the entry's:

```ts
export default defineConfig({
  extends: [typescript()],
  env: typescript().env,
  rules: {
    "@dahaleez/typescript/no-module-mocking": "error",
    "@dahaleez/typescript/require-readable-spacing": ["error", { scope: "top-level" }],
  },
})
```

The example opts into banning whole-module mocks and limits blank-line
checks to the module body. By default, spacing checks also run inside blocks.
Run `oxlint --fix` to insert missing blank lines.

To change a rule for some files only, add an `overrides` entry. For example,
`no-console` applies everywhere, so allow it in scripts:

```ts
export default defineConfig({
  extends: [typescript()],
  env: typescript().env,
  overrides: [{ files: ["scripts/**"], rules: { "eslint/no-console": "off" } }],
})
```

In a monorepo, a nested `oxlint.config.ts` replaces the one above it. Each
workspace config needs its own `extends`.

## Formatter

Install `oxfmt` and create `oxfmt.config.ts`:

```ts
import { fmt } from "dahaleez-oxlint-config/fmt"

export default fmt()
```

It formats with 80 columns, two spaces, double quotes, no semicolons and
sorted imports. To sort Tailwind classes too, pass your stylesheet:

```ts
fmt({ tailwind: { stylesheet: "./src/styles.css" } })
```

## tsconfig

```jsonc
{ "extends": "dahaleez-oxlint-config/tsconfig/react" }
```

| Preset | Use it for |
| --- | --- |
| `dahaleez-oxlint-config/tsconfig` | The strict base the others extend |
| `dahaleez-oxlint-config/tsconfig/node` | Node apps |
| `dahaleez-oxlint-config/tsconfig/library` | Published packages. Exports need written types. |
| `dahaleez-oxlint-config/tsconfig/bundler` | Apps that a bundler builds |
| `dahaleez-oxlint-config/tsconfig/react` | React apps |
| `dahaleez-oxlint-config/tsconfig/effect` | Effect language service settings. Add after your existing preset. |

### Effect compiler diagnostics

The `effect()` entry configures Oxlint. To check Effect types in your editor
and CI as well, add the Effect preset to your project's `tsconfig.json`.
Keep your existing Node, React, library or bundler preset first.

```json
{
  "extends": [
    "dahaleez-oxlint-config/tsconfig/node",
    "dahaleez-oxlint-config/tsconfig/effect"
  ]
}
```

The preset only sets `compilerOptions.plugins`. TypeScript replaces plugin
arrays when configs extend one another. If you already use other plugins,
copy the [Effect plugin object](tsconfig/effect.json) to the end of your
existing array instead.

For TypeScript 7, install the Effect compiler wrapper and run it in your
CI typecheck step. This uses the language service built into the wrapper
and leaves the installed compilers untouched.

```sh
pnpm add -D @effect/tsgo
pnpm exec effect-tsgo tsrs --noEmit -p tsconfig.json
```

Use `effect-tsgo tsc --noEmit -p tsconfig.json` for the TypeScript compiler.
Check the [supported versions](https://github.com/Effect-TS/tsgo#supported-package-versions)
when upgrading. The wrapper can fall back to a different bundled compiler.
For editors that accept a language server command, use
`effect-tsgo tsc --lsp --stdio` as the TypeScript server.

For TypeScript 6, install `@effect/language-service`, select the workspace
TypeScript version in your editor and run
`pnpm exec effect-language-service diagnostics --project tsconfig.json --strict`
alongside your regular typecheck.

Effect errors and warnings fail the check. Suggestions are advisory.
The preset promotes cases such as an `unknown` error channel, returning
a nested Effect from a generator and merging interdependent layers to
errors. Available diagnostics depend on the compiler version.

## Move an existing project

1. Add the config, and set every rule that fails to `"off"`. Commit.
2. Turn one rule back on, fix what it reports, and commit. Repeat.

The package includes a
[migration skill](skills/migrate-to-dahaleez/SKILL.md) that walks a coding
agent through these steps.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
