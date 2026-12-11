import type { Context, ESTree } from "@oxlint/plugins"

import { ancestors, findInSubtree, walk } from "../../../lib/ast.ts"

type TypeDeclaration =
  | ESTree.TSTypeAliasDeclaration
  | ESTree.TSInterfaceDeclaration
  | ESTree.Class
  | ESTree.TSEnumDeclaration
  | ESTree.ImportDeclaration

/**
 * What a type name means at one use site. Only type-space declarations bind:
 * a `const Array = 2` leaves the global `Array` type in place.
 */
type TypeBinding =
  | { readonly kind: "global" }
  | {
      readonly kind: "parameter"
      /** The declaring type parameter; absent for a mapped type's key or an `infer`. */
      readonly node: ESTree.TSTypeParameter | undefined
    }
  | { readonly kind: "alias"; readonly node: ESTree.TSTypeAliasDeclaration }
  | {
      readonly kind: "interface"
      readonly nodes: ReadonlyArray<ESTree.TSInterfaceDeclaration>
    }
  | { readonly kind: "other" }

/** The type declarations of one file, indexed by the block that scopes them. */
export interface FileTypes {
  readonly declarations: ReadonlyMap<
    ESTree.Node,
    ReadonlyMap<string, ReadonlyArray<TypeDeclaration>>
  >
}

const TYPE_SCOPES: ReadonlySet<string> = new Set([
  "Program",
  "BlockStatement",
  "TSModuleBlock",
  "StaticBlock",
  "SwitchStatement",
])

const enclosingTypeScope = (node: ESTree.Node): ESTree.Node | undefined => {
  for (const ancestor of ancestors(node)) {
    if (TYPE_SCOPES.has(ancestor.type)) {
      return ancestor
    }
  }
  return undefined
}

const declaredNames = (node: ESTree.Node): ReadonlyArray<string> => {
  switch (node.type) {
    case "TSTypeAliasDeclaration":
    case "TSInterfaceDeclaration":
    case "TSEnumDeclaration":
      return [node.id.name]
    case "ClassDeclaration":
      return node.id === null ? [] : [node.id.name]
    case "ImportDeclaration":
      return node.specifiers.map((specifier) => specifier.local.name)
    default:
      return []
  }
}

const isTypeDeclaration = (node: ESTree.Node): node is TypeDeclaration =>
  node.type === "TSTypeAliasDeclaration" ||
  node.type === "TSInterfaceDeclaration" ||
  node.type === "ClassDeclaration" ||
  node.type === "TSEnumDeclaration" ||
  node.type === "ImportDeclaration"

const indexed = new WeakMap<ESTree.Program, FileTypes>()

/** Index every type-space declaration by the block that scopes it, once per file. */
export const collectFileTypes = (program: ESTree.Program): FileTypes => {
  const known = indexed.get(program)
  if (known !== undefined) {
    return known
  }
  const declarations = new Map<
    ESTree.Node,
    Map<string, Array<TypeDeclaration>>
  >()
  walk(program, (node) => {
    const scope = isTypeDeclaration(node) ? enclosingTypeScope(node) : undefined
    if (scope === undefined || !isTypeDeclaration(node)) {
      return undefined
    }
    const byName =
      declarations.get(scope) ?? new Map<string, Array<TypeDeclaration>>()
    declarations.set(scope, byName)
    for (const name of declaredNames(node)) {
      byName.set(name, [...(byName.get(name) ?? []), node])
    }
    return undefined
  })
  const types = { declarations }
  indexed.set(program, types)
  return types
}

const programOf = (node: ESTree.Node): ESTree.Program | undefined => {
  for (const ancestor of ancestors(node)) {
    if (ancestor.type === "Program") {
      return ancestor
    }
  }
  return node.type === "Program" ? node : undefined
}

const parameterNamed = (
  node: ESTree.Node,
  name: string
): ESTree.TSTypeParameter | undefined =>
  "typeParameters" in node
    ? node.typeParameters?.params.find(
        (parameter) => parameter.name.name === name
      )
    : undefined

const infersName = (
  conditional: ESTree.TSConditionalType,
  name: string
): boolean =>
  findInSubtree(
    conditional.extendsType,
    (node) =>
      node.type === "TSInferType" && node.typeParameter.name.name === name
  ) !== undefined

const bindingOf = (
  declarations: ReadonlyArray<TypeDeclaration>
): TypeBinding => {
  const [first, ...rest] = declarations
  if (first?.type === "TSTypeAliasDeclaration" && rest.length === 0) {
    return { kind: "alias", node: first }
  }
  const interfaces = declarations.flatMap((declaration) =>
    declaration.type === "TSInterfaceDeclaration" ? [declaration] : []
  )
  return interfaces.length === declarations.length
    ? { kind: "interface", nodes: interfaces }
    : { kind: "other" }
}

/** What `name` binds to in type space at `node`: the nearest type parameter or block-scoped type declaration, else the global. */
export const typeBindingAt = (
  types: FileTypes,
  node: ESTree.Node,
  name: string
): TypeBinding => {
  for (const ancestor of ancestors(node)) {
    const parameter = parameterNamed(ancestor, name)
    if (parameter !== undefined) {
      return { kind: "parameter", node: parameter }
    }
    if (
      (ancestor.type === "TSMappedType" && ancestor.key.name === name) ||
      (ancestor.type === "TSConditionalType" && infersName(ancestor, name))
    ) {
      return { kind: "parameter", node: undefined }
    }
    const declared = types.declarations.get(ancestor)?.get(name)
    if (declared !== undefined && declared.length > 0) {
      return bindingOf(declared)
    }
  }
  return { kind: "global" }
}

/** `name` at `node` is a type parameter: of an enclosing declaration, a mapped type's key, or an `infer`. */
export const isTypeParameterAt = (
  types: FileTypes,
  node: ESTree.Node,
  name: string
): boolean => typeBindingAt(types, node, name).kind === "parameter"

/** The plain name a type reference spells, when it has no qualifier. */
export const referencedName = (type: ESTree.TSType): string | undefined =>
  type.type === "TSTypeReference" && type.typeName.type === "Identifier"
    ? type.typeName.name
    : undefined

/** `Name<…>` where `Name` resolves, at this use site, to the global type. */
export const isGlobalTypeReference = (
  type: ESTree.TSType,
  name: string,
  types: FileTypes
): type is ESTree.TSTypeReference =>
  referencedName(type) === name &&
  typeBindingAt(types, type, name).kind === "global"

/** `isGlobalTypeReference` for a rule that holds only its `context`. */
export const isGlobalTypeAt = (
  context: Context,
  type: ESTree.TSType,
  name: string
): type is ESTree.TSTypeReference => {
  const program = programOf(type) ?? context.sourceCode.ast
  return isGlobalTypeReference(type, name, collectFileTypes(program))
}

const isNeverType = (type: ESTree.TSType): boolean =>
  type.type === "TSNeverKeyword" ||
  (type.type === "TSParenthesizedType" && isNeverType(type.typeAnnotation))

/** A member no value can fill: `tag?: never`. */
const isOptionalNever = (member: ESTree.TSSignature): boolean =>
  member.type === "TSPropertySignature" &&
  member.optional &&
  member.typeAnnotation !== null &&
  isNeverType(member.typeAnnotation.typeAnnotation)

/** `{}`-like members: none, or only optional `never` properties. */
export const hasOnlyEmptyMembers = (
  members: ReadonlyArray<ESTree.TSSignature>
): boolean => members.every((member) => isOptionalNever(member))

/** An interface every non-nullish value satisfies: each declaration has no `extends` and only empty members. */
export const isEmptyInterface = (
  binding: TypeBinding
): binding is Extract<TypeBinding, { readonly kind: "interface" }> =>
  binding.kind === "interface" &&
  binding.nodes.every(
    (node) => node.extends.length === 0 && hasOnlyEmptyMembers(node.body.body)
  )

/** A type parameter bound to an argument, with the context the argument came from. */
export interface Bound {
  readonly type: ESTree.TSType
  readonly substitutions: Substitutions
  readonly resolving: ReadonlySet<ESTree.TSTypeAliasDeclaration>
}

/** Type arguments by the type parameter they fill, never by name, so a caller's `T` cannot capture an alias's `T`. */
type Substitutions = ReadonlyMap<ESTree.TSTypeParameter, Bound>

const NO_SUBSTITUTIONS: Substitutions = new Map()

/**
 * The substitutions for `alias`'s body at `use`: each explicit argument bound
 * with the caller's context, each omitted one to its default, which sees the
 * parameters before it. `undefined` when a parameter has neither.
 */
const aliasSubstitution = (
  alias: ESTree.TSTypeAliasDeclaration,
  use: ESTree.TSTypeReference,
  substitutions: Substitutions,
  resolving: ReadonlySet<ESTree.TSTypeAliasDeclaration>
): Substitutions | undefined => {
  const next = new Map(substitutions)
  const given = use.typeArguments?.params ?? []
  for (const [index, parameter] of (
    alias.typeParameters?.params ?? []
  ).entries()) {
    const argument = given[index]
    if (argument !== undefined) {
      next.set(parameter, { type: argument, substitutions, resolving })
    } else if (parameter.default === null) {
      return undefined
    } else {
      next.set(parameter, {
        type: parameter.default,
        substitutions: next,
        resolving,
      })
    }
  }
  return next
}

/** The resolution context a type is read in. */
export interface Resolution {
  readonly substitutions: Substitutions
  readonly resolving: ReadonlySet<ESTree.TSTypeAliasDeclaration>
}

export const TOP_LEVEL: Resolution = {
  substitutions: NO_SUBSTITUTIONS,
  resolving: new Set(),
}

/** What a reference stands for: its bound argument, its alias's body, or itself. */
type Dereferenced =
  | {
      readonly kind: "type"
      readonly type: ESTree.TSType
      readonly at: Resolution
    }
  | { readonly kind: "opaque" }
  | { readonly kind: "self" }

/**
 * Follows one step from a type reference: a bound type parameter to its
 * argument, a local alias (generic or not) to its body. An unbound type
 * parameter is opaque; anything else, the global types among them, is itself.
 */
export const dereference = (
  types: FileTypes,
  type: ESTree.TSTypeReference,
  at: Resolution
): Dereferenced => {
  const name = referencedName(type)
  if (name === undefined) {
    return { kind: "self" }
  }
  const binding = typeBindingAt(types, type, name)
  if (binding.kind === "parameter") {
    const bound =
      binding.node === undefined
        ? undefined
        : at.substitutions.get(binding.node)
    return bound === undefined
      ? { kind: "opaque" }
      : {
          kind: "type",
          type: bound.type,
          at: {
            substitutions: bound.substitutions,
            resolving: bound.resolving,
          },
        }
  }
  if (binding.kind !== "alias" || at.resolving.has(binding.node)) {
    return { kind: "self" }
  }
  const substitutions = aliasSubstitution(
    binding.node,
    type,
    at.substitutions,
    at.resolving
  )
  return substitutions === undefined
    ? { kind: "self" }
    : {
        kind: "type",
        type: binding.node.typeAnnotation,
        at: {
          substitutions,
          resolving: new Set([...at.resolving, binding.node]),
        },
      }
}

/** Reads a child of a matched type in the same context the match was found in. */
type Descend = (child: ESTree.TSType) => boolean

/**
 * Whether `type`, through parentheses, unions, local aliases (generic ones
 * with their arguments) and bound type parameters, has a member `matches`
 * accepts. `matches` may descend into a child, such as a `Promise`'s
 * argument, in the same context, so cycles stay guarded.
 */
export const someResolved = (
  type: ESTree.TSType,
  types: FileTypes,
  matches: (type: ESTree.TSType, descend: Descend) => boolean,
  at: Resolution = TOP_LEVEL
): boolean => {
  if (type.type === "TSParenthesizedType") {
    return someResolved(type.typeAnnotation, types, matches, at)
  }
  if (type.type === "TSUnionType") {
    return type.types.some((member) => someResolved(member, types, matches, at))
  }
  if (type.type === "TSTypeReference") {
    const next = dereference(types, type, at)
    if (next.kind === "opaque") {
      return matches(type, () => false)
    }
    if (next.kind === "type") {
      return someResolved(next.type, types, matches, next.at)
    }
  }
  return matches(type, (child) => someResolved(child, types, matches, at))
}

export const isUnknownKeyword = (type: ESTree.TSType): boolean =>
  type.type === "TSUnknownKeyword"

export const isObjectKeyword = (type: ESTree.TSType): boolean =>
  type.type === "TSObjectKeyword"
