import { ruleTester } from "../../../../test/rule-tester.ts"
import { noManualMemo } from "./no-manual-memo.ts"

const error = (messageId: "memo" | "useMemo" | "useCallback") => ({
  messageId,
})

ruleTester("tsx").run("no-manual-memo", noManualMemo, {
  valid: [
    'import { useState } from "react"\nexport const Counter = () => { const [count] = useState(0); const doubled = count * 2; return <p>{doubled}</p> }\n',
    'import * as React from "react"\nexport const Panel = () => { const [open] = React.useState(false); return <p>{String(open)}</p> }\n',
    "const useMemo = (make: () => number) => make()\nexport const value = useMemo(() => 1)\n",
    "const React = { memo: <T,>(component: T) => component }\nexport const Card = React.memo(() => null)\n",
    'import { useMemo } from "./local-cache"\nexport const value = useMemo(() => 1)\n',
    'import type { MemoExoticComponent } from "react"\nexport type Card = MemoExoticComponent<() => null>\n',
  ],
  invalid: [
    {
      code: 'import { useMemo } from "react"\nexport const Total = ({ items }: { items: number[] }) => { const total = useMemo(() => items.length, [items]); return <p>{total}</p> }\n',
      errors: [error("useMemo")],
    },
    {
      code: 'import { useCallback as stable } from "react"\nexport const Save = ({ onSave }: { onSave: () => void }) => { const save = stable(() => onSave(), [onSave]); return <button type="button" onClick={save}>Save</button> }\n',
      errors: [error("useCallback")],
    },
    {
      code: 'import { memo } from "react"\nconst Row = () => null\nexport const MemoRow = memo(Row)\n',
      errors: [error("memo")],
    },
    {
      code: 'import * as React from "react"\nexport const Card = React.memo(() => { const value = React.useMemo(() => 1, []); return <p>{value}</p> })\n',
      errors: [error("memo"), error("useMemo")],
    },
    {
      code: 'import R from "react"\nexport const Card = () => { const onClick = R.useCallback(() => {}, []); return <button type="button" onClick={onClick} /> }\n',
      errors: [error("useCallback")],
    },
    {
      code: 'import { useMemo } from "react"\nexport {}\n',
      errors: [error("useMemo")],
    },
    {
      code: 'import { useMemo } from "react"\nexport const read = (useMemo: () => number) => useMemo()\n',
      errors: [{ ...error("useMemo"), line: 1 }],
    },
  ],
})
