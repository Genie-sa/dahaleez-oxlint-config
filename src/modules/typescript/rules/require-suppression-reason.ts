import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

type DirectiveKind = "effect-diagnostics" | "enable" | "lint" | "typescript"

interface Directive {
  readonly kind: DirectiveKind
  readonly name: string
  readonly targets: ReadonlyArray<string>
  readonly reason: string
}

const DEFAULT_MIN_LENGTH = 12

/**
 * A directive opens a comment line, after any JSDoc `*` gutter, so prose that
 * names one mid-sentence is not one. Its targets and reason run to the next
 * directive or the end of the comment.
 */
const DIRECTIVE =
  /(?:^|\n)[\t *]*(?<name>(?:oxlint|eslint)-(?:disable(?:-next-line|-line)?|enable)|@effect-diagnostics(?:-next-line)?|@ts-(?:expect-error|ignore|nocheck))(?=$|[\s:])/gu

/** ESLint's reason separator: `--` with whitespace on both sides. */
const REASON_SEPARATOR = /\s--\s/u

const WHY_LINE = /^\s*why:\s*(?<reason>.*)$/iu

const kindOf = (name: string): DirectiveKind => {
  if (name.startsWith("@ts-")) {
    return "typescript"
  }
  if (name.startsWith("@effect-diagnostics")) {
    return "effect-diagnostics"
  }
  return name.endsWith("-enable") ? "enable" : "lint"
}

/** A TypeScript directive's description is the text after it, with or without a leading `--` or `:`. */
const typescriptReason = (body: string): string =>
  body.trim().replace(/^(?:--|:)\s*/u, "")

const parseDirectives = (comment: string): ReadonlyArray<Directive> => {
  const matches = [...comment.matchAll(DIRECTIVE)]
  return matches.map((match, index) => {
    const name = match.groups?.["name"] ?? ""
    const kind = kindOf(name)
    const body = comment
      .slice(
        match.index + match[0].length,
        matches[index + 1]?.index ?? comment.length
      )
      .replaceAll(/\n[\t *]*/gu, " ")
    if (kind === "typescript") {
      return { kind, name, targets: [], reason: typescriptReason(body) }
    }
    const padded = ` ${body} `
    const separator = padded.search(REASON_SEPARATOR)
    const targetText = separator === -1 ? padded : padded.slice(0, separator)
    return {
      kind,
      name,
      targets: targetText.split(/[\s,]+/u).filter((target) => target !== ""),
      reason: separator === -1 ? "" : padded.slice(separator + 4).trim(),
    }
  })
}

const meaningfulLength = (text: string): number =>
  text.replaceAll(/\s/gu, "").length

const minLengthOf = (context: Context): number => {
  const [raw] = context.options
  const minLength =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? raw["minLength"]
      : undefined
  return typeof minLength === "number" ? minLength : DEFAULT_MIN_LENGTH
}

/** The reason a `// why:` line directly above a `-next-line` directive gives, the house style for a reason too long for one line. */
const whyAbove = (
  context: Context,
  comments: ReadonlyArray<ESTree.Comment>,
  index: number
): string => {
  const comment = comments[index]
  const previous = comments[index - 1]
  if (
    comment === undefined ||
    previous?.type !== "Line" ||
    previous.loc.end.line !== comment.loc.start.line - 1 ||
    context.sourceCode.text.slice(previous.end, comment.start).trim() !== ""
  ) {
    return ""
  }
  return WHY_LINE.exec(previous.value)?.groups?.["reason"] ?? ""
}

interface Finding {
  readonly messageId: string
  readonly data: Record<string, string | number>
}

const findingsOf = (
  directive: Directive,
  reason: string,
  minLength: number
): ReadonlyArray<Finding> => {
  if (directive.kind === "enable") {
    return []
  }
  const findings: Array<Finding> = []
  if (directive.kind !== "typescript" && directive.targets.length === 0) {
    findings.push({
      messageId: "missingTarget",
      data: {
        directive: directive.name,
        example: directive.kind === "lint" ? "rule-name" : "ruleName:off",
      },
    })
  }
  if (directive.kind === "effect-diagnostics") {
    for (const target of directive.targets.filter((name) =>
      name.startsWith("effect/")
    )) {
      findings.push({
        messageId: "effectPrefix",
        data: { target, bare: target.slice("effect/".length) },
      })
    }
  }
  if (meaningfulLength(reason) < minLength) {
    findings.push({
      messageId: "missingReason",
      data: { directive: directive.name, minLength },
    })
  }
  return findings
}

export const requireSuppressionReason: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require every `oxlint-disable*` and `eslint-disable*` directive to name its rules and give a `-- reason`, and every `@ts-expect-error` to carry a description.",
    },
    schema: [
      {
        type: "object",
        properties: {
          minLength: {
            type: "integer",
            minimum: 1,
            default: DEFAULT_MIN_LENGTH,
            description:
              "Fewest non-space characters a reason or description holds.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      missingTarget:
        "Name the rules `{{directive}}` disables: `{{directive}} {{example}} -- <reason>`. A blanket suppression hides every future finding on the code it covers.",
      missingReason:
        "Give `{{directive}}` a reason of at least {{minLength}} characters, after ` -- ` or in a `// why:` line directly above a `-next-line` directive, that says why the check does not apply here, so a reader can tell when the suppression can go.",
      effectPrefix:
        "Write the bare rule name `{{bare}}`: `@effect-diagnostics` ignores `{{target}}`, since the Effect language service does not accept the `effect/` prefix.",
    },
  },
  createOnce(context) {
    return {
      before() {
        const { text } = context.sourceCode
        return (
          text.includes("-disable") ||
          text.includes("@ts-") ||
          text.includes("@effect-diagnostics")
        )
      },
      Program() {
        const minLength = minLengthOf(context)
        const comments = context.sourceCode
          .getAllComments()
          .filter((comment) => comment.type !== "Shebang")
        for (const [index, comment] of comments.entries()) {
          for (const directive of parseDirectives(comment.value)) {
            const reason =
              directive.reason === "" &&
              comment.type === "Line" &&
              directive.name.endsWith("-next-line")
                ? whyAbove(context, comments, index)
                : directive.reason
            for (const finding of findingsOf(directive, reason, minLength)) {
              context.report({ node: comment, ...finding })
            }
          }
        }
      },
    }
  },
})
