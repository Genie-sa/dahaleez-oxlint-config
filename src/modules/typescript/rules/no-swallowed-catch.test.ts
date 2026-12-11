import { ruleTester } from "../../../../test/rule-tester.ts"
import { noSwallowedCatch } from "./no-swallowed-catch.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("no-swallowed-catch", noSwallowedCatch, {
  valid: [
    "export function a() { try { return run() } catch (error) { throw new WrappedError({ cause: error }) } }",
    "export function b() { try { run() } catch (error) { console.error(error); throw error } }",
    {
      name: "a logged fallback is a reported failure",
      code: "export function c() { try { return read() } catch (error) { logger.warn('load failed', error); return null } }",
    },
    "export function d() { try { return parse() } catch { return fallback() } }",
    "export function e() { try { return parse() } catch (error) { lastError = error } }",
    {
      name: "a bare empty block is eslint/no-empty's",
      code: "export function f() { try { return parse() } catch {} }",
    },
    "export function g() { try { return parse() } catch { if (strict) throw new ParseError(); return null } }",
    {
      name: "a predicate answers false on failure",
      code: "export const isUrl = (text: string) => { try { new URL(text); return true } catch { return false } }",
    },
    {
      name: "a function whose contract already returns the sentinel",
      code: "export const find = (key: string) => { if (key === '') return null; try { return lookup(key) } catch { return null } }",
    },
    {
      name: "a fallible name promises absence",
      code: "export const tryParse = (text: string) => { try { return JSON.parse(text) } catch { return undefined } }",
    },
    {
      name: "an OrEmpty name promises the fallback",
      code: "export const readOrEmpty = (path: string) => { try { return read(path) } catch { return '' } }",
    },
    {
      name: "best-effort cleanup in a finally",
      code: "export async function h() { try { return await work() } finally { try { await conn.end() } catch { return } } }",
    },
    {
      name: "best-effort cleanup in a teardown function",
      code: "export const dispose = () => { try { socket.destroy() } catch { console.warn('already closed') } }",
    },
    {
      name: "a local named console is not the logger",
      code: "const console = { error: (value: unknown) => store.push(value) }\nexport function i() { try { run() } catch (error) { console.error(error) } }",
    },
    "export function j() { let ok = true; try { run() } catch { ok = false } return ok }",
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    {
      code: "export function a() { try { run() } catch (error) { console.error(error) } }",
      errors: [{ messageId: "logOnly" }],
    },
    {
      code: "export function b() { try { run() } catch (error) { logger.warn({ error }); this.log.info('failed') } }",
      errors: [{ messageId: "logOnly" }],
    },
    {
      code: "export function c() { try { run() } catch {\n  // nothing to do\n} }",
      errors: [{ messageId: "empty" }],
    },
    ...[
      ["null", "null"],
      ["undefined", "undefined"],
      ["[]", "[]"],
      ["{}", "{}"],
      ["false", "false"],
      ['""', '""'],
      ["void 0", "void 0"],
    ].map(([value, shown]) => ({
      code: `export function load() { try { return read() } catch { return ${value} } }`,
      errors: [{ messageId: "sentinel", data: { value: shown } }],
    })),
    {
      name: "a bare return",
      code: "export function load() { try { run() } catch { return } }",
      errors: [{ messageId: "sentinel", data: { value: "undefined" } }],
    },
    {
      name: "an unread error binding is not recorded",
      code: "export function load() { try { return read() } catch (error) { cleanup(); return null } }",
      errors: [{ messageId: "sentinel", data: { value: "null" } }],
    },
    {
      name: "the inner catch of a nested try",
      code: "export function load() { try { run() } catch (error) { try { retry() } catch { return null } throw error } }",
      errors: [{ messageId: "sentinel", data: { value: "null" } }],
    },
  ].map((test) => ({ ...test, filename })),
})
