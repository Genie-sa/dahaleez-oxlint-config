import { ruleTester } from "../../../../test/rule-tester.ts"
import { noLegacyApi } from "./no-legacy-api.ts"

const imports = 'import { Data, Effect, Schema } from "effect"\n'

ruleTester().run("no-legacy-api", noLegacyApi, {
  valid: [
    `${imports}export class NotFound extends Schema.TaggedError<NotFound>()("NotFound", { id: Schema.String }) {}\n`,
    `${imports}export const Payload = Schema.Unknown\n`,
    `${imports}export const winner = Effect.race(left, right)\n`,
    `${imports}export const point = Data.struct({ x: 1 })\n`,
    "export const winner = Promise.race([left, right])\n",
    "export const value = Reflect.get(target, key)\n",
    `${imports}const Promise = { race: (values: unknown) => values }\nexport const winner = Promise.race([left, right])\n`,
    `${imports}const Reflect = { get: (value: unknown) => value }\nexport const value = Reflect.get(target)\n`,
    'const Data = { TaggedError: (tag: string) => tag }\nexport const tag = Data.TaggedError("NotFound")\n',
    `${imports}export const keys = Reflect.ownKeys(target)\n`,
  ],
  invalid: [
    {
      code: `${imports}export class NotFound extends Data.TaggedError("NotFound")<{ readonly id: string }> {}\n`,
      errors: [{ messageId: "dataTaggedError" }],
    },
    {
      code: 'import { TaggedError } from "effect/Data"\nexport class NotFound extends TaggedError("NotFound")<{}> {}\n',
      errors: [{ messageId: "dataTaggedError" }],
    },
    {
      code: 'import * as E from "effect"\nexport class NotFound extends E.Data.TaggedError("NotFound")<{}> {}\n',
      errors: [{ messageId: "dataTaggedError" }],
    },
    {
      code: 'import { Schema as S } from "effect"\nexport const Payload = S.Struct({ body: S.Any })\n',
      errors: [{ messageId: "schemaAny" }],
    },
    {
      code: `${imports}export const winner = Promise.race([left, right])\n`,
      errors: [{ messageId: "promiseRace" }],
    },
    {
      code: `${imports}export const value = Reflect.get(target, key)\n`,
      errors: [{ messageId: "reflectGet" }],
    },
    {
      code: `${imports}export const value = Reflect["apply"](fn, undefined, [])\n`,
      errors: [{ messageId: "reflectApply" }],
    },
  ],
})
