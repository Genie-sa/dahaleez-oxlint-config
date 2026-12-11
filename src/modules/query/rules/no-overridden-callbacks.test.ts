import { ruleTester } from "../../../../test/rule-tester.ts"
import { noOverriddenCallbacks } from "./no-overridden-callbacks.ts"

const imports =
  'import { queryOptions, useMutation, useQuery } from "@tanstack/react-query"\n'

ruleTester("ts").run("no-overridden-callbacks", noOverriddenCallbacks, {
  valid: [
    `${imports}export const useCreatePost = (config: Config = {}) => {\n  const { onSuccess, ...rest } = config\n  return useMutation({\n    onSuccess: (...args) => {\n      invalidate()\n      onSuccess?.(...args)\n    },\n    ...rest,\n    mutationFn: createPost,\n  })\n}\n`,
    `${imports}export const usePosts = (queryConfig = {}) => useQuery({ ...postQueries.list(), staleTime: 60_000, ...queryConfig })\n`,
    `${imports}export const useSync = (config: Config) => useMutation({ retry: false, ...config, mutationFn: sync })\n`,
    "export const merged = (config: Config) => ({ onSuccess: done, ...config })\n",
    "const useMutation = (options: unknown) => options\nexport const useCreate = (config: Config) => useMutation({ onSuccess: done, ...config })\n",
  ],
  invalid: [
    {
      code: `${imports}export const useCreate = (config: Config) =>\n  useMutation({ mutationFn: create, onSuccess: invalidate, ...config })\n`,
      errors: [
        {
          messageId: "spreadOverridesCallback",
          data: { keys: "`mutationFn`, `onSuccess`", callback: "onSuccess" },
          line: 3,
          column: 59,
        },
      ],
    },
    {
      code: `${imports}export const useCreate = (config: Config) => {\n  const { onSuccess, ...rest } = config\n  return useMutation({ onSuccess, onError: rollback, ...rest })\n}\n`,
      errors: [
        {
          messageId: "spreadOverridesCallback",
          data: { keys: "`onError`", callback: "onError" },
        },
      ],
    },
    {
      code: 'import { useMutation as useWrite } from "@tanstack/react-query"\nexport const useToggle = (config: Config) => useWrite({ onMutate: snapshot, ...config })\n',
      errors: [{ messageId: "spreadOverrides", data: { keys: "`onMutate`" } }],
    },
    {
      code: `${imports}export const detail = (id: string, extra: object) =>\n  queryOptions({ queryKey: ["post", id], queryFn: () => load(id), ...extra })\n`,
      errors: [
        {
          messageId: "spreadOverrides",
          data: { keys: "`queryKey`, `queryFn`" },
        },
      ],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nexport const usePost = (extra: object) => RQ.useQuery({ queryFn: load, ...extra })\n',
      errors: [{ messageId: "spreadOverrides", data: { keys: "`queryFn`" } }],
    },
  ],
})
