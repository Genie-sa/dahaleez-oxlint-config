import { ruleTester } from "../../../../test/rule-tester.ts"
import { forwardSignal } from "./forward-signal.ts"

const filename = "src/products.ts"
const imports =
  'import { infiniteQueryOptions, queryOptions, useInfiniteQuery } from "@tanstack/react-query"\n'
const requests = `declare const fetchProduct: (id: string, signal?: AbortSignal) => Promise<string>
declare const readCache: (id: string) => string
`
const forward = (callee: string) => ({
  messageId: "forwardSignal",
  data: { callee },
})

ruleTester("ts").run("forward-signal", forwardSignal, {
  valid: [
    `${imports}${requests}export const detail = (id: string) => queryOptions({ queryKey: ["product", id], queryFn: ({ signal }) => fetchProduct(id, signal) })\n`,
    `${imports}export const feed = () => queryOptions({ queryKey: ["feed"], queryFn: (context) => fetchFeed(context) })\n`,
    `${imports}export const feed = () => queryOptions({ queryKey: ["feed"], queryFn: ({ pageParam, ...rest }) => fetchFeed(pageParam, rest) })\n`,
    `${imports}export const list = () => queryOptions({ queryKey: ["posts"], queryFn: fetchPosts })\n`,
    `${imports}${requests}export const cached = (id: string) => queryOptions({ queryKey: ["cached", id], queryFn: () => readCache(id) })\n`,
    `${imports}export const constant = () => queryOptions({ queryKey: ["one"], queryFn: () => Promise.resolve(1) })\n`,
    `${imports}export const page = () => queryOptions({ queryKey: ["page"], queryFn: async ({ signal }) => (await fetch("/page", { signal })).json() })\n`,
    "const queryOptions = (options: unknown) => options\nexport const detail = (id: string) => queryOptions({ queryKey: [id], queryFn: () => fetchProduct(id) })\n",
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `${imports}${requests}export const detail = (id: string) => queryOptions({ queryKey: ["product", id], queryFn: () => fetchProduct(id) })\n`,
      errors: [{ ...forward("fetchProduct"), line: 4, column: 95 }],
    },
    {
      code: `${imports}export const page = () => queryOptions({ queryKey: ["page"], queryFn: async () => {\n  const response = await fetch("/page")\n  return response.json()\n} })\n`,
      errors: [forward("fetch")],
    },
    {
      code: `${imports}export const feed = () =>\n  useInfiniteQuery({\n    queryKey: ["feed"],\n    queryFn: async ({ pageParam }) => loadFeed(pageParam).then(parse),\n    initialPageParam: 0,\n    getNextPageParam: (last) => last.next,\n  })\n`,
      errors: [{ ...forward("loadFeed"), line: 5 }],
    },
    {
      code: `${imports}export const feed = () => infiniteQueryOptions({ queryKey: ["feed"], queryFn: (context) => loadFeed(context.pageParam), initialPageParam: 0, getNextPageParam: (last) => last.next })\n`,
      errors: [forward("loadFeed")],
    },
    {
      code: `${imports}${requests}export const detail = (id: string) => queryOptions({ queryKey: [id], queryFn: ({ signal: _signal }) => fetchProduct(id) })\n`,
      errors: [forward("fetchProduct")],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nimport * as posts from "./posts.api"\nexport const detail = (id: string) => RQ.queryOptions({ queryKey: ["post", id], queryFn: () => posts.fetchPost(id) })\n',
      errors: [forward("fetchPost")],
    },
    {
      code: 'import { queryOptions as options } from "@tanstack/react-query"\nexport const detail = (id: string) => options({ queryKey: ["post", id], queryFn: () => fetchPost(id) })\n',
      settings: { dahaleez: { typeAware: false } },
      errors: [forward("fetchPost")],
    },
    {
      code: `${requests}export const loader = (client: Client, id: string) => client.ensureQueryData({ queryKey: [id], queryFn: async () => fetchProduct(id) })\n`,
      errors: [forward("fetchProduct")],
    },
  ].map((test) => ({ ...test, filename })),
})
