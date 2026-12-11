import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireForceKillAfter } from "./require-force-kill-after.ts"

const filename = "packages/core/src/x.ts"
const barrel = 'import { ChildProcess } from "effect/process"\n'
const kill = '{ forceKillAfter: "5 seconds" }'

ruleTester("ts").run("require-force-kill-after", requireForceKillAfter, {
  valid: [
    `${barrel}ChildProcess.make("git", ${kill})`,
    `${barrel}ChildProcess.make("git", ["status"], ${kill})`,
    `${barrel}ChildProcess.make({ cwd: "/app", forceKillAfter: "5 seconds" })\`ls -la\``,
    `${barrel}const options = ${kill}; ChildProcess.make("git", ["status"], options)`,
    `${barrel}const base = ${kill}; ChildProcess.make("git", ["status"], { ...base, cwd: "/app" })`,
    `${barrel}ChildProcess.make("git", ["status"], { ...options, cwd: "/app" })`,
    `${barrel}const forceKillAfter = "5 seconds"; ChildProcess.make("git", { forceKillAfter })`,
    `${barrel}const run = (options: object) => ChildProcess.make("git", ["status"], options)`,
    `${barrel}const run = (args: string[]) => ChildProcess.make("git", args)`,
    `${barrel}ChildProcess.make("git", ...rest)`,
    `${barrel}ChildProcess.make("sleep", { ["forceKillAfter"]: "5 seconds" })`,
    `${barrel}ChildProcess.make("sleep", ["9"], { [\`forceKillAfter\`]: "5 seconds" })`,
    'import * as ChildProcess from "effect/process/ChildProcess"\nChildProcess.make("git", { forceKillAfter: 5000 })',
    'const ChildProcess = { make: (cmd: string) => cmd }; ChildProcess.make("git")',
    'import { make } from "./local"\nmake("git")',
    `${barrel}const run = (ChildProcess: { make(cmd: string): void }) => ChildProcess.make("git")`,
  ].map((code) => ({ code, filename })),
  invalid: [
    ...[
      `${barrel}ChildProcess.make("git")`,
      `${barrel}ChildProcess.make("git", ["status"])`,
      `${barrel}ChildProcess.make("git", { cwd: "/app" })`,
      `${barrel}ChildProcess.make("sleep", { [key]: "5 seconds" })`,
      `${barrel}ChildProcess.make("sleep", { [\`force\${kill}\`]: "5 seconds" })`,
      `${barrel}ChildProcess.make("git", ["status"], { cwd: "/app" })`,
      `${barrel}ChildProcess.make({ cwd: "/app" })\`ls -la\``,
      `${barrel}const options = { cwd: "/app" }; ChildProcess.make("git", ["status"], options)`,
      `${barrel}const base = { cwd: "/app" }; ChildProcess.make("git", ["status"], { ...base })`,
      `${barrel}ChildProcess.make("git", ["status"], { killSignal: "SIGKILL" })`,
      'import * as CP from "effect/process/ChildProcess"\nCP.make("git", ["status"])',
      'import { make } from "effect/process/ChildProcess"\nmake("git")',
      'import * as P from "effect/process"\nP.ChildProcess.make("git")',
      'import { ChildProcess as CP } from "effect/process"\nCP.make("git", [])',
    ].map((code) => ({
      code,
      errors: [{ messageId: "missingForceKillAfter" }],
    })),
    ...[
      `${barrel}ChildProcess.make\`ls -la\``,
      'import { make as command } from "effect/process/ChildProcess"\ncommand`ls -la`',
    ].map((code) => ({ code, errors: [{ messageId: "templateForm" }] })),
  ].map((test) => ({ ...test, filename })),
})
