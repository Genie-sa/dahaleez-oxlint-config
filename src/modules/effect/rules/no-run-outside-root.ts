import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { referencedEffectMember } from "../internal/references.ts"

type MessageId = "runEffect" | "makeRuntime" | "installConfigProvider"

const reporting = (
  members: ReadonlyArray<string>,
  messageId: MessageId
): ReadonlyMap<string, MessageId> =>
  new Map(members.map((member): [string, MessageId] => [member, messageId]))

const BANNED: ReadonlyMap<string, ReadonlyMap<string, MessageId>> = new Map([
  [
    "Effect",
    reporting(
      [
        "runCallback",
        "runCallbackWith",
        "runFork",
        "runForkWith",
        "runPromise",
        "runPromiseExit",
        "runPromiseExitWith",
        "runPromiseWith",
        "runSync",
        "runSyncExit",
        "runSyncExitWith",
        "runSyncWith",
      ],
      "runEffect"
    ),
  ],
  ["ManagedRuntime", reporting(["make"], "makeRuntime")],
  [
    "ConfigProvider",
    reporting(["fromEnv", "fromDotEnv", "fromDir"], "installConfigProvider"),
  ],
])

/**
 * Run sites belong to the composition root and to Promise zones; the entry
 * turns this rule off there through its `roots` and `promiseZones` options.
 */
export const noRunOutsideRoot: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow running Effects, building a `ManagedRuntime` and reading the process environment into a `ConfigProvider` outside the composition root.",
    },
    schema: [],
    messages: {
      runEffect:
        "Return the Effect instead of running it with `{{member}}`; the composition root (or a Promise zone that hands it to a Promise host) runs it once.",
      makeRuntime:
        "Build the `ManagedRuntime` once, in the composition root, and pass it to the code that needs it.",
      installConfigProvider:
        "Read settings through `Config`; install `ConfigProvider.{{member}}` once, in the composition root.",
    },
  },
  createOnce(context) {
    const check = (node: ESTree.Node): void => {
      const ref = referencedEffectMember(context, node)
      const messageId =
        ref === undefined ? undefined : BANNED.get(ref.module)?.get(ref.member)
      if (ref !== undefined && messageId !== undefined) {
        context.report({ node, messageId, data: { member: ref.member } })
      }
    }
    return {
      before: () => context.sourceCode.text.includes("effect"),
      Identifier: check,
      MemberExpression: check,
    }
  },
})
