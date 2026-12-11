import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { calledHook, EFFECT_HOOKS } from "../internal/react-imports.ts"

const DEFAULT_MIN_WORDS = 3
const WHY = /^\s*why:(.*)$/su
const TOOL_DIRECTIVE = /^\s*(?:oxlint|eslint)-/u
const PLACEHOLDER = /\b(?:todo|tbd|fixme|xxx)\b/iu

const STATEMENT_LISTS: ReadonlySet<string> = new Set([
  "Program",
  "BlockStatement",
  "StaticBlock",
  "SwitchCase",
  "TSModuleBlock",
])

/** The statement that holds `node` in its block: `useEffect(…)` itself, or the `const`/`return` around it. */
const statementOf = (node: ESTree.Node): ESTree.Node => {
  let current = node
  while (current.parent !== null && !STATEMENT_LISTS.has(current.parent.type)) {
    current = current.parent
  }
  return current
}

/** The line comments that end on the line directly above `statement`, top first, with no blank line between them. */
const commentsAbove = (
  comments: ReadonlyArray<ESTree.Comment>,
  statement: ESTree.Node
): ReadonlyArray<ESTree.Comment> => {
  const run: Array<ESTree.Comment> = []
  let line = statement.loc.start.line - 1
  for (const comment of comments.toReversed()) {
    if (comment.type !== "Line" || comment.loc.end.line !== line) {
      break
    }
    run.unshift(comment)
    line -= 1
  }
  return run
}

/** The text after `why:`, continued on the comment lines below it up to a tool directive. */
const reasonOf = (run: ReadonlyArray<ESTree.Comment>): string | undefined => {
  const start = run.findIndex((comment) => WHY.test(comment.value))
  if (start === -1) {
    return undefined
  }
  const parts: Array<string> = []
  for (const [index, comment] of run.slice(start).entries()) {
    if (index > 0 && TOOL_DIRECTIVE.test(comment.value)) {
      break
    }
    parts.push(
      index === 0 ? (WHY.exec(comment.value)?.[1] ?? "") : comment.value
    )
  }
  return parts.join(" ").trim()
}

const wordCount = (text: string): number =>
  text.split(/\s+/u).filter((word) => /\p{L}/u.test(word)).length

export const requireEffectReason: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a `// why:` line directly above every `useEffect`, `useLayoutEffect` and `useInsertionEffect` that names the external system the effect synchronizes with.",
    },
    schema: [
      {
        type: "object",
        additionalProperties: false,
        properties: {
          minWords: {
            type: "integer",
            minimum: 1,
            default: DEFAULT_MIN_WORDS,
            description: "Fewest words the reason must hold.",
          },
        },
      },
    ],
    messages: {
      missingReason:
        "Write a `// why:` line directly above this `{{hook}}` that names the external system it synchronizes with: a browser API, a subscription, a non-React widget. An effect with nothing external to name belongs in render or in an event handler.",
      trivialReason:
        "Say in at least {{minWords}} words which external system this `{{hook}}` synchronizes with: `// why: keeps the map widget's zoom in sync with the URL`.",
    },
  },
  createOnce(context) {
    let minWords = DEFAULT_MIN_WORDS
    return {
      before() {
        const [options] = context.options
        const configured =
          typeof options === "object" &&
          options !== null &&
          "minWords" in options
            ? options["minWords"]
            : undefined
        minWords =
          typeof configured === "number" ? configured : DEFAULT_MIN_WORDS
        return context.sourceCode.text.includes("Effect")
      },
      CallExpression(node) {
        const hook = calledHook(context, node, EFFECT_HOOKS)
        if (hook === undefined) {
          return
        }
        const statement = statementOf(node)
        const reason = reasonOf(
          commentsAbove(
            context.sourceCode.getCommentsBefore(statement),
            statement
          )
        )
        if (reason === undefined) {
          context.report({
            node: node.callee,
            messageId: "missingReason",
            data: { hook },
          })
          return
        }
        if (wordCount(reason) < minWords || PLACEHOLDER.test(reason)) {
          context.report({
            node: node.callee,
            messageId: "trivialReason",
            data: { hook, minWords: String(minWords) },
          })
        }
      },
    }
  },
})
