import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noDerivedState } from "./no-derived-state.ts"

ruleTester("tsx").run("no-derived-state", noDerivedState, {
  valid: [
    'import { useState } from "react"; import { useEffect } from "./scheduler"; function Form({ id }) { const [value, setValue] = useState(""); useEffect(() => setValue(id), [id]) }',
    'import { useEffect } from "react"; function Form({ id, useState }) { const [value, setValue] = useState(""); useEffect(() => setValue(id), [id]) }',
    component(
      "const update = () => { update() }; useEffect(() => update(), [])"
    ),
    shadowedEffect("useEffect(() => setTitle(id.toUpperCase()), [id])"),
    component("useEffect(() => setTitle(read()), [id])"),
    component("useEffect(() => { setTitle(id); return stop }, [id])"),
    component(
      "useEffect(() => setTitle(previous => previous.trim()), [title])"
    ),
    component('useEffect(() => { const id = "local"; setTitle(id) }, [id])'),
    component("useEffect(() => queueMicrotask(() => setTitle(id)), [id])"),
    component("useEffect(() => { const copy = () => setTitle(id) }, [id])"),
    component("const a = b; const b = a; useEffect(() => setTitle(a), [id])"),
    component('useEffect(() => setTitle({id: "other"}.id), [id])'),
    component("useLayoutEffect(() => setTitle(id), [id])"),
    component(
      "const ref = useRef(id); useEffect(() => setTitle(ref.current), [id])"
    ),
  ],
  invalid: [
    {
      code: 'import React from "react"; const Form = React.memo(({ id }) => { const [value, setValue] = React.useState(""); React.useEffect(() => setValue(id), [id]); return value })',
      errors: [{ messageId: "avoidDerivedState", data: { state: "value" } }],
    },
    {
      code: 'import { useEffect, useState } from "react"; export default function (props) { const [value, setValue] = useState(""); useEffect(() => setValue(props.id), [props.id]); return value }',
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component("useEffect(() => setTitle(id.toUpperCase()), [id])"),
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component(
        "const label = format(id); useEffect(() => setTitle(label), [label])"
      ),
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component("useEffect(() => setOpen(title.length > 0), [title])"),
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component("function copy() { setTitle(id) } useEffect(copy, [id])"),
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component(
        "const run = () => setTitle(id); useEffect(() => run(), [id])"
      ),
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component(
        "const next = setTitle; useEffect(() => next(id!), [id])"
      ),
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component(
        "sync(() => setTitle(id.toUpperCase()), [id])",
        "Widget",
        "alias"
      ),
      errors: [{ messageId: "avoidDerivedState" }],
    },
    {
      code: component(
        "R.useEffect(() => setTitle(id.toUpperCase()), [id])",
        "Widget",
        "namespace"
      ),
      errors: [{ messageId: "avoidDerivedState" }],
    },
  ],
})
