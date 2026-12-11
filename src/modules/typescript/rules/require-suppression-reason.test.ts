import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireSuppressionReason } from "./require-suppression-reason.ts"

const filename = "packages/core/src/x.ts"
const effectDiagnostics = "@effect-diagnostics"

ruleTester("ts").run("require-suppression-reason", requireSuppressionReason, {
  valid: [
    "// oxlint-disable-next-line no-console -- CLI output is the product here\nconsole.log(1)",
    "/* eslint-disable-next-line no-console -- CLI output is the product here */\nconsole.log(1)",
    "// oxlint-enable no-console\nexport {}",
    "/* oxlint-enable */\nexport {}",
    "// @ts-expect-error -- fixture checks a rejected assignment\nexport const explained: string = 1",
    "// @ts-expect-error fixture checks a rejected assignment\nexport const explained: string = 1",
    "// @ts-expect-error: fixture checks a rejected assignment\nexport const explained: string = 1",
    `// ${effectDiagnostics}-next-line asyncFunction:off -- the host adapter owns this call\nexport {}`,
    'export const quoted = "// oxlint-disable-next-line inside a string"',
    "/**\n * Prose that mentions eslint-disable mid-line is not a directive.\n * @ts-ignore -- a JSDoc gutter directive with a reason\n */\nexport const documented = 1",
    "/* eslint-disable\n    no-console,\n    no-debugger -- a rule list that spans lines */\nexport {}",
    "// Every oxlint-disable directive and @ts-expect-error needs a reason.\nexport {}",
    "#!/usr/bin/env node\nexport {}",
    {
      name: "a why: line directly above a -next-line directive is its reason",
      code: "// why: tsrs ships untyped entry points; the interfaces mirror them\n// oxlint-disable-next-line typescript/no-unsafe-type-assertion\nexport const sync = load() as Sync",
    },
    {
      name: "a lower minLength accepts a short reason",
      options: [{ minLength: 3 }],
      code: "// oxlint-disable-next-line no-console -- tmp\nconsole.log(1)",
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    ...[
      "// oxlint-disable-next-line no-console\nconsole.log(1)",
      "// eslint-disable-next-line no-console -- tmp\nconsole.log(1)",
      "/* oxlint-disable no-console */\nexport {}",
      "// @ts-expect-error\nexport const wrong: string = 1",
      "// @ts-expect-error --\nexport const wrong: string = 1",
      "// @ts-expect-error: tmp\nexport const wrong: string = 1",
      "export const trailing = 1 // eslint-disable-line no-console",
      "// @ts-nocheck\nexport {}",
      "// oxlint-disable-next-line no-console --\nexport const value = 1",
      "/**\n * @ts-ignore\n */\nexport {}",
      "/* eslint-disable no-console -- logging is the product here\n   eslint-disable-next-line no-debugger */\nexport {}",
    ].map((code) => ({ code, errors: [{ messageId: "missingReason" }] })),
    {
      name: "a why: line separated by code does not count",
      code: "// why: tsrs ships untyped entry points; the interfaces mirror them\n// oxlint-disable-next-line typescript/no-unsafe-type-assertion\nexport const sync = load() as Sync\n// oxlint-disable-next-line typescript/no-unsafe-type-assertion\nexport const ast = load() as Ast",
      errors: [{ messageId: "missingReason", line: 4 }],
    },
    {
      name: "a why: line counts only above a -next-line directive",
      code: "// why: tsrs ships untyped entry points; the interfaces mirror them\n/* oxlint-disable no-console */\nconsole.log(1)",
      errors: [{ messageId: "missingReason" }],
    },
    {
      name: "a short why: line is no reason",
      code: "// why: tmp\n// oxlint-disable-next-line no-console\nconsole.log(1)",
      errors: [{ messageId: "missingReason" }],
    },
    {
      name: "a higher minLength rejects a reason that passes the default",
      options: [{ minLength: 40 }],
      code: "// oxlint-disable-next-line no-console -- CLI output is the product\nconsole.log(1)",
      errors: [{ messageId: "missingReason" }],
    },
    {
      name: "a blanket directive names no rule",
      code: "// eslint-disable-next-line -- this directive names no rule at all\nexport const blanket = 1",
      errors: [{ messageId: "missingTarget" }],
    },
    {
      name: "a blanket file directive",
      code: "/* oxlint-disable */\nexport const blanket = 1",
      errors: [{ messageId: "missingTarget" }, { messageId: "missingReason" }],
    },
    {
      code: `// ${effectDiagnostics}\nexport {}`,
      errors: [{ messageId: "missingTarget" }, { messageId: "missingReason" }],
    },
    {
      code: `/* ${effectDiagnostics} effect/asyncFunction:off -- the host adapter owns this call */\nexport {}`,
      errors: [
        {
          messageId: "effectPrefix",
          data: {
            target: "effect/asyncFunction:off",
            bare: "asyncFunction:off",
          },
        },
      ],
    },
  ].map((test) => ({ ...test, filename })),
})
