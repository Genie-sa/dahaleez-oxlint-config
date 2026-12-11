import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferCn } from "./prefer-cn.ts"

const declared =
  "declare const active: boolean\ndeclare const size: string\ndeclare const cn: (...values: unknown[]) => string\n"
const attribute = { messageId: "attribute" }

ruleTester("tsx").run("prefer-cn", preferCn, {
  valid: [
    'export const Chip = () => <span className="px-2 py-1 text-sm" />\n',
    `${declared}export const Chip = () => <span className={cn("px-2", active && "bg-black")} />\n`,
    'import { twMerge } from "tailwind-merge"\ndeclare const active: boolean\nexport const Chip = () => <span className={twMerge("px-2", active && "bg-black")} />\n',
    "export const Chip = () => <span className={`px-2 py-1`} />\n",
    "declare const preset: string\nexport const Chip = () => <span className={preset} />\n",
    `${declared}export const Chip = () => {\n  const chipClasses = cn("px-2", active && "bg-black")\n  return <span className={chipClasses} />\n}\n`,
    "declare const theme: { build: () => string }\nexport const Chip = () => <span className={theme.build()} />\n",
    'declare const clsx: (...values: unknown[]) => string\ndeclare const active: boolean\nexport const Chip = () => <span className={clsx("px-2", active && "bg-black")} />\n',
    `${declared}export const Chip = () => <span title={active ? "on" : "off"} />\n`,
    "declare const active: boolean\ndeclare const styles: { a: object; b: object }\nexport const rowStyles = active ? styles.a : styles.b\n",
  ],
  invalid: [
    {
      code: `${declared}export const Chip = () => <span className={\`px-2 \${active ? "bg-black" : "bg-white"}\`} />\n`,
      errors: [{ ...attribute, line: 4, column: 32 }],
    },
    {
      code: `${declared}export const Chip = () => <span class={active ? "bg-black" : "bg-white"} />\n`,
      errors: [attribute],
    },
    {
      code: `${declared}export const Chip = () => <span wrapperClassName={active && "bg-black"} />\n`,
      errors: [attribute],
    },
    {
      code: `${declared}export const Chip = () => <span className={"px-2 " + size} />\n`,
      errors: [attribute],
    },
    {
      code: 'declare const parts: string[]\nexport const Chip = () => <span className={parts.join(" ")} />\n',
      errors: [attribute],
    },
    {
      code: 'import { clsx as classes } from "clsx"\ndeclare const active: boolean\nexport const Chip = () => <span className={classes("px-2", active && "bg-black")} />\n',
      errors: [attribute],
    },
    {
      code: 'import classNames from "classnames"\nimport * as merge from "tailwind-merge"\ndeclare const active: boolean\nexport const A = () => <span className={classNames("px-2", { "bg-black": active })} />\nexport const B = () => <span className={merge.twJoin("px-2", active && "bg-black")} />\n',
      errors: [attribute, attribute],
    },
    {
      code: `${declared}export const Chip = () => {\n  const style = active ? "bg-black" : "bg-white"\n  return <span className={style} />\n}\n`,
      errors: [{ messageId: "precomputed", line: 6 }],
    },
    {
      code: `${declared}export const Chip = () => {\n  const rowStyles = active ? "bg-black" : "bg-white"\n  return <span className={rowStyles} />\n}\n`,
      errors: [{ messageId: "declaration", line: 5 }],
    },
    {
      code: `${declared}export const chipClasses = [size, active && "ring-2"].join(" ")\n`,
      errors: [{ messageId: "declaration" }],
    },
  ],
})
