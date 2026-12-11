import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireImeSafeEnterHandler } from "./require-ime-safe-enter-handler.ts"

const header = "declare const send: () => void\n"
const errors = [{ messageId: "composition" }]

ruleTester("tsx").run(
  "require-ime-safe-enter-handler",
  requireImeSafeEnterHandler,
  {
    valid: [
      '<textarea onKeyDown={(e) => { if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return; if (e.key === "Enter") send() }} />',
      '<input onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) send() }} />',
      '<textarea onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send() }} />',
      '<input onCompositionStart={() => {}} onKeyDown={(e) => { if (e.key === "Enter") send() }} />',
      '<input type="checkbox" onKeyDown={(e) => { if (e.key === "Enter") send() }} />',
      '<input type={kind} onKeyDown={(e) => { if (e.key === "Enter") send() }} />',
      '<input disabled onKeyDown={(e) => { if (e.key === "Enter") send() }} />',
      '<input readOnly onKeyDown={(e) => { if (e.key === "Enter") send() }} />',
      '<div onKeyDown={(e) => { if (e.key === "Enter") send() }} />',
      '<input onKeyDown={(e) => { if (e.key === "Escape") send() }} />',
      '<input onKeyDown={(e) => { const e2 = { key: "Enter" }; if (e2.key === "Enter") send(); void e }} />',
      '<input onKeyDown={(e) => { e = other; if (e.key === "Enter") send() }} />',
      '<input onKeyDown={(e) => { setTimeout(() => { if (e.key === "Enter") send() }) }} />',
    ].map(
      (jsx) =>
        `${header}declare const kind: string\ndeclare let other: never\nexport const Field = () => ${jsx}\n`
    ),
    invalid: [
      '<textarea onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />',
      '<input onKeyDown={(e) => { if (e.key === "Enter") send() }} />',
      '<input type="search" onKeyDown={(e) => { if (e.key !== "Enter") return; send() }} />',
      '<input onKeyDown={(e) => { if ("Enter" === e.nativeEvent.code) send() }} />',
      '<input onKeyDown={(event) => { switch (event.key) { case "Enter": send() } }} />',
      '<input disabled={false} onKeyDown={function (e) { if (e.key === "Enter") e.currentTarget.blur() }} />',
    ]
      .map((jsx) => ({
        code: `${header}export const Field = () => ${jsx}\n`,
        errors,
      }))
      .concat([
        {
          code: `${header}const onKeyDown = (e: { key: string }) => { if (e.key === "Enter") send() }
export const Fields = () => <><input onKeyDown={onKeyDown} /><textarea onKeyDown={onKeyDown} /></>
`,
          errors,
        },
      ]),
  }
)
