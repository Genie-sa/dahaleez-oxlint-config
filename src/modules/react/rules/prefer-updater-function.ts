import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  isFunctionNode,
  nearestFunction,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isReassigned, variableOf } from "../../../lib/scope.ts"
import { reactMember } from "../internal/react-imports.ts"

interface StateBinding {
  readonly state: Variable
  /** The component or hook that declared the state; a setter called directly in it runs during render. */
  readonly owner: FunctionNode | undefined
}

/** The state a setter updates, when both come from one `const [state, setState] = useState(…)`. */
const stateForSetter = (
  context: Context,
  setter: Variable
): StateBinding | undefined => {
  const [definition, ...rest] = setter.defs
  const declarator = definition?.node
  if (
    rest.length > 0 ||
    declarator?.type !== "VariableDeclarator" ||
    declarator.id.type !== "ArrayPattern" ||
    declarator.init === null ||
    isReassigned(setter)
  ) {
    return undefined
  }
  const [value, update] = declarator.id.elements
  const call = unwrapExpression(declarator.init)
  if (
    value?.type !== "Identifier" ||
    update?.type !== "Identifier" ||
    update.name !== setter.name ||
    call.type !== "CallExpression" ||
    reactMember(context, call.callee) !== "useState"
  ) {
    return undefined
  }
  const state = context.sourceCode
    .getDeclaredVariables(declarator)
    .find((variable) => variable.name === value.name)
  return state === undefined || isReassigned(state)
    ? undefined
    : { state, owner: nearestFunction(declarator) }
}

/** Whether evaluating `argument` reads `node` right away: not later in a nested function, not as a type. */
const evaluatedBy = (node: ESTree.Node, argument: ESTree.Node): boolean => {
  for (
    let current: ESTree.Node | null = node;
    current !== null;
    current = current.parent
  ) {
    if (current === argument) {
      return true
    }
    if (isFunctionNode(current) || current.type === "TSTypeQuery") {
      return false
    }
  }
  return false
}

export const preferUpdaterFunction: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require the updater form when the next React state is built from the current state. The state variable is the render's snapshot, stale after an await, in timers and effects, or when two updates run before a re-render.",
    },
    schema: [],
    messages: {
      preferUpdaterFunction:
        "`{{setter}}` builds the next state from the `{{state}}` snapshot, which is stale after an await, in timers and effects, or when two updates run before a re-render. Pass an updater, `{{setter}}((previous) => …)`, and read `previous` wherever the argument read `{{state}}`. Compute impure values such as IDs or timestamps before the call so the updater stays pure.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("useState"),
      CallExpression(node) {
        const [argument, ...rest] = node.arguments
        const callee = unwrapExpression(node.callee)
        if (
          argument === undefined ||
          rest.length > 0 ||
          argument.type === "SpreadElement" ||
          callee.type !== "Identifier"
        ) {
          return
        }
        const value = unwrapExpression(argument)
        if (value.type === "Identifier" || isFunctionNode(value)) {
          return
        }
        const setter = variableOf(context, callee)
        const binding =
          setter === undefined ? undefined : stateForSetter(context, setter)
        if (
          setter === undefined ||
          binding === undefined ||
          nearestFunction(node) === binding.owner ||
          !binding.state.references.some(
            (reference) =>
              reference.isRead() && evaluatedBy(reference.identifier, argument)
          )
        ) {
          return
        }
        context.report({
          node,
          messageId: "preferUpdaterFunction",
          data: { setter: setter.name, state: binding.state.name },
        })
      },
    }
  },
})
