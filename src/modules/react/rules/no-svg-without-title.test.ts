import { ruleTester } from "../../../../test/rule-tester.ts"
import { noSvgWithoutTitle } from "./no-svg-without-title.ts"

const header =
  "declare const label: string\ndeclare const Svg: () => JSX.Element\n"
const errors = [{ messageId: "missingName" }]

ruleTester("tsx").run("no-svg-without-title", noSvgWithoutTitle, {
  valid: [
    '<svg viewBox="0 0 16 16"><title>Company mark</title><path d="M0 0h16v16H0z" /></svg>',
    '<svg viewBox="0 0 16 16"><path d="M0 0h16v16H0z" /><title>Company mark</title></svg>',
    '<svg viewBox="0 0 16 16" aria-label="Company mark" />',
    '<svg viewBox="0 0 16 16" aria-label={label} />',
    '<svg viewBox="0 0 16 16" aria-hidden="true" />',
    '<svg viewBox="0 0 16 16" aria-hidden />',
    '<svg viewBox="0 0 16 16" aria-hidden={0} />',
    '<svg viewBox="0 0 16 16" role="presentation" />',
    '<svg viewBox="0 0 16 16" role="none" />',
    '<svg viewBox="0 0 16 16"><title>{label}</title></svg>',
    '<svg viewBox="0 0 16 16"><title><tspan>Company mark</tspan></title></svg>',
    "<Svg />",
  ].map((jsx) => `${header}export const Mark = () => ${jsx}\n`),
  invalid: [
    '<svg viewBox="0 0 16 16"><desc>A filled square</desc></svg>',
    '<svg viewBox="0 0 16 16" {...{ id: "x" }} />',
    '<svg viewBox="0 0 16 16"><title>{false}</title></svg>',
    '<svg viewBox="0 0 16 16"><title>   </title></svg>',
    '<svg viewBox="0 0 16 16"><path d="M0 0h16v16H0z" /></svg>',
    '<svg viewBox="0 0 16 16" />',
    '<svg viewBox="0 0 16 16" aria-hidden="false" />',
    '<svg viewBox="0 0 16 16" aria-hidden={false} />',
    '<svg viewBox="0 0 16 16" aria-label="" />',
    '<svg viewBox="0 0 16 16" role="img" />',
  ].map((jsx) => ({
    code: `${header}export const Mark = () => ${jsx}\n`,
    errors,
  })),
})
