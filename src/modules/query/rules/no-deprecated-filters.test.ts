import { ruleTester } from "../../../../test/rule-tester.ts"
import { noDeprecatedFilters } from "./no-deprecated-filters.ts"

const positional = (
  method: string,
  output: string,
  keyProperty = "queryKey"
) => ({
  messageId: "positionalKey",
  data: { method, keyProperty },
  suggestions: [
    { messageId: "wrapInFilter", data: { method, keyProperty }, output },
  ],
})

ruleTester("ts").run("no-deprecated-filters", noDeprecatedFilters, {
  valid: [
    "client.invalidateQueries({ queryKey: todoKeys.all() })\n",
    "client.invalidateQueries()\n",
    "client.invalidateQueries(filters)\n",
    "client.removeQueries(todoKeys.all())\n",
    "client.invalidateQueries(...filters)\n",
    "client.invalidateQueries(1)\n",
    'invalidateQueries(["todos"])\n',
    'client.setQueryData(["todos"], next)\n',
    'client[method](["todos"])\n',
    'const useIsFetching = (key: unknown) => key\nuseIsFetching(["todos"])\n',
    'import { useIsFetching } from "@tanstack/react-query"\nuseIsFetching({ queryKey: todoKeys.all() })\n',
  ],
  invalid: [
    {
      code: 'client.invalidateQueries(["todos", id])\n',
      errors: [
        {
          ...positional(
            "invalidateQueries",
            'client.invalidateQueries({ queryKey: ["todos", id] })\n'
          ),
          line: 1,
          column: 25,
        },
      ],
    },
    {
      code: 'client.cancelQueries("todos")\n',
      errors: [
        positional(
          "cancelQueries",
          'client.cancelQueries({ queryKey: ["todos"] })\n'
        ),
      ],
    },
    {
      code: "client.resetQueries(`session`)\n",
      errors: [
        positional(
          "resetQueries",
          "client.resetQueries({ queryKey: [`session`] })\n"
        ),
      ],
    },
    {
      code: 'client["refetchQueries"](["todos"])\n',
      errors: [
        positional(
          "refetchQueries",
          'client["refetchQueries"]({ queryKey: ["todos"] })\n'
        ),
      ],
    },
    {
      code: 'client.invalidateQueries(["todos"], { exact: true, type: "active" }, { cancelRefetch: false })\n',
      errors: [
        positional(
          "invalidateQueries",
          'client.invalidateQueries({ queryKey: ["todos"], exact: true, type: "active" }, { cancelRefetch: false })\n'
        ),
      ],
    },
    {
      code: 'client.removeQueries(["todos"], filters)\n',
      errors: [
        positional(
          "removeQueries",
          'client.removeQueries({ queryKey: ["todos"], ...filters })\n'
        ),
      ],
    },
    {
      code: 'client.setQueriesData(["todos"], (old) => old)\n',
      errors: [
        positional(
          "setQueriesData",
          'client.setQueriesData({ queryKey: ["todos"] }, (old) => old)\n'
        ),
      ],
    },
    {
      code: 'import { useIsFetching as useFetching } from "@tanstack/react-query"\nuseFetching(["todos"])\n',
      errors: [
        positional(
          "useIsFetching",
          'import { useIsFetching as useFetching } from "@tanstack/react-query"\nuseFetching({ queryKey: ["todos"] })\n'
        ),
      ],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nRQ.useIsMutating(["save"])\n',
      errors: [
        positional(
          "useIsMutating",
          'import * as RQ from "@tanstack/react-query"\nRQ.useIsMutating({ mutationKey: ["save"] })\n',
          "mutationKey"
        ),
      ],
    },
  ],
})
