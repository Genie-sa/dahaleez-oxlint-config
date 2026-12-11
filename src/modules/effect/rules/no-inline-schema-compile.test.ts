import { ruleTester } from "../../../../test/rule-tester.ts"
import { noInlineSchemaCompile } from "./no-inline-schema-compile.ts"

const filename = "packages/core/src/x.ts"

const imports = `import { Schema } from "effect"
const StableLeaf = Schema.NonEmptyString
const StableUser = Schema.Struct({ id: Schema.Int, name: Schema.String })
const stableUserDecoder = Schema.decodeUnknownSync(StableUser)
let writableSchema = Schema.String
writableSchema = Schema.NonEmptyString`

ruleTester("ts").run("no-inline-schema-compile", noInlineSchemaCompile, {
  valid: [
    `${imports}
     export const reusableAdapter = (input: unknown) => stableUserDecoder(input)`,
    `${imports}
     export const immediateStableSchema = (input: unknown) => Schema.decodeUnknownSync(StableUser)(input)`,
    `${imports}
     export const schemaParameter = (schema: typeof StableUser, input: unknown) =>
       Schema.decodeUnknownSync(schema)(input)`,
    `${imports}
     export const functionLocalLiteral = (tag: "open" | "closed", input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ tag: Schema.Literal(tag) }))(input)`,
    `${imports}
     const StableSpreadFields = { inherited: Schema.String } as const
     export const spreadFields = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ ...StableSpreadFields, own: Schema.String }))(input)`,
    `${imports}
     const stableComputedKey = "computed" as const
     export const computedStructKey = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ [stableComputedKey]: Schema.String }))(input)`,
    `${imports}
     export const accessorStructField = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ get value() { return Schema.String } }))(input)`,
    `${imports}
     export const optionalAdapterCalls = (input: unknown) =>
       Schema.decodeUnknownSync?.(Schema.Struct({ optional: Schema.Boolean }))?.(input)`,
    `${imports}
     export const returnAdapter = () => Schema.decodeUnknownSync(Schema.Struct({ returned: Schema.String }))`,
    `${imports}
     export const moduleScopeInvocation = Schema.decodeUnknownSync(Schema.Struct({ once: Schema.String }))({ once: "value" })`,
    `${imports}
     export const directAssertion = (input: unknown) => {
       Schema.asserts(Schema.Struct({ asserted: Schema.String }), input)
       return input
     }`,
    `${imports}
     class StableModel extends Schema.Class<StableModel>("StableModel")({ value: Schema.String }) {}
     export const stableClassSchema = (input: unknown) => Schema.decodeUnknownSync(StableModel)(input)`,
    `${imports}
     const LocalSchema = { decodeUnknownSync: Schema.decodeUnknownSync, Struct: Schema.Struct }
     export const localSchemaLookalike = (input: unknown) =>
       LocalSchema.decodeUnknownSync(LocalSchema.Struct({ local: Schema.String }))(input)`,
    `${imports}
     export const shadowedSchemaAlias = (Schema: { decodeUnknownSync: Function; Struct: Function; String: unknown }, input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ shadowed: Schema.String }))(input)`,
    `${imports}
     import { defineRule as otherPackageDecode } from "@oxlint/plugins"
     export const otherPackageImport = (input: unknown) =>
       otherPackageDecode(Schema.Struct({ external: Schema.String }))(input)`,
    `${imports}
     const wrappedDecode = Schema.decodeUnknownSync
     export const reexportedWrapper = (input: unknown) =>
       wrappedDecode(Schema.Struct({ wrapped: Schema.String }))(input)`,
    `${imports}
     export const writableEnclosingBinding = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ writable: writableSchema }))(input)`,
    `${imports}
     const makeSchema = () => Schema.String
     export const arbitraryNestedCall = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ arbitrary: makeSchema() }))(input)`,
    `${imports}
     class SchemaOwner {
       readonly schema = Schema.String
       decode(input: unknown) {
         return Schema.decodeUnknownSync(Schema.Struct({ owned: this.schema }))(input)
       }
     }
     export const schemaOwner = new SchemaOwner()`,
    `${imports}
     export const awaitedSchemaLeaf = async (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ value: await Promise.resolve(Schema.String) }))(input)`,
    `${imports}
     export function* yieldedSchemaLeaf(input: unknown) {
       return Schema.decodeUnknownSync(Schema.Struct({ value: yield Schema.String }))(input)
     }`,
  ].map((code) => ({ code, filename })),
  invalid: [
    `import { Schema as RootSchema } from "effect"
     export const rootNamedNamespace = (input: unknown) =>
       RootSchema.decodeUnknownSync(RootSchema.Struct({ name: RootSchema.String }))(input)`,
    `import * as SchemaNamespace from "effect/Schema"
     export const schemaSubpathNamespace = (input: unknown) =>
       SchemaNamespace.is(SchemaNamespace.Array(SchemaNamespace.Number))(input)`,
    `import * as SchemaNamespace from "effect/Schema"
     import { decodeUnknownSync as directSchemaDecode } from "effect/Schema"
     export const directSchemaAdapterAlias = (input: unknown) =>
       directSchemaDecode(SchemaNamespace.Tuple([SchemaNamespace.String, SchemaNamespace.Number]))(input)`,
    `import { Schema, SchemaParser } from "effect"
     export const rootSchemaParserNamespace = (input: unknown) =>
       SchemaParser.decodeUnknownResult(Schema.Record(Schema.String, Schema.Int))(input)`,
    `import * as SchemaNamespace from "effect/Schema"
     import * as ParserNamespace from "effect/SchemaParser"
     export const parserSubpathNamespace = (input: unknown) =>
       ParserNamespace.encodeUnknownResult(SchemaNamespace.Literals(["open", "closed"]))(input)`,
    `import { Schema } from "effect"
     import { decodeUnknownResult as directParserDecode } from "effect/SchemaParser"
     export const directParserAdapterAlias = (input: unknown) =>
       directParserDecode(Schema.NonEmptyArray(Schema.String))(input)`,
    `import { Schema } from "effect"
     export const transparentTypeScriptWrappers = (input: unknown) =>
       (Schema.decodeUnknownSync(
         Schema.Struct({ wrapped: Schema.Boolean }) satisfies Schema.Top
       ) as (value: unknown) => { readonly wrapped: boolean })(input)`,
    `import * as S from "effect/Schema"
     export const nestedClosedConstruction = (input: unknown) =>
       S.decodeUnknownSync(
         S.Struct({
           records: S.Array(S.Union([S.Tuple([S.Literal("entry"), S.Number]), S.Literal(true), S.Literal(-1)])),
         })
       )(input)`,
    `${imports}
     export const enclosingImmutableSchemaLeaf = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ stable: StableLeaf }))(input)`,
    `import { Schema } from "effect"
     import { encodeUnknownSync as directSchemaEncode } from "effect/Schema"
     export const applicationTimeOptions = (input: unknown) =>
       directSchemaEncode(Schema.Literal("ready"))(input, { errors: "all" })`,
    `import { Schema } from "effect"
     export const toTypeConstruction = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.toType(Schema.Struct({ value: Schema.String })))(input)`,
    `import { Schema } from "effect"
     export const flippedConstruction = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.flip(Schema.Struct({ value: Schema.String })))(input)`,
    `import { Schema } from "effect"
     export const jsonStringConstruction = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Struct({ value: Schema.String })))(input)`,
    `import { Schema } from "effect"
     export const checkedConstruction = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)))(input)`,
    `import * as EffectPackage from "effect"
     export const effectPackageChain = (input: unknown) =>
       EffectPackage.Schema.decodeUnknownSync(
         EffectPackage.Schema.Struct({ chained: EffectPackage.Schema.String })
       )(input)`,
    `import { Schema } from "effect"
     export const computedAdapterProperty = (input: unknown) =>
       Schema["decodeUnknownSync"](Schema.Struct({ computed: Schema["String"] }))(input)`,
    `${imports}
     export const functionLocalSchema = (input: unknown) => {
       const schema = Schema.Struct({ local: Schema.String })
       return Schema.decodeUnknownSync(schema)(input)
     }`,
    `${imports}
     export const factoryTimeOptions = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ configured: Schema.String }), { errors: "all" })(input)`,
    `${imports}
     class StableModel extends Schema.Class<StableModel>("StableModel")({ value: Schema.String }) {}
     export const stableClassLeaf = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Struct({ model: StableModel }))(input)`,
    `${imports}
     import { User } from "./user.ts"
     export const importedLeaf = (input: unknown) =>
       Schema.decodeUnknownSync(Schema.Array(User))(input)`,
    `${imports}
     export const nestedLocalLeaf = (input: unknown) => {
       const leaf = Schema.String
       return Schema.is(Schema.Struct({ leaf }))(input)
     }`,
  ].map((code) => ({
    code,
    filename,
    errors: [{ messageId: "inlineSchemaCompile" }],
  })),
})
