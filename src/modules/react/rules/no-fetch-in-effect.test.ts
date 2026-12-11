import { ruleTester } from "../../../../test/rule-tester.ts"
import { noFetchInEffect } from "./no-fetch-in-effect.ts"

const hook = (body: string, imports = 'import { useEffect } from "react"') =>
  `${imports}
declare const setUsers: (users: unknown) => void
export const useUsers = () => {
  useEffect(() => {
    ${body}
  }, [])
}
`

const fetchError = (hookName = "useEffect") => ({
  messageId: "fetchInEffect",
  data: { hook: hookName },
})

ruleTester("tsx").run("no-fetch-in-effect", noFetchInEffect, {
  valid: [
    'import { useQuery } from "@tanstack/react-query"\nexport const useUsers = () => useQuery({ queryKey: ["users"], queryFn: () => fetch("/api/users") })\n',
    'export const loadUsers = () => fetch("/api/users")\n',
    hook('void fetch("/api/users", { method: "POST", body: "{}" })'),
    hook('void fetch("/api/track")'),
    hook(`void fetch(\`/api/analytics/\${"page"}\`)`),
    hook('const fetch = (url: string) => url\nfetch("/api/users")'),
    hook(
      'void axios.post("/api/users", {})',
      'import { useEffect } from "react"\nimport axios from "axios"'
    ),
    hook(
      'void axios.get("/api/users")',
      'import { useEffect } from "react"\nimport { axios } from "./http"'
    ),
    hook(
      'void load("/api/users")',
      'import { useEffect } from "./effects"\ndeclare const load: (url: string) => void\nconst fetch = 1\nvoid fetch'
    ),
    hook(
      "Effect.runSync(Effect.log(1))",
      'import { useEffect } from "react"\nimport { Effect } from "effect"'
    ),
    hook(
      "const Effect = { runPromise: (x: unknown) => x }\nEffect.runPromise(1)"
    ),
    'import { useEffect } from "react"\nexport const useUsers = () => {\n  useEffect(() => {}, [fetch("/api/users")])\n}\n',
  ],
  invalid: [
    {
      code: hook('void fetch("/api/users").then(setUsers)'),
      errors: [fetchError()],
    },
    {
      code: hook(
        'const load = async () => setUsers(await (await window.fetch("/api/users")).json())\nvoid load()'
      ),
      errors: [fetchError()],
    },
    {
      code: hook(
        'void fetch("/api/login", { method: "get" })',
        'import { useLayoutEffect as useEffect } from "react"'
      ),
      errors: [fetchError("useLayoutEffect")],
    },
    {
      code: hook(
        'void http.get("/api/users").then(setUsers)',
        'import { useEffect } from "react"\nimport http from "axios"'
      ),
      errors: [fetchError()],
    },
    {
      code: hook(
        'void axios({ url: "/api/users" })',
        'import { useEffect } from "react"\nimport axios from "axios"'
      ),
      errors: [fetchError()],
    },
    {
      code: hook(
        'void api.get("users")',
        'import { useEffect } from "react"\nimport ky from "ky"\nconst api = ky.extend({ prefixUrl: "/api" })'
      ),
      errors: [fetchError()],
    },
    {
      code: `import * as React from "react"
import { Effect } from "effect"
declare const loadUsers: Effect.Effect<unknown>
export const useUsers = (setUsers: (users: unknown) => void) => {
  React.useEffect(() => {
    void Effect.runPromise(loadUsers).then(setUsers)
  }, [setUsers])
}
`,
      errors: [
        {
          messageId: "effectRunInEffect",
          data: { hook: "useEffect", run: "runPromise" },
        },
      ],
    },
    {
      code: hook(
        "const fiber = Fx.runFork(loadUsers)\nvoid fiber",
        'import { useEffect } from "react"\nimport { Effect as Fx } from "effect"\ndeclare const loadUsers: Fx.Effect<unknown>'
      ),
      errors: [
        {
          messageId: "effectRunInEffect",
          data: { hook: "useEffect", run: "runFork" },
        },
      ],
    },
  ],
})
