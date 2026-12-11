import { describe, expect, it } from "vitest"

import { ruleTester } from "../../test/rule-tester.ts"
import { bannedImportsRule, globToRegExp } from "./banned-imports.ts"

describe("globToRegExp", () => {
  it.each([
    ["zod/*", "zod/v4", true],
    ["zod/*", "zod/v4/core", false],
    ["@effect/**", "@effect/platform/HttpClient", true],
    ["lodash", "lodash-es", false],
  ])("%s matches %s: %s", (glob, source, expected) => {
    expect(globToRegExp(glob).test(source)).toBe(expected)
  })
})

const options = [
  {
    paths: [
      {
        name: "react",
        importNames: ["forwardRef"],
        message: "Pass `ref` as a prop.",
      },
      { name: "moment", message: "Use Temporal." },
    ],
    patterns: [
      {
        group: ["@effect/schema", "@effect/schema/*"],
        message: 'Import Schema from "effect".',
      },
    ],
  },
]

ruleTester().run("banned-imports", bannedImportsRule("test"), {
  valid: [
    { code: 'import { useState } from "react";', options },
    { code: 'import * as React from "react"\nReact.useState()', options },
    { code: "const React = { forwardRef: 1 }\nReact.forwardRef", options },
    { code: 'import { Schema } from "effect";', options },
    { code: 'import moment from "moment";' },
  ],
  invalid: [
    {
      code: 'import * as React from "react"\nReact.forwardRef(() => null)',
      options,
      errors: [
        {
          messageId: "name",
          data: {
            name: "forwardRef",
            source: "react",
            reason: "Pass `ref` as a prop.",
          },
        },
      ],
    },
    {
      code: 'import R from "react"\nR.forwardRef(() => null)',
      options,
      errors: [{ messageId: "name" }],
    },
    {
      code: 'import { forwardRef, useState } from "react";',
      options,
      errors: [
        {
          message: "`forwardRef` from `react` is banned. Pass `ref` as a prop.",
        },
      ],
    },
    {
      code: 'import moment from "moment";',
      options,
      errors: [{ message: "`moment` is banned. Use Temporal." }],
    },
    { code: 'export * from "moment";', options, errors: 1 },
    { code: 'const m = await import("moment");', options, errors: 1 },
    { code: 'export { forwardRef } from "react";', options, errors: 1 },
    {
      code: 'import { Schema } from "@effect/schema/Schema";',
      options,
      errors: [
        {
          message:
            '`@effect/schema/Schema` is banned. Import Schema from "effect".',
        },
      ],
    },
  ],
})
