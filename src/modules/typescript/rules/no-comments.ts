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
  "@effect-diagnostics-next-line",
  "@vitest-environment",
  "@type",
  "<reference",
  "<amd-module",
  "prettier-ignore",
  "prettier-ignore-start",
  "prettier-ignore-end",
  "eslint-disable",
  "eslint-disable-next-line",
  "eslint-disable-line",
  "eslint-enable",
  "oxlint-disable",
  "oxlint-disable-next-line",
  "oxlint-disable-line",
  "oxlint-enable",
  "oxfmt-ignore",
  "oxfmt-ignore-start",
  "oxfmt-ignore-end",
  "#__PURE__",
  "@__PURE__",
  "#__NO_SIDE_EFFECTS__",
  "@__NO_SIDE_EFFECTS__",
  "v8 ignore",
  "c8 ignore",
  "istanbul ignore",
]

const MARKER = /^(?<kind>business-decision|what|why):\s*(?<fact>[\s\S]+)$/iu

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
  readonly allowTechnical: boolean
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
    allowTechnical: given?.["allowTechnical"] === true,
    escapeHatch: escapeHatch !== false,
    budget: typeof budget === "number" ? budget : DEFAULT_BUDGET,
  }
}

interface Reviewed {
  readonly comment: ESTree.Comment
  readonly body: string
}

interface Marker extends Reviewed {
  readonly kind: "what" | "why" | "business-decision"
  readonly fact: string
}

/** The comment's text with `/** *` gutters and the third slash of `///` removed. */
const commentBody = (comment: ESTree.Comment): string =>
  (comment.type === "Block"
    ? comment.value.replace(/^[*\s]+/u, "")
    : comment.value.replace(/^\//u, "")
  ).trim()

const isDirective = (body: string): boolean =>
  DIRECTIVES.some(
    (prefix) =>
      body.startsWith(prefix) &&
      (body.length === prefix.length ||
        /[\s:>]/u.test(body.charAt(prefix.length)))
  )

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

const markerOf = (reviewed: Reviewed, options: Options): Marker | undefined => {
  if (!options.escapeHatch) {
    return undefined
  }
  const groups = MARKER.exec(reviewed.body)?.groups
  const kind = groups?.["kind"]?.toLowerCase()
  const fact = groups?.["fact"]
  if (fact === undefined) {
    return undefined
  }
  if (
    kind === "business-decision" ||
    (options.allowTechnical && (kind === "why" || kind === "what"))
  ) {
    return { ...reviewed, kind, fact }
  }
  return undefined
}

const shapeViolation = (marker: Marker): string | undefined => {
  if (marker.comment.type === "Block") {
    return "blockMarker"
  }
  if (marker.fact.trim().length < MIN_FACT) {
    return "shortFact"
  }
  if (
    marker.kind === "business-decision" &&
    (/\b(?:todo|tbd|fixme|xxx)\b/iu.test(marker.fact) ||
      !/\p{L}/u.test(marker.fact))
  ) {
    return "decision"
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
        "Disallow prose comments except a single `// business-decision:` line explaining a business rule. Tool directives are allowed.",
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
          allowTechnical: {
            type: "boolean",
            default: false,
            description:
              "Also allow `// why:` explanations and `// what:` facts within the configured budget.",
          },
          escapeHatch: {
            type: "boolean",
            default: true,
            description:
              "Set to `false` to allow only tool directives, regardless of other options.",
          },
          budget: {
            type: "integer",
            minimum: 0,
            default: DEFAULT_BUDGET,
            description:
              "Maximum number of `// what:` lines per file when `allowTechnical` is enabled.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      refactor:
        "Remove this comment. For a business decision that the code cannot express, use one `// business-decision:` line explaining the policy.",
      decision:
        "Explain the business decision in words, for example `// business-decision: Refunds close after 30 days under the merchant agreement.`",
      refactorClosed:
        "Remove this comment. Only tool directives are allowed in this file.",
      floatingJsdoc:
        "Move this JSDoc directly above the declaration it documents, or delete it once the names say the same.",
      blockMarker:
        "Use a single line comment for this marker or remove the comment.",
      shortFact: `Write the reason after the marker (at least ${MIN_FACT} characters), or delete the comment.`,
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
        if (markerOf(entry, options) !== undefined) {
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
        const marker = markerOf(entry, options)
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
