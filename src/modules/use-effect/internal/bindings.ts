import type { Context, ESTree, Variable } from "@oxlint/plugins"

import {
  calleeName,
  contains,
  functionName,
  isFunctionNode,
  isHookName,
  memberName,
  unwrapChain,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import {
  constInitializerOf,
  isReassigned,
  variableOf,
} from "../../../lib/scope.ts"
import { reactMember } from "../../react/internal/react-imports.ts"

export interface State {
  readonly name: string
  readonly initial: ESTree.Argument | undefined
}

export interface Owner {
  readonly fn: FunctionNode
  readonly name: string
  readonly hook: boolean
  readonly states: ReadonlyArray<State>
  readonly values: ReadonlyMap<Variable, State>
  readonly setters: ReadonlyMap<Variable, State>
}

const owners = new WeakMap<FunctionNode, Owner>()

const componentName = (
  context: Context,
  fn: FunctionNode
): string | undefined => {
  const { parent } = fn
  if (parent.type === "CallExpression" && parent.arguments[0] === fn) {
    const wrapper = reactMember(context, parent.callee)
    if (wrapper !== "memo" && wrapper !== "forwardRef") {
      return undefined
    }
    const binding = parent.parent
    return binding.type === "VariableDeclarator" &&
      binding.id.type === "Identifier"
      ? binding.id.name
      : (functionName(fn) ?? "Component")
  }
  return (
    functionName(fn) ??
    (parent.type === "ExportDefaultDeclaration" ? "Component" : undefined)
  )
}

/** Count declarations once, independently of how often JSX reads each state. */
export const ownerOf = (
  context: Context,
  fn: FunctionNode
): Owner | undefined => {
  const cached = owners.get(fn)
  if (cached !== undefined) {
    return cached
  }
  const name = componentName(context, fn)
  if (
    name === undefined ||
    (!isHookName(name) && !/^[A-Z]/u.test(name)) ||
    fn.body === null
  ) {
    return undefined
  }
  const states: Array<State> = []
  const values = new Map<Variable, State>()
  const setters = new Map<Variable, State>()
  walk(fn.body, (node) => {
    if (isFunctionNode(node)) {
      return false
    }
    if (node.type !== "VariableDeclarator" || node.init === null) {
      return true
    }
    const init = unwrapChain(node.init)
    if (
      init.type !== "CallExpression" ||
      reactMember(context, init.callee) !== "useState"
    ) {
      return true
    }
    const [value, setter] =
      node.id.type === "ArrayPattern" ? node.id.elements : []
    const state = {
      name:
        value?.type === "Identifier"
          ? value.name
          : context.sourceCode.getText(node.id),
      initial: init.arguments[0],
    }
    states.push(state)
    for (const binding of context.sourceCode.getDeclaredVariables(node)) {
      if (isReassigned(binding)) {
        continue
      }
      if (value?.type === "Identifier" && binding.name === value.name) {
        values.set(binding, state)
      }
      if (setter?.type === "Identifier" && binding.name === setter.name) {
        setters.set(binding, state)
      }
    }
    return true
  })
  const owner = { fn, name, hook: isHookName(name), states, values, setters }
  owners.set(fn, owner)
  return owner
}

const isParameter = (owner: Owner, binding: Variable): boolean =>
  binding.defs.some((def) => def.type === "Parameter" && def.node === owner.fn)

/** Follow immutable aliases, including destructured props, without crossing a shadowing declaration. */
export const resolveBinding = (
  context: Context,
  node: ESTree.Node
): ESTree.Node => {
  let value = unwrapChain(node)
  const seen = new Set<Variable>()
  while (value.type === "Identifier") {
    const binding = variableOf(context, value)
    if (binding === undefined || seen.has(binding)) {
      break
    }
    seen.add(binding)
    const init = constInitializerOf(binding)
    if (
      init === undefined ||
      isFunctionNode(init) ||
      init.type === "CallExpression"
    ) {
      break
    }
    value = unwrapChain(init)
  }
  return value
}

export const setterOf = (
  context: Context,
  owner: Owner,
  node: ESTree.Node
): State | undefined => {
  const value = resolveBinding(context, node)
  const binding =
    value.type === "Identifier" ? variableOf(context, value) : undefined
  return binding === undefined ? undefined : owner.setters.get(binding)
}

export const callsParent = (
  context: Context,
  owner: Owner,
  node: ESTree.Node
): boolean => {
  const value = resolveBinding(context, node)
  const target = value.type === "MemberExpression" ? value.object : value
  if (
    target.type !== "Identifier" ||
    (value.type === "MemberExpression" && memberName(value) === "current")
  ) {
    return false
  }
  const binding = variableOf(context, target)
  if (binding === undefined) {
    return false
  }
  if (isParameter(owner, binding)) {
    return (
      value.type !== "MemberExpression" ||
      owner.fn.params.some(
        (param) => param.type === "Identifier" && param.name === binding.name
      )
    )
  }
  const declaration = binding.defs[0]?.node
  if (
    declaration?.type !== "VariableDeclarator" ||
    declaration.id.type !== "ObjectPattern" ||
    declaration.init?.type !== "Identifier"
  ) {
    return false
  }
  const source = variableOf(context, declaration.init)
  return source !== undefined && isParameter(owner, source)
}

export interface Inputs {
  readonly props: ReadonlySet<string>
  readonly states: ReadonlySet<string>
  readonly data: ReadonlySet<string>
}

/** Trace the values read by an expression through local initializers. Ignore property names, types and ref contents. */
export const inputsOf = (
  context: Context,
  owner: Owner,
  expressions: ReadonlyArray<ESTree.Node | null>
): Inputs => {
  const props = new Set<string>()
  const states = new Set<string>()
  const data = new Set<string>()
  const visited = new Set<Variable>()
  const pending = new Set<ESTree.Node>()
  for (const expression of expressions) {
    if (expression !== null) {
      const value = unwrapChain(expression)
      if (
        value.type === "CallExpression" &&
        reactMember(context, value.callee) === undefined
      ) {
        data.add(calleeName(value) ?? "the result")
      }
      pending.add(expression)
    }
  }
  const read = (binding: Variable): void => {
    if (visited.has(binding)) {
      return
    }
    visited.add(binding)
    const state = owner.values.get(binding)
    if (state !== undefined) {
      states.add(state.name)
      return
    }
    if (isParameter(owner, binding)) {
      props.add(binding.name)
      return
    }
    const declaration = binding.defs[0]?.node
    if (
      declaration?.type !== "VariableDeclarator" ||
      declaration.init === null ||
      !contains(owner.fn, declaration) ||
      isReassigned(binding)
    ) {
      return
    }
    const init = unwrapChain(declaration.init)
    if (init.type === "CallExpression") {
      const hook = reactMember(context, init.callee)
      if (hook === "useRef" || hook === "useState") {
        return
      }
      data.add(binding.name)
    }
    pending.add(init)
  }
  for (const expression of pending) {
    walk(expression, (node) => {
      if (
        isFunctionNode(node) ||
        node.type === "TSTypeQuery" ||
        (node.type === "MemberExpression" && memberName(node) === "current")
      ) {
        return false
      }
      if (node.type === "Identifier") {
        const ref = context.sourceCode
          .getScope(node)
          .references.find((item) => item.identifier === node)
        if (ref?.resolved && ref.isRead()) {
          read(ref.resolved)
        }
      }
      return true
    })
  }
  return { props, states, data }
}
