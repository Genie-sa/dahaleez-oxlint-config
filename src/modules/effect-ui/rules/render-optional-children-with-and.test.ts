import { ruleTester } from "../../../../test/rule-tester.ts"
import { renderOptionalChildrenWithAnd } from "./render-optional-children-with-and.ts"

const start =
  'import * as H from "effect/ui/html/Html"; const Def = H.component(options); '
const errors = [{ messageId: "optional" }]

ruleTester().run(
  "render-optional-children-with-and",
  renderOptionalChildrenWithAnd,
  {
    valid: [
      `${start}Def.view(h => h.div.children(show && text))`,
      `${start}Def.view(h => h.div.children(show ? a : b))`,
      `${start}Def.view(h => h.div.children(show ? false : null))`,
      `${start}Def.view(h => h.div.attr('id', show ? id : undefined))`,
      `${
        start
      }Def.view(h => h.div.on('click', () => ready ? click : undefined))`,
      `${start}Def.view(h => other.children(show ? text : null))`,
      `${start}Def.view(h => items.map(h => h.children(show ? text : null)))`,
      `${start}Def.view((h, undefined) => show ? h.div : undefined)`,
      `${start}function local(Def) { Def.view(h => show ? h.div : null) }`,
    ],
    invalid: [
      { code: `${start}Def.view(h => show ? h.div : null)`, errors },
      {
        code: `${
          start
        }Def.fragment((h, ok) => { if (ok) return h.span; return busy ? false : h.div })`,
        errors,
      },
      {
        code: `${
          start
        }Def.make({ view: h => h.div.class('a').children([show ? h.span : undefined]) })`,
        errors,
      },
      {
        code: `${start}Def.view(h => h.div.children(a ? b : null, c ? false : d))`,
        errors: [...errors, ...errors],
      },
      {
        code: `${
          start
        }const view = h => h.div.children(ok ? text : null); Def.make({ view })`,
        errors,
      },
    ],
  }
)
