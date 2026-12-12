# dahaleez-oxlint-config

## 0.7.0

### Minor Changes

- 26f751f: Enable cyclomatic complexity alongside cognitive complexity in all presets.
  Each limit defaults to 20. Use `complexity: { cognitive: 15, cyclomatic: 10 }`
  to adjust them independently or set either to `false` to disable it.
  
  Cognitive complexity now reports the largest contributing lines, counts
  labeled jumps and boolean operator changes, and skips generated files.
  Function parameters and class initializers no longer add to the enclosing
  function's score.

## 0.6.0

### Minor Changes

- a1291fb: Enable four Effect UI rules in `effect()` for stateless models, optional
  children, update handler spacing and test harness names. Run `oxlint --fix`
  to separate adjacent handler lines or use `effect({ ui: false })` to turn
  off the group.
- cdbd845: Report explicit Vitest timeouts and test doubles that replace real behavior
  as errors by default. Timeouts above 10,000 ms still produce a single error.
  Flag live Effect sleeps, `flakyTest` and polling of spy history or request
  counts. Enable the Vitest rules when a project declares either
  `@effect/vitest` or `vitest`.

## 0.5.0

### Minor Changes

- 098f5e9: Add an opt-in `dahaleez-oxlint-config/tsconfig/effect` preset for Effect
  language service diagnostics. Extend it after your existing tsconfig preset
  and run `effect-tsgo tsrs --noEmit` or `effect-tsgo tsc --noEmit` in CI.
  Existing Oxlint and TypeScript presets keep their defaults.

## 0.4.1

### Patch Changes

- 44c2f4d: Run all nine `@dahaleez/use-effect` rules through the same Oxlint plugin API as the other presets. Existing rule names and overrides still work. The rules recognize aliased React imports, ignore shadowed hooks and count state declarations independently of JSX reads.

## 0.4.0

### Minor Changes

- 1c8868a: Reserve prose comments for one-line `// business-decision:` explanations in all presets. Tool directives remain available. Set `allowTechnical: true` on `@dahaleez/typescript/no-comments` to keep the previous `// why:` and `// what:` style.
  
  Make `@dahaleez/react/require-effect-reason` opt-in so routine effects can stay comment-free.

## 0.3.0

### Minor Changes

- 2b5c373: Add eight checks to the presets. React checks listener cleanup and animation frame cancellation. The Query and Tailwind modules flag unstable query clients, rest destructuring of query results and dynamically assembled class names. Vitest flags retries, excessive timeouts and polling without a completion signal.
  
  All entries now require blank lines between logical blocks. Run `oxlint --fix` to insert them or set `scope` to `"top-level"` to check only the module body. Enable `@dahaleez/typescript/no-module-mocking` explicitly to forbid whole-module mocks.

## 0.2.0

### Minor Changes

- 9de320a: Enable five new rules in `effect()` for named Option and Result conversions, pipe style, generator bindings, array emptiness checks and filtering with Effect's Array helpers. The existing `no-raw-globals` rule now also flags calls to Node crypto's random byte and UUID generators and recommends `SecureRandom`.

## 0.1.1

### Patch Changes

- 170aa72: Remove an unused internal type helper from the published build.

## 0.1.0

First release.

- Entries `dahaleez-oxlint-config/typescript`, `/react` and `/effect`, each a
  complete oxlint config that composes with the others in any order. Every
  entry returns its `env`, which the root config copies
  (`env: react().env`) because oxlint does not read `env` through `extends`.
- Custom rule modules: `@dahaleez/typescript`, `@dahaleez/vitest`,
  `@dahaleez/react`, `@dahaleez/query`, `@dahaleez/tailwind`, `@dahaleez/i18n`
  and `@dahaleez/effect`, plus the vendored `@dahaleez/use-effect`. Library
  modules turn on when their library is a dependency.
- Type information for custom rules from tsrs, with a syntax-only fallback.
- Separate rule scopes for test files (`*.test`, `*.spec`, `*.integration`,
  `*.e2e`, `__tests__/`, `test/`, `tests/`, `e2e/`), config files, `.d.ts`
  files and JavaScript files.
- `dahaleez-oxlint-config/fmt` (oxfmt) and the `dahaleez-oxlint-config/tsconfig`
  presets: base, node, library, bundler and react.
- The `migrate-to-dahaleez` agent skill under `skills/`.
