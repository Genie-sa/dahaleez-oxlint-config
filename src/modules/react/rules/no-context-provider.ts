import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { constInitializer } from "../../../lib/scope.ts"
import { reactMember } from "../internal/react-imports.ts"

/** Whether `name` is a same-file `const` bound to React's `createContext(…)`. */
const isReactContext = (
  context: Context,
  name: ESTree.JSXIdentifier
): boolean => {
  const initializer = constInitializer(context, name)
  if (initializer === undefined) {
    return false
  }
  const call = unwrapExpression(initializer)
  return (
    call.type === "CallExpression" &&
    reactMember(context, call.callee) === "createContext"
  )
}

export const noContextProvider: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `<Context.Provider>` for a context made by React's `createContext`. React 19 renders the context itself as the provider, and React plans to deprecate `.Provider`.",
    },
    schema: [],
    messages: {
      noContextProvider:
        "Render `<{{name}} value={…}>` instead of `<{{name}}.Provider>`. React 19 makes the context its own provider, and React plans to deprecate `.Provider`.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes(".Provider"),
      JSXOpeningElement(node) {
        const { name } = node
        if (
          name.type !== "JSXMemberExpression" ||
          name.property.name !== "Provider" ||
          name.object.type !== "JSXIdentifier" ||
          !isReactContext(context, name.object)
        ) {
          return
        }
        context.report({
          node: name,
          messageId: "noContextProvider",
          data: { name: name.object.name },
        })
      },
    }
  },
})
