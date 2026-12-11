import { ruleTester } from "../../../../test/rule-tester.ts"
import { preserveThrownCause } from "./preserve-thrown-cause.ts"

const imports = `import { Effect } from "effect"\n`
const errors = [{ messageId: "preserveThrownCause" }]

ruleTester("ts").run("preserve-thrown-cause", preserveThrownCause, {
  valid: [
    `${imports}const a = Effect.tryPromise({ try: () => db.query(), catch: (cause) => new DbError({ cause }) })`,
    `${imports}const b = Effect.tryPromise({ try: () => db.query(), catch: toDbError })`,
    `${imports}const toDbError = (cause: unknown) => new DbError({ cause })
     const c = Effect.tryPromise({ try: () => db.query(), catch: toDbError })`,
    `${imports}const d = Effect.mapError(load, () => new NotFound())`,
    `${imports}const e = Other.tryPromise({ try: () => db.query(), catch: () => new DbError() })`,
    `const Effect = { tryPromise: (options: unknown) => options }
     export const f = Effect.tryPromise({ try: () => db.query(), catch: () => new DbError() })`,
  ].map((code) => ({ code })),
  invalid: [
    `${imports}const a = Effect.tryPromise({ try: () => db.query(), catch: () => new DbError() })`,
    `${imports}const b = Effect.try({ try: () => parse(input), catch: (_error) => new ParseError({ message: "bad input" }) })`,
    `${imports}const cause = 1\nconst c = Effect.tryPromise({ try: () => db.query(), catch(error) { return new DbError({ cause }) } })`,
    `${imports}const d = Effect.try({ try: () => parse(input), catch: ({ message }: Error) => new ParseError({ message }) })`,
    `${imports}const toDbError = () => new DbError()\nconst e = Effect.tryPromise({ try: () => db.query(), catch: toDbError })`,
    `${imports}const options = { try: () => db.query(), catch: () => new DbError() }\nconst f = Effect.tryPromise(options)`,
    'import { Effect as Fx } from "effect"\nexport const g = Fx.tryPromise({ try: () => db.query(), catch: () => new DbError() })',
    'import * as E from "effect"\nexport const h = E.Effect.try({ try: () => parse(input), catch: () => new ParseError() })',
  ].map((code) => ({ code, errors })),
})
