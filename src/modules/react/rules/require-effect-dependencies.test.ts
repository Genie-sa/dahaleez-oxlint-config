import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireEffectDependencies } from "./require-effect-dependencies.ts"

const filename = "src/clock.tsx"
const errors = [{ messageId: "missingDependencies" }]

ruleTester("tsx").run(
  "require-effect-dependencies",
  requireEffectDependencies,
  {
    valid: [
      "import { useEffect } from 'react'\nexport const Clock = () => { useEffect(() => {}, []); return null }",
      "import { useLayoutEffect } from 'react'\nexport const Clock = ({ id }: { id: string }) => { useLayoutEffect(() => {}, [id]); return null }",
      "import { useEffect } from 'react'\ndeclare const args: [() => void, ReadonlyArray<unknown>]\nexport const Clock = () => { useEffect(...args); return null }",
      {
        name: "a local useEffect shadows the import",
        code: "import { useEffect } from 'react'\nexport const Clock = () => { const useEffect = (run: () => void) => run(); useEffect(() => {}); return null }",
      },
      {
        name: "a useEffect that is not React's",
        code: "import { useEffect } from './effects'\nexport const Clock = () => { useEffect(() => {}); return null }",
      },
      {
        name: "a dependency array held in a const",
        code: "import { useEffect } from 'react'\nconst none: ReadonlyArray<unknown> = []\nexport const Clock = () => { useEffect(() => {}, none); return null }",
      },
      {
        name: "a parameter named undefined is not the global",
        code: "import { useEffect } from 'react'\nexport const Clock = ({ undefined }: { undefined: ReadonlyArray<unknown> }) => { useEffect(() => {}, undefined); return null }",
      },
      {
        name: "the nearest legitimate pattern: other hooks take one argument",
        code: "import { useMemo } from 'react'\nexport const Clock = () => useMemo(() => 1)",
      },
    ].map((test) =>
      typeof test === "string"
        ? { code: test, filename }
        : { ...test, filename }
    ),
    invalid: [
      "import { useEffect } from 'react'\nexport const Clock = () => { useEffect(() => {}); return null }",
      "import { useLayoutEffect } from 'react'\nexport const Clock = () => { useLayoutEffect(() => {}); return null }",
      "import { useInsertionEffect } from 'react'\nexport const Clock = () => { useInsertionEffect(() => {}); return null }",
      {
        name: "an explicit undefined dependency array",
        code: "import { useEffect } from 'react'\nexport const Clock = () => { useEffect(() => {}, undefined); return null }",
      },
      {
        name: "a void dependency array",
        code: "import { useEffect } from 'react'\nexport const Clock = () => { useEffect(() => {}, void 0); return null }",
      },
      {
        name: "an aliased import",
        code: "import { useEffect as onRender } from 'react'\nexport const Clock = () => { onRender(() => {}); return null }",
      },
      {
        name: "a default import",
        code: "import React from 'react'\nexport const Clock = () => { React.useEffect(() => {}); return null }",
      },
      {
        name: "a namespace import",
        code: "import * as React from 'react'\nexport const Clock = () => { React.useLayoutEffect(() => {}); return null }",
      },
    ].map((test) =>
      typeof test === "string"
        ? { code: test, filename, errors }
        : { ...test, filename, errors }
    ),
  }
)
