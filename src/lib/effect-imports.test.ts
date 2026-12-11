import { defineRule } from "@oxlint/plugins"
import { describe, expect, it } from "vitest"

import { ruleTester } from "../../test/rule-tester.ts"
import { classifySource, effectRef } from "./effect-imports.ts"

describe("classifySource", () => {
  it.each([
    ["effect", { kind: "barrel" }],
    ["effect/Effect", { kind: "moduleFile", module: "Effect" }],
    ["effect/http", { kind: "barrel" }],
    ["effect/http/HttpClient", { kind: "moduleFile", module: "HttpClient" }],
    ["@effect/vitest", { kind: "barrel" }],
    ["effect/internal/core", { kind: "internal" }],
    ["react", undefined],
  ])("%s", (source, expected) => {
    expect(classifySource(source)).toStrictEqual(expected)
  })
})

const reportRefs = defineRule({
  meta: { type: "problem", schema: [], messages: { ref: "{{ref}}" } },
  create(context) {
    return {
      CallExpression(node) {
        const ref = effectRef(context, node.callee)
        if (ref !== undefined) {
          context.report({
            node,
            messageId: "ref",
            data: { ref: `${ref.module}.${ref.member}` },
          })
        }
      },
    }
  },
})

ruleTester().run("effectRef", reportRefs, {
  valid: [
    "const Effect = { gen: () => 1 }\nEffect.gen()",
    'import type { Effect } from "effect"\ndeclare const f: () => Effect.Effect<1>\nf()',
  ],
  invalid: [
    {
      code: 'import { Effect } from "effect"\nEffect.gen()',
      errors: [{ message: "Effect.gen" }],
    },
    {
      code: 'import { Effect as Fx } from "effect"\nFx.gen()',
      errors: [{ message: "Effect.gen" }],
    },
    {
      code: 'import * as E from "effect"\nE.Effect.gen()',
      errors: [{ message: "Effect.gen" }],
    },
    {
      code: 'import { gen } from "effect/Effect"\ngen()',
      errors: [{ message: "Effect.gen" }],
    },
    {
      code: 'import * as Effect from "effect/Effect"\nEffect.gen()',
      errors: [{ message: "Effect.gen" }],
    },
    {
      code: 'import { it } from "@effect/vitest"\nit()',
      errors: [{ message: "@effect/vitest.it" }],
    },
    {
      code: 'import * as V from "@effect/vitest"\nV.it()',
      errors: [{ message: "@effect/vitest.it" }],
    },
  ],
})
