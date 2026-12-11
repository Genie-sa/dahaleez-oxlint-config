import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { keyName } from "../../../lib/ast.ts"
import { effectFactorySuperclass } from "../../../lib/effect-imports.ts"
import { referencedEffectMember } from "../internal/references.ts"

const PROVIDE: ReadonlySet<string> = new Set(["provide", "provideMerge"])
const DEFAULT_BINDINGS: ReadonlyArray<string> = [
  "layer",
  "layerTest",
  "layerMemory",
]

const bindingsOption = (
  options: ReadonlyArray<unknown>
): ReadonlySet<string> => {
  const [first] = options
  const bindings =
    typeof first === "object" && first !== null && "bindings" in first
      ? first.bindings
      : undefined
  return new Set(
    Array.isArray(bindings)
      ? bindings.filter((name): name is string => typeof name === "string")
      : DEFAULT_BINDINGS
  )
}

const nearestBinding = (
  node: ESTree.Node
): ESTree.VariableDeclarator | ESTree.PropertyDefinition | undefined => {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (
      current.type === "VariableDeclarator" ||
      current.type === "PropertyDefinition"
    ) {
      return current
    }
  }
  return undefined
}

const isModuleLevel = (declaration: ESTree.VariableDeclaration): boolean =>
  declaration.parent.type === "Program" ||
  (declaration.parent.type === "ExportNamedDeclaration" &&
    declaration.parent.parent.type === "Program")

/**
 * The reference sits in the initializer of the module's own layer binding: a
 * module-level `const`, or a `static readonly` field of a `Context.Service`
 * class, named one of `bindings`.
 */
const isModuleAssembly = (
  context: Context,
  node: ESTree.Node,
  bindings: ReadonlySet<string>
): boolean => {
  const binding = nearestBinding(node)
  if (binding?.type === "VariableDeclarator") {
    return (
      binding.parent.type === "VariableDeclaration" &&
      binding.parent.kind === "const" &&
      isModuleLevel(binding.parent) &&
      binding.id.type === "Identifier" &&
      bindings.has(binding.id.name)
    )
  }
  const owner = binding?.parent.parent
  return (
    binding !== undefined &&
    binding.static &&
    binding.readonly === true &&
    bindings.has(keyName(binding.key, binding.computed) ?? "") &&
    (owner?.type === "ClassDeclaration" || owner?.type === "ClassExpression") &&
    effectFactorySuperclass(context, owner, "Context", "Service") !== undefined
  )
}

export const layerProvideCompositionRootOnly: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Layer.provide` and `Layer.provideMerge` outside a composition root and a module's own layer binding.",
    },
    schema: [
      {
        type: "object",
        additionalProperties: false,
        properties: {
          bindings: {
            type: "array",
            items: { type: "string" },
            description:
              "Names of the module-level layer bindings that may assemble their own dependencies.",
          },
        },
      },
    ],
    defaultOptions: [{ bindings: [...DEFAULT_BINDINGS] }],
    messages: {
      layerProvide:
        "Wire layers in the composition root, or in this module's own layer binding (a module-level `const layer = …` or a `static readonly layer` on the service).",
    },
  },
  createOnce(context) {
    let bindings: ReadonlySet<string> = new Set(DEFAULT_BINDINGS)
    const check = (node: ESTree.Node): void => {
      const ref = referencedEffectMember(context, node)
      if (
        ref?.module === "Layer" &&
        PROVIDE.has(ref.member) &&
        !isModuleAssembly(context, node, bindings)
      ) {
        context.report({ node, messageId: "layerProvide" })
      }
    }
    return {
      before() {
        bindings = bindingsOption(context.options)
        return context.sourceCode.text.includes("provide")
      },
      Identifier: check,
      MemberExpression: check,
    }
  },
})
