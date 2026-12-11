/**
 * A non-null, non-array object. Read a field with
 * `"key" in value ? value.key : undefined`, which TypeScript narrows to
 * `unknown`, then decode it.
 */
export const isPlainObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value)
