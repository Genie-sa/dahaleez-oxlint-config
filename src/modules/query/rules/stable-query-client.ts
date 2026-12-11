import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  ancestors,
  contains,
  functionName,
  isFunctionNode,
  isHookName,
  memberName,
  nearestFunction,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { importedMember } from "../../../lib/imports.ts"
import {
  constInitializer,
  isGlobalNamed,
  variableOf,
} from "../../../lib/scope.ts"
import { tanstackExport } from "../internal/tanstack.ts"

const REACT: ReadonlySet<string> = new Set(["react"])

/** A nested callback owns its own execution, except when invoked immediately. */
const runsInRender = (context: Context, node: ESTree.Node): boolean => {
  const fn = nearestFunction(node)
  if (fn === undefined || fn.async || fn.generator) {
    return false
  }
  const { parent } = fn
  if (parent.type === "CallExpression") {
    if (parent.callee === fn) {
      return runsInRender(context, parent)
    }
    if (parent.arguments[0] !== fn) {
      return false
    }
    const wrapper = importedMember(context, parent.callee, REACT)
    return wrapper === "memo" || wrapper === "forwardRef"
  }
  const name = functionName(fn)
  return name === undefined
    ? parent.type === "ExportDefaultDeclaration"
    : /^[A-Z]/u.test(name) || isHookName(name)
}

const emptyRefTest = (
  context: Context,
  test: ESTree.Node
): ESTree.Node | undefined => {
  if (test.type === "UnaryExpression" && test.operator === "!") {
    return test.argument
  }
  if (
    test.type === "BinaryExpression" &&
    (test.operator === "===" || test.operator === "==") &&
    ((test.right.type === "Literal" && test.right.value === null) ||
      isGlobalNamed(context, test.right, "undefined"))
  ) {
    return test.left
  }
  return undefined
}

/** A ref initialized only while empty retains the client across renders. */
const initializesRef = (
  context: Context,
  node: ESTree.NewExpression
): boolean => {
  const assignment = node.parent
  if (assignment.type !== "AssignmentExpression") {
    return false
  }
  const { left, operator } = assignment
  if (
    left.type !== "MemberExpression" ||
    memberName(left) !== "current" ||
    left.object.type !== "Identifier"
  ) {
    return false
  }
  const init = constInitializer(context, left.object)
  if (
    init?.type !== "CallExpression" ||
    importedMember(context, init.callee, REACT) !== "useRef"
  ) {
    return false
  }
  if (operator === "??=" || operator === "||=") {
    return true
  }
  for (const parent of ancestors(assignment)) {
    if (isFunctionNode(parent)) {
      break
    }
    if (
      parent.type !== "IfStatement" ||
      !contains(parent.consequent, assignment)
    ) {
      continue
    }
    const target = emptyRefTest(context, unwrapExpression(parent.test))
    if (
      target?.type === "MemberExpression" &&
      memberName(target) === "current" &&
      target.object.type === "Identifier" &&
      variableOf(context, target.object) === variableOf(context, left.object)
    ) {
      return true
    }
  }
  return false
}

export const stableQueryClient: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow creating a new `QueryClient` on each render of a React component or hook.",
    },
    schema: [],
    messages: {
      unstable:
        "Keep the query cache across renders with `const [client] = useState(() => new QueryClient(…))`, or reuse an existing client.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("@tanstack/")
      },
      NewExpression(node) {
        if (
          tanstackExport(context, node.callee) === "QueryClient" &&
          runsInRender(context, node) &&
          !initializesRef(context, node)
        ) {
          context.report({ node, messageId: "unstable" })
        }
      },
    }
  },
})
