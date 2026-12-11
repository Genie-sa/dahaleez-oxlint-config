import type { Context } from "@oxlint/plugins"

/** The strings under `key` in the rule's option object; `undefined` when the option is not set. */
export const stringListOption = (
  context: Context,
  key: string
): ReadonlyArray<string> | undefined => {
  const [options] = context.options
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    return undefined
  }
  const value = options[key]
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : undefined
}
