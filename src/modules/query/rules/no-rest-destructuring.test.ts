import { ruleTester } from "../../../../test/rule-tester.ts"
import { noRestDestructuring } from "./no-rest-destructuring.ts"

const imports =
  'import { useQuery, useInfiniteQuery, useQueries, useMutation, useQueryClient } from "@tanstack/react-query"\n'
const rest = { messageId: "rest" }

ruleTester().run("no-rest-destructuring", noRestDestructuring, {
  valid: [
    `${imports}const { data, isPending: pending } = useQuery(options)\n`,
    `${imports}const { data: { id, ...fields } } = useQuery(options)\n`,
    `${imports}const { id, ...fields } = useQuery(options).data\n`,
    `${imports}const [first, ...otherQueries] = useQueries(options)\n`,
    `${imports}const [{ id, ...fields }] = useQueries({ queries, combine })\n`,
    `${imports}const { mutate, ...state } = useMutation(options)\n`,
    `${imports}const { fetchQuery, ...methods } = useQueryClient()\n`,
    `${imports}function f(useQuery) { const { data, ...rest } = useQuery() }\n`,
    'import { useQuery } from "./local"\nconst { data, ...rest } = useQuery()\n',
    `${imports}const query = useQuery(options)\nfunction f(query) { const { data, ...rest } = query }\n`,
  ],
  invalid: [
    {
      code: `${imports}const { data, ...state } = useQuery(options)\n`,
      errors: [{ ...rest, line: 2, column: 14 }],
    },
    {
      code: `${imports}const { ...all } = useInfiniteQuery(options)!\n`,
      errors: [rest],
    },
    {
      code: 'import { useSuspenseQuery as read } from "@tanstack/react-query"\nconst { data, ...others } = read(options)\n',
      errors: [rest],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nconst query = RQ.useSuspenseInfiniteQuery(options)\nconst { data, ...state } = query\n',
      errors: [rest],
    },
    {
      code: `${imports}const [{ data, ...state }, , { ...another } = {}] = useQueries({ queries })\n`,
      errors: [rest, rest],
    },
    {
      code: 'import { useSuspenseQueries as read } from "@tanstack/react-query"\nconst [{ data, ...state }] = read(options)\n',
      errors: [rest],
    },
    {
      code: `${imports}const results = useQueries(options)\nconst { data, ...state } = results[0]\n`,
      errors: [rest],
    },
    {
      code: `${imports}let state\n;({ ...state } = useQuery(options))\n`,
      errors: [rest],
    },
  ],
})
