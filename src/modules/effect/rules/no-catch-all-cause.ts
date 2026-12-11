import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { referencedEffectMember } from "../internal/references.ts"

type MessageId = "catchCause" | "catchDefect" | "sandbox"

const CAUSE_HANDLERS: ReadonlyMap<string, MessageId> = new Map([
  ["Effect.catchCause", "catchCause"],
  ["Effect.catchCauseIf", "catchCause"],
  ["Effect.catchCauseFilter", "catchCause"],
  ["Effect.catchDefect", "catchDefect"],
  ["Effect.sandbox", "sandbox"],
  ["Layer.catchCause", "catchCause"],
  ["Stream.catchCause", "catchCause"],
  ["Stream.catchCauseIf", "catchCause"],
  ["Stream.catchCauseFilter", "catchCause"],
])

export const noCatchAllCause: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow cause-level recovery (`catchCause`, `catchDefect`, `sandbox`) outside a supervision boundary.",
    },
    schema: [],
    messages: {
      catchCause:
        "Handle expected failures with `catchTag` or `catchTags`: `{{name}}` also catches defects and interruption. Keep cause-level recovery to a supervision boundary and suppress this line there with the reason.",
      catchDefect:
        "Fix the defect at its source: `Effect.catchDefect` recovers from defects, which signal bugs. At a genuine plugin or integration boundary, suppress this line with the reason.",
      sandbox:
        "Handle expected failures with `Effect.catchTag` or `catchTags`: `Effect.sandbox` moves the full Cause into the error channel, so the next catch also handles defects.",
    },
  },
  createOnce(context) {
    const report = (node: ESTree.Node): void => {
      const ref = referencedEffectMember(context, node)
      if (ref === undefined) {
        return
      }
      const name = `${ref.module}.${ref.member}`
      const messageId = CAUSE_HANDLERS.get(name)
      if (messageId !== undefined) {
        context.report({ node, messageId, data: { name } })
      }
    }
    return { Identifier: report, MemberExpression: report }
  },
})
