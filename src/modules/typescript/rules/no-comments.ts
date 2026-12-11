import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Visitor } from "@oxlint/plugins"

const DIRECTIVES: ReadonlyArray<string> = [
  "@ts-expect-error",
  "@ts-ignore",
  "@ts-nocheck",
  "@ts-check",
  "@jsx",
  "@jsxRuntime",
  "@jsxImportSource",
  "@effect-diagnostics",
  "@vitest-environment",
  "@type",
  "<reference",
  "<amd-module",
  "prettier-ignore",
  "eslint-disable",
  "eslint-enable",
  "oxlint-disable",
  "oxlint-enable",
  "oxfmt-ignore",
  "#__PURE__",
  "@__PURE__",
  "#__NO_SIDE_EFFECTS__",
  "@__NO_SIDE_EFFECTS__",
  "v8 ignore",
  "c8 ignore",
  "istanbul ignore",
]

const MARKER = /^(?<kind>what|why):\s*(?<fact>[\s\S]+)$/iu

const MIN_FACT = 10
const MAX_LENGTH = 120
const DEFAULT_BUDGET = 2

const DECLARATION_TYPES: ReadonlyArray<string> = [
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
  "ExportAllDeclaration",
  "FunctionDeclaration",
  "VariableDeclaration",
  "ClassDeclaration",
  "MethodDefinition",
  "PropertyDefinition",
  "Property",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
  "TSEnumDeclaration",
  "TSEnumMember",
  "TSModuleDeclaration",
  "TSDeclareFunction",
  "TSPropertySignature",
  "TSMethodSignature",
  "TSIndexSignature",
  "TSCallSignatureDeclaration",
  "TSConstructSignatureDeclaration",
  "TSAbstractMethodDefinition",
  "TSAbstractPropertyDefinition",
  "AccessorProperty",
  "ImportDeclaration",
]

interface Options {
  readonly jsdoc: "allow" | "report"
  readonly escapeHatch: boolean
  readonly budget: number
}

const readOptions = (context: Context): Options => {
  const [raw] = context.options
  const given =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? raw
      : undefined
  const jsdoc = given?.["jsdoc"]
  const escapeHatch = given?.["escapeHatch"]
  const budget = given?.["budget"]
  return {
    jsdoc: jsdoc === "allow" ? "allow" : "report",
    escapeHatch: escapeHatch !== false,
    budget: typeof budget === "number" ? budget : DEFAULT_BUDGET,
  }
}

interface Reviewed {
  readonly comment: ESTree.Comment
  readonly body: string
}

interface Marker extends Reviewed {
  readonly kind: "what" | "why"
  readonly fact: string
}

/** The comment's text with `/** *` gutters and the third slash of `///` removed. */
const commentBody = (comment: ESTree.Comment): string =>
  (comment.type === "Block"
    ? comment.value.replace(/^[*\s]+/u, "")
    : comment.value.replace(/^\//u, "")
  ).trim()

const isDirective = (body: string): boolean =>
  DIRECTIVES.some((prefix) => body.startsWith(prefix))

const isJsdoc = (comment: ESTree.Comment): boolean =>
  comment.type === "Block" && comment.value.startsWith("*")

const reviewedComments = (context: Context): ReadonlyArray<Reviewed> =>
  context.sourceCode
    .getAllComments()
    .filter((comment) => comment.type !== "Shebang")
    .map((comment) => ({ comment, body: commentBody(comment) }))
    .filter(({ body }) => !isDirective(body))

const nextTokenStart = (text: string, from: number): number => {
  let index = from
  while (/\s/u.test(text.charAt(index))) {
    index += 1
  }
  return index
}

/**
 * `what:` states a durable fact and spends the file's budget. `why:` explains
 * a decision the code cannot, held to the same one-line shape and never
 * counted. `escapeHatch: false` closes both.
 */
const markerOf = (
  reviewed: Reviewed,
  escapeHatch: boolean
): Marker | undefined => {
  if (!escapeHatch) {
    return undefined
  }
  const groups = MARKER.exec(reviewed.body)?.groups
  const kind = groups?.["kind"]
  const fact = groups?.["fact"]
  if (kind === undefined || fact === undefined) {
    return undefined
  }
  return {
    ...reviewed,
    kind: kind.toLowerCase() === "why" ? "why" : "what",
    fact,
  }
}

const shapeViolation = (marker: Marker): string | undefined => {
  if (marker.comment.type === "Block") {
    return "blockMarker"
  }
  if (marker.fact.trim().length < MIN_FACT) {
    return "shortFact"
  }
  return marker.body.length > MAX_LENGTH ? "longMarker" : undefined
}

const declarationVisitor = (record: (node: ESTree.Node) => void): Visitor =>
  Object.fromEntries(DECLARATION_TYPES.map((type) => [type, record]))

export const noComments: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        'Disallow comments other than a `// why:` line, a `// what:` fact within a per-file budget, and tool directives; JSDoc reports unless `jsdoc` is `"allow"`.',
    },
    schema: [
      {
        type: "object",
        properties: {
          jsdoc: {
            enum: ["allow", "report"],
            default: "report",
            description:
              'With `"allow"`, a `/** */` block directly above a declaration is kept; a floating one still reports.',
          },
          escapeHatch: {
            type: "boolean",
            default: true,
            description:
              "With `false`, only tool directives survive: `// what:`, `// why:` and JSDoc all report, whatever `jsdoc` says.",
          },
          budget: {
            type: "integer",
            minimum: 0,
            default: DEFAULT_BUDGET,
            description:
              "How many `// what:` lines one file may keep. `// why:` lines never count.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      refactor:
        "Make the code say this, then delete the comment: rename, extract a function, add a guard clause or name the steps. A decision the code cannot show goes in one `// why:` line; a fact that outlives the code (a platform bug, an upstream contract, a measured number) in one `// what:` line.",
      refactorClosed:
        "Make the code say this, then delete the comment: rename, extract a function, add a guard clause or name the steps. This file runs with the comment hatch closed, so only tool directives survive.",
      floatingJsdoc:
        "Move this JSDoc directly above the declaration it documents, or delete it once the names say the same.",
      blockMarker:
        "Rewrite this as a single `// why: …` or `// what: …` line comment; a fact that needs a paragraph belongs in names.",
      shortFact: `Write the fact after the marker (at least ${MIN_FACT} characters), or delete the comment.`,
      longMarker: `Trim this marker line to ${MAX_LENGTH} characters, moving the rest into names in the code.`,
      stacked:
        "Keep one marker line here and turn what the others explain into names in the code.",
      overBudget:
        "Delete `// what:` comments until at most {{budget}} remain in this file (it has {{count}}): move each one's logic into a function named for it.",
    },
  },
  createOnce(context) {
    const declarationStarts = new Set<number>()
    const report = (
      comment: ESTree.Comment,
      messageId: string,
      data?: Record<string, number>
    ): void => {
      context.report({ node: comment, messageId, data })
    }

    const reportProse = (
      reviewed: ReadonlyArray<Reviewed>,
      options: Options
    ): void => {
      const { text } = context.sourceCode
      for (const entry of reviewed) {
        if (markerOf(entry, options.escapeHatch) !== undefined) {
          continue
        }
        const { comment } = entry
        if (!options.escapeHatch) {
          report(comment, "refactorClosed")
        } else if (options.jsdoc !== "allow" || !isJsdoc(comment)) {
          report(comment, "refactor")
        } else if (!declarationStarts.has(nextTokenStart(text, comment.end))) {
          report(comment, "floatingJsdoc")
        }
      }
    }

    const wellShaped = (
      reviewed: ReadonlyArray<Reviewed>,
      options: Options
    ): ReadonlyArray<Marker> =>
      reviewed.flatMap((entry) => {
        const marker = markerOf(entry, options.escapeHatch)
        if (marker === undefined) {
          return []
        }
        const violation = shapeViolation(marker)
        if (violation !== undefined) {
          report(marker.comment, violation)
          return []
        }
        return [marker]
      })

    const reportStacked = (markers: ReadonlyArray<Marker>): void => {
      const { text } = context.sourceCode
      for (const [index, marker] of markers.entries()) {
        const previous = markers[index - 1]
        if (
          previous !== undefined &&
          text.slice(previous.comment.end, marker.comment.start).trim() === ""
        ) {
          report(marker.comment, "stacked")
        }
      }
    }

    const reportOverBudget = (
      markers: ReadonlyArray<Marker>,
      options: Options
    ): void => {
      const facts = markers.filter((marker) => marker.kind === "what")
      const overflow = facts[options.budget]
      if (overflow !== undefined) {
        report(overflow.comment, "overBudget", {
          budget: options.budget,
          count: facts.length,
        })
      }
    }

    return {
      ...declarationVisitor((node) => {
        declarationStarts.add(node.range[0])
      }),
      before() {
        declarationStarts.clear()
        return context.sourceCode.text.includes("/")
      },
      "Program:exit"() {
        const options = readOptions(context)
        const reviewed = reviewedComments(context)
        reportProse(reviewed, options)
        const markers = wellShaped(reviewed, options)
        reportStacked(markers)
        reportOverBudget(markers, options)
      },
    }
  },
})
