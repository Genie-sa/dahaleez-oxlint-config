import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferSchemaTaggedUnion } from "./prefer-schema-tagged-union.ts"

const filename = "packages/core/src/x.ts"
const effect = 'import { Schema } from "effect"\n'

ruleTester("ts").run("prefer-schema-tagged-union", preferSchemaTaggedUnion, {
  valid: [
    ...[
      'type One = { readonly _tag: "Only"; readonly value: number } | undefined',
      'type Single = { readonly _tag: "idle" }',
      'type Lone = { _tag: "tool-call"; id: string } | string | undefined',
      'const state: { _tag: "idle" } = { _tag: "idle" }',
      'type Empty = { _tag: "" } | { _tag: "" }',
      "type Named = Ok | Err",
      'type Loose = { _tag: string } | { _tag: "Err" }',
      'type Kinds = { kind: "Ok" } | { kind: "Err" }',
      "const Result = Schema.TaggedUnion({ Ok: { value: Schema.Number }, Err: { error: Schema.String } })",
    ].map((code) => `${effect}${code}`),
    'type Result = { readonly _tag: "Ok" } | { readonly _tag: "Err" }',
    `const Schema = { TaggedUnion: (cases: unknown) => cases }
     type Result = { readonly _tag: "Ok" } | { readonly _tag: "Err" }`,
  ].map((code) => ({ code, filename })),
  invalid: [
    ...[
      'type Result = { readonly _tag: "Ok"; readonly value: number } | { readonly _tag: "Err"; readonly error: string }',
      'type Quoted = { "_tag": "Ok" } | { "_tag": "Err" } | undefined',
      'const handle = (event: { _tag: "Opened" } | { _tag: "Closed"; code: number }) => event',
      'type Wire = { _tag: "regular" } | { _tag: "interjection" }',
      'type Part = { readonly _tag: "tool-call"; id: string } | { readonly _tag: "text-delta"; text: string }',
    ].map((code) => `${effect}${code}`),
    `import * as E from "effect"
     type Overlay = { _tag: "none" } | { _tag: "picker"; index: number } | undefined`,
    `import type { Schema as S } from "effect/Schema"
     type Overlay = { _tag: "none" } | { _tag: "picker"; index: number }`,
  ].map((code) => ({ code, filename, errors: [{ messageId: "taggedUnion" }] })),
})
