import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noInitializeState } from "./no-initialize-state.ts"

ruleTester("tsx").run("no-initialize-state", noInitializeState, {
  valid: [
    shadowedEffect("useEffect(() => setTitle(read()), [])"),
    component("useEffect(() => setTitle(read()))"),
    component("useEffect(() => setTitle(read()), [id])"),
    component("useEffect(() => { const run = () => setOpen(true) }, [])"),
    component(
      "useEffect(() => { const sync = () => setTitle(read()); sync(); return store.subscribe(sync) }, [])"
    ),
    component('useEffect(() => { return () => setTitle("") }, [])'),
  ],
  invalid: [
    {
      code: component("useEffect(() => setTitle(read()), [])"),
      errors: [{ messageId: "avoidInitializingState" }],
    },
    {
      code: component("useEffect(() => setOpen(true), [setOpen])"),
      errors: [{ messageId: "avoidInitializingState" }],
    },
    {
      code: component("const run = () => setTitle(load()); useEffect(run, [])"),
      errors: [{ messageId: "avoidInitializingState" }],
    },
    {
      code: component("sync(() => setTitle(read()), [])", "Widget", "alias"),
      errors: [{ messageId: "avoidInitializingState" }],
    },
    {
      code: component(
        "R.useEffect(() => setTitle(read()), [])",
        "Widget",
        "namespace"
      ),
      errors: [{ messageId: "avoidInitializingState" }],
    },
  ],
})
