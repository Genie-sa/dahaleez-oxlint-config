import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noPassDataToParent } from "./no-pass-data-to-parent.ts"

ruleTester("tsx").run("no-pass-data-to-parent", noPassDataToParent, {
  valid: [
    shadowedEffect(
      "const data = useData(); useEffect(() => notify(data), [data])"
    ),
    component("useEffect(() => notify(id), [id])"),
    component("useEffect(() => notify(title), [title])"),
    component('const initial = "hi"; useEffect(() => notify(initial), [])'),
    component(
      "const ref = useRef(null); useEffect(() => notify(ref.current), [])"
    ),
    component(
      "const data = read(); useEffect(() => { notify(data); return stop }, [data])"
    ),
    component(
      "const data = read(); useEffect(() => { const notify = log; notify(data) }, [data])"
    ),
    component(
      "const data = read(); useEffect(() => client.send(data), [data])"
    ),
  ],
  invalid: [
    {
      code: component("useEffect(() => notify(readData()), [notify])"),
      errors: [{ messageId: "avoidPassingDataToParentInComponent" }],
    },
    {
      code: component(
        "const data = useData(); useEffect(() => notify(data), [data])"
      ),
      errors: [{ messageId: "avoidPassingDataToParentInComponent" }],
    },
    {
      code: component(
        "const { data } = useQuery(options); useEffect(() => notify(data), [data])",
        "useWidget"
      ),
      errors: [{ messageId: "avoidPassingDataToParentInHook" }],
    },
    {
      code: component(
        "const data = read(); const callback = notify; useEffect(() => callback(data), [data])"
      ),
      errors: [{ messageId: "avoidPassingDataToParentInComponent" }],
    },
    {
      code: component(
        "const data = useData(); sync(() => notify(data), [data])",
        "Widget",
        "alias"
      ),
      errors: [{ messageId: "avoidPassingDataToParentInComponent" }],
    },
    {
      code: component(
        "const data = useData(); R.useEffect(() => notify(data), [data])",
        "Widget",
        "namespace"
      ),
      errors: [{ messageId: "avoidPassingDataToParentInComponent" }],
    },
  ],
})
