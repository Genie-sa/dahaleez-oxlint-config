import { ruleTester } from "../../../../test/rule-tester.ts"
import { noExportedDecoder } from "./no-exported-decoder.ts"

const filename = "packages/core/src/x.ts"
const schema = 'import { Schema } from "effect"\n'

ruleTester("ts").run("no-exported-decoder", noExportedDecoder, {
  valid: [
    `${schema}const decodeUser = Schema.decodeUnknownEffect(User)
     export const parseUser = (input: unknown) => decodeUser(input)`,
    `${schema}export const User = Schema.Struct({ id: Schema.String })`,
    `${schema}const decode = Schema.decodeUnknownSync(Config)`,
    `${schema}export const isUser = Schema.is(User)`,
    `${schema}const parseJob = (input: unknown) => Schema.decodeUnknownExit(Job)(input)
     export { parseJob }`,
    `${schema}export { decodeJob } from "./job.ts"`,
    `${schema}export default function parse(input: unknown) { return Schema.decodeUnknownSync(Job)(input) }`,
    `const Schema = { decodeUnknownSync: (schema: unknown) => schema }
     export const decodeUser = Schema.decodeUnknownSync(User)`,
    `import { Schema } from "./local-schema.ts"
     export const decodeUser = Schema.decodeUnknownSync(User)`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `${schema}export const decodeUser = Schema.decodeUnknownEffect(User)`,
      errors: [
        { messageId: "exportedDecoder", data: { suggested: "parseUser" } },
      ],
    },
    {
      code: `${schema}export const encodeRun = Schema.encodeSync(Run)`,
      errors: [
        { messageId: "exportedDecoder", data: { suggested: "serializeRun" } },
      ],
    },
    {
      code: `${schema}export const decodeRun = Schema.decodeUnknownPromise(Run)`,
      errors: [
        { messageId: "exportedDecoder", data: { suggested: "parseRun" } },
      ],
    },
    {
      code: `${schema}const decodeJob = Schema.decodeExit(Job)
     export { decodeJob }`,
      errors: [
        { messageId: "exportedDecoder", data: { suggested: "parseJob" } },
      ],
    },
    {
      code: `${schema}const decodeJob = Schema.decodeResult(Job)
     export { decodeJob as readJob }`,
      errors: [
        { messageId: "exportedDecoder", data: { suggested: "readJob" } },
      ],
    },
    {
      code: `${schema}const codec = Schema.encodeUnknownOption(Job)
     export const encodeJob = codec`,
      errors: [
        { messageId: "exportedDecoder", data: { suggested: "serializeJob" } },
      ],
    },
    {
      code: `${schema}export default Schema.decodeUnknownSync(Job)`,
      errors: [{ messageId: "exportedDecoder", data: { suggested: "parse" } }],
    },
    {
      code: `${schema}const decodeJob = Schema.decodeUnknownSync(Job)
     export default decodeJob`,
      errors: [{ messageId: "exportedDecoder", data: { suggested: "parse" } }],
    },
    {
      code: `import { decodeUnknownOption } from "effect/Schema"
     export const readConfig = decodeUnknownOption(Config)`,
      errors: [
        { messageId: "exportedDecoder", data: { suggested: "readConfig" } },
      ],
    },
    {
      code: `import { Schema as S } from "effect"
     export const decodeUser = S.decodeUnknownSync(User)`,
      errors: [{ messageId: "exportedDecoder" }],
    },
    {
      code: `import * as E from "effect"
     export const decodeUser = E.SchemaParser.decodeUnknownEffect(User)`,
      errors: [{ messageId: "exportedDecoder" }],
    },
  ].map((test) => ({ ...test, filename })),
})
