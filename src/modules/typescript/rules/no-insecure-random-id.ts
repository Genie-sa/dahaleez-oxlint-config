import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  ancestors,
  calleeName,
  functionName,
  isFunctionNode,
  keyName,
  memberPropertyName,
  nearestFunction,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

const SENSITIVE_WORDS: ReadonlySet<string> = new Set([
  "csrf",
  "guid",
  "id",
  "ids",
  "nonce",
  "otp",
  "passcode",
  "password",
  "salt",
  "secret",
  "session",
  "token",
  "uuid",
  "xsrf",
])

/** `key` alone names a cache or list key; these qualifiers make it a credential. */
const KEY_QUALIFIERS: ReadonlySet<string> = new Set([
  "access",
  "api",
  "auth",
  "encryption",
  "private",
  "secret",
  "signing",
])

const RADIX_STRINGS: ReadonlySet<unknown> = new Set([16, 32, 36])

const COMPARISONS: ReadonlySet<string> = new Set([
  "<",
  "<=",
  ">",
  ">=",
  "==",
  "===",
  "!=",
  "!==",
])

/** `sessionToken`, `request_id`, `API_KEY` read as their lowercase words. */
const wordsOf = (name: string): ReadonlyArray<string> =>
  name
    .replaceAll(/([a-z0-9])([A-Z])/gu, "$1 $2")
    .replaceAll(/([A-Z]+)([A-Z][a-z])/gu, "$1 $2")
    .split(/[\s_\-$]+/u)
    .filter((word) => word !== "")
    .map((word) => word.toLowerCase())

const isSensitiveName = (name: string): boolean => {
  const words = wordsOf(name)
  return words.some(
    (word, index) =>
      SENSITIVE_WORDS.has(word) ||
      (word === "key" && KEY_QUALIFIERS.has(words[index - 1] ?? ""))
  )
}

const targetName = (node: ESTree.Node): string | undefined => {
  if (node.type === "Identifier") {
    return node.name
  }
  return memberPropertyName(node)
}

interface Step {
  /** The trail ends here. */
  readonly done: boolean
  /** The value became a comparison's result: a sample, not an identifier. */
  readonly sampled?: true
  readonly name?: string | undefined
}

const CONTINUE: Step = { done: false }
const SAMPLED: Step = { done: true, sampled: true }
const stop = (name?: string): Step => ({ done: true, name })

const declaredName = (
  parent:
    | Extract<ESTree.Node, { type: "Property" }>
    | ESTree.PropertyDefinition,
  child: ESTree.Node
): string | undefined =>
  parent.value === child && parent.key.type !== "PrivateIdentifier"
    ? keyName(parent.key, parent.computed)
    : undefined

const returnedUnder = (node: ESTree.Node): string | undefined => {
  const fn = nearestFunction(node)
  return fn === undefined ? undefined : functionName(fn)
}

const isTrailEnd = (node: ESTree.Node): boolean =>
  isFunctionNode(node) ||
  node.type === "BlockStatement" ||
  node.type === "ExpressionStatement" ||
  node.type === "IfStatement"

/** What one enclosing node says about the value climbing out of `child`. */
const stepOf = (parent: ESTree.Node, child: ESTree.Node): Step => {
  switch (parent.type) {
    case "VariableDeclarator":
      return stop(parent.init === child ? targetName(parent.id) : undefined)
    case "AssignmentExpression":
      return stop(parent.right === child ? targetName(parent.left) : undefined)
    case "Property":
    case "PropertyDefinition":
      return stop(declaredName(parent, child))
    case "CallExpression":
    case "NewExpression":
      return parent.callee === child
        ? CONTINUE
        : { done: false, name: calleeName(parent) }
    case "BinaryExpression":
      return COMPARISONS.has(parent.operator) ? SAMPLED : CONTINUE
    case "ConditionalExpression":
      return parent.test === child ? SAMPLED : CONTINUE
    case "ReturnStatement":
      return stop(returnedUnder(parent))
    case "ArrowFunctionExpression":
      return stop(parent.body === child ? functionName(parent) : undefined)
    default:
      return isTrailEnd(parent) ? stop() : CONTINUE
  }
}

/** The names the random value is stored, returned or passed under, followed up through the expressions that carry it. */
const namesReceiving = (call: ESTree.CallExpression): ReadonlyArray<string> => {
  const names: Array<string> = []
  let child: ESTree.Node = call
  for (const parent of ancestors(call)) {
    const step = stepOf(parent, child)
    if (step.sampled === true) {
      return []
    }
    if (step.name !== undefined) {
      names.push(step.name)
    }
    if (step.done) {
      return names
    }
    child = parent
  }
  return names
}

/** `Math.random().toString(36)`: the classic random-id recipe, whatever it is named. */
const isRadixString = (call: ESTree.CallExpression): boolean => {
  const member = call.parent
  const toString = member.parent
  const [radix] = toString?.type === "CallExpression" ? toString.arguments : []
  return (
    member.type === "MemberExpression" &&
    member.object === call &&
    memberPropertyName(member) === "toString" &&
    toString?.type === "CallExpression" &&
    toString.callee === member &&
    radix?.type === "Literal" &&
    RADIX_STRINGS.has(radix.value)
  )
}

const isMathRandom = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapExpression(call.callee)
  return (
    callee.type === "MemberExpression" &&
    memberPropertyName(callee) === "random" &&
    isGlobalNamed(context, callee.object, "Math")
  )
}

export const noInsecureRandomId: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Math.random()` for identifiers, tokens and secrets: a value named like one, or the `Math.random().toString(36)` recipe.",
    },
    schema: [],
    messages: {
      insecureRandom:
        "Generate this with `crypto.randomUUID()` or `crypto.getRandomValues(…)`: `Math.random()` is predictable and collides, so it cannot back an identifier, token or secret.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("random")
      },
      CallExpression(node) {
        if (
          isMathRandom(context, node) &&
          (isRadixString(node) ||
            namesReceiving(node).some((name) => isSensitiveName(name)))
        ) {
          context.report({ node, messageId: "insecureRandom" })
        }
      },
    }
  },
})
