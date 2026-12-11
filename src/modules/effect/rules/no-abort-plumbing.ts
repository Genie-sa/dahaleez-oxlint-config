import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  ancestors,
  findInSubtree,
  keyName,
  memberName,
  staticMemberName,
  staticString,
  unwrapChain,
} from "../../../lib/ast.ts"
import { isEffectMember, isEffectSource } from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"
import {
  constInitializer,
  isUnshadowedGlobal,
  variableOf,
} from "../../../lib/scope.ts"

const ABORT_TYPES: ReadonlySet<string> = new Set([
  "AbortController",
  "AbortSignal",
])
const SIGNAL_FACTORIES: ReadonlySet<string> = new Set([
  "abort",
  "any",
  "timeout",
])
const SIGNAL_CHECKS: ReadonlySet<string> = new Set([
  "aborted",
  "throwIfAborted",
])
const SIGNAL_OWNERS: ReadonlySet<string> = new Set([
  "callback",
  "promise",
  "tryPromise",
])
const SIGNAL_NAME = /signal$/iu
const NOT_A_READ: ReadonlySet<string> = new Set([
  "ExportSpecifier",
  "ImportSpecifier",
  "TSClassImplements",
  "TSInterfaceHeritage",
  "TSMethodSignature",
  "TSPropertySignature",
  "TSQualifiedName",
  "TSTypeQuery",
  "TSTypeReference",
])
const KEYED_MEMBERS: ReadonlySet<string> = new Set([
  "AccessorProperty",
  "MethodDefinition",
  "Property",
  "PropertyDefinition",
  "TSAbstractAccessorProperty",
  "TSAbstractMethodDefinition",
  "TSAbstractPropertyDefinition",
])

/** Nodes between an `AbortSignal` type reference and the parameter, property, return type or alias it types. */
const ANNOTATION_PATH: ReadonlySet<string> = new Set([
  "ArrayPattern",
  "AssignmentPattern",
  "Identifier",
  "RestElement",
  "TSArrayType",
  "TSIntersectionType",
  "TSOptionalType",
  "TSParameterProperty",
  "TSTupleType",
  "TSTypeAnnotation",
  "TSTypeOperator",
  "TSTypeParameterInstantiation",
  "TSTypeReference",
  "TSUnionType",
])

type SignatureNode =
  | ESTree.Function
  | ESTree.ArrowFunctionExpression
  | ESTree.TSFunctionType
  | ESTree.TSMethodSignature

const isSignature = (node: ESTree.Node): node is SignatureNode =>
  node.type === "FunctionDeclaration" ||
  node.type === "FunctionExpression" ||
  node.type === "ArrowFunctionExpression" ||
  node.type === "TSFunctionType" ||
  node.type === "TSMethodSignature"

/** The function Effect hands its own `AbortSignal`: the thunk of `Effect.promise`/`Effect.tryPromise` (or its `try`), the register of `Effect.callback`. */
const receivesEffectSignal = (context: Context, fn: ESTree.Node): boolean => {
  const { parent } = fn
  if (parent?.type === "CallExpression") {
    return (
      parent.arguments[0] === fn &&
      isEffectMember(context, parent.callee, "Effect", SIGNAL_OWNERS)
    )
  }
  if (
    parent?.type !== "Property" ||
    parent.value !== fn ||
    keyName(parent.key, parent.computed) !== "try"
  ) {
    return false
  }
  const options = parent.parent
  const call = options.parent
  return (
    call?.type === "CallExpression" &&
    call.arguments[0] === options &&
    isEffectMember(context, call.callee, "Effect", SIGNAL_OWNERS)
  )
}

const insideEffectSignalCallback = (
  context: Context,
  node: ESTree.Node
): boolean =>
  [...ancestors(node)].some(
    (ancestor) =>
      isSignature(ancestor) && receivesEffectSignal(context, ancestor)
  )

const insideAmbientDeclaration = (node: ESTree.Node): boolean =>
  [...ancestors(node)].some(
    (ancestor) => ancestor.type === "TSModuleDeclaration" && ancestor.declare
  )

/** The reference types a parameter, a property, a return type or a type alias, climbing from it through its annotation. */
const threadsSignal = (
  context: Context,
  reference: ESTree.TSTypeReference
): boolean => {
  let child: ESTree.Node = reference
  for (const parent of ancestors(reference)) {
    if (
      parent.type === "TSPropertySignature" ||
      parent.type === "PropertyDefinition" ||
      parent.type === "TSTypeAliasDeclaration"
    ) {
      return true
    }
    if (isSignature(parent)) {
      const typesParameter = parent.params.some((param) => param === child)
      return (
        (typesParameter || parent.returnType === child) &&
        !receivesEffectSignal(context, parent)
      )
    }
    if (!ANNOTATION_PATH.has(parent.type)) {
      return false
    }
    child = parent
  }
  return false
}

/** The global a node reads, directly (`AbortSignal`) or through `globalThis`, unless a local shadows it. */
const globalName = (
  context: Context,
  node: ESTree.Node
): string | undefined => {
  if (node.type === "Identifier") {
    return isUnshadowedGlobal(context, node) ? node.name : undefined
  }
  return node.type === "MemberExpression" &&
    node.object.type === "Identifier" &&
    node.object.name === "globalThis" &&
    isUnshadowedGlobal(context, node.object)
    ? memberName(node)
    : undefined
}

const readsValue = (identifier: ESTree.Node): boolean => {
  const { parent } = identifier
  if (parent === null || NOT_A_READ.has(parent.type)) {
    return false
  }
  if (parent.type === "MemberExpression") {
    return parent.object === identifier || parent.computed
  }
  if (
    KEYED_MEMBERS.has(parent.type) &&
    "key" in parent &&
    "computed" in parent
  ) {
    return parent.key !== identifier || parent.computed
  }
  return true
}

/** The global type a type name spells: `AbortSignal` or `globalThis.AbortSignal`. */
const abortTypeName = (name: ESTree.TSTypeName): string | undefined => {
  if (name.type === "Identifier") {
    return ABORT_TYPES.has(name.name) ? name.name : undefined
  }
  return name.type === "TSQualifiedName" &&
    name.left.type === "Identifier" &&
    name.left.name === "globalThis" &&
    ABORT_TYPES.has(name.right.name)
    ? name.right.name
    : undefined
}

const DECLARATIONS: ReadonlySet<string> = new Set([
  "ClassDeclaration",
  "TSEnumDeclaration",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
])

/** Names the file declares or imports at module scope, any of which shadows the global type of the same name. */
const moduleTypeNames = (program: ESTree.Program): ReadonlySet<string> => {
  const names = new Set<string>()
  for (const statement of program.body) {
    const declaration =
      statement.type === "ExportNamedDeclaration"
        ? statement.declaration
        : statement
    if (declaration?.type === "ImportDeclaration") {
      for (const specifier of declaration.specifiers) {
        names.add(specifier.local.name)
      }
    } else if (
      declaration !== null &&
      DECLARATIONS.has(declaration.type) &&
      "id" in declaration &&
      declaration.id?.type === "Identifier"
    ) {
      names.add(declaration.id.name)
    }
  }
  return names
}

const isAbortSignalAnnotation = (node: ESTree.Node): boolean =>
  node.type === "TSTypeReference" &&
  abortTypeName(node.typeName) === "AbortSignal"

/**
 * Whether a receiver holds an `AbortSignal`, without types: it is named
 * `signal` (`signal`, `opts.signal`, `abortSignal`), annotated `AbortSignal`,
 * or a `const` bound to one of those. A domain field such as `run.aborted`
 * does not match.
 */
const looksLikeSignal = (
  context: Context,
  input: ESTree.Node,
  depth = 0
): boolean => {
  const node = unwrapChain(input)
  if (node.type === "MemberExpression") {
    return SIGNAL_NAME.test(memberName(node) ?? "")
  }
  if (node.type !== "Identifier") {
    return false
  }
  if (SIGNAL_NAME.test(node.name)) {
    return true
  }
  const annotated = variableOf(context, node)?.defs.some(
    ({ name }) =>
      "typeAnnotation" in name &&
      name.typeAnnotation !== null &&
      findInSubtree(name.typeAnnotation, isAbortSignalAnnotation) !== undefined
  )
  if (annotated === true) {
    return true
  }
  const init = depth < 3 ? constInitializer(context, node) : undefined
  return init !== undefined && looksLikeSignal(context, init, depth + 1)
}

export const noAbortPlumbing: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow creating, threading and polling `AbortController`/`AbortSignal` in Effect code, where fiber interruption cancels work.",
    },
    schema: [],
    messages: {
      abortSource:
        "Effect interruption replaces `AbortController`/`AbortSignal`; bound the work with `Effect.timeout` or `Effect.race`, or interrupt its fiber.",
      signalParam:
        "Do not thread `AbortSignal` or `AbortController` through APIs; interruption propagates through the fiber. Take the signal only in the callback `Effect.tryPromise`, `Effect.promise` or `Effect.callback` passes it to.",
      signalCheck:
        "Drop the `signal.aborted` check or abort listener; interruption stops the fiber at its next yield. Inside `Effect.tryPromise`/`Effect.callback`, use the signal Effect passes in.",
    },
  },
  createOnce(context) {
    let localTypes: ReadonlySet<string> | undefined
    const isGlobalType = (name: string): boolean => {
      localTypes ??= moduleTypeNames(context.sourceCode.ast)
      return !localTypes.has(name)
    }
    return {
      before: () => {
        localTypes = undefined
        return (
          !context.filename.endsWith(".d.ts") &&
          importsFrom(context.sourceCode.ast, isEffectSource)
        )
      },
      Identifier(node) {
        if (
          node.name === "AbortController" &&
          readsValue(node) &&
          isUnshadowedGlobal(context, node)
        ) {
          context.report({ node, messageId: "abortSource" })
        }
      },
      MemberExpression(node) {
        if (globalName(context, node) === "AbortController") {
          context.report({ node, messageId: "abortSource" })
          return
        }
        const name = memberName(node)
        if (name === undefined) {
          return
        }
        if (
          SIGNAL_FACTORIES.has(name) &&
          globalName(context, node.object) === "AbortSignal"
        ) {
          context.report({ node, messageId: "abortSource" })
          return
        }
        if (
          SIGNAL_CHECKS.has(name) &&
          looksLikeSignal(context, node.object) &&
          !insideEffectSignalCallback(context, node)
        ) {
          context.report({ node, messageId: "signalCheck" })
        }
      },
      CallExpression(node) {
        const [event] = node.arguments
        const { callee } = node
        if (
          callee.type === "MemberExpression" &&
          staticMemberName(callee) === "addEventListener" &&
          event !== undefined &&
          staticString(event) === "abort" &&
          looksLikeSignal(context, callee.object) &&
          !insideEffectSignalCallback(context, node)
        ) {
          context.report({ node, messageId: "signalCheck" })
        }
      },
      AssignmentExpression(node) {
        const { left } = node
        if (
          left.type === "MemberExpression" &&
          staticMemberName(left) === "onabort" &&
          looksLikeSignal(context, left.object) &&
          !insideEffectSignalCallback(context, node)
        ) {
          context.report({ node, messageId: "signalCheck" })
        }
      },
      TSTypeReference(node) {
        const name = abortTypeName(node.typeName)
        if (
          name !== undefined &&
          (node.typeName.type === "TSQualifiedName" || isGlobalType(name)) &&
          !insideAmbientDeclaration(node) &&
          threadsSignal(context, node)
        ) {
          context.report({ node, messageId: "signalParam" })
        }
      },
    }
  },
})
