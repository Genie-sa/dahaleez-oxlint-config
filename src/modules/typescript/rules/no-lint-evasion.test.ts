import { ruleTester } from "../../../../test/rule-tester.ts"
import { noLintEvasion } from "./no-lint-evasion.ts"

const filename = "packages/core/src/x.ts"
const effect = 'import { Option, Schema } from "effect"\n'

ruleTester("ts").run("no-lint-evasion", noLintEvasion, {
  valid: [
    `${effect}export const value = Option.getOrUndefined(found)`,
    `${effect}export const value = Option.getOrElse(Option.none(), () => 0)`,
    `${effect}export const value = Option.getOrUndefined(Option.some(1))`,
    `${effect}export type Decoded = Schema.Schema.Type<typeof Payload>`,
    `${effect}export type Encoded = Schema.Codec.Encoded<typeof Schema.Unknown>`,
    `${effect}export const unknownSchema = Schema.Unknown`,
    `const Option = { getOrUndefined: (x: number) => x, none: () => 0 }
     export const local = Option.getOrUndefined(Option.none())`,
    `import { Schema } from "./local-effect-schema"
     export type Local = Schema.Schema.Type<typeof Schema.Unknown>`,
  ].map((code) => ({ code, filename })),
  invalid: [
    ...[
      `${effect}export const missing = Option.getOrUndefined(Option.none())`,
      `import { Option as O } from "effect"
       export const missing = O.getOrUndefined(O.none())`,
      `import * as Opt from "effect/Option"
       export const missing = Opt.getOrUndefined(Opt.none())`,
    ].map((code) => ({
      code,
      errors: [
        {
          messageId: "nullishSpelling",
          data: { getter: "getOrUndefined", value: "undefined" },
        },
      ],
    })),
    {
      code: `import { getOrNull, none } from "effect/Option"
       export const missing = getOrNull(none())`,
      errors: [
        {
          messageId: "nullishSpelling",
          data: { getter: "getOrNull", value: "null" },
        },
      ],
    },
    ...[
      `${effect}export type Anything = Schema.Schema.Type<typeof Schema.Unknown>`,
      `${effect}export type Anything = typeof Schema.Unknown.Type`,
      `import { Schema as S } from "effect"
       export const f = (input: S.Schema.Type<typeof S.Unknown>) => input`,
      `import type { Schema } from "effect"
       export type Anything = Schema.Schema.Type<typeof Schema.Unknown>`,
      `import type * as E from "effect"
       export type Anything = typeof E.Schema.Unknown.Type`,
      `import type { Unknown } from "effect/Schema"
       export type Anything = typeof Unknown.Type`,
    ].map((code) => ({ code, errors: [{ messageId: "unknownSpelling" }] })),
  ].map((test) => ({ ...test, filename })),
})
