import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { memberName } from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import { importsEffect } from "../internal/globals.ts"
import { referencedEffectMember } from "../internal/references.ts"

type MessageId =
  | "dataTaggedError"
  | "schemaAny"
  | "promiseRace"
  | "reflectGet"
  | "reflectApply"

const EFFECT_MEMBERS: ReadonlyMap<string, MessageId> = new Map([
  ["Data.TaggedError", "dataTaggedError"],
  ["Schema.Any", "schemaAny"],
])

const GLOBAL_MEMBERS: ReadonlyMap<
  string,
  ReadonlyMap<string, MessageId>
> = new Map([
  ["Promise", new Map<string, MessageId>([["race", "promiseRace"]])],
  [
    "Reflect",
    new Map<string, MessageId>([
      ["get", "reflectGet"],
      ["apply", "reflectApply"],
    ]),
  ],
])

const globalMemberMessage = (
  context: Context,
  node: ESTree.MemberExpression
): MessageId | undefined => {
  if (node.object.type !== "Identifier") {
    return undefined
  }
  const members = GLOBAL_MEMBERS.get(node.object.name)
  const property = memberName(node)
  return members === undefined ||
    property === undefined ||
    !isGlobalNamed(context, node.object, node.object.name)
    ? undefined
    : members.get(property)
}

/** The global bans (`Promise.race`, `Reflect.*`) apply only in files that import Effect, where the Effect replacement is a fix. */
export const noLegacyApi: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow APIs that Effect 4 code replaces: `Data.TaggedError`, `Schema.Any`, `Promise.race` and `Reflect.get`/`Reflect.apply`.",
    },
    schema: [],
    messages: {
      dataTaggedError:
        "Declare expected failures with `Schema.TaggedError<Self>()(tag, fields)`, which validates and serializes its fields.",
      schemaAny:
        "Accept `Schema.Unknown` and decode it to a named schema instead of `Schema.Any`.",
      promiseRace: "Race Effects with `Effect.race` or `Effect.raceAll`.",
      reflectGet:
        "Read the property directly, or decode the value with `Schema`.",
      reflectApply: "Call the function directly.",
    },
  },
  createOnce(context) {
    let effectFile = false
    const checkEffectMember = (node: ESTree.Node): void => {
      const ref = referencedEffectMember(context, node)
      const messageId =
        ref === undefined
          ? undefined
          : EFFECT_MEMBERS.get(`${ref.module}.${ref.member}`)
      if (messageId !== undefined) {
        context.report({ node, messageId })
      }
    }
    return {
      before: () => {
        effectFile = false
        return context.sourceCode.text.includes("effect")
      },
      Program: () => {
        effectFile = importsEffect(context)
      },
      Identifier: checkEffectMember,
      MemberExpression: (node) => {
        checkEffectMember(node)
        const messageId = effectFile
          ? globalMemberMessage(context, node)
          : undefined
        if (messageId !== undefined) {
          context.report({ node, messageId })
        }
      },
    }
  },
})
