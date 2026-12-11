import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireDestructuredHooks } from "./require-destructured-hooks.ts"

const filename = "src/todos.tsx"
const imports =
  'import { useMutation, useQuery, useQueries, useQueryClient } from "@tanstack/react-query"\n'
const results = `interface UseQueryResult<TData> { readonly data: TData | undefined; readonly isPending: boolean }
interface UseMutationResult<TData> { readonly data: TData | undefined; mutate(): void }
declare const useTodos: () => UseQueryResult<ReadonlyArray<string>>
declare const useCreateTodo: () => UseMutationResult<string>
`
const destructure = (hook: string) => ({
  messageId: "destructure",
  data: { hook },
})

ruleTester("tsx").run("require-destructured-hooks", requireDestructuredHooks, {
  valid: [
    {
      code: `${imports}const { data, isPending } = useQuery({ queryKey, queryFn })\n`,
    },
    { code: `${imports}const results = useQueries({ queries: [] })\n` },
    { code: `${imports}const queryClient = useQueryClient()\n` },
    {
      code: `${imports}export const useTodo = () => useQuery({ queryKey, queryFn })\n`,
    },
    {
      code: "const useQuery = () => ({ data: 1 })\nconst query = useQuery()\n",
    },
    {
      code: 'import { useQuery } from "./local-query"\nconst query = useQuery()\n',
    },
    {
      code: `${results}const { data } = useTodos()\nconst { mutate } = useCreateTodo()\n`,
    },
    {
      code: "declare const useToggle: () => { readonly on: boolean; toggle(): void }\nconst toggle = useToggle()\n",
    },
    {
      code: "const todos = useTodos()\n",
      settings: { dahaleez: { typeAware: false } },
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    {
      code: `${imports}export const Todos = () => {\n  const query = useQuery({ queryKey, queryFn })\n  return <List items={query.data} />\n}\n`,
      errors: [{ ...destructure("useQuery"), line: 3, column: 8 }],
    },
    {
      code: `${imports}const mutation = useMutation({ mutationFn })!\n`,
      errors: [destructure("useMutation")],
    },
    {
      code: 'import { useSuspenseQuery as useData } from "@tanstack/react-query"\nconst query = useData({ queryKey, queryFn })\n',
      errors: [destructure("useData")],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nlet query = RQ.useInfiniteQuery({ queryKey, queryFn })\n',
      errors: [destructure("useInfiniteQuery")],
    },
    {
      code: `${results}const todos = useTodos()\nconst create = useCreateTodo()\n`,
      errors: [destructure("useTodos"), destructure("useCreateTodo")],
    },
    {
      code: "const todos = useTodos()\nconst me = api.useMe()\nconst other = useOther()\n",
      options: [{ hooks: ["useTodos", "useMe"] }],
      settings: { dahaleez: { typeAware: false } },
      errors: [destructure("useTodos"), destructure("useMe")],
    },
  ].map((test) => ({ ...test, filename })),
})
