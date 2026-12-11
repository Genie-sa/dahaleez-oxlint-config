import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { classifySource } from "../../../lib/effect-imports.ts"
import { importedName } from "../../../lib/imports.ts"

/** Core modules whose names shadow a global, which Effect's own examples rename (`Array as Arr`). */
const ALLOWED_RENAMES: ReadonlySet<string> = new Set([
  "Array",
  "Function",
  "Number",
  "String",
  "Boolean",
  "Symbol",
  "Record",
])

type ModuleDeclaration =
  | ESTree.ImportDeclaration
  | ESTree.ExportAllDeclaration
  | ESTree.ExportNamedDeclaration

const specifierKinds = (
  node: ModuleDeclaration
): ReadonlyArray<ESTree.ImportOrExportKind | undefined> => {
  if (node.type === "ImportDeclaration") {
    return node.specifiers.map((specifier) =>
      specifier.type === "ImportSpecifier" ? specifier.importKind : "value"
    )
  }
  return node.type === "ExportNamedDeclaration"
    ? node.specifiers.map((specifier) => specifier.exportKind)
    : []
}

const isTypeOnly = (node: ModuleDeclaration): boolean => {
  const kinds = specifierKinds(node)
  return (
    (node.type === "ImportDeclaration" ? node.importKind : node.exportKind) ===
      "type" ||
    (kinds.length > 0 && kinds.every((kind) => kind === "type"))
  )
}

const soleNamespaceName = (node: ModuleDeclaration): string | undefined => {
  if (node.type !== "ImportDeclaration") {
    return undefined
  }
  const [only, ...rest] = node.specifiers
  return rest.length === 0 && only?.type === "ImportNamespaceSpecifier"
    ? only.local.name
    : undefined
}

/** The barrel that serves a module file: `effect/Effect` → `effect`, `effect/http/HttpClient` → `effect/http`. */
const barrelOf = (source: string): string =>
  source.slice(0, source.lastIndexOf("/"))

export const effectImportStyle: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require Effect modules to be imported by name from their barrel, without renames, namespaces, deep paths or internals.",
    },
    fixable: "code",
    schema: [],
    messages: {
      namespaceBarrel:
        'Import Effect modules by name: `import { {{name}} } from "{{source}}"`, not a namespace of the barrel.',
      moduleFile:
        'Import `{{module}}` from its barrel: `import { {{module}} } from "{{barrel}}"`, not from `{{source}}`.',
      renamed:
        "Use the Effect name `{{imported}}` instead of renaming it to `{{local}}`, so every file reads the same API.",
      internal:
        "Import the public Effect module instead of `{{source}}`; internals change without notice.",
    },
  },
  createOnce(context) {
    const barrelSource = (node: ModuleDeclaration): string | undefined => {
      if (node.source === null) {
        return undefined
      }
      const source = node.source.value
      const kind = classifySource(source)
      if (kind === undefined) {
        return undefined
      }
      if (kind.kind === "internal") {
        context.report({ node, messageId: "internal", data: { source } })
        return undefined
      }
      if (isTypeOnly(node)) {
        return undefined
      }
      if (kind.kind === "barrel") {
        return source
      }
      const barrel = barrelOf(source)
      const report = {
        node,
        messageId: "moduleFile",
        data: { module: kind.module, barrel, source },
      }
      context.report(
        soleNamespaceName(node) === kind.module
          ? {
              ...report,
              fix: (fixer) =>
                fixer.replaceText(
                  node,
                  `import { ${kind.module} } from "${barrel}"`
                ),
            }
          : report
      )
      return undefined
    }
    const checkRename = (
      node: ESTree.Node,
      imported: string,
      local: string
    ): void => {
      if (imported !== local && !ALLOWED_RENAMES.has(imported)) {
        context.report({
          node,
          messageId: "renamed",
          data: { imported, local },
        })
      }
    }
    return {
      ImportDeclaration(node) {
        const source = barrelSource(node)
        if (source === undefined) {
          return
        }
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") {
            context.report({
              node: specifier,
              messageId: "namespaceBarrel",
              data: { name: specifier.local.name, source },
            })
          } else if (
            specifier.type === "ImportSpecifier" &&
            specifier.importKind !== "type"
          ) {
            checkRename(
              specifier,
              importedName(specifier.imported),
              specifier.local.name
            )
          }
        }
      },
      ExportAllDeclaration(node) {
        const source = barrelSource(node)
        if (source !== undefined && node.exported !== null) {
          context.report({
            node,
            messageId: "namespaceBarrel",
            data: { name: importedName(node.exported), source },
          })
        }
      },
      ExportNamedDeclaration(node) {
        if (barrelSource(node) === undefined) {
          return
        }
        for (const specifier of node.specifiers) {
          if (specifier.exportKind !== "type") {
            checkRename(
              specifier,
              importedName(specifier.local),
              importedName(specifier.exported)
            )
          }
        }
      },
    }
  },
})
