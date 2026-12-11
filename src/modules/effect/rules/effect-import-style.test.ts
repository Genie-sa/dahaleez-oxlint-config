import { ruleTester } from "../../../../test/rule-tester.ts"
import { effectImportStyle } from "./effect-import-style.ts"

ruleTester("ts").run("effect-import-style", effectImportStyle, {
  valid: [
    'import { Effect, Layer, Schema } from "effect"',
    'import { HttpClient, HttpClientRequest } from "effect/http"',
    'import { Array as Arr } from "effect"',
    'import type { Effect as Fx } from "effect"',
    'import { type Effect as Fx } from "effect"',
    'import type * as E from "effect"',
    'import { type Effect } from "effect/Effect"',
    'import { it } from "@effect/vitest"',
    'import { Schema as S } from "effects"',
    'import * as Effect from "./Effect.ts"',
    "const Effect = { gen: () => 1 }\nexport { Effect as Fx }",
    'export { Effect, Layer } from "effect"',
    'export * from "effect"',
  ],
  invalid: [
    {
      code: 'import * as Effect from "effect/Effect"',
      output: 'import { Effect } from "effect"',
      errors: [{ messageId: "moduleFile" }],
    },
    {
      code: 'import * as HttpClient from "effect/http/HttpClient"',
      output: 'import { HttpClient } from "effect/http"',
      errors: [{ messageId: "moduleFile" }],
    },
    {
      code: 'import * as NodeRuntime from "@effect/platform-node/NodeRuntime"',
      output: 'import { NodeRuntime } from "@effect/platform-node"',
      errors: [{ messageId: "moduleFile" }],
    },
    ...[
      'import * as Fx from "effect/Effect"',
      'import { gen } from "effect/Effect"',
      'import { gen, type Effect } from "effect/Effect"',
      'export * from "effect/Effect"',
      'export { gen } from "effect/Effect"',
    ].map((code) => ({ code, errors: [{ messageId: "moduleFile" }] })),
    ...[
      'import * as Fx from "effect"',
      'import * as Http from "effect/http"',
      'export * as Fx from "effect"',
    ].map((code) => ({ code, errors: [{ messageId: "namespaceBarrel" }] })),
    ...[
      'import { Schema as S } from "effect"',
      'import { it as effectIt } from "@effect/vitest"',
      'export { Schema as S } from "effect"',
    ].map((code) => ({ code, errors: [{ messageId: "renamed" }] })),
    ...[
      'import { fiberRuntime } from "effect/internal/fiberRuntime"',
      'import type { FiberRuntime } from "effect/internal/fiberRuntime"',
    ].map((code) => ({ code, errors: [{ messageId: "internal" }] })),
  ],
})
