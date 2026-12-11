import { ruleTester } from "../../../../test/rule-tester.ts"
import { nextPageParamUndefined } from "./next-page-param-undefined.ts"

const filename = "src/feed.ts"
const page =
  "interface Page { readonly hasMore: boolean; readonly cursor: number; readonly next: number | null }\n"
const noFalse = { messageId: "noFalse" }

ruleTester("ts").run("next-page-param-undefined", nextPageParamUndefined, {
  valid: [
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => (last.hasMore ? last.cursor : undefined) }\n`,
    },
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => last.next }\n`,
    },
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => last.next ?? null }\n`,
    },
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => { if (!last.hasMore) { return undefined } return last.cursor } }\n`,
    },
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => { const done = () => false; return done() ? undefined : last.cursor } }\n`,
    },
    { code: "const options = { [getNextPageParam]: () => false }\n" },
    {
      code: "const options = { getNextPageParam: pickNext, select: () => false }\n",
    },
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => last.hasMore && last.cursor }\n`,
      settings: { dahaleez: { typeAware: false } },
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => (last.hasMore ? last.cursor : false) }\n`,
      errors: [{ ...noFalse, line: 2, column: 53 }],
    },
    {
      code: `${page}const options = { getPreviousPageParam(first: Page) { if (first.cursor === 0) { return false } return first.cursor - 1 } }\n`,
      errors: [noFalse],
    },
    {
      code: `${page}const options = { "getNextPageParam": (last: Page) => last.cursor > 10 && last.cursor + 1 }\n`,
      errors: [noFalse],
    },
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => last.next || false }\n`,
      errors: [noFalse],
    },
    {
      code: `${page}const options = { getNextPageParam: (last: Page) => last.hasMore && last.cursor }\n`,
      errors: [noFalse],
    },
  ].map((test) => ({ ...test, filename })),
})
