import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { ancestors } from "../../../lib/ast.ts"
import type { TsrsFile } from "../../../lib/tsrs.ts"
import {
  isGlobalTypeReference,
  referencedName,
  typeBindingAt,
} from "../../../lib/type-syntax.ts"
import { collectTypeScope } from "../internal/alias-substitution.ts"
import type { TypeScope } from "../internal/alias-substitution.ts"
import {
  isUnsafeDictionary,
  isUnsafeDictionaryValue,
} from "../internal/dictionary-types.ts"
import {
  hasFlag,
  typedVerdicts,
  typesOfTypeNodes,
  unionParts,
} from "../internal/typed.ts"

interface Candidate {
  readonly node: ESTree.Node
  /** The value type to judge; absent for a generic alias whose dictionary only resolves through its arguments. */
  readonly value: ESTree.TSType | undefined
}

/** A generic constraint bounds what callers may pass; it declares no dictionary of its own. */
const isInConstraint = (node: ESTree.Node): boolean => {
  let child = node
  for (const ancestor of ancestors(node)) {
    if (ancestor.type === "TSTypeParameter") {
      return ancestor.constraint === child
    }
    if (ancestor.type === "Program") {
      return false
    }
    child = ancestor
  }
  return false
}

const looseTypes = (
  file: TsrsFile,
  nodes: ReadonlyArray<ESTree.TSType>
): Array<boolean | undefined> => {
  const parts = unionParts(file, typesOfTypeNodes(file, nodes))
  const flat = parts.flatMap((members) => members ?? [])
  const names = file.batch(
    flat.map((type) => file.checker.typeToString.gen(type))
  )
  const loose = file.flags.Any | file.flags.Unknown | file.flags.NonPrimitive
  let next = 0
  return parts.map((members) => {
    if (members === undefined) {
      return undefined
    }
    const shown = names.slice(next, next + members.length)
    next += members.length
    return members.some(
      (member, index) => hasFlag(member, loose) || shown[index] === "{}"
    )
  })
}

/** `D<unknown>`, or `D` with its defaults, for a local generic alias `D`: whether it is a dictionary depends on the arguments. */
const isAliasInstantiation = (
  node: ESTree.TSTypeReference,
  scope: TypeScope
): boolean => {
  const name = referencedName(node)
  const binding =
    name === undefined ? undefined : typeBindingAt(scope.types, node, name)
  return (
    binding?.kind === "alias" &&
    (binding.node.typeParameters?.params.length ?? 0) > 0
  )
}

export const noUnsafeDictionaryType: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow dictionaries of `unknown`, `any`, `object` or `{}`, whatever their keys: `Record<K, unknown>`, `{ [key: string]: any }`, mapped types, and generic aliases instantiated into one. Generic constraints are allowed.",
    },
    schema: [],
    messages: {
      unsafeDictionary:
        "Name the value type this dictionary holds: entries of `unknown`, `any`, `object` or `{}` promise nothing to a reader. Decode it into a schema at the boundary, or use `Map<K, V>` with a real `V`.",
    },
  },
  createOnce(context) {
    const candidates: Array<Candidate> = []
    const references: Array<ESTree.TSTypeReference> = []
    const consider = (
      node: ESTree.Node,
      value: ESTree.TSType | null | undefined
    ): void => {
      if (value !== null && value !== undefined && !isInConstraint(node)) {
        candidates.push({ node, value })
      }
    }
    return {
      before() {
        candidates.length = 0
        references.length = 0
      },
      TSTypeReference(node) {
        references.push(node)
      },
      TSIndexSignature(node) {
        consider(node, node.typeAnnotation.typeAnnotation)
      },
      TSMappedType(node) {
        consider(node, node.typeAnnotation)
      },
      "Program:exit"(program) {
        const scope = collectTypeScope(program)
        for (const reference of references) {
          if (isInConstraint(reference)) {
            continue
          }
          if (isGlobalTypeReference(reference, "Record", scope.types)) {
            consider(reference, reference.typeArguments?.params[1])
          } else if (isAliasInstantiation(reference, scope)) {
            candidates.push({ node: reference, value: undefined })
          }
        }
        const valued = candidates.flatMap(({ value }) =>
          value === undefined ? [] : [value]
        )
        const typedValues = typedVerdicts(context, valued, looseTypes)
        let next = 0
        const unsafe = candidates.filter(({ node, value }) => {
          if (value === undefined) {
            return (
              node.type === "TSTypeReference" && isUnsafeDictionary(node, scope)
            )
          }
          const typed = typedValues?.[next]
          next += 1
          return typed === true || isUnsafeDictionaryValue(value, scope)
        })
        const reported = new Set(unsafe.map(({ node }) => node))
        for (const { node } of unsafe) {
          const nested = [...ancestors(node)].some((ancestor) =>
            reported.has(ancestor)
          )
          if (!nested) {
            context.report({ node, messageId: "unsafeDictionary" })
          }
        }
      },
    }
  },
})
