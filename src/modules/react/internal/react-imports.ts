import type { Context, ESTree, Reference } from "@oxlint/plugins"

import { isFunctionNode, memberName } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { importedMember, importedName } from "../../../lib/imports.ts"

export const REACT_SOURCES: ReadonlySet<string> = new Set(["react"])

export const EFFECT_HOOKS: ReadonlySet<string> = new Set([
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
])

/** The `react` export `node` names: `useEffect`, `effect` (`{ useEffect as effect }`), `React.useEffect`. */
export const reactMember = (
  context: Context,
  node: ESTree.Node
): string | undefined => importedMember(context, node, REACT_SOURCES)

/** The hook `call` runs, when its callee is one of `hooks` imported from react. */
export const calledHook = (
  context: Context,
  call: ESTree.CallExpression,
  hooks: ReadonlySet<string>
): string | undefined => {
  const member = reactMember(context, call.callee)
  return member !== undefined && hooks.has(member) ? member : undefined
}

export interface EffectCall {
  readonly hook: string
  readonly call: ESTree.CallExpression
  readonly callback: FunctionNode
}

/** `call` as an effect-hook call whose first argument is an inline function. */
export const effectCall = (
  context: Context,
  call: ESTree.CallExpression,
  hooks: ReadonlySet<string> = EFFECT_HOOKS
): EffectCall | undefined => {
  const hook = calledHook(context, call, hooks)
  const [callback] = call.arguments
  return hook !== undefined && isFunctionNode(callback)
    ? { hook, call, callback }
    : undefined
}

/** The effect whose callback holds `node`, however deep in nested functions. */
export const enclosingEffect = (
  context: Context,
  node: ESTree.Node,
  hooks: ReadonlySet<string> = EFFECT_HOOKS
): EffectCall | undefined => {
  for (let current = node.parent; current !== null; current = current.parent) {
    const { parent } = current
    if (
      isFunctionNode(current) &&
      parent?.type === "CallExpression" &&
      parent.arguments[0] === current
    ) {
      const effect = effectCall(context, parent, hooks)
      if (effect !== undefined) {
        return effect
      }
    }
  }
  return undefined
}

export interface ImportUse {
  /** The export the use reads. */
  readonly name: string
  /** The identifier of a named import, or `React.name` for a namespace or default import. */
  readonly node: ESTree.Node
}

const namespaceMember = (identifier: ESTree.Node): ESTree.Node | undefined => {
  const { parent } = identifier
  if (parent?.type === "MemberExpression" && parent.object === identifier) {
    return parent
  }
  return parent?.type === "JSXMemberExpression" && parent.object === identifier
    ? parent
    : undefined
}

const memberUseName = (member: ESTree.Node): string | undefined => {
  if (member.type === "JSXMemberExpression") {
    return member.property.name
  }
  return member.type === "MemberExpression" ? memberName(member) : undefined
}

const inClosingTag = (identifier: ESTree.Node): boolean => {
  let current = identifier.parent
  while (current?.type === "JSXMemberExpression") {
    current = current.parent
  }
  return current?.type === "JSXClosingElement"
}

/** Each value reference of the binding, with `</Tag>` left out: its opening tag already counts. */
const referencesOf = (
  context: Context,
  specifier: ESTree.ImportDeclarationSpecifier
): ReadonlyArray<Reference> =>
  context.sourceCode
    .getDeclaredVariables(specifier)
    .flatMap((variable) => variable.references)
    .filter((reference) => !inClosingTag(reference.identifier))

const namedUses = (
  context: Context,
  specifier: ESTree.ImportSpecifier,
  names: ReadonlySet<string>
): ReadonlyArray<ImportUse> => {
  const name = importedName(specifier.imported)
  if (specifier.importKind === "type" || !names.has(name)) {
    return []
  }
  const references = referencesOf(context, specifier)
  return references.length === 0
    ? [{ name, node: specifier }]
    : references.map((reference) => ({ name, node: reference.identifier }))
}

const memberUses = (
  context: Context,
  specifier: ESTree.ImportDefaultSpecifier | ESTree.ImportNamespaceSpecifier,
  names: ReadonlySet<string>
): ReadonlyArray<ImportUse> =>
  referencesOf(context, specifier).flatMap((reference) => {
    const member = namespaceMember(reference.identifier)
    const name = member === undefined ? undefined : memberUseName(member)
    return member !== undefined && name !== undefined && names.has(name)
      ? [{ name, node: member }]
      : []
  })

/**
 * Every value use of `names` that `declaration` imports: each reference of a
 * named or aliased import, and each `Ns.name` / `<Ns.name>` through a
 * namespace or default import. A named import with no reference reports its
 * specifier, so an unused import of a banned name still surfaces.
 */
export const importUses = (
  context: Context,
  declaration: ESTree.ImportDeclaration,
  names: ReadonlySet<string>
): ReadonlyArray<ImportUse> =>
  declaration.importKind === "type"
    ? []
    : declaration.specifiers.flatMap((specifier) =>
        specifier.type === "ImportSpecifier"
          ? namedUses(context, specifier, names)
          : memberUses(context, specifier, names)
      )
