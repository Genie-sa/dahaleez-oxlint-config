import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  calleeName,
  staticMemberName,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { stringListOption } from "../../../lib/options.ts"
import { isGlobalNamed, variableOf } from "../../../lib/scope.ts"

const TRANSACTION_METHODS: ReadonlyArray<string> = [
  "transaction",
  "withTransaction",
]

const HTTP_CLIENT_CALLS: ReadonlySet<string> = new Set([
  "del",
  "execute",
  "get",
  "head",
  "options",
  "patch",
  "post",
  "put",
  "query",
])

interface Network {
  readonly transactionMethods: ReadonlySet<string>
  readonly services: ReadonlySet<string>
  readonly functions: ReadonlySet<string>
  readonly receivers: ReadonlySet<string>
}

type OptionKey =
  | "transactionMethods"
  | "networkServices"
  | "networkFunctions"
  | "networkReceivers"

const DEFAULT_NETWORK: Network = {
  transactionMethods: new Set(TRANSACTION_METHODS),
  services: new Set(),
  functions: new Set(),
  receivers: new Set(),
}

const networkOf = (context: Context): Network => {
  const stringsAt = (key: OptionKey): ReadonlyArray<string> =>
    stringListOption(context, key) ?? []
  return {
    transactionMethods: new Set([
      ...TRANSACTION_METHODS,
      ...stringsAt("transactionMethods"),
    ]),
    services: new Set(stringsAt("networkServices")),
    functions: new Set(stringsAt("networkFunctions")),
    receivers: new Set(stringsAt("networkReceivers")),
  }
}

const NAME_LIST = {
  type: "array",
  items: { type: "string" },
  uniqueItems: true,
}

/** `octokit` in `octokit.rest.pulls.get`. */
const rootReceiver = (
  callee: ESTree.Node
): ESTree.IdentifierReference | undefined => {
  let object =
    callee.type === "MemberExpression" ? unwrapChain(callee.object) : undefined
  while (object?.type === "MemberExpression") {
    object = unwrapChain(object.object)
  }
  return object?.type === "Identifier" ? object : undefined
}

/** The service a `yield*` acquires, through a `.pipe(…)` on its result: `(yield* HttpClient.HttpClient).pipe(…)`. */
const yieldedService = (
  node: ESTree.Node | null | undefined
): ESTree.YieldExpression | undefined => {
  if (node === null || node === undefined) {
    return undefined
  }
  const expression = unwrapExpression(node)
  if (expression.type === "YieldExpression") {
    return expression.delegate ? expression : undefined
  }
  return expression.type === "CallExpression" &&
    expression.callee.type === "MemberExpression" &&
    staticMemberName(expression.callee) === "pipe"
    ? yieldedService(expression.callee.object)
    : undefined
}

type ServiceKind = "http" | "custom"

export const noNetworkInTransaction: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow network calls (`fetch`, `HttpClient` and configured clients) inside a database transaction.",
    },
    schema: [
      {
        type: "object",
        properties: {
          transactionMethods: NAME_LIST,
          networkServices: NAME_LIST,
          networkFunctions: NAME_LIST,
          networkReceivers: NAME_LIST,
        },
        additionalProperties: false,
      },
    ],
    messages: {
      networkInTransaction:
        "Move `{{callee}}` out of the transaction: call it before the transaction starts, or record the intent inside it and make the call after commit. A transaction holds its connection and row locks for the call's whole latency and cannot roll the call back.",
    },
  },
  createOnce(context) {
    let network = DEFAULT_NETWORK

    const isTransactionMethod = (node: ESTree.Node): boolean => {
      const unwrapped = unwrapChain(node)
      const name =
        unwrapped.type === "Identifier"
          ? unwrapped.name
          : staticMemberName(unwrapped)
      return name !== undefined && network.transactionMethods.has(name)
    }

    /** `eff.pipe(a, sql.withTransaction, b)` runs `eff` and `a` inside the transaction, `b` after it. */
    const insidePipedTransaction = (
      pipe: ESTree.CallExpression,
      child: ESTree.Node
    ): boolean => {
      if (
        pipe.callee.type !== "MemberExpression" ||
        staticMemberName(pipe.callee) !== "pipe"
      ) {
        return false
      }
      const boundary = pipe.arguments.findIndex((stage) =>
        isTransactionMethod(stage)
      )
      if (boundary === -1) {
        return false
      }
      return (
        child === pipe.callee ||
        pipe.arguments.slice(0, boundary).some((argument) => argument === child)
      )
    }

    const insideTransaction = (node: ESTree.Node): boolean => {
      let child: ESTree.Node = node
      for (let parent = node.parent; parent !== null; parent = parent.parent) {
        if (
          parent.type === "CallExpression" &&
          ((parent.arguments.some((argument) => argument === child) &&
            isTransactionMethod(parent.callee)) ||
            insidePipedTransaction(parent, child))
        ) {
          return true
        }
        child = parent
      }
      return false
    }

    const serviceKind = (
      yielded: ESTree.YieldExpression
    ): ServiceKind | undefined => {
      const { argument } = yielded
      if (argument === null) {
        return undefined
      }
      const ref = effectRef(context, argument)
      if (ref?.module === "HttpClient" && ref.member === "HttpClient") {
        return "http"
      }
      const unwrapped = unwrapExpression(argument)
      const name =
        unwrapped.type === "Identifier"
          ? unwrapped.name
          : staticMemberName(unwrapped)
      return name !== undefined && network.services.has(name)
        ? "custom"
        : undefined
    }

    /** A call on a client acquired outside every transaction: `const client = yield* HttpClient.HttpClient`, then `client.get(…)`. */
    const isAcquiredClientCall = (callee: ESTree.Node): boolean => {
      const receiver = rootReceiver(callee)
      const declarator =
        receiver === undefined
          ? undefined
          : variableOf(context, receiver)?.defs[0]?.node
      if (declarator?.type !== "VariableDeclarator") {
        return false
      }
      const yielded = yieldedService(declarator.init)
      const kind = yielded === undefined ? undefined : serviceKind(yielded)
      if (kind === undefined || insideTransaction(declarator)) {
        return false
      }
      const method = staticMemberName(callee)
      return (
        kind === "custom" ||
        (method !== undefined && HTTP_CLIENT_CALLS.has(method))
      )
    }

    const isNetworkCall = (call: ESTree.CallExpression): boolean => {
      const callee = unwrapChain(call.callee)
      if (
        isGlobalNamed(context, callee, "fetch") ||
        (callee.type === "MemberExpression" &&
          staticMemberName(callee) === "fetch" &&
          isGlobalNamed(context, callee.object, "globalThis"))
      ) {
        return true
      }
      const ref = effectRef(context, callee)
      if (ref?.module === "HttpClient" && HTTP_CLIENT_CALLS.has(ref.member)) {
        return true
      }
      const name = calleeName(call)
      if (name !== undefined && network.functions.has(name)) {
        return true
      }
      const receiver = rootReceiver(callee)
      return (
        (receiver !== undefined && network.receivers.has(receiver.name)) ||
        isAcquiredClientCall(callee)
      )
    }

    return {
      before() {
        network = networkOf(context)
      },
      CallExpression(node) {
        if (isNetworkCall(node) && insideTransaction(node)) {
          context.report({
            node,
            messageId: "networkInTransaction",
            data: { callee: context.sourceCode.getText(node.callee) },
          })
        }
      },
      YieldExpression(node) {
        if (
          node.delegate &&
          node.argument !== null &&
          serviceKind(node) !== undefined &&
          insideTransaction(node)
        ) {
          context.report({
            node,
            messageId: "networkInTransaction",
            data: { callee: context.sourceCode.getText(node.argument) },
          })
        }
      },
    }
  },
})
