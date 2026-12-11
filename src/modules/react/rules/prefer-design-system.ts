import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { isPlainObject } from "../../../lib/decode.ts"
import { intrinsicTag } from "../internal/jsx.ts"
import { importUses } from "../internal/react-imports.ts"

interface Replacement {
  readonly name: string
  readonly from: string
  readonly reason: string
}

interface Bans {
  readonly elements: ReadonlyMap<string, Replacement>
  readonly imports: ReadonlyMap<string, ReadonlyMap<string, Replacement>>
}

const STRINGS = { type: "array", items: { type: "string", minLength: 1 } }

const stringsOf = (value: unknown): ReadonlyArray<string> =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : []

const addImports = (
  imports: Map<string, Map<string, Replacement>>,
  replaced: unknown,
  replacement: Replacement
): void => {
  if (!isPlainObject(replaced)) {
    return
  }
  for (const [source, names] of Object.entries(replaced)) {
    const bySource = imports.get(source) ?? new Map<string, Replacement>()
    for (const imported of stringsOf(names)) {
      bySource.set(imported, replacement)
    }
    imports.set(source, bySource)
  }
}

/** The bans the `use` option lists, read from the shape `meta.schema` validated. */
const compile = (options: unknown): Bans => {
  const elements = new Map<string, Replacement>()
  const imports = new Map<string, Map<string, Replacement>>()
  const use =
    isPlainObject(options) && "use" in options ? options.use : undefined
  for (const [name, wrapper] of Object.entries(isPlainObject(use) ? use : {})) {
    if (
      !isPlainObject(wrapper) ||
      !("from" in wrapper) ||
      typeof wrapper.from !== "string"
    ) {
      continue
    }
    const reason = "reason" in wrapper ? wrapper.reason : undefined
    const replacement: Replacement = {
      name,
      from: wrapper.from,
      reason: typeof reason === "string" ? ` ${reason}` : "",
    }
    for (const element of stringsOf(
      "elements" in wrapper ? wrapper.elements : undefined
    )) {
      elements.set(element, replacement)
    }
    addImports(
      imports,
      "imports" in wrapper ? wrapper.imports : undefined,
      replacement
    )
  }
  return { elements, imports }
}

const EMPTY: Bans = { elements: new Map(), imports: new Map() }

/**
 * Ships off: it needs the project's design-system map. Turn it off in the
 * design system's own folder, whose files wrap exactly what it bans.
 */
export const preferDesignSystem: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow rendering an intrinsic element or importing a library component that a design-system component already wraps, as listed in the `use` map. Turn it off in the design system's own folder.",
    },
    schema: [
      {
        type: "object",
        additionalProperties: false,
        properties: {
          use: {
            type: "object",
            description:
              "Design-system components keyed by name. `from` is the import path the wrapper is used from, `elements` the intrinsic elements it replaces, `imports` the library exports it replaces keyed by module, and `reason` is appended to the message.",
            additionalProperties: {
              type: "object",
              additionalProperties: false,
              required: ["from"],
              properties: {
                from: { type: "string", minLength: 1 },
                elements: STRINGS,
                imports: { type: "object", additionalProperties: STRINGS },
                reason: { type: "string" },
              },
            },
            examples: [
              {
                Button: {
                  from: "@/components/ui/button",
                  elements: ["button"],
                },
                Dialog: {
                  from: "@/components/ui/dialog",
                  imports: { "@radix-ui/react-dialog": ["Root", "Content"] },
                  reason: "It owns focus trapping and the overlay.",
                },
              },
            ],
          },
        },
      },
    ],
    messages: {
      element:
        'Render `<{{name}}>` from "{{from}}" instead of `<{{replaced}}>`.{{reason}}',
      import:
        'Use `{{name}}` from "{{from}}" instead of `{{replaced}}` from "{{source}}".{{reason}}',
    },
  },
  createOnce(context) {
    let bans = EMPTY
    return {
      before() {
        bans = compile(context.options[0])
        return bans.elements.size > 0 || bans.imports.size > 0
      },
      JSXOpeningElement(node) {
        const tag = intrinsicTag(node)
        const replacement =
          tag === undefined ? undefined : bans.elements.get(tag)
        if (tag === undefined || replacement === undefined) {
          return
        }
        context.report({
          node: node.name,
          messageId: "element",
          data: { ...replacement, replaced: tag },
        })
      },
      ImportDeclaration(node) {
        const source = node.source.value
        const bySource = bans.imports.get(source)
        if (bySource === undefined) {
          return
        }
        for (const use of importUses(context, node, new Set(bySource.keys()))) {
          const replacement = bySource.get(use.name)
          if (replacement === undefined) {
            continue
          }
          context.report({
            node: use.node,
            messageId: "import",
            data: { ...replacement, replaced: use.name, source },
          })
        }
      },
    }
  },
})
