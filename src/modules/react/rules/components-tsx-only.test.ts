import { ruleTester } from "../../../../test/rule-tester.ts"
import { componentsTsxOnly } from "./components-tsx-only.ts"

const errors = [{ messageId: "componentsTsxOnly" }]

ruleTester("tsx").run("components-tsx-only", componentsTsxOnly, {
  valid: [
    "export const Card = () => <div />\n",
    "export const List = () => <></>\n",
    'export { Card } from "./card"\nexport * from "./list"\nimport { Row } from "./row"\nexport { Row }\n',
    "export const Card = ({ open }: { open: boolean }) => (open ? <p>Open</p> : null)\n",
  ],
  invalid: [
    {
      code: "export const formatDate = (date: Date) => date.toISOString()\n",
      errors,
    },
    {
      code: 'import { useState } from "react"\nexport const useOpen = () => useState(false)\n',
      errors,
    },
    { code: "export type CardProps = { readonly title: string }\n", errors },
  ],
})
