import { ruleTester } from "../../../../test/rule-tester.ts"
import type { RestrictedPath } from "../../../lib/types.ts"
import { REACT_19_BANS } from "../manifest.ts"
import { rules } from "../plugin.ts"

const jsonPath = (path: RestrictedPath) =>
  path.importNames === undefined
    ? { name: path.name, message: path.message }
    : {
        name: path.name,
        message: path.message,
        importNames: [...path.importNames],
      }

const options = [
  { paths: (REACT_19_BANS.paths ?? []).map((path) => jsonPath(path)) },
]

const escape = (text: string): string =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`)

// why: the factory reports a composed `message` and has no messageIds to assert.
const banned = (code: string, ...bans: ReadonlyArray<string>) => ({
  code,
  options,
  errors: bans.map((ban) => ({
    message: new RegExp(`^${escape(ban)} is banned\\. \\S`, "u"),
  })),
})

ruleTester("tsx").run("banned-imports", rules["banned-imports"], {
  valid: [
    'import { use, useActionState } from "react"\n',
    'import { createRoot, hydrateRoot } from "react-dom/client"\n',
    'import { createPortal, flushSync } from "react-dom"\n',
    'import { act } from "react"\n',
    'import { forwardRef } from "./refs"\n',
  ].map((code) => ({ code, options })),
  invalid: [
    banned('import { forwardRef } from "react"\n', "`forwardRef` from `react`"),
    banned(
      'import { useContext as readContext } from "react"\n',
      "`useContext` from `react`"
    ),
    banned(
      'import { createFactory } from "react"\n',
      "`createFactory` from `react`"
    ),
    banned(
      'import { render, findDOMNode } from "react-dom"\n',
      "`render` from `react-dom`",
      "`findDOMNode` from `react-dom`"
    ),
    banned(
      'import { useFormState } from "react-dom"\n',
      "`useFormState` from `react-dom`"
    ),
    banned(
      'import { act } from "react-dom/test-utils"\n',
      "`react-dom/test-utils`"
    ),
    banned(
      'import TestRenderer from "react-test-renderer"\n',
      "`react-test-renderer`"
    ),
    banned('export { forwardRef } from "react"\n', "`forwardRef` from `react`"),
  ],
})
