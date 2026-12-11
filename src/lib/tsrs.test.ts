import { defineRule } from "@oxlint/plugins"
import type { ESTree } from "@oxlint/plugins"

import { ruleTester } from "../../test/rule-tester.ts"
import { tsrsServices } from "./tsrs.ts"

const typeOfStatements = defineRule({
  meta: { type: "problem", schema: [], messages: { type: "{{type}}" } },
  create(context) {
    const services = tsrsServices(context)
    const statements: Array<ESTree.ExpressionStatement> = []
    return {
      ExpressionStatement(node) {
        statements.push(node)
      },
      "Program:exit"() {
        const names = services?.run((file) => {
          const types = file.typesOf(
            statements.map((statement) => statement.expression)
          )
          return file.batch(
            types.flatMap((type) =>
              type === undefined ? [] : [file.checker.typeToString.gen(type)]
            )
          )
        })
        for (const [index, statement] of statements.entries()) {
          context.report({
            node: statement,
            messageId: "type",
            data: { type: names?.[index] ?? "untyped" },
          })
        }
      },
    }
  },
})

ruleTester().run("tsrs types", typeOfStatements, {
  valid: [],
  invalid: [
    {
      filename: "src/probe.ts",
      code: 'import { Effect } from "effect"\nEffect.succeed(1)\n',
      errors: [{ message: "Effect<number, never, never>" }],
    },
  ],
})
