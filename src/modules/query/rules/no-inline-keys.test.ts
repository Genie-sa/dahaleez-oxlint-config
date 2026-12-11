import { ruleTester } from "../../../../test/rule-tester.ts"
import { noInlineKeys } from "./no-inline-keys.ts"

const imports = `import { useInfiniteQuery, useIsFetching, useQueries, useQuery, useSuspenseInfiniteQuery, useSuspenseQueries, useSuspenseQuery, queryOptions } from "@tanstack/react-query"\n`
const inlineKey = { messageId: "inlineKey" }

ruleTester("ts").run("no-inline-keys", noInlineKeys, {
  valid: [
    `${imports}export const todos = () => queryOptions({ queryKey: ["todos"], queryFn: getTodos })\n`,
    `${imports}useQuery(queryOptions({ queryKey: ["todos"], queryFn: getTodos }))\n`,
    `${imports}useQuery({ queryKey: todoKeys.all(), queryFn: getTodos })\n`,
    `${imports}useQuery({ queryKey, queryFn: getTodos })\n`,
    `${imports}useQuery({ ...todoQueries.list(), staleTime: 1000 })\n`,
    `${imports}useQueries({ queries: buildQueries() })\n`,
    `${imports}useQueries({ queries: [{ queryKey: todoKeys.detail(1) }] })\n`,
    'import { useMutation } from "@tanstack/react-query"\nuseMutation({ mutationKey: ["todos"], mutationFn: save })\n',
    'const useQuery = (options: unknown) => options\nuseQuery({ queryKey: ["todos"] })\n',
    'useQuery({ queryKey: ["todos"] })\n',
    'client.useQuery({ queryKey: ["todos"] })\n',
    "client.getQueryData(todoKeys.detail(1))\n",
    "client.setQueryData(todoKeys.all(), next)\n",
    'getQueryData(["todos"])\n',
    'client.invalidateQueries(["todos"])\n',
    'make({ queryKey: ["todos"] }).invalidateQueries()\n',
  ],
  invalid: [
    {
      code: `${imports}export const useTodo = (id: string) =>\n  useQuery({\n    queryKey: ["todos", id],\n    queryFn: () => getTodo(id),\n  })\n`,
      errors: [{ ...inlineKey, line: 4, column: 14 }],
    },
    {
      code: `${imports}useQuery({ queryKey: ["todos"] as const })\n`,
      errors: [inlineKey],
    },
    {
      code: `${imports}useQuery({ "queryKey": ["todos"] })\n`,
      errors: [inlineKey],
    },
    {
      code: `${imports}useSuspenseQuery({ queryKey: ["a"] })\nuseInfiniteQuery({ queryKey: ["b"] })\nuseSuspenseInfiniteQuery({ queryKey: ["c"] })\nuseIsFetching({ queryKey: ["d"] })\n`,
      errors: [inlineKey, inlineKey, inlineKey, inlineKey],
    },
    {
      code: `${imports}useQueries({ queries: [{ queryKey: ["todos"], queryFn: getTodos }] })\n`,
      errors: [inlineKey],
    },
    {
      code: `${imports}useSuspenseQueries({ queries: ids.map((id) => ({ queryKey: ["todo", id], queryFn: () => getTodo(id) })) })\n`,
      errors: [inlineKey],
    },
    {
      code: 'import { useQuery as useCached } from "@tanstack/react-query"\nuseCached({ queryKey: ["todos"] })\n',
      errors: [inlineKey],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nRQ.useQuery({ queryKey: ["todos"] })\n',
      errors: [inlineKey],
    },
    {
      code: [
        'client.invalidateQueries({ queryKey: ["a"] })',
        'client.removeQueries({ queryKey: ["b"] })',
        'client.refetchQueries({ queryKey: ["c"] })',
        'client.cancelQueries({ queryKey: ["d"] })',
        'client.resetQueries({ queryKey: ["e"] })',
        'client.fetchQuery({ queryKey: ["f"], queryFn: load })',
        'client.prefetchQuery({ queryKey: ["g"], queryFn: load })',
        'client.ensureQueryData({ queryKey: ["h"], queryFn: load })',
        'client.getQueriesData({ queryKey: ["i"] })',
        'client.setQueriesData({ queryKey: ["j"] }, next)',
        'client.fetchInfiniteQuery({ queryKey: ["k"], queryFn: load })',
        "",
      ].join("\n"),
      errors: Array.from({ length: 11 }, () => inlineKey),
    },
    {
      code: 'const cached = client.getQueryData(["todos", id])\n',
      errors: [
        {
          messageId: "inlinePositionalKey",
          data: { method: "getQueryData" },
          column: 35,
        },
      ],
    },
    {
      code: 'client.setQueryData(["todos", id], next)\nclient.getQueryState(["todos"])\n',
      errors: [
        { messageId: "inlinePositionalKey", data: { method: "setQueryData" } },
        { messageId: "inlinePositionalKey", data: { method: "getQueryState" } },
      ],
    },
  ],
})
