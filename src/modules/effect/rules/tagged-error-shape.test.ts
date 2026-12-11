import { ruleTester } from "../../../../test/rule-tester.ts"
import { taggedErrorShape } from "./tagged-error-shape.ts"

const filename = "packages/core/src/errors.ts"

ruleTester("ts").run("tagged-error-shape", taggedErrorShape, {
  valid: [
    `import { Schema } from "effect"
     export class RepoNotFoundError extends Schema.TaggedError<RepoNotFoundError>()("RepoNotFoundError", {
       repo: Schema.String,
     }) {}`,
    `import { Schema as S } from "effect"
     export class QuotaError extends S.TaggedError<QuotaError>()("QuotaError", {}) {}`,
    `import * as E from "effect"
     export class QuotaError extends E.Schema.TaggedError<QuotaError>()("QuotaError", {}) {}`,
    `import { TaggedError } from "effect/Schema"
     export class QuotaError extends TaggedError<QuotaError>()("QuotaError", {}) {}`,
    `import { Schema } from "effect"
     export class Run extends Schema.TaggedClass<Run>()("Run", {}) {}`,
    `import { Schema } from "effect"
     export class Registry { static readonly _tag = "Registry" }`,
    `const Schema = { TaggedError: () => (tag: string) => class {} }
     export class Shadowed extends Schema.TaggedError()("Other") {}`,
    `import { Schema } from "effect"
     const tag = "NotFound"
     export class LookupError extends Schema.TaggedError<LookupError>()(tag, {}) {}`,
    `export class TimeoutError { readonly _tag = "TimeoutError" as const }`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `import { Schema } from "effect"
             export class RepoNotFoundError extends Schema.TaggedError<RepoNotFoundError>()("NotFound", {}) {}`,
      output: `import { Schema } from "effect"
             export class RepoNotFoundError extends Schema.TaggedError<RepoNotFoundError>()("RepoNotFoundError", {}) {}`,
      errors: [{ messageId: "tagMismatch" }],
    },
    {
      code: `import { Schema } from "effect"
             export class RepoNotFoundError extends Schema.TaggedError<RepoNotFoundError>()(\`NotFound\`, {}) {}`,
      output: `import { Schema } from "effect"
             export class RepoNotFoundError extends Schema.TaggedError<RepoNotFoundError>()("RepoNotFoundError", {}) {}`,
      errors: [{ messageId: "tagMismatch" }],
    },
    {
      code: `import { Schema } from "effect"
             export const RepoNotFoundError = class extends Schema.TaggedError<unknown>()("NotFound", {}) {}`,
      output: `import { Schema } from "effect"
             export const RepoNotFoundError = class extends Schema.TaggedError<unknown>()("RepoNotFoundError", {}) {}`,
      errors: [{ messageId: "tagMismatch" }],
    },
    {
      code: `import { Schema } from "effect"
             export class RepoNotFound extends Schema.TaggedError<RepoNotFound>()("RepoNotFound", {}) {}`,
      errors: [{ messageId: "suffix" }],
    },
    {
      code: `import { Schema } from "effect"
             export class Missing extends Schema.TaggedError<Missing>()("Gone", {}) {}`,
      output: `import { Schema } from "effect"
             export class Missing extends Schema.TaggedError<Missing>()("Missing", {}) {}`,
      errors: [{ messageId: "suffix" }, { messageId: "tagMismatch" }],
    },
    {
      code: `import { Effect } from "effect"
             export class TimeoutError { readonly _tag = "TimeoutError" as const }`,
      errors: [{ messageId: "manualTag" }],
    },
    {
      code: `import { Effect } from "effect"
             export class TimeoutError { get _tag() { return "TimeoutError" as const } }`,
      errors: [{ messageId: "manualTag" }],
    },
    {
      code: `import { Effect } from "effect"
             export const Timeout = class { readonly "_tag" = "Timeout" }`,
      errors: [{ messageId: "manualTag" }],
    },
  ].map((test) => ({ ...test, filename })),
})
