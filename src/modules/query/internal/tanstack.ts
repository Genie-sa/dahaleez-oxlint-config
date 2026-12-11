import type { Context, ESTree } from "@oxlint/plugins"

import {
  isFunctionNode,
  memberPropertyName,
  propertyNamed,
  returnedExpression,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { importedMember } from "../../../lib/imports.ts"

export const TANSTACK_SOURCES: ReadonlySet<string> = new Set([
  "@tanstack/react-query",
  "@tanstack/query-core",
])

const QUERY_FACTORIES: ReadonlySet<string> = new Set([
  "queryOptions",
  "infiniteQueryOptions",
])

export const TRACKED_QUERY_HOOKS: ReadonlySet<string> = new Set([
  "useQuery",
  "useSuspenseQuery",
  "useInfiniteQuery",
  "useSuspenseInfiniteQuery",
])

const QUERY_HOOKS: ReadonlySet<string> = new Set([
  ...TRACKED_QUERY_HOOKS,
  "usePrefetchQuery",
  "usePrefetchInfiniteQuery",
])

export const QUERIES_HOOKS: ReadonlySet<string> = new Set([
  "useQueries",
  "useSuspenseQueries",
])

/** QueryClient methods taking one query's options. Matched by method name: the client is an instance no import names. */
const QUERY_CLIENT_METHODS: ReadonlySet<string> = new Set([
  "fetchQuery",
  "prefetchQuery",
  "ensureQueryData",
  "fetchInfiniteQuery",
  "prefetchInfiniteQuery",
  "ensureInfiniteQueryData",
])

const MUTATION_OPTIONS_CALLS: ReadonlySet<string> = new Set([
  "useMutation",
  "mutationOptions",
])

/** QueryClient methods whose first argument is a filter object that v4 also took as a positional key. */
export const FILTER_METHODS: ReadonlySet<string> = new Set([
  "invalidateQueries",
  "removeQueries",
  "refetchQueries",
  "cancelQueries",
  "resetQueries",
  "isFetching",
  "getQueriesData",
  "setQueriesData",
])

/** The TanStack Query export `callee` names, however it was imported. */
export const tanstackExport = (
  context: Context,
  callee: ESTree.Node
): string | undefined => importedMember(context, callee, TANSTACK_SOURCES)

/** The method a call invokes on its receiver: `client.fetchQuery(…)` reads as `fetchQuery`. */
export const methodName = (call: ESTree.CallExpression): string | undefined =>
  memberPropertyName(unwrapChain(call.callee))

const objectArgument = (
  call: ESTree.CallExpression
): ESTree.ObjectExpression | undefined => {
  const [first] = call.arguments
  if (first === undefined) {
    return undefined
  }
  const unwrapped = unwrapExpression(first)
  return unwrapped.type === "ObjectExpression" ? unwrapped : undefined
}

const objectsOf = (
  node: ESTree.Node | null
): ReadonlyArray<ESTree.ObjectExpression> => {
  if (node === null) {
    return []
  }
  const unwrapped = unwrapExpression(node)
  return unwrapped.type === "ObjectExpression" ? [unwrapped] : []
}

/** The entries of `useQueries({ queries })`: an array literal of options, or `ids.map((id) => ({ … }))`. */
const queriesEntries = (
  options: ESTree.ObjectExpression | undefined
): ReadonlyArray<ESTree.ObjectExpression> => {
  const queries = propertyNamed(options, "queries")
  if (queries === undefined) {
    return []
  }
  const value = unwrapExpression(queries.value)
  if (value.type === "ArrayExpression") {
    return value.elements.flatMap((element) => objectsOf(element))
  }
  if (value.type !== "CallExpression" || methodName(value) !== "map") {
    return []
  }
  const [mapper] = value.arguments
  if (!isFunctionNode(mapper)) {
    return []
  }
  return objectsOf(returnedExpression(mapper) ?? null)
}

/**
 * The object literals a call takes as one query's options each: the hooks and
 * QueryClient methods, the entries of `useQueries`, and with `factories` the
 * `queryOptions` / `infiniteQueryOptions` factories.
 */
export const queryOptionObjects = (
  context: Context,
  call: ESTree.CallExpression,
  { factories }: { readonly factories: boolean }
): ReadonlyArray<ESTree.ObjectExpression> => {
  const name = tanstackExport(context, call.callee)
  if (name !== undefined && QUERIES_HOOKS.has(name)) {
    return queriesEntries(objectArgument(call))
  }
  const isOptionsCall =
    name === undefined
      ? QUERY_CLIENT_METHODS.has(methodName(call) ?? "")
      : QUERY_HOOKS.has(name) || (factories && QUERY_FACTORIES.has(name))
  const options = isOptionsCall ? objectArgument(call) : undefined
  return options === undefined ? [] : [options]
}

/** The object literal a `useMutation` or `mutationOptions` call takes as its options. */
export const mutationOptionObject = (
  context: Context,
  call: ESTree.CallExpression
): ESTree.ObjectExpression | undefined =>
  MUTATION_OPTIONS_CALLS.has(tanstackExport(context, call.callee) ?? "")
    ? objectArgument(call)
    : undefined

/** The inline functions a `queryFn` can run: the value itself, or the function branches of `id ? fn : skipToken`. */
export const queryFunctions = (
  value: ESTree.Node | undefined
): ReadonlyArray<FunctionNode> => {
  if (value === undefined) {
    return []
  }
  const unwrapped = unwrapExpression(value)
  if (unwrapped.type === "ConditionalExpression") {
    return [unwrapped.consequent, unwrapped.alternate].flatMap((branch) => {
      const candidate = unwrapExpression(branch)
      return isFunctionNode(candidate) ? [candidate] : []
    })
  }
  return isFunctionNode(unwrapped) ? [unwrapped] : []
}
