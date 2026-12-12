import { ruleTester } from "../../../../test/rule-tester.ts"
import { separateUpdateHandlers } from "./separate-update-handlers.ts"

const start =
  'import { Component as C } from "effect/ui"; const Def = C.define(options); '
const errors = [{ messageId: "spacing" }]

ruleTester().run("separate-update-handlers", separateUpdateHandlers, {
  valid: [
    `${start}Def.update({ A: a,\n\n B: b })`,
    `${start}Def.make({ update: { A: a } })`,
    `${start}Def.update({ A: a, ...handlers, B: b })`,
    `${start}function local(Def) { Def.update({ A: a, B: b }) }`,
    `${start}user.update({ A: a, B: b })`,
    "const x = { update: { A: () => 1, B: () => 2 } }",
  ],
  invalid: [
    {
      code: `${start}Def.update({ A: a,\n B: b,\n C: c })`,
      output: `${start}Def.update({ A: a,\n\n B: b,\n\n C: c })`,
      errors: [...errors, ...errors],
    },
    {
      code: `${start}Def.make({ update: { A: a,\r\n B: b } })`,
      output: `${start}Def.make({ update: { A: a,\r\n\r\n B: b } })`,
      errors,
    },
    {
      code: `${start}Def.logic({ update: { A: a, B: b } })`,
      output: null,
      errors,
    },
    {
      code: `${start}Def.update({ A: a, // reason\n B: b })`,
      output: null,
      errors,
    },
    {
      code: `${start}const update = { A: a,\n B: b }; Def.make({ update })`,
      output: `${start}const update = { A: a,\n\n B: b }; Def.make({ update })`,
      errors,
    },
  ],
})
