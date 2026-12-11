import { defineRule } from "@oxlint/plugins"
import type {
  Context,
  Definition,
  ESTree,
  Rule,
  Variable,
} from "@oxlint/plugins"

import {
  staticMemberName,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import {
  constInitializerOf,
  isReassigned,
  variableOf,
} from "../../../lib/scope.ts"
import { isPipeFunction } from "../internal/layers-pipe.ts"

const COMPOSITIONS: ReadonlySet<string> = new Set([
  "merge",
  "mergeAll",
  "provide",
  "provideMerge",
])
const FRESH: ReadonlySet<string> = new Set(["fresh"])

interface FirstInstance {
  /** The call, or the `const` holding its result: the same key twice is one shared instance. */
  readonly key: ESTree.Node | Variable
  /** The reference to a followed `const` sub-graph the instance was found through. */
  readonly via: ESTree.Node | undefined
}

interface FactoryInstance extends FirstInstance {
  readonly factory: Variable
  /** Where the instance appears; the report lands here unless it was found through `via`. */
  readonly node: ESTree.Node
}

interface GraphScan {
  readonly context: Context
  readonly claimedComposers: WeakSet<ESTree.Node>
  readonly reportedNodes: WeakSet<ESTree.Node>
  readonly followed: Set<Variable>
  readonly firstInstances: Map<Variable, FirstInstance>
  readonly reportedFactories: Set<Variable>
}

const expressionArguments = (
  node: ESTree.CallExpression
): ReadonlyArray<ESTree.Expression> =>
  node.arguments.filter(
    (argument): argument is ESTree.Expression =>
      argument.type !== "SpreadElement"
  )

const isComposition = (
  context: Context,
  node: ESTree.CallExpression
): boolean => isEffectMember(context, node.callee, "Layer", COMPOSITIONS)

/** `Layer.provide(dependency)(layer)`: the data-last form applied to its layer. */
const curriedComposition = (
  context: Context,
  node: ESTree.CallExpression
): ESTree.CallExpression | undefined => {
  const callee = unwrapChain(node.callee)
  return callee.type === "CallExpression" && isComposition(context, callee)
    ? callee
    : undefined
}

interface PipeParts {
  readonly source: ESTree.Expression | ESTree.Super
  readonly candidates: ReadonlyArray<ESTree.Expression>
}

/** The receiver and stages of `layer.pipe(…)` or `pipe(layer, …)`. */
const pipeParts = (
  context: Context,
  node: ESTree.CallExpression
): PipeParts | undefined => {
  const callee = unwrapChain(node.callee)
  const args = expressionArguments(node)
  if (
    callee.type === "MemberExpression" &&
    staticMemberName(callee) === "pipe"
  ) {
    return { source: callee.object, candidates: args }
  }
  const [first, ...rest] = args
  return first !== undefined && isPipeFunction(context, callee)
    ? { source: first, candidates: rest }
    : undefined
}

/** The receiver and composition steps of `layer.pipe(Layer.provide(a), …)` or `pipe(layer, Layer.provide(a), …)`. */
const pipedGraph = (
  context: Context,
  node: ESTree.CallExpression
):
  | {
      readonly source: ESTree.Expression
      readonly steps: ReadonlyArray<ESTree.CallExpression>
    }
  | undefined => {
  const parts = pipeParts(context, node)
  if (parts === undefined || parts.source.type === "Super") {
    return undefined
  }
  const steps = parts.candidates.flatMap((argument) => {
    const call = unwrapChain(argument)
    return call.type === "CallExpression" && isComposition(context, call)
      ? [call]
      : []
  })
  return steps.length === 0 ? undefined : { source: parts.source, steps }
}

const isGraphRoot = (context: Context, node: ESTree.CallExpression): boolean =>
  isComposition(context, node) ||
  curriedComposition(context, node) !== undefined ||
  pipedGraph(context, node) !== undefined

/** A binding that always names the same function: an import, a function declaration, or a never-reassigned `const`. */
const isStableDefinition = (definition: Definition): boolean => {
  if (
    definition.type === "ImportBinding" ||
    definition.type === "FunctionName"
  ) {
    return true
  }
  return (
    definition.type === "Variable" &&
    definition.node.type === "VariableDeclarator" &&
    definition.node.id.type === "Identifier" &&
    definition.parent?.type === "VariableDeclaration" &&
    definition.parent.kind === "const"
  )
}

const factoryVariable = (
  context: Context,
  node: ESTree.CallExpression
): Variable | undefined => {
  const callee = unwrapExpression(node.callee)
  if (node.arguments.length !== 0 || callee.type !== "Identifier") {
    return undefined
  }
  const variable = variableOf(context, callee)
  if (variable?.defs.length !== 1 || isReassigned(variable)) {
    return undefined
  }
  const [definition] = variable.defs
  return definition !== undefined && isStableDefinition(definition)
    ? variable
    : undefined
}

const recordInstance = (
  scan: GraphScan,
  { factory, key, node, via }: FactoryInstance
): void => {
  const first = scan.firstInstances.get(factory)
  if (first === undefined) {
    scan.firstInstances.set(factory, { key, via })
    return
  }
  // why: two instances inside one followed `const` are that sub-graph's own finding, reported where it is a root.
  const sameSubGraph = via !== undefined && first.via === via
  const reportAt = via ?? node
  if (
    first.key === key ||
    sameSubGraph ||
    scan.reportedFactories.has(factory) ||
    scan.reportedNodes.has(reportAt)
  ) {
    return
  }
  scan.reportedFactories.add(factory)
  scan.reportedNodes.add(reportAt)
  scan.context.report({ node: reportAt, messageId: "duplicateFactoryCall" })
}

const scanArguments = (
  scan: GraphScan,
  node: ESTree.CallExpression,
  via: ESTree.Node | undefined
): void => {
  for (const argument of expressionArguments(node)) {
    scanGraph(scan, argument, via)
  }
}

const scanCall = (
  scan: GraphScan,
  node: ESTree.CallExpression,
  via: ESTree.Node | undefined
): void => {
  const { context } = scan
  // why: a followed `const` sub-graph stays unclaimed, so its own root still reports what lies inside it.
  const claim = (composer: ESTree.Node): void => {
    if (via === undefined) {
      scan.claimedComposers.add(composer)
    }
  }
  const piped = pipedGraph(context, node)
  if (piped !== undefined) {
    claim(node)
    scanGraph(scan, piped.source, via)
    for (const step of piped.steps) {
      scanGraph(scan, step, via)
    }
    return
  }
  const curried = curriedComposition(context, node)
  if (curried !== undefined) {
    claim(node)
    claim(curried)
    scanArguments(scan, curried, via)
    scanArguments(scan, node, via)
    return
  }
  if (isComposition(context, node)) {
    claim(node)
    scanArguments(scan, node, via)
    return
  }
  if (isEffectMember(context, node.callee, "Layer", FRESH)) {
    const [layer, ...rest] = expressionArguments(node)
    const instance =
      layer === undefined || rest.length > 0 ? undefined : unwrapChain(layer)
    // why: a factory call under `Layer.fresh` is a deliberate separate instance, so it never counts as a repeat.
    if (
      instance !== undefined &&
      (instance.type !== "CallExpression" ||
        factoryVariable(context, instance) === undefined)
    ) {
      scanGraph(scan, instance, via)
    }
    return
  }
  const factory = factoryVariable(context, node)
  if (factory !== undefined) {
    recordInstance(scan, { factory, key: node, node, via })
  }
}

/** A `const` holding a factory call is one instance; a `const` holding a sub-graph is scanned as part of this graph. */
const scanIdentifier = (
  scan: GraphScan,
  node: ESTree.IdentifierReference,
  via: ESTree.Node | undefined
): void => {
  const variable = variableOf(scan.context, node)
  const init = variable === undefined ? undefined : constInitializerOf(variable)
  const value = init === undefined ? undefined : unwrapChain(init)
  if (variable === undefined || value?.type !== "CallExpression") {
    return
  }
  const factory = factoryVariable(scan.context, value)
  if (factory !== undefined) {
    recordInstance(scan, { factory, key: variable, node, via })
    return
  }
  if (!scan.followed.has(variable) && isGraphRoot(scan.context, value)) {
    scan.followed.add(variable)
    scanGraph(scan, value, via ?? node)
  }
}

const scanGraph = (
  scan: GraphScan,
  expression: ESTree.Expression,
  via: ESTree.Node | undefined
): void => {
  const node = unwrapExpression(expression)
  if (node.type === "ChainExpression") {
    scanGraph(scan, node.expression, via)
  } else if (node.type === "ArrayExpression") {
    for (const element of node.elements) {
      if (element !== null && element.type !== "SpreadElement") {
        scanGraph(scan, element, via)
      }
    }
  } else if (node.type === "CallExpression") {
    scanCall(scan, node, via)
  } else if (node.type === "Identifier") {
    scanIdentifier(scan, node, via)
  }
}

export const noDuplicateLayerFactoryCall: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow calling the same layer factory twice in one layer graph, which builds two instances instead of one memoized layer.",
    },
    schema: [],
    messages: {
      duplicateFactoryCall:
        "Call the layer factory once per graph and reuse the value, so the graph memoizes one instance. Wrap a deliberate second instance in `Layer.fresh`.",
    },
  },
  createOnce(context) {
    let claimedComposers = new WeakSet<ESTree.Node>()
    let reportedNodes = new WeakSet<ESTree.Node>()
    return {
      before() {
        claimedComposers = new WeakSet()
        reportedNodes = new WeakSet()
        return context.sourceCode.text.includes("Layer")
      },
      CallExpression(node) {
        if (claimedComposers.has(node) || !isGraphRoot(context, node)) {
          return
        }
        scanGraph(
          {
            context,
            claimedComposers,
            reportedNodes,
            followed: new Set(),
            firstInstances: new Map(),
            reportedFactories: new Set(),
          },
          node,
          undefined
        )
      },
    }
  },
})
