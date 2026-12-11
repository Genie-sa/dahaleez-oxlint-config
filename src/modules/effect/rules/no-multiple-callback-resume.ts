import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import { isFunctionNode, unwrapExpression } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { variableOf } from "../../../lib/scope.ts"
import { firstParameterVariables } from "../internal/references.ts"

const CALLBACK = new Set(["callback"])

/** Whether `resume` may already have run on a way out of a statement; `undefined` when there is no such way out. */
type Exit = boolean | undefined

/** The ways out of a statement: falling through to the next one, `break` and `continue`. */
interface Flow {
  readonly fall: Exit
  readonly breaks: Exit
  readonly continues: Exit
}

const ENDS: Flow = { fall: undefined, breaks: undefined, continues: undefined }

const falls = (resumed: boolean): Flow => ({ ...ENDS, fall: resumed })

const joinExit = (left: Exit, right: Exit): Exit =>
  left === undefined && right === undefined
    ? undefined
    : left === true || right === true

const join = (left: Flow, right: Flow): Flow => ({
  fall: joinExit(left.fall, right.fall),
  breaks: joinExit(left.breaks, right.breaks),
  continues: joinExit(left.continues, right.continues),
})

const registerFunction = (
  argument: ESTree.Argument | undefined
): FunctionNode | undefined => {
  if (argument === undefined || argument.type === "SpreadElement") {
    return undefined
  }
  const node = unwrapExpression(argument)
  return isFunctionNode(node) ? node : undefined
}

interface ResumeScan {
  readonly context: Context
  readonly continuation: Variable
  readonly reported: Set<ESTree.Node>
}

const isResume = (
  scan: ResumeScan,
  node: ESTree.Node | null | undefined
): boolean => {
  const call =
    node === null || node === undefined ? undefined : unwrapExpression(node)
  return (
    call?.type === "CallExpression" &&
    call.callee.type === "Identifier" &&
    variableOf(scan.context, call.callee) === scan.continuation
  )
}

const resumeAt = (
  scan: ResumeScan,
  node: ESTree.Node,
  resumed: boolean
): Flow => {
  if (resumed && !scan.reported.has(node)) {
    scan.reported.add(node)
    scan.context.report({ node, messageId: "multipleResume" })
  }
  return falls(true)
}

const sequence = (
  scan: ResumeScan,
  statements: ReadonlyArray<ESTree.Statement | ESTree.Directive>,
  resumed: boolean
): Flow => {
  let current = resumed
  let breaks: Exit
  let continues: Exit
  for (const statement of statements) {
    const flow = step(scan, statement, current)
    breaks = joinExit(breaks, flow.breaks)
    continues = joinExit(continues, flow.continues)
    if (flow.fall === undefined) {
      return { fall: undefined, breaks, continues }
    }
    current = flow.fall
  }
  return { fall: current, breaks, continues }
}

const loop = (
  scan: ResumeScan,
  body: ESTree.Statement,
  resumed: boolean
): Flow => {
  const first = step(scan, body, resumed)
  const again = resumed || first.fall === true || first.continues === true
  const second = again === resumed ? first : step(scan, body, again)
  return falls(
    resumed ||
      first.fall === true ||
      first.breaks === true ||
      second.fall === true ||
      second.breaks === true
  )
}

const tryFlow = (
  scan: ResumeScan,
  statement: ESTree.TryStatement,
  resumed: boolean
): Flow => {
  const attempt = join(
    step(scan, statement.block, resumed),
    statement.handler === null
      ? ENDS
      : step(scan, statement.handler.body, resumed)
  )
  if (statement.finalizer === null) {
    return attempt
  }
  const final = step(scan, statement.finalizer, attempt.fall === true)
  return final.fall === undefined
    ? final
    : {
        ...attempt,
        fall: attempt.fall === undefined ? undefined : final.fall,
      }
}

const switchFlow = (
  scan: ResumeScan,
  statement: ESTree.SwitchStatement,
  resumed: boolean
): Flow => {
  let flow = statement.cases.some((branch) => branch.test === null)
    ? ENDS
    : falls(resumed)
  let incoming = resumed
  for (const branch of statement.cases) {
    const result = sequence(scan, branch.consequent, incoming)
    flow = join(flow, {
      fall: joinExit(result.fall, result.breaks),
      breaks: undefined,
      continues: result.continues,
    })
    incoming = resumed || result.fall === true
  }
  return flow
}

const step = (
  scan: ResumeScan,
  statement: ESTree.Statement | ESTree.Directive,
  resumed: boolean
): Flow => {
  switch (statement.type) {
    case "ExpressionStatement":
      return isResume(scan, statement.expression)
        ? resumeAt(scan, unwrapExpression(statement.expression), resumed)
        : falls(resumed)
    case "ReturnStatement":
      if (isResume(scan, statement.argument) && statement.argument !== null) {
        resumeAt(scan, unwrapExpression(statement.argument), resumed)
      }
      return ENDS
    case "ThrowStatement":
      return ENDS
    case "BreakStatement":
      return { ...ENDS, breaks: resumed }
    case "ContinueStatement":
      return { ...ENDS, continues: resumed }
    case "BlockStatement":
      return sequence(scan, statement.body, resumed)
    case "IfStatement":
      return join(
        step(scan, statement.consequent, resumed),
        statement.alternate === null
          ? falls(resumed)
          : step(scan, statement.alternate, resumed)
      )
    case "LabeledStatement":
      return step(scan, statement.body, resumed)
    case "TryStatement":
      return tryFlow(scan, statement, resumed)
    case "SwitchStatement":
      return switchFlow(scan, statement, resumed)
    case "WhileStatement":
    case "DoWhileStatement":
    case "ForStatement":
    case "ForInStatement":
    case "ForOfStatement":
      return loop(scan, statement.body, resumed)
    default:
      return falls(resumed)
  }
}

const analyzeRegister = (scan: ResumeScan, register: FunctionNode): void => {
  const { body } = register
  if (body?.type === "BlockStatement") {
    sequence(scan, body.body, false)
  }
}

export const noMultipleCallbackResume: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow calling an `Effect.callback` continuation more than once on one path.",
    },
    schema: [],
    messages: {
      multipleResume:
        "Resume an `Effect.callback` once per path: `return` after this branch's `resume`, or move the calls into exclusive `if`/`else` branches. Effect ignores every resume after the first.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!isEffectMember(context, node.callee, "Effect", CALLBACK)) {
          return
        }
        const register = registerFunction(node.arguments[0])
        if (register?.params[0]?.type !== "Identifier") {
          return
        }
        const [continuation] = firstParameterVariables(context, register)
        if (continuation !== undefined) {
          analyzeRegister(
            { context, continuation, reported: new Set() },
            register
          )
        }
      },
    }
  },
})
