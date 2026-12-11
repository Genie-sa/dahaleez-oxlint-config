import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { memberName, staticString } from "./ast.ts"
import { isPlainObject } from "./decode.ts"
import { importedName, importOf } from "./imports.ts"
import type {
  RestrictedImports,
  RestrictedPath,
  RestrictedPattern,
} from "./types.ts"

const escapeRegExp = (text: string): string =>
  text.replaceAll(/[.+?^${}()|[\]\\]/g, String.raw`\$&`)

/** `*` matches within one path segment, `**` across segments. */
export const globToRegExp = (glob: string): RegExp => {
  const pattern = glob
    .split("**")
    .map((part) =>
      part
        .split("*")
        .map((piece) => escapeRegExp(piece))
        .join("[^/]*")
    )
    .join(".*")
  return new RegExp(`^${pattern}$`)
}

interface Compiled {
  readonly paths: ReadonlyArray<RestrictedPath>
  readonly patterns: ReadonlyArray<
    RestrictedPattern & { readonly regexps: ReadonlyArray<RegExp> }
  >
}

const compile = (bans: RestrictedImports): Compiled => ({
  paths: bans.paths ?? [],
  patterns: (bans.patterns ?? []).map((pattern) => ({
    ...pattern,
    regexps: pattern.group.map((glob) => globToRegExp(glob)),
  })),
})

type ModuleReference =
  | ESTree.ImportDeclaration
  | ESTree.ExportNamedDeclaration
  | ESTree.ExportAllDeclaration
  | ESTree.ImportExpression

/** The names a statement takes from its module; `undefined` when it takes the whole module. */
const namesTaken = (
  node: ModuleReference
): ReadonlyArray<string> | undefined => {
  switch (node.type) {
    case "ImportDeclaration": {
      if (node.specifiers.length === 0) {
        return undefined
      }
      const names: Array<string> = []
      for (const specifier of node.specifiers) {
        if (specifier.type !== "ImportSpecifier") {
          return undefined
        }
        names.push(importedName(specifier.imported))
      }
      return names
    }
    case "ExportNamedDeclaration":
      return node.specifiers.map((specifier) => importedName(specifier.local))
    default:
      return undefined
  }
}

const sourceOf = (node: ModuleReference): string | undefined => {
  if (node.source === null) {
    return undefined
  }
  return staticString(node.source)
}

const stringsOf = (value: unknown): ReadonlyArray<string> | undefined =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : undefined

const pathOf = (value: unknown): ReadonlyArray<RestrictedPath> => {
  if (
    !isPlainObject(value) ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !("message" in value) ||
    typeof value.message !== "string"
  ) {
    return []
  }
  const importNames = stringsOf(
    "importNames" in value ? value.importNames : undefined
  )
  const path = { name: value.name, message: value.message }
  return [importNames === undefined ? path : { ...path, importNames }]
}

const patternOf = (value: unknown): ReadonlyArray<RestrictedPattern> => {
  if (!isPlainObject(value) || !("message" in value)) {
    return []
  }
  const group = stringsOf("group" in value ? value.group : undefined)
  return group !== undefined && typeof value.message === "string"
    ? [{ group, message: value.message }]
    : []
}

const parseBans = (options: unknown): RestrictedImports => {
  if (!isPlainObject(options)) {
    return {}
  }
  const paths = "paths" in options ? options.paths : undefined
  const patterns = "patterns" in options ? options.patterns : undefined
  return {
    paths: Array.isArray(paths) ? paths.flatMap((path) => pathOf(path)) : [],
    patterns: Array.isArray(patterns)
      ? patterns.flatMap((pattern) => patternOf(pattern))
      : [],
  }
}

/**
 * A rule that bans imports by module and, optionally, by imported name. Each
 * module ships its own instance with its own bans, so turning one module off
 * or adding bans of your own through `no-restricted-imports` never removes
 * another module's bans. A name ban also catches the name read off a
 * namespace or default import: `React.forwardRef`.
 */
export const bannedImportsRule = (description: string): Rule =>
  defineRule({
    meta: {
      type: "problem",
      docs: { description },
      schema: [
        {
          type: "object",
          additionalProperties: false,
          properties: {
            paths: { type: "array" },
            patterns: { type: "array" },
          },
        },
      ],
      messages: {
        module: "`{{source}}` is banned. {{reason}}",
        name: "`{{name}}` from `{{source}}` is banned. {{reason}}",
      },
    },
    create(context) {
      const bans = compile(parseBans(context.options[0]))
      const nameBans = bans.paths.filter(
        (path) => path.importNames !== undefined
      )

      const check = (node: ModuleReference): void => {
        const source = sourceOf(node)
        if (source === undefined) {
          return
        }
        const taken = namesTaken(node)
        for (const path of bans.paths) {
          if (path.name !== source) {
            continue
          }
          if (path.importNames === undefined) {
            context.report({
              node,
              messageId: "module",
              data: { source, reason: path.message },
            })
            continue
          }
          for (const name of taken ?? []) {
            if (path.importNames.includes(name)) {
              context.report({
                node,
                messageId: "name",
                data: { name, source, reason: path.message },
              })
            }
          }
        }
        for (const pattern of bans.patterns) {
          if (pattern.regexps.some((regexp) => regexp.test(source))) {
            context.report({
              node,
              messageId: "module",
              data: { source, reason: pattern.message },
            })
          }
        }
      }

      const checkMember = (node: ESTree.MemberExpression): void => {
        if (nameBans.length === 0 || node.object.type !== "Identifier") {
          return
        }
        const binding = importOf(context, node.object)
        const name = memberName(node)
        const readsModule =
          binding?.imported === undefined || binding.imported === "default"
        if (binding === undefined || name === undefined || !readsModule) {
          return
        }
        for (const path of nameBans) {
          if (
            path.name === binding.source &&
            path.importNames?.includes(name) === true
          ) {
            context.report({
              node,
              messageId: "name",
              data: { name, source: binding.source, reason: path.message },
            })
          }
        }
      }

      return {
        ImportDeclaration: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
        ImportExpression: check,
        MemberExpression: checkMember,
      }
    },
  })
