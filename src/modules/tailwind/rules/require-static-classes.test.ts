import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireStaticClasses } from "./require-static-classes.ts"

const splitClass = { messageId: "splitClass" }

ruleTester("tsx").run("require-static-classes", requireStaticClasses, {
  valid: [
    'const Chip = () => <div className="bg-blue-500 text-white" />\n',
    'const Chip = () => <div className={active ? "bg-red-500" : "bg-blue-500"} />\n',
    'const Chip = () => <div className={`flex ${active ? "bg-red-500" : "bg-blue-500"} ${className}`} />\n',
    'const Chip = () => <div className={`flex${active ? " bg-red-500" : ""}`} />\n',
    'const Chip = () => <div className={"flex " + size + " text-white"} />\n',
    'cn(first + " " + second, "flex" + (active ? " items-center" : ""))\n',
    'cn("flex", active && "bg-blue-500", colors[tone], { "text-sm": count + 1 })\n',
    'cn(`id-${id}` === key ? "block" : "hidden", lookup(`key-${tone}`))\n',
    "const Chip = () => <div title={`bg-${tone}-500`} />\n",
    'const label = "bg-" + tone\n',
    'import clsx from "clsx"\nfunction f(clsx) { return clsx(`id-${id}`) }\n',
    "const value = `id-${id}`\nconst Chip = (value) => <div className={value} />\n",
    "const rowStyles = { width: `${width}px` }\n",
    "cn(`flex\\n${size}\\ttext-white`, count + 1)\n",
  ],
  invalid: [
    {
      code: 'const classes = ["block", `bg-${tone}`].join(" ")\n',
      errors: [splitClass],
    },
    {
      code: "const Chip = () => <div className={`bg-${tone}-500`} />\n",
      errors: [{ ...splitClass, line: 1, column: 35 }],
    },
    {
      code: "const Chip = () => <div class={`${variant}:block`} />\n",
      errors: [splitClass],
    },
    {
      code: 'const Chip = () => <div wrapperClassName={"bg-" + tone + "-500"} />\n',
      errors: [splitClass],
    },
    {
      code: 'cn("flex", active && `text-${size}`, { [`bg-${tone}`]: active })\n',
      errors: [splitClass, splitClass],
    },
    {
      code: 'const chipClasses = `hover:bg-${active ? "red" : "blue"}-500`\n',
      errors: [splitClass],
    },
    {
      code: 'const rowClassName = active ? "block" : "w-[" + width + "px]"\n',
      errors: [splitClass],
    },
    {
      code: 'import { clsx as join } from "clsx"\njoin(["block", tone + "-500"])\n',
      errors: [splitClass],
    },
    {
      code: 'import * as merge from "tailwind-merge"\nmerge.twMerge(`p-${space}`)\n',
      errors: [splitClass],
    },
    {
      code: 'import { cn as join } from "./utils"\njoin("text-" + size)\n',
      errors: [splitClass],
    },
    {
      code: "const value = `bg-${tone}`\nconst Chip = () => <div className={cn(value, value)} />\n",
      errors: [splitClass],
    },
    {
      code: 'cn(`flex ${active ? `bg-${tone}` : "block"}`)\n',
      errors: [splitClass],
    },
  ],
})
