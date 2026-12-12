import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noPassLiveStateToParent } from "./no-pass-live-state-to-parent.ts"

ruleTester("tsx").run("no-pass-live-state-to-parent", noPassLiveStateToParent, {
  valid: [
    shadowedEffect("useEffect(() => notify(title), [title])"),
    component("useEffect(() => notify(id), [id])"),
    component(
      'useEffect(() => { const title = "ok"; notify(title) }, [title])'
    ),
    component(
      "useEffect(() => { const notify = log; notify(title) }, [title])"
    ),
    component("useEffect(() => record(title), [title])"),
    component("useEffect(() => { connect(() => notify(title)) }, [title])"),
    component("useEffect(() => { if (open) notify(id) }, [open, id])"),
  ],
  invalid: [
    {
      code: 'import { useEffect, useState } from "react"; function Widget(props) { const [value] = useState(0); useEffect(() => props.onChange(value), [value]) }',
      errors: [{ messageId: "avoidPassingLiveStateToParentInComponent" }],
    },
    {
      code: 'import { useEffect, useState } from "react"; function Widget(props) { const {onChange: notify} = props; const [value] = useState(0); useEffect(() => notify(value), [value]) }',
      errors: [{ messageId: "avoidPassingLiveStateToParentInComponent" }],
    },
    {
      code: component("useEffect(() => notify(title), [title])"),
      errors: [{ messageId: "avoidPassingLiveStateToParentInComponent" }],
    },
    {
      code: component("useEffect(() => notify(open), [open])", "useWidget"),
      errors: [{ messageId: "avoidPassingLiveStateToParentInHook" }],
    },
    {
      code: component(
        "const selected = title.trim(); useEffect(() => notify?.(selected), [selected])"
      ),
      errors: [{ messageId: "avoidPassingLiveStateToParentInComponent" }],
    },
    {
      code: component("sync(() => notify(title), [title])", "Widget", "alias"),
      errors: [{ messageId: "avoidPassingLiveStateToParentInComponent" }],
    },
    {
      code: component(
        "R.useEffect(() => notify(title), [title])",
        "Widget",
        "namespace"
      ),
      errors: [{ messageId: "avoidPassingLiveStateToParentInComponent" }],
    },
  ],
})
