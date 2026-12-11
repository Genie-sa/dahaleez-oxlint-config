import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import { isReassigned } from "../../../lib/scope.ts"
import {
  broadKindOf,
  isDefinitelyObject,
  isNarrowerRecord,
  unwrapType,
} from "../internal/broad-types.ts"
import type { BroadKind } from "../internal/broad-types.ts"

type Assertion = ESTree.TSAsExpression | ESTree.TSTypeAssertion

interface Evidence {
  /** The precise type the value carried, when it was written down; `undefined` for a literal or constructed value. */
  readonly type: ESTree.TSType | undefined
}

interface WidenedBinding {
  readonly boundary: ESTree.Node | undefined
  readonly broadKind: BroadKind
  readonly declaredAt: number
  readonly evidence: Evidence
}

/** How the rule reads the file: the scope manager's resolution of values, and the rule context, which resolves type names at their use site. */
interface Lookup {
  readonly resolve: (identifier: ESTree.Node) => Variable | undefined
  readonly context: Context
}

interface ConstBinding {
  readonly declarator: ESTree.VariableDeclarator
  readonly annotation: ESTree.TSType | undefined
  readonly init: ESTree.Expression
}

const FUNCTION_BOUNDARIES: ReadonlySet<string> = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
  "TSDeclareFunction",
  "TSEmptyBodyFunctionExpression",
])

const CONSTRUCTED_VALUES: ReadonlySet<string> = new Set([
  "ArrayExpression",
  "ArrowFunctionExpression",
  "ClassExpression",
  "FunctionExpression",
  "Literal",
  "NewExpression",
  "ObjectExpression",
  "TemplateLiteral",
])

const isAssertion = (node: ESTree.Node): node is Assertion =>
  node.type === "TSAsExpression" || node.type === "TSTypeAssertion"

const typeText = (context: Context, type: ESTree.TSType): string =>
  context.sourceCode.getText(unwrapType(type)).replaceAll(/\s+/gu, "")

const functionBoundary = (node: ESTree.Node): ESTree.Node | undefined => {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (current.type === "Program") {
      return undefined
    }
    if (FUNCTION_BOUNDARIES.has(current.type)) {
      return current
    }
  }
  return undefined
}

/** The `const name = …` declaring `variable`, when it is one and is never reassigned. */
const constBinding = (variable: Variable): ConstBinding | undefined => {
  if (isReassigned(variable)) {
    return undefined
  }
  for (const definition of variable.defs) {
    const declarator = definition.node
    if (
      definition.type === "Variable" &&
      declarator.type === "VariableDeclarator" &&
      declarator.parent.type === "VariableDeclaration" &&
      declarator.parent.kind === "const" &&
      declarator.id.type === "Identifier" &&
      declarator.init !== null
    ) {
      return {
        declarator,
        annotation: declarator.id.typeAnnotation?.typeAnnotation,
        init: declarator.init,
      }
    }
  }
  return undefined
}

interface Annotated {
  readonly identifier: ESTree.Node
  readonly annotation: ESTree.TSType
}

const annotatedIdentifier = (variable: Variable): Annotated | undefined => {
  for (const identifier of variable.identifiers) {
    const annotation = identifier.typeAnnotation?.typeAnnotation
    if (annotation !== undefined) {
      return { identifier, annotation }
    }
  }
  return undefined
}

/** What the value had going for it before the widening, when that is known within `boundary`. */
const evidenceOf = (
  expression: ESTree.Node,
  lookup: Lookup,
  boundary: ESTree.Node | undefined,
  seen: ReadonlySet<Variable>
): Evidence | undefined => {
  if (isAssertion(expression)) {
    return broadKindOf(expression.typeAnnotation, lookup.context) === undefined
      ? { type: expression.typeAnnotation }
      : undefined
  }
  if (CONSTRUCTED_VALUES.has(expression.type)) {
    return { type: undefined }
  }
  const variable =
    expression.type === "Identifier" ? lookup.resolve(expression) : undefined
  if (variable === undefined || seen.has(variable)) {
    return undefined
  }
  const annotated = annotatedIdentifier(variable)
  if (annotated !== undefined) {
    return functionBoundary(annotated.identifier) === boundary &&
      broadKindOf(annotated.annotation, lookup.context) === undefined
      ? { type: annotated.annotation }
      : undefined
  }
  const binding = constBinding(variable)
  return binding === undefined ||
    functionBoundary(binding.declarator) !== boundary
    ? undefined
    : evidenceOf(binding.init, lookup, boundary, new Set([...seen, variable]))
}

/** `variable` is a `const` that erased a known value's type: by annotation, or by asserting its initializer. */
const widenedBinding = (
  variable: Variable,
  lookup: Lookup
): WidenedBinding | undefined => {
  const binding = constBinding(variable)
  if (binding === undefined) {
    return undefined
  }
  const { annotation, declarator, init } = binding
  const assertedKind = isAssertion(init)
    ? broadKindOf(init.typeAnnotation, lookup.context)
    : undefined
  const broadKind =
    (annotation === undefined
      ? undefined
      : broadKindOf(annotation, lookup.context)) ?? assertedKind
  if (broadKind === undefined) {
    return undefined
  }
  const boundary = functionBoundary(declarator)
  const original =
    isAssertion(init) && assertedKind !== undefined ? init.expression : init
  const evidence = evidenceOf(original, lookup, boundary, new Set([variable]))
  return evidence === undefined
    ? undefined
    : { boundary, broadKind, declaredAt: declarator.range[1], evidence }
}

const isNarrowerThanWidening = (
  context: Context,
  widened: WidenedBinding,
  asserted: ESTree.TSType
): boolean => {
  if (broadKindOf(asserted, context) !== undefined) {
    return false
  }
  if (widened.broadKind === "top") {
    return true
  }
  const { type } = widened.evidence
  if (
    type !== undefined &&
    typeText(context, type) === typeText(context, asserted)
  ) {
    return true
  }
  return widened.broadKind === "object"
    ? isDefinitelyObject(asserted)
    : isNarrowerRecord(asserted, context)
}

export const noWidenThenAssert: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow widening a known value to `unknown`, `object` or an open record in a `const`, then asserting that binding back to a narrower type.",
    },
    schema: [],
    messages: {
      widenThenAssert:
        "`{{name}}` throws away the type it was built with, then an assertion invents it again. Keep the precise type on the binding from its initializer on; parse untrusted input once, at the boundary.",
    },
  },
  createOnce(context) {
    let candidates: Array<Assertion> = []
    let broadNames = new Set<string>()
    let resolved: Map<ESTree.Node, Variable | null> | undefined

    /** The scope manager's own resolution: a same-named binding in a parameter default resolves to the right variable. */
    const resolve: Lookup["resolve"] = (identifier) => {
      if (resolved === undefined) {
        const map = new Map<ESTree.Node, Variable | null>()
        for (const scope of context.sourceCode.scopeManager.scopes) {
          for (const reference of scope.references) {
            map.set(reference.identifier, reference.resolved)
          }
        }
        resolved = map
      }
      return resolved.get(identifier) ?? undefined
    }

    const collect = (node: Assertion): void => {
      if (node.expression.type === "Identifier") {
        candidates.push(node)
      }
    }

    return {
      before() {
        candidates = []
        broadNames = new Set()
        resolved = undefined
        return /\bas\b|</u.test(context.sourceCode.text)
      },
      TSAsExpression: collect,
      TSTypeAssertion: collect,
      VariableDeclarator(node) {
        if (
          node.id.type !== "Identifier" ||
          node.init === null ||
          node.parent.type !== "VariableDeclaration" ||
          node.parent.kind !== "const"
        ) {
          return
        }
        const annotated = node.id.typeAnnotation?.typeAnnotation
        const asserted = isAssertion(node.init)
          ? node.init.typeAnnotation
          : undefined
        if (
          (annotated !== undefined &&
            broadKindOf(annotated, context) !== undefined) ||
          (asserted !== undefined &&
            broadKindOf(asserted, context) !== undefined)
        ) {
          broadNames.add(node.id.name)
        }
      },
      "Program:exit"() {
        for (const node of candidates) {
          const { expression } = node
          if (
            expression.type !== "Identifier" ||
            !broadNames.has(expression.name)
          ) {
            continue
          }
          const variable = resolve(expression)
          const widened =
            variable === undefined
              ? undefined
              : widenedBinding(variable, { resolve, context })
          if (
            widened !== undefined &&
            node.range[0] > widened.declaredAt &&
            functionBoundary(node) === widened.boundary &&
            isNarrowerThanWidening(context, widened, node.typeAnnotation)
          ) {
            context.report({
              node,
              messageId: "widenThenAssert",
              data: { name: expression.name },
            })
          }
        }
      },
    }
  },
})
