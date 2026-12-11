import type { Context, ESTree, SourceCode } from "@oxlint/plugins"

import {
  keyName,
  staticMemberName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import {
  constInitializer,
  isGlobalNamed,
  variableOf,
} from "../../../lib/scope.ts"

export type SignatureNode =
  | ESTree.ArrowFunctionExpression
  | ESTree.Function
  | ESTree.TSCallSignatureDeclaration
  | ESTree.TSConstructSignatureDeclaration
  | ESTree.TSConstructorType
  | ESTree.TSFunctionType
  | ESTree.TSMethodSignature

/** One visitor per node kind that carries parameters and a return type. */
export const signatureVisitor = (
  check: (node: SignatureNode) => void
): Readonly<Record<SignatureNode["type"], (node: SignatureNode) => void>> => ({
  ArrowFunctionExpression: check,
  FunctionDeclaration: check,
  FunctionExpression: check,
  TSCallSignatureDeclaration: check,
  TSConstructSignatureDeclaration: check,
  TSConstructorType: check,
  TSDeclareFunction: check,
  TSEmptyBodyFunctionExpression: check,
  TSFunctionType: check,
  TSMethodSignature: check,
})

/** The parameter's own annotation, through defaults, rest and parameter properties. */
export const parameterAnnotation = (
  parameter: ESTree.ParamPattern
): ESTree.TSTypeAnnotation | undefined => {
  if (parameter.type === "TSParameterProperty") {
    return parameterAnnotation(parameter.parameter)
  }
  if (parameter.type === "AssignmentPattern") {
    return parameterAnnotation(parameter.left)
  }
  return parameter.typeAnnotation ?? undefined
}

/** The single name a parameter binds, or `undefined` for a destructuring pattern. */
export const parameterIdentifier = (
  parameter: ESTree.ParamPattern
): ESTree.BindingIdentifier | undefined => {
  if (parameter.type === "TSParameterProperty") {
    return parameterIdentifier(parameter.parameter)
  }
  if (parameter.type === "AssignmentPattern") {
    return parameterIdentifier(parameter.left)
  }
  if (parameter.type === "RestElement") {
    return parameter.argument.type === "Identifier"
      ? parameter.argument
      : undefined
  }
  return parameter.type === "Identifier" ? parameter : undefined
}

/** The parameter as a reader names it in a message: `value`, or the source of its pattern. */
export const parameterLabel = (
  parameter: ESTree.ParamPattern,
  sourceCode: SourceCode
): string => {
  const identifier = parameterIdentifier(parameter)
  if (identifier !== undefined) {
    return identifier.name
  }
  const pattern =
    parameter.type === "AssignmentPattern" ? parameter.left : parameter
  const annotation = parameterAnnotation(parameter)
  const text = sourceCode.getText(pattern)
  return annotation === undefined
    ? text
    : text.slice(0, annotation.range[0] - pattern.range[0]).trimEnd()
}

/** `(value: unknown): value is T` and `asserts value is T`: the parameter a guard narrows is its input. */
export const isPredicateSubject = (
  owner: SignatureNode,
  parameter: ESTree.ParamPattern
): boolean => {
  const predicate = owner.returnType?.typeAnnotation
  const name = parameterIdentifier(parameter)?.name
  return (
    predicate?.type === "TSTypePredicate" &&
    predicate.parameterName.type === "Identifier" &&
    predicate.parameterName.name === name
  )
}

const isCallArgument = (node: ESTree.Node): boolean => {
  const { parent } = node
  return (
    (parent?.type === "CallExpression" || parent?.type === "NewExpression") &&
    parent.arguments.some((argument) => argument === node)
  )
}

/**
 * A function the caller's signature types: an argument (`p.catch((error: unknown) => …)`)
 * or a property of an object literal passed as one (`Effect.tryPromise({ catch: (error: unknown) => … })`).
 */
export const isContextuallyTyped = (owner: SignatureNode): boolean => {
  if (isCallArgument(owner)) {
    return true
  }
  const { parent } = owner
  return (
    parent.type === "Property" &&
    parent.value === owner &&
    parent.parent.type === "ObjectExpression" &&
    isCallArgument(parent.parent)
  )
}

const statementOf = (node: ESTree.Node): ESTree.Node =>
  node.parent?.type === "ExportNamedDeclaration" ||
  node.parent?.type === "ExportDefaultDeclaration"
    ? node.parent
    : node

const declaredFunctionName = (node: ESTree.Node): string | undefined => {
  const inner =
    node.type === "ExportNamedDeclaration" ||
    node.type === "ExportDefaultDeclaration"
      ? node.declaration
      : node
  return inner?.type === "TSDeclareFunction"
    ? (inner.id?.name ?? undefined)
    : undefined
}

const siblingsOf = (node: ESTree.Node): ReadonlyArray<ESTree.Node> => {
  const { parent } = node
  if (parent?.type === "Program" || parent?.type === "BlockStatement") {
    return parent.body
  }
  if (parent?.type === "TSModuleBlock" || parent?.type === "ClassBody") {
    return parent.body
  }
  return []
}

const methodKey = (node: ESTree.Node): string | undefined =>
  (node.type === "MethodDefinition" ||
    node.type === "TSAbstractMethodDefinition") &&
  node.key.type !== "PrivateIdentifier"
    ? keyName(node.key, node.computed)
    : undefined

/** The implementation behind overload signatures: callers see the overloads, never this signature. */
export const isOverloadImplementation = (owner: SignatureNode): boolean => {
  if (owner.type === "FunctionDeclaration" && owner.id !== null) {
    const { name } = owner.id
    const statement = statementOf(owner)
    return siblingsOf(statement).some(
      (sibling) =>
        sibling !== statement && declaredFunctionName(sibling) === name
    )
  }
  const method = owner.parent
  if (
    owner.type !== "FunctionExpression" ||
    method.type !== "MethodDefinition" ||
    method.value !== owner
  ) {
    return false
  }
  const name = methodKey(method)
  return (
    name !== undefined &&
    siblingsOf(method).some(
      (sibling) =>
        sibling !== method &&
        sibling.type === "MethodDefinition" &&
        sibling.value.type === "TSEmptyBodyFunctionExpression" &&
        methodKey(sibling) === name
    )
  )
}

/** A method whose signature a supertype fixes: marked `override`, or in a class that `implements` or `extends`. */
export const isInheritedMethod = (owner: SignatureNode): boolean => {
  const method = owner.parent
  if (method.type !== "MethodDefinition" || method.value !== owner) {
    return false
  }
  const owningClass = method.parent.parent
  return (
    method.override === true ||
    ((owningClass?.type === "ClassDeclaration" ||
      owningClass?.type === "ClassExpression") &&
      (owningClass.superClass !== null ||
        (owningClass.implements?.length ?? 0) > 0))
  )
}

const NARROWING_GLOBALS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["Array", new Set(["isArray"])],
  ["Number", new Set(["isFinite", "isInteger", "isNaN", "isSafeInteger"])],
  ["Object", new Set(["hasOwn"])],
])

/** A schema object's own decoders, for libraries other than Effect: `Body.parse(input)`. */
const DECODER_METHODS: ReadonlySet<string> = new Set([
  "parse",
  "safeParse",
  "parseAsync",
  "safeParseAsync",
])

/** `isRecord(x)`, `assertUser(x)`: a call named for the guard it is, wherever it was declared. */
const GUARD_NAME = /^(?:is|assert)[A-Z]/u

/** A same-file function declared with a type predicate: `(value: unknown): value is T`. */
const isTypeGuardFunction = (
  context: Context,
  callee: ESTree.IdentifierReference
): boolean => {
  const declaration = variableOf(context, callee)?.defs[0]?.node
  const fn =
    declaration?.type === "VariableDeclarator"
      ? constInitializer(context, callee)
      : declaration
  return (
    fn !== undefined &&
    (fn.type === "ArrowFunctionExpression" ||
      fn.type === "FunctionExpression" ||
      fn.type === "FunctionDeclaration") &&
    fn.returnType?.typeAnnotation.type === "TSTypePredicate"
  )
}

/** `Schema.decodeUnknownSync(S)`, `Schema.is(S)`, `Schema.asserts(S)`: a call that builds a guard or decoder of `unknown`. */
const isSchemaGuardFactory = (
  context: Context,
  node: ESTree.Node | undefined
): boolean => {
  if (node?.type !== "CallExpression") {
    return false
  }
  const ref = effectRef(context, unwrapExpression(node.callee))
  return (
    ref?.module === "Schema" &&
    (ref.member.startsWith("decodeUnknown") ||
      ref.member === "is" ||
      ref.member === "asserts")
  )
}

const isNarrowingCall = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapExpression(call.callee)
  if (callee.type === "CallExpression") {
    return isSchemaGuardFactory(context, callee)
  }
  if (callee.type === "Identifier") {
    return (
      GUARD_NAME.test(callee.name) ||
      isTypeGuardFunction(context, callee) ||
      isSchemaGuardFactory(context, constInitializer(context, callee))
    )
  }
  const ref = effectRef(context, callee)
  if (ref !== undefined) {
    return ref.module === "Predicate"
  }
  const method = staticMemberName(callee)
  if (callee.type !== "MemberExpression" || method === undefined) {
    return false
  }
  const globalMethods = [...NARROWING_GLOBALS].find(([name]) =>
    isGlobalNamed(context, callee.object, name)
  )?.[1]
  return globalMethods === undefined
    ? DECODER_METHODS.has(method)
    : globalMethods.has(method)
}

/** `typeof x`, `x instanceof C`, `"k" in x`, `Array.isArray(x)`, a Schema or Predicate guard, `S.parse(x)`. */
export const isNarrowingUse = (
  context: Context,
  reference: ESTree.Node
): boolean => {
  const { parent } = reference
  switch (parent?.type) {
    case "UnaryExpression":
      return parent.operator === "typeof"
    case "BinaryExpression":
      return (
        (parent.operator === "instanceof" && parent.left === reference) ||
        (parent.operator === "in" && parent.right === reference)
      )
    case "CallExpression":
      return (
        parent.arguments[0] === reference && isNarrowingCall(context, parent)
      )
    default:
      return false
  }
}

const isSink = (context: Context, reference: ESTree.Node): boolean => {
  const { parent } = reference
  if (parent?.type === "CallExpression") {
    return (
      parent.arguments[0] === reference &&
      (isGlobalNamed(context, parent.callee, "String") ||
        (staticMemberName(parent.callee) === "stringify" &&
          parent.callee.type === "MemberExpression" &&
          isGlobalNamed(context, parent.callee.object, "JSON")))
    )
  }
  return (
    parent?.type === "Property" &&
    parent.value === reference &&
    keyName(parent.key, parent.computed) === "cause"
  )
}

/**
 * A parameter whose body is boundary code: it narrows the value at least once,
 * or only hands it on to something that accepts anything (`String(x)`,
 * `JSON.stringify(x)`, `{ cause: x }`).
 */
export const isBoundaryParameter = (
  context: Context,
  identifier: ESTree.BindingIdentifier
): boolean => {
  const references = (variableOf(context, identifier)?.references ?? []).map(
    (reference) => reference.identifier
  )
  return (
    references.length > 0 &&
    (references.some((reference) => isNarrowingUse(context, reference)) ||
      references.every((reference) => isSink(context, reference)))
  )
}

export interface ParameterCandidate {
  readonly owner: SignatureNode
  readonly parameter: ESTree.ParamPattern
  readonly annotation: ESTree.TSType
}

/** Every parameter of `owner` that carries a type annotation. */
export const annotatedParameters = (
  owner: SignatureNode
): ReadonlyArray<ParameterCandidate> =>
  owner.params.flatMap((parameter) => {
    const annotation = parameterAnnotation(parameter)
    return annotation === undefined
      ? []
      : [{ owner, parameter, annotation: annotation.typeAnnotation }]
  })

/**
 * A parameter whose type the author does not choose, or that guards the
 * boundary itself: a type guard's subject, a callback a caller types, an
 * overload implementation, a method a supertype fixes, or a body that narrows
 * the value or only hands it on.
 */
export const isBoundarySignatureParameter = (
  context: Context,
  { owner, parameter }: ParameterCandidate
): boolean => {
  if (
    isPredicateSubject(owner, parameter) ||
    isContextuallyTyped(owner) ||
    isOverloadImplementation(owner) ||
    isInheritedMethod(owner)
  ) {
    return true
  }
  const identifier = parameterIdentifier(parameter)
  return identifier !== undefined && isBoundaryParameter(context, identifier)
}

/** Whether a type annotation belongs to a parameter: the type a caller supplies, not one the function hands out. */
export const isParameterAnnotation = (annotation: ESTree.Node): boolean => {
  let binding = annotation.parent
  while (
    binding?.parent?.type === "AssignmentPattern" ||
    binding?.parent?.type === "TSParameterProperty"
  ) {
    binding = binding.parent
  }
  const signature = binding?.parent
  return (
    binding !== null &&
    signature !== null &&
    signature !== undefined &&
    "params" in signature &&
    signature.params.some((parameter: ESTree.Node) => parameter === binding)
  )
}
