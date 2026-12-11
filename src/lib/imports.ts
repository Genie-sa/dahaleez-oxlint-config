import type { Context, ESTree } from "@oxlint/plugins"

import { memberName, unwrapChain } from "./ast.ts"
import { variableOf } from "./scope.ts"

export interface ImportOf {
  readonly source: string
  /** `undefined` for a namespace import, `"default"` for a default import. */
  readonly imported: string | undefined
  /** `import type { … }` or `import { type … }`. */
  readonly typeOnly: boolean
}

export const importedName = (name: ESTree.ModuleExportName): string =>
  name.type === "Identifier" ? name.name : name.value

/**
 * The import an identifier reads. A local, parameter or class reusing an
 * import's name shadows it, so only an import binding resolves.
 */
export const importOf = (
  context: Context,
  identifier: ESTree.Node & { readonly name: string }
): ImportOf | undefined => {
  const [definition] = variableOf(context, identifier)?.defs ?? []
  const declaration = definition?.parent
  if (
    definition?.type !== "ImportBinding" ||
    declaration?.type !== "ImportDeclaration"
  ) {
    return undefined
  }
  const specifier = definition.node
  if (specifier.type === "ImportSpecifier") {
    return {
      source: declaration.source.value,
      imported: importedName(specifier.imported),
      typeOnly:
        declaration.importKind === "type" || specifier.importKind === "type",
    }
  }
  return {
    source: declaration.source.value,
    imported:
      specifier.type === "ImportDefaultSpecifier" ? "default" : undefined,
    typeOnly: declaration.importKind === "type",
  }
}

/**
 * The export of `sources` that `node` names, however it was imported:
 * `useEffect` (`{ useEffect }`), `effect` (`{ useEffect as effect }`),
 * `React.useEffect` (`* as React` or a default import). `undefined` for
 * anything else.
 */
export const importedMember = (
  context: Context,
  node: ESTree.Node,
  sources: ReadonlySet<string>
): string | undefined => {
  const unwrapped = unwrapChain(node)
  if (unwrapped.type === "Identifier") {
    const binding = importOf(context, unwrapped)
    if (
      binding === undefined ||
      binding.typeOnly ||
      !sources.has(binding.source)
    ) {
      return undefined
    }
    return binding.imported === undefined || binding.imported === "default"
      ? undefined
      : binding.imported
  }
  if (
    unwrapped.type !== "MemberExpression" ||
    unwrapped.object.type !== "Identifier"
  ) {
    return undefined
  }
  const binding = importOf(context, unwrapped.object)
  const isModuleObject =
    binding?.imported === undefined || binding.imported === "default"
  return binding !== undefined &&
    !binding.typeOnly &&
    sources.has(binding.source) &&
    isModuleObject
    ? memberName(unwrapped)
    : undefined
}

/** Whether the file imports anything from one of `sources`: a cheap gate for rules that only apply to such files. */
export const importsFrom = (
  program: ESTree.Program,
  matches: (source: string) => boolean
): boolean =>
  program.body.some(
    (statement) =>
      statement.type === "ImportDeclaration" && matches(statement.source.value)
  )
