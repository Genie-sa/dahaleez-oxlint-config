import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { calleeName, isHookName, unwrapExpression } from "../../../lib/ast.ts"
import { stringListOption } from "../../../lib/options.ts"
import { tsrsServices } from "../../../lib/tsrs.ts"
import { tanstackExport } from "../internal/tanstack.ts"

const RESULT_HOOKS: ReadonlySet<string> = new Set([
  "useQuery",
  "useSuspenseQuery",
  "useInfiniteQuery",
  "useSuspenseInfiniteQuery",
  "useMutation",
])

/** `UseQueryResult`, `DefinedUseInfiniteQueryResult`, `UseMutationResult`, and the query-core observer results they alias. */
const RESULT_TYPE =
  /^(?:Defined)?(?:Use(?:Suspense)?(?:Infinite)?(?:Base)?(?:Query|Mutation)Result|(?:Defined)?(?:Infinite)?QueryObserver\w*Result|MutationObserver\w*Result)$/u

const leadingName = (typeText: string): string =>
  /^[\w$]+/u.exec(typeText)?.[0] ?? ""

const isResultType = (typeText: string): boolean =>
  RESULT_TYPE.test(leadingName(typeText))

interface Candidate {
  readonly binding: ESTree.BindingIdentifier
  readonly call: ESTree.CallExpression
  readonly hook: string
}

export const requireDestructuredHooks: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require destructuring the result of a TanStack Query hook at the call site: `useQuery`, `useMutation` and their suspense and infinite forms, and with type information any hook returning one of their result types.",
    },
    schema: [
      {
        type: "object",
        properties: {
          hooks: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description:
              "Wrapper hooks to check by name, for when type information is off: `useTodos`, `useCreateTodo`.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      destructure:
        "Destructure the fields this code reads, `const { data, isPending } = {{hook}}(…)`, instead of holding the whole result. TanStack Query re-renders for the fields read, and passing the object on reads all of them.",
    },
  },
  createOnce(context) {
    let hooks: ReadonlySet<string> = new Set()
    let candidates: Array<Candidate> = []
    const report = ({ binding, hook }: Candidate): void => {
      context.report({
        node: binding,
        messageId: "destructure",
        data: { hook },
      })
    }
    return {
      before() {
        hooks = new Set(stringListOption(context, "hooks") ?? [])
        candidates = []
      },
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier" || node.init === null) {
          return
        }
        const call = unwrapExpression(node.init)
        const hook =
          call.type === "CallExpression" ? calleeName(call) : undefined
        if (call.type !== "CallExpression" || hook === undefined) {
          return
        }
        const known = tanstackExport(context, call.callee)
        const candidate = { binding: node.id, call, hook }
        if (RESULT_HOOKS.has(known ?? "") || hooks.has(hook)) {
          report(candidate)
        } else if (known === undefined && isHookName(hook)) {
          candidates.push(candidate)
        }
      },
      "Program:exit"() {
        if (candidates.length === 0) {
          return
        }
        const typed = tsrsServices(context)?.run((file) => {
          const found = file
            .typesOf(candidates.map(({ call }) => call))
            .flatMap((type, index) => {
              const candidate = candidates[index]
              return type === undefined || candidate === undefined
                ? []
                : [{ type, candidate }]
            })
          const texts = file.batch(
            found.map(({ type }) => file.checker.typeToString.gen(type))
          )
          return found.filter((_found, index) =>
            isResultType(texts[index] ?? "")
          )
        })
        for (const { candidate } of typed ?? []) {
          report(candidate)
        }
      },
    }
  },
})
