import type { ESTree } from "@oxlint/plugins"

export type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function

export const isNode = (value: unknown): value is ESTree.Node =>
  typeof value === "object" &&
  value !== null &&
  "type" in value &&
  typeof value.type === "string"

export const isFunctionNode = (
  node: ESTree.Node | null | undefined
): node is FunctionNode =>
  node?.type === "ArrowFunctionExpression" ||
  node?.type === "FunctionExpression" ||
  node?.type === "FunctionDeclaration"

/** The string a literal or an interpolation-free template spells. */
export const staticString = (node: ESTree.Node): string | undefined => {
  if (node.type === "Literal") {
    return typeof node.value === "string" ? node.value : undefined
  }
  return node.type === "TemplateLiteral" && node.expressions.length === 0
    ? (node.quasis[0]?.value.cooked ?? undefined)
    : undefined
}

/** The name a key spells without evaluation: `a.b`, `a["b"]`, `{ b: … }`, `{ "b": … }`, `{ ["b"]: … }`. */
export const keyName = (
  key: ESTree.Node,
  computed: boolean
): string | undefined => {
  if (key.type === "Identifier") {
    return computed ? undefined : key.name
  }
  return staticString(key)
}

export const memberName = (node: ESTree.MemberExpression): string | undefined =>
  keyName(node.property, node.computed)

/** `name` when `node` is `x.name` or `x["name"]`. */
export const memberPropertyName = (node: ESTree.Node): string | undefined =>
  node.type === "MemberExpression" ? memberName(node) : undefined

/** `name` when `node` is `x.name`, written without brackets. */
export const staticMemberName = (node: ESTree.Node): string | undefined =>
  node.type === "MemberExpression" && !node.computed
    ? memberName(node)
    : undefined

/** The rejection handler of `x.catch(handler)` or `x.then(onFulfilled, handler)`. */
export const rejectionHandler = (
  call: ESTree.CallExpression
): ESTree.Argument | undefined => {
  const method = staticMemberName(call.callee)
  if (method === "catch") {
    return call.arguments[0]
  }
  return method === "then" ? call.arguments[1] : undefined
}

/** Every property of an object literal whose key spells `name`, in source order. */
export const propertiesNamed = (
  object: ESTree.ObjectExpression,
  name: string
): ReadonlyArray<ESTree.ObjectProperty> =>
  object.properties.filter(
    (property): property is ESTree.ObjectProperty =>
      property.type === "Property" &&
      keyName(property.key, property.computed) === name
  )

/** The first property of `node` spelling `name`, when `node` is an object literal. */
export const propertyNamed = (
  node: ESTree.Node | undefined,
  name: string
): ESTree.ObjectProperty | undefined =>
  node?.type === "ObjectExpression" ? propertiesNamed(node, name)[0] : undefined

/** The name a function is declared or bound under: `function f`, `const f = …`, `{ f() {} }`, `class { f() {} }`. */
export const functionName = (fn: FunctionNode): string | undefined => {
  if (fn.id !== null) {
    return fn.id.name
  }
  const { parent } = fn
  if (parent.type === "VariableDeclarator") {
    return parent.id.type === "Identifier" ? parent.id.name : undefined
  }
  if (
    parent.type !== "Property" &&
    parent.type !== "MethodDefinition" &&
    parent.type !== "PropertyDefinition"
  ) {
    return undefined
  }
  return parent.key.type === "PrivateIdentifier"
    ? parent.key.name
    : keyName(parent.key, parent.computed)
}

export const nearestFunction = (
  node: ESTree.Node
): FunctionNode | undefined => {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (isFunctionNode(current)) {
      return current
    }
  }
  return undefined
}

export const ancestors = function* (node: ESTree.Node): Generator<ESTree.Node> {
  for (let current = node.parent; current !== null; current = current.parent) {
    yield current
  }
}

export const contains = (outer: ESTree.Node, inner: ESTree.Node): boolean =>
  inner.range[0] >= outer.range[0] && inner.range[1] <= outer.range[1]

/** Looks through the TypeScript-only wrappers, none of which change the value. oxlint's AST keeps no parentheses. */
export const unwrapExpression = <Input extends ESTree.Node>(
  node: Input
): Input | ESTree.Expression => {
  switch (node.type) {
    case "TSAsExpression":
    case "TSNonNullExpression":
    case "TSSatisfiesExpression":
    case "TSTypeAssertion":
    case "TSInstantiationExpression":
      return unwrapExpression(node.expression)
    default:
      return node
  }
}

/** `unwrapExpression`, then through one optional chain: `a?.b()` reads as `a.b()`. */
export const unwrapChain = <Input extends ESTree.Node>(
  node: Input
): Input | ESTree.Expression => {
  const unwrapped = unwrapExpression(node)
  return unwrapped.type === "ChainExpression"
    ? unwrapExpression(unwrapped.expression)
    : unwrapped
}

/** The value a function produces in one step: its expression body, or the argument of its only statement when that is a `return`. */
export const returnedExpression = (
  fn: FunctionNode
): ESTree.Node | undefined => {
  const { body } = fn
  if (body === null) {
    return undefined
  }
  if (body.type !== "BlockStatement") {
    return unwrapExpression(body)
  }
  const [only, ...rest] = body.body
  return rest.length === 0 &&
    only?.type === "ReturnStatement" &&
    only.argument !== null
    ? unwrapExpression(only.argument)
    : undefined
}

const SKIPPED_KEYS: ReadonlySet<string> = new Set([
  "parent",
  "range",
  "loc",
  "start",
  "end",
])

/** Depth-first walk of `root`'s subtree, `root` included. Return `false` from `visit` to skip a node's children. */
export const walk = (
  root: ESTree.Node,
  visit: (node: ESTree.Node) => boolean | undefined
): void => {
  if (visit(root) === false) {
    return
  }
  for (const [key, value] of Object.entries(root)) {
    if (SKIPPED_KEYS.has(key)) {
      continue
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isNode(item)) {
          walk(item, visit)
        }
      }
    } else if (isNode(value)) {
      walk(value, visit)
    }
  }
}

/** The first node in `root`'s subtree, `root` included, that `predicate` accepts. Nested functions are entered only with `enterFunctions`. */
export const findInSubtree = (
  root: ESTree.Node,
  predicate: (node: ESTree.Node) => boolean,
  { enterFunctions = true }: { readonly enterFunctions?: boolean } = {}
): ESTree.Node | undefined => {
  let found: ESTree.Node | undefined
  walk(root, (node) => {
    if (found !== undefined) {
      return false
    }
    if (predicate(node)) {
      found = node
      return false
    }
    return enterFunctions || node === root || !isFunctionNode(node)
  })
  return found
}

/** `callee` as a dotted path when it is made of plain names: `a.b.c` reads as `["a", "b", "c"]`. */
export const calleePath = (
  node: ESTree.Node
): ReadonlyArray<string> | undefined => {
  const unwrapped = unwrapChain(node)
  if (unwrapped.type === "Identifier") {
    return [unwrapped.name]
  }
  if (unwrapped.type !== "MemberExpression") {
    return undefined
  }
  const property = memberName(unwrapped)
  const object = calleePath(unwrapped.object)
  return property === undefined || object === undefined
    ? undefined
    : [...object, property]
}

/** The last segment of a call's callee: `foo()` and `a.b.foo()` both read as `foo`. */
export const calleeName = (
  call: ESTree.CallExpression | ESTree.NewExpression
): string | undefined => {
  const callee = unwrapChain(call.callee)
  if (callee.type === "Identifier") {
    return callee.name
  }
  return memberPropertyName(callee)
}

const HOOK_NAME = /^use[A-Z0-9]/

export const isHookName = (name: string | undefined): boolean =>
  name !== undefined && HOOK_NAME.test(name)
