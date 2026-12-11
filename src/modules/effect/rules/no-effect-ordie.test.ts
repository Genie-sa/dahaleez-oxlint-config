import { ruleTester } from "../../../../test/rule-tester.ts"
import { noEffectOrDie } from "./no-effect-ordie.ts"

const filename = "packages/core/src/x.ts"
const imports = `import { Effect, Layer } from "effect"\n`
const errors = [{ messageId: "noEffectOrDie" }]

ruleTester("ts").run("no-effect-ordie", noEffectOrDie, {
  valid: [
    { code: `${imports}const program = Other.orDie(loadUser);\n` },
    {
      code: `${imports}const program = loadUser.pipe(Effect.catch((cause) => Effect.fail(new UserLoadError({ cause }))));\n`,
    },
    {
      code: `${imports}const program = loadUser.pipe(Effect.catch((error) => Effect.logError(error).pipe(Effect.andThen(Effect.die(error)))));\n`,
    },
    {
      code: "const Layer = { orDie: (value: unknown) => value };\nconst SafeLive = Layer.orDie(DatabaseLive);\n",
    },
    {
      code: "const Effect = { orDie: (value: unknown) => value };\nconst program = Effect.orDie(loadUser);\n",
    },
    {
      code: `import { orDie } from "effect/Effect"
export class C { orDie() {} }
export class D { orDie = 1 }
export interface X { orDie: boolean }
export interface Y { orDie(): void }
export type Z = Ns.orDie
`,
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    `${imports}const program = Effect.orDie(loadUser);\n`,
    `${imports}const SafeLive = Layer.orDie(DatabaseLive);\n`,
    'import { Effect as E } from "effect";\nconst program = loadUser.pipe(E.orDie);\n',
    `${imports}const program = loadUser.pipe(Effect.catch((error) => Effect.die(error)));\n`,
    `${imports}const program = loadUser.pipe(Effect.catch((error) => { return Effect.die(error); }));\n`,
    `${imports}const program = Effect.catch(loadUser, Effect.die);\n`,
    'import { orDie } from "effect/Effect"\nexport const program = loadUser.pipe(orDie)\n',
    'import { orDie } from "effect/Effect"\nexport const erasures = { orDie }\n',
  ].map((code) => ({ code, filename, errors })),
})
