import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noAdjustStateOnPropChange } from "./no-adjust-state-on-prop-change.ts"

ruleTester("tsx").run(
  "no-adjust-state-on-prop-change",
  noAdjustStateOnPropChange,
  {
    valid: [
      shadowedEffect('useEffect(() => setTitle(""), [id])'),
      component("useEffect(() => setTitle(id), [id])"),
      component('useEffect(() => setTitle(""), [open])'),
      component('useEffect(() => later(() => setTitle("")), [id])'),
      component(
        'useEffect(() => { const setTitle = log; setTitle("") }, [id])'
      ),
      component('useEffect(() => setTitle(""), dependencies)'),
    ],
    invalid: [
      {
        code: component('useEffect(() => setTitle(""), [id])'),
        errors: [{ messageId: "avoidAdjustingStateWhenAPropChanges" }],
      },
      {
        code: component(
          "const key = id.trim(); useEffect(() => { setOpen(false) }, [key])"
        ),
        errors: [{ messageId: "avoidAdjustingStateWhenAPropChanges" }],
      },
      {
        code: component(
          'const update = setTitle; useEffect(() => update(""), [id])'
        ),
        errors: [{ messageId: "avoidAdjustingStateWhenAPropChanges" }],
      },
      {
        code: component('sync(() => setTitle(""), [id])', "Widget", "alias"),
        errors: [{ messageId: "avoidAdjustingStateWhenAPropChanges" }],
      },
      {
        code: component(
          'R.useEffect(() => setTitle(""), [id])',
          "Widget",
          "namespace"
        ),
        errors: [{ messageId: "avoidAdjustingStateWhenAPropChanges" }],
      },
    ],
  }
)
