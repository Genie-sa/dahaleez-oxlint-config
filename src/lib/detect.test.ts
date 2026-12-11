import { describe, expect, it } from "vitest"

import { leadingMajor } from "./detect.ts"

describe("leadingMajor", () => {
  it.each([
    ["19.1.0", 19],
    ["^19.0.0", 19],
    ["~18.3", 18],
    [">=19 <20", 19],
    ["workspace:^19", 19],
    ["npm:react@^19.2.0", 19],
    ["*", undefined],
    ["latest", undefined],
    ["github:facebook/react", undefined],
    [undefined, undefined],
  ])("reads %s as %s", (range, major) => {
    expect(leadingMajor(range)).toBe(major)
  })
})
