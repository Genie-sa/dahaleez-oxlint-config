import { ruleTester } from "../../../../test/rule-tester.ts"
import { useLogicalClasses } from "./use-logical-classes.ts"

const useLogical = (replacements: string) => ({
  messageId: "useLogical",
  data: { replacements },
})

ruleTester("tsx").run("use-logical-classes", useLogicalClasses, {
  valid: [
    'export const Row = () => <div className="ms-2 pe-4 text-start border-e rounded-ss" />\n',
    'export const Row = () => <div className="flex items-center gap-2 p-4" />\n',
    'export const Row = () => <div className="scroll-smooth overflow-x-auto mx-2 px-4 border-x" />\n',
    'export const Row = () => <div className="start-0 end-4" />\n',
    'export const label = "right-hand rule applies"\n',
    'export const Row = () => <div title="ml-2 is the old way" />\n',
    'declare const cn: (...values: unknown[]) => string\nexport const note = format("left-over items remain")\n',
    'const cva = (value: string) => value\nexport const button = cva("ml-2")\n',
  ],
  invalid: [
    {
      code: 'export const Row = () => <div className="ml-2 text-left" />\n',
      output: 'export const Row = () => <div className="ms-2 text-start" />\n',
      errors: [
        {
          ...useLogical("`ml-2` → `ms-2`, `text-left` → `text-start`"),
          line: 1,
          column: 40,
        },
      ],
    },
    {
      code: 'export const Row = () => <div className="md:hover:pr-4 !ml-2 -mr-2 ml-2!" />\n',
      output:
        'export const Row = () => <div className="md:hover:pe-4 !ms-2 -me-2 ms-2!" />\n',
      errors: [
        useLogical(
          "`md:hover:pr-4` → `md:hover:pe-4`, `!ml-2` → `!ms-2`, `-mr-2` → `-me-2`, `ml-2!` → `ms-2!`"
        ),
      ],
    },
    {
      code: "export const Row = () => <div className='border-l rounded-br-lg rounded-l float-right clear-left scroll-ml-4 left-1/2' />\n",
      output:
        "export const Row = () => <div className='border-s rounded-ee-lg rounded-s float-end clear-start scroll-ms-4 start-1/2' />\n",
      errors: [
        useLogical(
          "`border-l` → `border-s`, `rounded-br-lg` → `rounded-ee-lg`, `rounded-l` → `rounded-s`, `float-right` → `float-end`, `clear-left` → `clear-start`, `scroll-ml-4` → `scroll-ms-4`, `left-1/2` → `start-1/2`"
        ),
      ],
    },
    {
      code: 'declare const active: boolean\nexport const Row = () => <div className={`ml-2 ${active ? "" : ""}`} />\n',
      output: null,
      errors: [useLogical("`ml-2` → `ms-2`")],
    },
    {
      code: 'export const rowStyles = "pl-2 right-0"\n',
      output: 'export const rowStyles = "ps-2 end-0"\n',
      errors: [
        {
          ...useLogical("`pl-2` → `ps-2`, `right-0` → `end-0`"),
          line: 1,
          column: 25,
        },
      ],
    },
    {
      code: 'declare const cn: (...values: unknown[]) => string\ndeclare const active: boolean\nexport const label = cn("ml-2", active && "pr-4")\n',
      output:
        'declare const cn: (...values: unknown[]) => string\ndeclare const active: boolean\nexport const label = cn("ms-2", active && "pe-4")\n',
      errors: [useLogical("`ml-2` → `ms-2`"), useLogical("`pr-4` → `pe-4`")],
    },
    {
      code: 'import { cva as variants } from "class-variance-authority"\nexport const button = variants("px-2", { variants: { side: { start: "ml-auto" } } })\n',
      output:
        'import { cva as variants } from "class-variance-authority"\nexport const button = variants("px-2", { variants: { side: { start: "ms-auto" } } })\n',
      errors: [useLogical("`ml-auto` → `ms-auto`")],
    },
    {
      code: 'import * as merge from "tailwind-merge"\nexport const label = merge.twMerge("text-right")\n',
      output:
        'import * as merge from "tailwind-merge"\nexport const label = merge.twMerge("text-end")\n',
      errors: [useLogical("`text-right` → `text-end`")],
    },
  ],
})
