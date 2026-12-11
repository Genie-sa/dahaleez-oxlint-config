import { ruleTester } from "../../../../test/rule-tester.ts"
import { noMultipleCallbackResume } from "./no-multiple-callback-resume.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("no-multiple-callback-resume", noMultipleCallbackResume, {
  valid: [
    `import { Effect } from "effect"
     export const exclusiveBranches = Effect.callback<string>((resume) => {
       if (Date.now() % 2 === 0) {
         resume(Effect.succeed("even"))
       } else {
         resume(Effect.succeed("odd"))
       }
     })`,
    `import { Effect } from "effect"
     export const earlyReturn = Effect.callback<string>((resume) => {
       if (Date.now() % 2 === 0) {
         resume(Effect.succeed("early"))
         return
       }
       resume(Effect.succeed("late"))
     })`,
    `import { Effect } from "effect"
     export const nestedFunctionBoundary = Effect.callback<void>((resume) => {
       queueMicrotask(() => {
         resume(Effect.void)
         resume(Effect.void)
       })
     })`,
    `import { Effect } from "effect"
     export const continuationAlias = Effect.callback<void>((resume) => {
       const complete = resume
       complete(Effect.void)
       complete(Effect.void)
     })`,
    `import { Effect } from "effect"
     export const tryCatch = Effect.callback<string>((resume) => {
       try {
         resume(Effect.succeed(read()))
       } catch (error) {
         resume(Effect.fail(String(error)))
       }
     })`,
    `import { Effect } from "effect"
     export const switched = Effect.callback<string>((resume) => {
       switch (kind) {
         case "a":
           resume(Effect.succeed("a"))
           break
         default:
           resume(Effect.succeed("other"))
       }
     })`,
    `import { Effect } from "effect"
     export const firstMatch = Effect.callback<number>((resume) => {
       for (const item of items) {
         if (item > 0) {
           resume(Effect.succeed(item))
           return
         }
       }
       resume(Effect.succeed(0))
     })`,
    `import { Effect } from "effect"
     export const returned = Effect.callback<void>((resume) => {
       if (failed) return resume(Effect.fail("failed"))
       resume(Effect.void)
     })`,
    `import { Effect } from "effect"
     export const oneResume = Effect.callback<void>((resume) => {
       resume(Effect.void)
     })`,
    `const EffectLookalike = {
       callback: (register: (resume: (value: string) => void) => void): void => { register(() => undefined) },
     }
     export const unrelatedCallback = EffectLookalike.callback((resume) => {
       resume("first")
       resume("second")
     })`,
    `import { Effect as Fx } from "effect"
     const EffectLookalike = { callback: (register: (resume: (value: string) => void) => void) => register }
     export const shadowedEffect = (Fx: typeof EffectLookalike): void => {
       Fx.callback((resume) => {
         resume("first")
         resume("second")
       })
     }`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `import { Effect as Fx } from "effect"
             export const duplicateResume = Fx.callback<string>((resume) => {
               resume(Fx.succeed("first"))
               resume(Fx.succeed("second"))
             })`,
      errors: [{ messageId: "multipleResume", line: 4 }],
    },
    {
      code: `import { Effect } from "effect"
             import * as EffectModule from "effect/Effect"
             export const duplicateModuleResume = EffectModule.callback<number>(function (complete) {
               complete(Effect.succeed(1))
               const second = 2
               complete(Effect.succeed(second))
             })`,
      errors: [{ messageId: "multipleResume", line: 6 }],
    },
    {
      code: `import * as EffectPackage from "effect"
             export const duplicatePackageNamespace = EffectPackage.Effect.callback<void>((resume) => {
               resume(EffectPackage.Effect.void)
               resume(EffectPackage.Effect.void)
             })`,
      errors: [{ messageId: "multipleResume", line: 4 }],
    },
    {
      code: `import { Effect } from "effect"
             import { callback as makeCallback } from "effect/Effect"
             export const repeatedNamedResume = makeCallback<boolean>((finish) => {
               finish(Effect.succeed(true))
               finish(Effect.succeed(false))
               finish(Effect.succeed(true))
             })`,
      errors: [
        { messageId: "multipleResume", line: 5 },
        { messageId: "multipleResume", line: 6 },
      ],
    },
    {
      code: `import { Effect } from "effect"
             export const inBranch = Effect.callback<void>((resume) => {
               if (Date.now() > 0) {
                 resume(Effect.void)
                 resume(Effect.void)
               }
             })`,
      errors: [{ messageId: "multipleResume", line: 5 }],
    },
    {
      code: `import { Effect } from "effect"
             export const afterBranch = Effect.callback<string>((resume) => {
               if (error) {
                 resume(Effect.fail("failed"))
               }
               resume(Effect.succeed("done"))
             })`,
      errors: [{ messageId: "multipleResume", line: 6 }],
    },
    {
      code: `import { Effect } from "effect"
             export const braceless = Effect.callback<string>((resume) => {
               if (error) resume(Effect.fail("failed"))
               return resume(Effect.succeed("done"))
             })`,
      errors: [{ messageId: "multipleResume", line: 4 }],
    },
    {
      code: `import { Effect } from "effect"
             export const inLoop = Effect.callback<number>((resume) => {
               for (const item of items) {
                 resume(Effect.succeed(item))
               }
             })`,
      errors: [{ messageId: "multipleResume", line: 4 }],
    },
    {
      code: `import { Effect } from "effect"
             export const afterBreak = Effect.callback<number>((resume) => {
               for (const item of items) {
                 if (item > 0) {
                   resume(Effect.succeed(item))
                   break
                 }
               }
               resume(Effect.succeed(0))
             })`,
      errors: [{ messageId: "multipleResume", line: 9 }],
    },
    {
      code: `import { Effect } from "effect"
             export const fallsThrough = Effect.callback<string>((resume) => {
               switch (kind) {
                 case "a":
                   resume(Effect.succeed("a"))
                 case "b":
                   resume(Effect.succeed("b"))
               }
             })`,
      errors: [{ messageId: "multipleResume", line: 7 }],
    },
  ].map((test) => ({ ...test, filename })),
})
