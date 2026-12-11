import { ruleTester } from "../../../../test/rule-tester.ts"
import { noFetchInQueryFn } from "./no-fetch-in-query-fn.ts"

const noFetch = (key: string) => ({ messageId: "noFetch", data: { key } })

ruleTester("ts").run("no-fetch-in-query-fn", noFetchInQueryFn, {
  valid: [
    'import { getTodos } from "./todos.api"\nuseQuery({ queryKey, queryFn: ({ signal }) => getTodos({ signal }) })\n',
    "const options = { queryFn: () => api.fetch(url) }\n",
    "const options = { queryFn: () => prefetch(url) }\n",
    "const options = { queryFn: fetchTodos }\n",
    "const options = { queryFn: () => getTodos(), select: (data: { href: string }) => fetch(data.href) }\n",
    'export const load = async () => (await fetch("/api/todos")).json()\n',
    'const fetch = (url: string) => Promise.resolve(url)\nconst options = { queryFn: () => fetch("/a") }\n',
    'import { fetch as undiciFetch } from "undici"\nconst options = { queryFn: () => undiciFetch("/a") }\n',
    'const options = { queryFn: (fetch: (url: string) => unknown) => fetch("/a") }\n',
  ],
  invalid: [
    {
      code: 'useQuery({\n  queryKey,\n  queryFn: async () => {\n    const response = await fetch("/api/todos")\n    return response.json()\n  },\n})\n',
      errors: [{ ...noFetch("queryFn"), line: 4, column: 27 }],
    },
    {
      code: 'const options = { mutationFn: (input: Todo) => fetch("/api/todos", { method: "POST", body: JSON.stringify(input) }) }\n',
      errors: [noFetch("mutationFn")],
    },
    {
      code: 'const options = { queryFn() { return globalThis.fetch("/a") } }\nconst other = { "queryFn": () => window.fetch("/b") }\n',
      errors: [noFetch("queryFn"), noFetch("queryFn")],
    },
  ],
})
