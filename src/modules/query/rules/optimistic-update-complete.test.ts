import { ruleTester } from "../../../../test/rule-tester.ts"
import { optimisticUpdateComplete } from "./optimistic-update-complete.ts"

const imports =
  'import { mutationOptions, useMutation, useQueryClient } from "@tanstack/react-query"\n'
const cancelFirst = { messageId: "cancelFirst" }
const returnSnapshot = { messageId: "returnSnapshot" }
const rollback = { messageId: "rollback" }

ruleTester("ts").run("optimistic-update-complete", optimisticUpdateComplete, {
  valid: [
    `${imports}export const useToggleLike = () => {
  const queryClient = useQueryClient()
  return useMutation({
    onMutate: async ({ id, liked }) => {
      await queryClient.cancelQueries({ queryKey: postKeys.detail(id) })
      const previous = queryClient.getQueryData(postKeys.detail(id))
      if (previous) {
        queryClient.setQueryData(postKeys.detail(id), { ...previous, liked })
      }
      return { previous }
    },
    onError: (_error, { id }, context) => {
      if (context?.previous) queryClient.setQueryData(postKeys.detail(id), context.previous)
    },
    mutationFn: toggleLike,
  })
}
`,
    `${imports}export const useRename = () =>
  useMutation({
    onMutate: async ({ id, name }) => {
      await Promise.all([queryClient.cancelQueries({ queryKey: a }), queryClient.cancelQueries({ queryKey: b })])
      const previous = queryClient.getQueriesData({ queryKey: a })
      queryClient.setQueriesData({ queryKey: a }, rename(id, name))
      return { previous }
    },
    ...callbacks,
    mutationFn: rename,
  })
`,
    `${imports}export const useTrack = () => useMutation({ onMutate: () => log("start"), mutationFn: track })\n`,
    `${imports}export const useSave = () => useMutation({ mutationFn: save, onSuccess: (data) => queryClient.setQueryData(key, data) })\n`,
    "const useMutation = (options: unknown) => options\nexport const useToggle = () => useMutation({ onMutate: () => { queryClient.setQueryData(key, flip) } })\n",
  ],
  invalid: [
    {
      code: `${imports}export const useToggle = () =>
  useMutation({
    onMutate: ({ id }) => {
      queryClient.setQueryData(postKeys.detail(id), toggle)
    },
    mutationFn: toggleLike,
  })
`,
      errors: [
        { ...returnSnapshot, line: 4, column: 14 },
        { ...rollback, line: 4, column: 14 },
        { ...cancelFirst, line: 5 },
      ],
    },
    {
      code: `${imports}export const useToggle = () =>
  useMutation({
    onMutate: async ({ id }) => {
      const previous = queryClient.getQueryData(key(id))
      queryClient.setQueryData(key(id), toggle)
      await queryClient.cancelQueries({ queryKey: key(id) })
      return { previous }
    },
    onError: rollback,
    mutationFn: toggleLike,
  })
`,
      errors: [{ ...cancelFirst, line: 6 }],
    },
    {
      code: `${imports}export const toggle = mutationOptions({
  onMutate: async ({ id }, context) => {
    void context.client.cancelQueries({ queryKey: key(id) })
    const previous = context.client.getQueryData(key(id))
    context.client.setQueryData(key(id), flip)
    return { previous }
  },
  onError: rollback,
  mutationFn: toggleLike,
})
`,
      errors: [cancelFirst],
    },
    {
      code: 'import { useMutation as useWrite } from "@tanstack/react-query"\nexport const useToggle = () => useWrite({ onMutate: ({ id }) => queryClient.setQueryData(key(id), toggle), onError: rollback, mutationFn: toggleLike })\n',
      errors: [returnSnapshot, cancelFirst],
    },
    {
      code: `import * as RQ from "@tanstack/react-query"
export const useToggle = () =>
  RQ.useMutation({
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: key(id) })
      queryClient.setQueryData(key(id), (previous) => {
        return flip(previous)
      })
    },
    onError: rollback,
    mutationFn: toggleLike,
  })
`,
      errors: [returnSnapshot],
    },
  ],
})
