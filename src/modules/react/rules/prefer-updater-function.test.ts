import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferUpdaterFunction } from "./prefer-updater-function.ts"

const cart = (
  update: string,
  imports = 'import { useState } from "react"',
  hook = "useState"
) =>
  `${imports}
export const Cart = ({ load }: { load: () => Promise<string> }) => {
  const [items, setItems] = ${hook}<string[]>([])
  const add = async () => {
    const item = await load()
    ${update}
  }
  return <button type="button" onClick={add}>{items.length}</button>
}
`

const error = (setter = "setItems", state = "items") => [
  { messageId: "preferUpdaterFunction", data: { setter, state } },
]

ruleTester("tsx").run("prefer-updater-function", preferUpdaterFunction, {
  valid: [
    cart("setItems((previous) => [...previous, item])"),
    cart("setItems([item])"),
    cart("setItems(items)"),
    cart("setItems([item] as typeof items)"),
    cart("setItems(load.length > 0 ? [item] : [])"),
    cart(
      "setItems(items.map(() => item))",
      "const useState = <T,>(value: T): [T, (next: T) => void] => [value, () => {}]"
    ),
    cart("setItems([...items, item])", 'import { useState } from "./store"'),
    `import { useState } from "react"
export const Panel = ({ request }: { request: boolean }) => {
  const [dialog, setDialog] = useState({ open: request, request })
  if (dialog.request !== request) {
    setDialog({ open: request || dialog.open, request })
  }
  return <p>{String(dialog.open)}</p>
}
`,
    cart("setItems(pick(() => items))").replace(
      "export const",
      "declare const pick: (read: () => string[]) => string[]\nexport const"
    ),
  ],
  invalid: [
    { code: cart("setItems([...items, item])"), errors: error() },
    { code: cart("setItems(items.concat(item)!)"), errors: error() },
    {
      code: cart(
        "setItems([...items, item])",
        'import * as React from "react"',
        "React.useState"
      ),
      errors: error(),
    },
    {
      code: cart(
        "setItems([...items, item])",
        'import { useState as state } from "react"',
        "state"
      ),
      errors: error(),
    },
    {
      code: `import { useState } from "react"
export const Counter = () => {
  const [count, setCount] = useState(0)
  return <button type="button" onClick={() => setCount(count + 1)}>{count}</button>
}
`,
      errors: error("setCount", "count"),
    },
  ],
})
