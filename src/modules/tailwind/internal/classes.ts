import type { Context, ESTree } from "@oxlint/plugins"

import { calleeName, unwrapChain } from "../../../lib/ast.ts"
import { importedMember, importOf } from "../../../lib/imports.ts"

/** A prop that carries classes: `class`, `className`, or a named slot like `wrapperClassName`. */
export const CLASS_ATTRIBUTE: RegExp =
  /^(?:class|className|[A-Za-z_$][\w$]*ClassName)$/u

/** A binding whose name says it holds classes: `chipClasses`, `buttonClassName`, `rowStyles`. */
export const CLASS_BINDING: RegExp =
  /^[A-Za-z_$][\w$]*(?:class(?:es|name|names)?|styles?)$/iu

/** Files without either word hold no class value these rules can read. */
export const CLASS_MARKER: RegExp = /class|style/iu

/** Modules whose every export joins classes without resolving Tailwind conflicts. */
const JOINING_MODULES: ReadonlySet<string> = new Set([
  "clsx",
  "clsx/lite",
  "classnames",
])

const TAILWIND_MERGE: ReadonlySet<string> = new Set(["tailwind-merge"])

const CLASS_BUILDER_MODULES: ReadonlySet<string> = new Set([
  ...JOINING_MODULES,
  ...TAILWIND_MERGE,
  "class-variance-authority",
  "tailwind-variants",
])

export const attributeName = (attribute: ESTree.JSXAttribute): string =>
  attribute.name.type === "JSXIdentifier"
    ? attribute.name.name
    : `${attribute.name.namespace.name}:${attribute.name.name.name}`

/**
 * A call that joins classes without resolving conflicts between utilities:
 * `clsx(…)` and `classnames(…)` however imported, and `twJoin(…)` from
 * tailwind-merge. `cn` and `twMerge` resolve them.
 */
export const isJoiningCall = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapChain(call.callee)
  if (callee.type === "Identifier") {
    const binding = importOf(context, callee)
    return (
      binding !== undefined &&
      !binding.typeOnly &&
      (JOINING_MODULES.has(binding.source) ||
        (TAILWIND_MERGE.has(binding.source) && binding.imported === "twJoin"))
    )
  }
  return (
    importedMember(context, callee, JOINING_MODULES) !== undefined ||
    importedMember(context, callee, TAILWIND_MERGE) === "twJoin"
  )
}

/** A call that builds a class string: `cn(…)`, or any export of clsx, classnames, tailwind-merge, cva or tailwind-variants. */
export const isClassBuilderCall = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapChain(call.callee)
  if (callee.type === "Identifier") {
    const binding = importOf(context, callee)
    if (binding !== undefined) {
      return (
        !binding.typeOnly &&
        (CLASS_BUILDER_MODULES.has(binding.source) ||
          binding.imported === "cn" ||
          callee.name === "cn")
      )
    }
  }
  return (
    calleeName(call) === "cn" ||
    importedMember(context, callee, CLASS_BUILDER_MODULES) !== undefined
  )
}
