import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireRedactedSecretConfig } from "./require-redacted-secret-config.ts"

const filename = "packages/core/src/x.ts"
const noSuggestion = [{ messageId: "plainSecret", suggestions: [] }]

ruleTester("ts").run(
  "require-redacted-secret-config",
  requireRedactedSecretConfig,
  {
    valid: [
      `import { Config } from "effect"
       export const token = Config.Redacted("GITHUB_WEBHOOK_SECRET")`,
      `import { Config } from "effect"
       export const port = Config.Port("PORT")`,
      `import { Config, Schema } from "effect"
       export const key = Config.schema(Schema.Redacted(Schema.String), "LINEAR_API_KEY")`,
      `import { Config, Schema } from "effect"
       const Secret = Schema.Redacted(Schema.String)
       export const key = Config.schema(Secret, "LINEAR_API_KEY")`,
      `import { Config, Schema } from "effect"
       export const key = Config.schema(Schema.RedactedFromValue(Schema.NonEmptyString), "DAYTONA_API_KEY")`,
      `import { Config } from "effect"
       export const host = Config.String("DATABASE_HOST")`,
      `import { Config } from "effect"
       export const prefix = Config.String("CACHE_KEY_PREFIX")`,
      `import { Config } from "effect"
       export const name = (key: string) => Config.String(key)`,
      `const Config = { String: (name: string) => name }
       export const secret = Config.String("GITHUB_WEBHOOK_SECRET")`,
      {
        name: "a custom pattern replaces the default",
        code: `import { Config } from "effect"
               export const key = Config.String("DEEPSEEK_KEY")`,
        options: [{ pattern: "SECRET|TOKEN" }],
      },
    ].map((test) =>
      typeof test === "string"
        ? { code: test, filename }
        : { ...test, filename }
    ),
    invalid: [
      {
        code: `import { Config } from "effect"
               export const secret = Config.String("GITHUB_WEBHOOK_SECRET")`,
        errors: [
          {
            messageId: "plainSecret",
            suggestions: [
              {
                messageId: "useRedacted",
                output: `import { Config } from "effect"
               export const secret = Config.Redacted("GITHUB_WEBHOOK_SECRET")`,
              },
            ],
          },
        ],
      },
      {
        code: `import { Config } from "effect"
               export const db = Config.URL("DATABASE_URL")`,
        errors: noSuggestion,
      },
      {
        code: `import { Config, Schema } from "effect"
               export const key = Config.schema(Schema.NonEmptyString, "DAYTONA_API_KEY")`,
        errors: noSuggestion,
      },
      {
        code: `import { Config, Schema } from "effect"
               const Key = Schema.NonEmptyString
               export const key = Config.schema(Key, "DAYTONA_API_KEY")`,
        errors: noSuggestion,
      },
      {
        code: `import { Config } from "effect"
               export const github = Config.nested("GITHUB")(Config.NonEmptyString("private_key"))`,
        errors: noSuggestion,
      },
      {
        code: `import { Config as C } from "effect"
               export const token = C.String(\`LINEAR_TOKEN\`)`,
        errors: [
          {
            messageId: "plainSecret",
            suggestions: [
              {
                messageId: "useRedacted",
                output: `import { Config as C } from "effect"
               export const token = C.Redacted(\`LINEAR_TOKEN\`)`,
              },
            ],
          },
        ],
      },
      {
        code: `import * as E from "effect"
               export const token = E.Config.NonEmptyString("STRIPE_SECRET")`,
        errors: noSuggestion,
      },
      {
        code: `import { String as PlainString } from "effect/Config"
               export const dsn = PlainString("SENTRY_DSN")`,
        errors: noSuggestion,
      },
      ...["CONFIG_ENCRYPTION_KEY", "WEBHOOK_SIGNING_KEY", "DEEPSEEK_KEY"].map(
        (name) => ({
          name: `a *_KEY name is a secret: ${name}`,
          code: `import { Config, Schema } from "effect"
                 export const key = Config.schema(Schema.NonEmptyString, "${name}")`,
          errors: noSuggestion,
        })
      ),
      {
        name: "a custom pattern flags names the default lets through",
        code: `import { Config } from "effect"
               export const host = Config.URL("INTERNAL_WEBHOOK_URL")`,
        options: [{ pattern: "WEBHOOK_URL$" }],
        errors: noSuggestion,
      },
    ].map((test) => ({ ...test, filename })),
  }
)
