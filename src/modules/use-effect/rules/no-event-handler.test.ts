import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noEventHandler } from "./no-event-handler.ts"

ruleTester("tsx").run("no-event-handler", noEventHandler, {
  valid: [
    shadowedEffect("useEffect(() => { if (open) record() }, [open])"),
    component("useEffect(() => { if (open) start(); else stop() }, [open])"),
    component("useEffect(() => { if (open) start(); return stop }, [open])"),
    component("useEffect(() => { if (window.ready) record() }, [])"),
    component("useEffect(() => { subscribe(() => { if (id) save() }) }, [id])"),
  ],
  invalid: [
    {
      code: component("useEffect(() => { if (open) record() }, [open])"),
      errors: [{ messageId: "avoidEventHandler" }],
    },
    {
      code: component("useEffect(() => { if (id) save() }, [id])"),
      errors: [{ messageId: "avoidPropHandler" }],
    },
    {
      code: component(
        "const ready = title.length > 0; useEffect(() => { if (ready) send() }, [ready])"
      ),
      errors: [{ messageId: "avoidEventHandler" }],
    },
    {
      code: component(
        "sync(() => { if (open) record() }, [open])",
        "Widget",
        "alias"
      ),
      errors: [{ messageId: "avoidEventHandler" }],
    },
    {
      code: component(
        "R.useEffect(() => { if (open) record() }, [open])",
        "Widget",
        "namespace"
      ),
      errors: [{ messageId: "avoidEventHandler" }],
    },
  ],
})
