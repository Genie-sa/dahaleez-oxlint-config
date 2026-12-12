import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noChainStateUpdates } from "./no-chain-state-updates.ts"

ruleTester("tsx").run("no-chain-state-updates", noChainStateUpdates, {
  valid: [
    shadowedEffect('useEffect(() => setTitle("updated"), [open])'),
    component('useEffect(() => setTitle(open ? "yes" : "no"), [open])'),
    component('useEffect(() => setTitle(""), [id])'),
    component("useEffect(() => { setOpen(false); return stop }, [title])"),
    component("useEffect(() => debounce(() => setOpen(false)), [title])"),
  ],
  invalid: [
    {
      code: component('useEffect(() => setTitle("updated"), [open])'),
      errors: [{ messageId: "avoidChainingStateUpdates" }],
    },
    {
      code: component(
        "const label = title.trim(); useEffect(() => setOpen(true), [label])"
      ),
      errors: [{ messageId: "avoidChainingStateUpdates" }],
    },
    {
      code: component(
        'const deps = [open] as const; useEffect(() => setTitle(""), deps)'
      ),
      errors: [{ messageId: "avoidChainingStateUpdates" }],
    },
    {
      code: component(
        'sync(() => setTitle("updated"), [open])',
        "Widget",
        "alias"
      ),
      errors: [{ messageId: "avoidChainingStateUpdates" }],
    },
    {
      code: component(
        'R.useEffect(() => setTitle("updated"), [open])',
        "Widget",
        "namespace"
      ),
      errors: [{ messageId: "avoidChainingStateUpdates" }],
    },
  ],
})
