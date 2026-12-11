import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferDesignSystem } from "./prefer-design-system.ts"

const options = [
  {
    use: {
      Button: { from: "@/components/ui/button", elements: ["button"] },
      Dialog: {
        from: "@/components/ui/dialog",
        imports: { "@radix-ui/react-dialog": ["Root", "Content"] },
        reason: "It owns focus trapping.",
      },
    },
  },
]

ruleTester("tsx").run("prefer-design-system", preferDesignSystem, {
  valid: [
    { code: 'export const Save = () => <button type="button">Save</button>\n' },
    {
      code: 'import { Button } from "@/components/ui/button"\nexport const Save = () => <Button>Save</Button>\n',
      options,
    },
    {
      code: 'import { Portal } from "@radix-ui/react-dialog"\nexport const Layer = () => <Portal />\n',
      options,
    },
    {
      code: 'import * as Dialog from "@radix-ui/react-dialog"\nexport const Layer = () => <Dialog.Portal />\n',
      options,
    },
    {
      code: "const Root = () => null\nexport const Page = () => <Root />\n",
      options,
    },
    {
      code: 'import { Root } from "./tree"\nexport const Page = () => <Root />\n',
      options,
    },
    {
      code: 'import type { Root } from "@radix-ui/react-dialog"\nexport type R = typeof Root\n',
      options,
    },
  ],
  invalid: [
    {
      code: 'export const Save = () => <button type="button">Save</button>\n',
      options,
      errors: [
        {
          messageId: "element",
          data: {
            name: "Button",
            from: "@/components/ui/button",
            replaced: "button",
            reason: "",
          },
        },
      ],
    },
    {
      code: 'import { Root as DialogRoot } from "@radix-ui/react-dialog"\nexport const Modal = () => <DialogRoot>Open</DialogRoot>\n',
      options,
      errors: [
        {
          messageId: "import",
          data: {
            name: "Dialog",
            from: "@/components/ui/dialog",
            replaced: "Root",
            source: "@radix-ui/react-dialog",
            reason: " It owns focus trapping.",
          },
          line: 2,
        },
      ],
    },
    {
      code: 'import * as Dialog from "@radix-ui/react-dialog"\nexport const Modal = () => <Dialog.Root><Dialog.Content /></Dialog.Root>\n',
      options,
      errors: [{ messageId: "import" }, { messageId: "import" }],
    },
  ],
})
