import { ruleTester } from "../../../../test/rule-tester.ts"
import { noNetworkInTransaction } from "./no-network-in-transaction.ts"

const filename = "packages/core/src/x.ts"
const errors = [{ messageId: "networkInTransaction" }]

ruleTester("ts").run("no-network-in-transaction", noNetworkInTransaction, {
  valid: [
    `export async function sync(db: Db, n: number) {
       const pr = await fetch(\`/prs/\${n}\`)
       await db.transaction(async (tx) => { await tx.insert(prs).values(pr) })
     }`,
    "export const run = (db: Db) => db.transaction(async (tx) => { await tx.update(runs).set({ done: true }) })",
    `export const claim = (db: Db, fetch: (url: string) => Promise<void>) =>
       db.transaction(async () => { await fetch("https://example.test") })`,
    `const HttpClient = { get: (url: string) => url }
     export const claim = (db: Db) => db.transaction(async () => { HttpClient.get("/x") })`,
    `import { Effect } from "effect"
     import { HttpClient } from "effect/http"
     export const sync = Effect.gen(function* () {
       const client = yield* HttpClient.HttpClient
       const sql = yield* Sql
       const body = yield* client.get("https://x.test")
       yield* sql.withTransaction(sql\`INSERT INTO t VALUES (\${body})\`)
     })`,
    `import { Effect } from "effect"
     import { HttpClient } from "effect/http"
     export const sync = (sql: Sql, write: Effect.Effect<void>) =>
       write.pipe(sql.withTransaction, Effect.andThen(HttpClient.post("https://x.test/notify")))`,
    `import { Effect } from "effect"
     import { HttpClient } from "effect/http"
     export const sync = Effect.gen(function* () {
       const client = yield* HttpClient.HttpClient
       yield* sql.withTransaction(Effect.sync(() => client.pipe(HttpClient.filterStatusOk)))
     })`,
    'export const claim = (db: Db) => db.transaction(async () => { await octokit.request("GET /x") })',
    "export const claim = (db: Db) => db.transaction(async () => { await fetchPr(1) })",
    'export const claim = (db: Db) => db.withTx(async () => { await fetch("https://x.test") })',
    {
      code: `import { Effect } from "effect"
             export const claim = (sql: Sql) => sql.withTransaction(Effect.gen(function* () { const gh = yield* GitHubApi; yield* gh.getPr(1) }))`,
      options: [{ networkServices: ["LinearApi"] }],
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    {
      code: 'export const claim = (db: Db) => db.transaction(async () => { await fetch("https://x.test") })',
      errors,
    },
    {
      code: 'export const claim = (db: Db) => db.transaction(async () => { await globalThis.fetch("https://x.test") })',
      errors,
    },
    {
      code: `import { Effect } from "effect"
             import { HttpClient } from "effect/http"
             export const claim = (sql: Sql) => sql.withTransaction(Effect.gen(function* () {
               const client = yield* HttpClient.HttpClient
               yield* client.get("https://x.test")
             }))`,
      errors,
    },
    {
      code: `import { Effect } from "effect"
             import { HttpClient } from "effect/http"
             export const make = Effect.gen(function* () {
               const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
               const sql = yield* Sql
               return (id: string) => sql.withTransaction(Effect.gen(function* () {
                 yield* client.post(\`https://x.test/\${id}\`)
               }))
             })`,
      errors,
    },
    {
      code: `import { HttpClient as Http } from "effect/http"
             export const claim = (db: Db) => db.transaction(() => Http.get("https://x.test"))`,
      errors,
    },
    {
      code: `import * as Http from "effect/http"
             export const claim = (db: Db) => db.transaction(() => Http.HttpClient.execute(request))`,
      errors,
    },
    {
      code: `import { post } from "effect/http/HttpClient"
             export const claim = (sql: Sql) => post("https://x.test").pipe(sql.withTransaction)`,
      errors,
    },
    {
      code: `import { Effect } from "effect"
             export const claim = Effect.fn("claim")(function* () {
               const sql = yield* Database
               yield* sql.withTransaction(Effect.gen(function* () { const gh = yield* GitHubApi; yield* gh.getPr(1) }))
             })`,
      options: [{ networkServices: ["GitHubApi"] }],
      errors,
    },
    {
      code: `import { Effect } from "effect"
             export const make = Effect.gen(function* () {
               const gh = yield* GitHubApi
               return (sql: Sql) => sql.withTransaction(gh.getPr(1))
             })`,
      options: [{ networkServices: ["GitHubApi"] }],
      errors,
    },
    {
      code: "export const claim = (db: Db) => db.transaction(async () => { await fetchPr(1) })",
      options: [{ networkFunctions: ["fetchPr"] }],
      errors,
    },
    {
      code: "export const claim = (db: Db) => db.transaction(async () => { await octokit.rest.pulls.get({}) })",
      options: [{ networkReceivers: ["octokit"] }],
      errors,
    },
    {
      code: 'export const claim = (db: Db) => db.withTx(async () => { await fetch("https://x.test") })',
      options: [{ transactionMethods: ["withTx"] }],
      errors,
    },
  ].map((test) => ({ ...test, filename })),
})
