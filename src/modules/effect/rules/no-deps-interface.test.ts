import { ruleTester } from "../../../../test/rule-tester.ts"
import { noDepsInterface } from "./no-deps-interface.ts"

const effect = 'import { Effect } from "effect"\n'
const depsBag = [{ messageId: "depsBag" }]

ruleTester("ts").run("no-deps-interface", noDepsInterface, {
  valid: [
    `import { Context, Effect } from "effect"
     export class Clock2 extends Context.Service<Clock2, { readonly now: () => Effect.Effect<number> }>()("acme/Clock2") {}`,
    `${effect}export type ServerPort = number`,
    `${effect}export type ServerPort = 3000 | 8080`,
    `${effect}export interface ServerPort { readonly host: string; readonly port: number }`,
    `${effect}export type HttpPort = Readonly<{ readonly port: number }>`,
    `${effect}export interface RunOptions { readonly attempts: number }`,
    `${effect}import type { RunOptions } from "./options.ts"
     export const run = (options: RunOptions) => options`,
    `${effect}export const run = (deps: WorkerDeps) => deps`,
    "export interface WorkerDeps { readonly db: unknown }",
    `import { Effect } from "effects"
     export interface WorkerDeps { readonly db: unknown }`,
  ],
  invalid: [
    `${effect}export interface WorkerDeps { readonly db: unknown }`,
    `${effect}export type RuntimeFactories = { readonly makeQueue: () => unknown }`,
    `${effect}interface GitHubPort { readonly getPr: (n: number) => Promise<unknown> }`,
    `${effect}interface ServerPort { readonly host: string; listen(): void }`,
    `${effect}interface ConfigPort extends Base { readonly port: number }`,
    `${effect}export type RunnerDeps = Readonly<{ readonly db: unknown }>`,
    `${effect}export type ControlPlaneDeps = IntakeDeps & PublicationDeps`,
    `import * as E from "effect"
     interface WorkerDeps { readonly db: unknown }
     export const run = (deps: WorkerDeps) => deps`,
    `${effect}import type { RunnerDeps } from "./runner.ts"
     export class Runner { constructor(private readonly deps: RunnerDeps) {} }`,
    `${effect}import type { RunnerDeps } from "./runner.ts"
     export const run = (deps: Readonly<RunnerDeps>) => deps`,
    `${effect}import type * as D from "./runner.ts"
     export const run = (deps: D.RunnerDeps) => deps`,
  ]
    .map((code) => ({ code, errors: depsBag }))
    .concat([
      {
        code: `${effect}import type { RunnerCollaborators, WorkerDeps } from "./worker.ts"
               export function run({ db }: WorkerDeps, collaborators: RunnerCollaborators = defaults) { return [db, collaborators] }`,
        errors: [...depsBag, ...depsBag],
      },
    ]),
})
