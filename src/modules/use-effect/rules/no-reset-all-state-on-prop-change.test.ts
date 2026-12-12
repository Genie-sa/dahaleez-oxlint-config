import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noResetAllStateOnPropChange } from "./no-reset-all-state-on-prop-change.ts"

ruleTester("tsx").run(
  "no-reset-all-state-on-prop-change",
  noResetAllStateOnPropChange,
  {
    valid: [
      shadowedEffect('useEffect(() => { setTitle(""); setOpen(false) }, [id])'),
      component('useEffect(() => setTitle(""), [id])'),
      component('useEffect(() => { setTitle(""); setTitle("") }, [id])'),
      component('useEffect(() => { setTitle(""); setOpen(true) }, [id])'),
      component('useEffect(() => { setTitle(""); setOpen(false) }, [open])'),
      component(
        'useEffect(() => { setTitle(""); setOpen(false) }, [id])',
        "useWidget"
      ),
      component('useEffect(() => { setTitle(""); setOpen(false) }, [])'),
    ],
    invalid: [
      {
        code: component(
          'useEffect(() => { setTitle(""); setOpen(false) }, [id])'
        ),
        errors: [{ messageId: "avoidResettingAllStateWhenAPropChanges" }],
      },
      {
        code: component(
          'const reset = () => { setTitle(""); setOpen(false) }; useEffect(reset, [id])'
        ),
        errors: [{ messageId: "avoidResettingAllStateWhenAPropChanges" }],
      },
      {
        code: component(
          'sync(() => { setTitle(""); setOpen(false) }, [id])',
          "Widget",
          "alias"
        ),
        errors: [{ messageId: "avoidResettingAllStateWhenAPropChanges" }],
      },
      {
        code: component(
          'R.useEffect(() => { setTitle(""); setOpen(false) }, [id])',
          "Widget",
          "namespace"
        ),
        errors: [{ messageId: "avoidResettingAllStateWhenAPropChanges" }],
      },
    ],
  }
)
