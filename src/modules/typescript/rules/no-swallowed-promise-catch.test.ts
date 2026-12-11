import { ruleTester } from "../../../../test/rule-tester.ts"
import { noSwallowedPromiseCatch } from "./no-swallowed-promise-catch.ts"

const filename = "packages/core/src/x.ts"
const errors = [{ messageId: "promiseCatch" }]

ruleTester("ts").run("no-swallowed-promise-catch", noSwallowedPromiseCatch, {
  valid: [
    "export const a = load().catch((error: unknown) => { logger.warn({ error }); return undefined })",
    "export const b = load().catch((error: unknown) => error)",
    "export const c = load().then((x) => x)",
    "export const d = load().catch(handleLoadError)",
    "export const e = load().catch(() => fallback())",
    {
      name: "a rejection handler that reports",
      code: "export const f = load().then((x) => x, (error: unknown) => report(error))",
    },
    "export async function run() { try { return await work() } finally { await conn.end().catch(() => undefined) } }",
    "export class Pool { async disposeAll() { await pool.end().catch(() => {}) } }",
    "export function teardown() { return server.close().catch(noop) }",
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    "export const a = load().catch(() => undefined)",
    "export const b = load().catch((_e) => {})",
    "export const d = load().then((x) => x, () => [])",
    "export const e = load().catch(() => ({}))",
    "export const f = load().catch(() => void 0)",
    "export const g = load().catch(() => false)",
    "export const h = load().catch(function () { return })",
    "export const i = load().catch(() => { return null })",
    "export const j = load().catch(noop)",
    "export const k = load().catch(ignore)",
    "const swallow = () => undefined\nexport const l = load().catch(swallow)",
    "export const m = load()?.catch(() => null)",
    "export const n = load().catch(() => 0)",
  ].map((code) => ({ code, filename, errors })),
})
