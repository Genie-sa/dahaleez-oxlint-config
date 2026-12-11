import { ruleTester } from "../../../../test/rule-tester.ts"
import { exhaustiveKey } from "./exhaustive-key.ts"

const imports =
  'import { infiniteQueryOptions, queryOptions, skipToken, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"\n'
const missing = (name: string) => ({ messageId: "missingKey", data: { name } })

ruleTester("tsx").run("exhaustive-key", exhaustiveKey, {
  valid: [
    `${imports}export const postQueries = {\n  detail: (id: string) => queryOptions({ queryKey: ["posts", "detail", id], queryFn: () => fetchPost(id) }),\n}\n`,
    `${imports}const LIMIT = 20\nexport const feed = () => queryOptions({ queryKey: ["feed"], queryFn: () => fetchPage(LIMIT) })\n`,
    `${imports}export const search = (term: string, limit: number) =>\n  queryOptions({ queryKey: ["search", { term, limit }] as const, queryFn: () => find(term, limit) })\n`,
    `${imports}export const usePost = (props: { id: string }) => useQuery({ queryKey: ["post", props.id], queryFn: () => load(props.id) })\n`,
    `${imports}export const feed = () =>\n  infiniteQueryOptions({\n    queryKey: ["feed"],\n    queryFn: ({ pageParam }) => {\n      const cursor = pageParam\n      return load(cursor)\n    },\n    initialPageParam: 0,\n    getNextPageParam: (last) => last.next,\n  })\n`,
    `${imports}export const usePosts = (api: { get: (path: string) => Promise<unknown> }) => useQuery({ queryKey: ["posts"], queryFn: () => api.get("/posts") })\n`,
    `${imports}export const usePosts = () => {\n  const parse = (raw: unknown) => raw\n  function load() { return get("/posts") }\n  const pageSize = 50\n  return useQuery({ queryKey: ["posts"], queryFn: () => load().then(parse).then((rows) => rows.slice(0, pageSize)) })\n}\n`,
    `${imports}export const make = <T,>(id: string) => {\n  type Row = { value: T }\n  return queryOptions({ queryKey: ["row", id], queryFn: () => get<Row>(id) })\n}\n`,
    `${imports}export const usePrefetched = (id: string) => {\n  const queryClient = useQueryClient()\n  return useQuery({ queryKey: ["post", id], queryFn: () => loadThrough(queryClient, id) })\n}\n`,
    `${imports}export const usePost = (id: string, key: string[]) => useQuery({ queryKey: key, queryFn: () => load(id) })\n`,
    `${imports}export const list = (id: string) => queryOptions({ queryKey: ["list"], queryFn: fetchList })\n`,
    `${imports}export const usePost = (id: string) => {\n  const queryKey = ["post", id] as const\n  return useQuery({ queryKey, queryFn: () => load(id) })\n}\n`,
    'export const make = (id: string) => ({ queryKey: ["x"], queryFn: () => load(id) })\n',
    'const useQuery = (options: unknown) => options\nexport const usePost = (id: string) => useQuery({ queryKey: ["post"], queryFn: () => load(id) })\n',
  ],
  invalid: [
    {
      code: `${imports}export const postQueries = {\n  list: (page: number) => queryOptions({ queryKey: ["posts", "list"], queryFn: () => fetchPosts(page) }),\n}\n`,
      errors: [{ ...missing("page"), line: 3, column: 51 }],
    },
    {
      code: `${imports}export const useSearch = (term: string, locale: string) =>\n  useQuery({ queryKey: ["search"] as const, queryFn: () => find(term, locale, term) })\n`,
      errors: [missing("term"), missing("locale")],
    },
    {
      code: `${imports}export const usePosts = (userId: string) =>\n  useQuery({ queryKey: ["posts"], queryFn: async () => (await load()).filter((post) => post.author === userId) })\n`,
      errors: [missing("userId")],
    },
    {
      code: `${imports}export const usePost = (id?: string) => useQuery({ queryKey: ["post"], queryFn: id ? () => load(id) : skipToken })\n`,
      errors: [missing("id")],
    },
    {
      code: `${imports}export const search = (term: string, user: { id: string }, id: string) =>\n  queryOptions({ queryKey: ["search", { term: "all" }, user.id], queryFn: () => find(term, id) })\n`,
      errors: [missing("term"), missing("id")],
    },
    {
      code: `${imports}import { useState } from "react"\nexport const Feed = () => {\n  const [sort] = useState("new")\n  const { data } = useSuspenseQuery({ queryKey: ["feed"], queryFn: () => load(sort) })\n  return <List items={data} />\n}\n`,
      errors: [missing("sort")],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nexport const usePost = (id: string) => RQ.useQuery({ queryKey: ["post"], queryFn: () => load(id) })\n',
      errors: [missing("id")],
    },
    {
      code: 'import { useQueries as useMany } from "@tanstack/react-query"\nexport const usePosts = (ids: string[], locale: string) => useMany({ queries: ids.map((id) => ({ queryKey: ["post", id], queryFn: () => load(id, locale) })) })\n',
      errors: [missing("locale")],
    },
    {
      code: 'export const loader = (client: Client, id: string) => client.ensureQueryData({ queryKey: ["post"], queryFn: () => load(id) })\n',
      errors: [missing("id")],
    },
  ],
})
