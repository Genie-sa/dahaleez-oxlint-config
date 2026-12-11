import { ruleTester } from "../../../../test/rule-tester.ts"
import { noMutationAfterUnsafeChunkWrap } from "./no-mutation-after-unsafe-chunk-wrap.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run(
  "no-mutation-after-unsafe-chunk-wrap",
  noMutationAfterUnsafeChunkWrap,
  {
    valid: [
      `import { Chunk } from "effect"
       const mutatedBeforeWrapping = [2, 1]
       mutatedBeforeWrapping.sort((left, right) => left - right)
       export const wrappedAfterMutation = Chunk.fromArrayUnsafe(mutatedBeforeWrapping)`,
      `import { Chunk } from "effect"
       const deferredWrap = [2, 1]
       export const wrapLater = () => Chunk.fromArrayUnsafe(deferredWrap)
       deferredWrap.sort((left, right) => left - right)`,
      `import { Chunk } from "effect"
       const aliased = [1, 2, 3]
       const alias = aliased
       export const aliasedChunk = Chunk.fromArrayUnsafe(aliased)
       alias.push(4)`,
      `import { Chunk } from "effect"
       let reassigned = [1, 2, 3]
       export const reassignedChunk = Chunk.fromArrayUnsafe(reassigned)
       reassigned = [4, 5, 6]
       reassigned.push(7)`,
      `import { fromIterable } from "effect/Chunk"
       const safelyCopied = [1, 2, 3]
       export const copiedChunk = fromIterable(safelyCopied)
       safelyCopied.push(4)`,
      `import { Chunk } from "effect"
       const mutatesOpaque = (values: number[]): void => { values.push(4) }
       const opaqueMutation = [1, 2, 3]
       export const opaqueChunk = Chunk.fromArrayUnsafe(opaqueMutation)
       mutatesOpaque(opaqueMutation)`,
      `import { Chunk } from "effect"
       export const shadowedChunk = (Chunk: { readonly fromArrayUnsafe: <A>(values: A[]) => A[] }) => {
         const values = [1, 2, 3]
         const chunk = Chunk.fromArrayUnsafe(values)
         values.push(4)
         return chunk
       }`,
      `import { Chunk } from "effect"
       export const shadowedBinding = () => {
         const values = [1, 2, 3]
         const chunk = Chunk.fromArrayUnsafe(values)
         {
           const values = [4, 5, 6]
           values.push(7)
         }
         return chunk
       }`,
      `import { Chunk } from "effect"
       const read = [1, 2, 3]
       export const readChunk = Chunk.fromArrayUnsafe(read)
       export const total = read.reduce((sum, n) => sum + n, 0) + read[0]`,
      `import { Chunk } from "effect"
       let buffer = [1, 2, 3]
       export const chunk = Chunk.fromArrayUnsafe(buffer)
       export const reset = () => {
         buffer = []
         buffer.push(4)
       }`,
    ].map((code) => ({ code, filename })),
    invalid: [
      ...[
        `import * as EffectPackage from "effect"
       const packagePushed = [1, 2, 3]
       export const packageChunk = EffectPackage.Chunk.fromArrayUnsafe(packagePushed)
       packagePushed.push(4)`,
        `import { Chunk } from "effect"
       const pushed = [1, 2, 3]
       export const pushedChunk = Chunk.fromArrayUnsafe(pushed)
       pushed.push(4)`,
        `import * as ChunkModule from "effect/Chunk"
       const assigned = [1, 2, 3]
       export const assignedChunk = ChunkModule.fromArrayUnsafe(assigned)
       assigned[0] = 4`,
        `import { fromArrayUnsafe as unsafeFromArray } from "effect/Chunk"
       const updated = [1, 2, 3]
       export const updatedChunk = unsafeFromArray(updated)
       updated[0]++`,
        `import { Chunk as C } from "effect"
       const sorted = [3, 1, 2]
       export const sortedChunk = C.fromArrayUnsafe(sorted)
       sorted.sort((left, right) => left - right)`,
        `import { Chunk } from "effect"
       export const inFunction = () => {
         const values = [1, 2]
         const chunk = Chunk.fromArrayUnsafe(values)
         values.splice(0, 1)
         return chunk
       }`,
        `import { Chunk } from "effect"
       const nonEmpty: [number, ...number[]] = [1, 2]
       export const nonEmptyChunk = Chunk.fromNonEmptyArrayUnsafe(nonEmpty)
       nonEmpty.length = 0`,
        `import { Chunk } from "effect"
       const captured = [1, 2, 3]
       export const capturedChunk = Chunk.fromArrayUnsafe(captured)
       export const append = (value: number) => captured.push(value)`,
      ].map((code) => ({
        code,
        errors: [{ messageId: "mutationAfterUnsafeWrap" }],
      })),
      {
        code: `import { Chunk } from "effect"
               let rewrapped = [1, 2]
               export const rewrappedChunk = Chunk.fromArrayUnsafe(rewrapped)
               rewrapped.push(3)
               rewrapped = []
               rewrapped.push(4)
               export const rewrappedAgain = Chunk.fromArrayUnsafe(rewrapped)
               rewrapped.push(5)`,
        errors: [
          { messageId: "mutationAfterUnsafeWrap", line: 4 },
          { messageId: "mutationAfterUnsafeWrap", line: 8 },
        ],
      },
    ].map((test) => ({ ...test, filename })),
  }
)
