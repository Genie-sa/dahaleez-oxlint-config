# Contributing

```sh
pnpm install
pnpm check        # typecheck with Effect diagnostics, lint, format, tests, docs
pnpm typecheck    # build with tsc, then check the project with effect-tsgo tsrs
pnpm test         # every rule through oxlint's RuleTester, plus entry tests on real oxlint
pnpm run docs     # regenerate docs/ (bare `pnpm docs` is a pnpm built-in)
```

## Layout

```
src/
  entries/        typescript(), react(), effect(), fmt() — what consumers import
    rules/        the native oxlint rule tables each entry sets
  lib/            shared helpers: AST, scope, import resolution, tsrs types, composition
  modules/<name>/ one module = one oxlint JS plugin = one rule namespace (@dahaleez/<name>)
    manifest.ts   rule names and flags, read by entries without loading rule code
    plugin.ts     the plugin oxlint loads: { meta, rules }
    rules/        one file per rule, plus <rule>.test.ts beside it
    internal/     helpers only this module uses
tsconfig/         the shipped tsconfig presets
skills/           agent skills the package ships (the migration skill)
test/             RuleTester wiring, the real-oxlint harness, entry tests
```

`plugin.ts` types its `rules` object as `RulesOf<typeof manifest>`, so a rule
in one and not the other fails to compile.

## Writing a rule

- `defineRule({ meta, createOnce })` from `@oxlint/plugins`. Prefer `createOnce`
  with a `before()` hook that resets per-file state and returns `false` to skip
  files that cannot match (`context.sourceCode.text.includes("Effect")`).
- `meta.type`, `meta.docs.description` (one sentence, starts with a verb:
  "Disallow …", "Require …"), `meta.schema` (`[]` when there are no options),
  and `meta.messages` with `messageId`s. Docs are generated from `meta`.
- Every message names the fix, so an agent can act on it without a second
  prompt: "Return the Effect; run it once, in the composition root." Not
  "Bad usage of runPromise."
- Resolve library references through imports, never by name. Effect:
  `effectRef`, `isEffectMember`, `isEffectModule` in `lib/effect-imports.ts`
  handle `Effect.x`, `Fx.x` (aliased), `E.Effect.x` (namespace) and `x` from
  `effect/Effect`. Other libraries: `importedMember` in
  `lib/imports.ts`. A local that shadows the import never matches.
- A rule takes content options only, never file paths. Placement belongs to
  the entry (`offIn`, `roots`, `promiseZones`).
- Type information comes from tsrs through `tsrsServices(context)` in
  `lib/tsrs.ts`. Collect candidates during the walk and resolve them in one
  batched `run()` in `Program:exit`. A typed rule must still work, more
  coarsely, when `tsrsServices` returns `undefined`.
- Exported values need explicit types (`export const rule: Rule = defineRule(…)`):
  the build runs with `isolatedDeclarations`.
- Arrow functions only, no semicolons, no `as` casts (narrow, or decode).
- A report with an optional `fix` or `suggest` builds the descriptor once and
  branches on the whole value: `context.report(fixable ? { ...report, fix } : report)`,
  or `suggest: movable ? [...] : []`.

## Testing an entry

`test/entries/<entry>.test.ts` lints a throwaway project with the real oxlint
binary and the built package, and pins the exact sorted `file rule` list it
reports. Give each fixture file one behavior: a rule the entry sets, a file
scope that lifts one, or a file that must stay clean. A changed entry updates
that list in the same commit.

## Testing a rule

One `<rule>.test.ts` beside the rule, through `ruleTester()` from
`test/rule-tester.ts` (`ruleTester("tsx")` for JSX). Each test:

- asserts `messageId`, never the message text;
- has at least one valid case where a local shadows the library name
  (`const Effect = { orDie: … }`), and one where the API is imported under an
  alias or a namespace;
- has a valid case for the nearest legitimate pattern the rule must not flag;
- covers every `messageId` and every option.

A rule change without a case that fails without it is not done.

## Comments

The shipped presets reserve prose comments for `// business-decision:` lines.
This repository enables `allowTechnical` and `jsdoc: "allow"` for rule authors.

- JSDoc on a declaration says what a caller needs to know that the name and
  type do not.
- `// why:` on the line above code explains a decision the code cannot.
- Tool directives (`oxlint-disable-next-line rule -- reason`) carry a reason.

Nothing else: no commented-out code, no section banners, no narration.

## Releasing

A change that users will notice adds a changeset in the same pull request:

```sh
pnpm changeset
```

Pick the bump (`patch`, `minor` or `major`) and describe the change for the
CHANGELOG. When the pull request merges, the Release workflow opens a
"Version Packages" pull request. Merging that one publishes the new version to
npm and creates the GitHub release.
