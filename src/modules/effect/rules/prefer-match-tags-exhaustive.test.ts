import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferMatchTagsExhaustive } from "./prefer-match-tags-exhaustive.ts"

const filename = "packages/core/src/x.ts"
const inEffectFile = (source: string) =>
  `import { Match } from "effect"\n${source}`

ruleTester("ts").run(
  "prefer-match-tags-exhaustive",
  preferMatchTagsExhaustive,
  {
    valid: [
      ...[
        'const label = (state: State) => { switch (state._tag) { case "Idle": return "idle"; case "Running": return "running"; default: return "unknown" } }',
        'const record = (state: State) => { switch (state._tag) { case "Idle": break; case "Running": break } }',
        'const one = (state: State) => { switch (state._tag) { case "Idle": return "idle" } }',
        'const trailing = (state: State) => { switch (state._tag) { case "Idle": return "idle"; case "Running": } }',
        'const validations = (state: State) => { switch (state._tag) { case "Idle": throw new Error("idle"); case "Running": throw new Error("running") } }',
        'const local = (state: State) => { if (state._tag === "Idle") return "idle" }',
        'const fallback = (state: State) => { if (state._tag === "Idle") return "idle"; else if (state._tag === "Running") return "running"; else return "unknown" }',
        'const nonterminal = (state: State) => { if (state._tag === "Idle") return "idle"; else if (state._tag === "Running") return "running"; return "unknown" }',
        'const guardsWithFallback = (state: State) => { if (state._tag === "Idle") return "idle"; if (state._tag === "Running") return "running"; return "unknown" }',
        'const stateful = (state: State) => { if (state._tag === "Idle") { recordIdle() } else if (state._tag === "Running") { recordRunning() } }',
        'function label(state: State) { if (state._tag === "Idle") { return 1 } else if (state._tag === "Idle") { return 2 } }',
        'const mixed = (a: State, b: State) => { if (a._tag === "Idle") return 1; if (b._tag === "Running") return 2 }',
        'const loose = (state: State) => { if (state._tag == "Idle") return 1; if (state._tag == "Running") return 2 }',
        "const matched = (state: State) => Match.valueTags(state, { Idle: () => 1, Running: () => 2 })",
        'const nested = (event: Event) => { switch (event.kind) { case "a": if (event.payload._tag === "X") return 1; if (event.payload._tag === "Y") return 2 } return 0 }',
        'const afterSwitch = (state: State) => { switch (state._tag) { case "Idle": return 1; case "Running": return 2 } return 0 }',
        'const inBlock = (state: State, ready: boolean) => { if (ready) { if (state._tag === "Idle") return 1; if (state._tag === "Running") return 2 } return 0 }',
        'switch (state._tag) { case "Idle": run(); break; case "Running": stop() }\nlater()',
      ].map((code) => inEffectFile(code)),
      'const label = (state: State) => { switch (state._tag) { case "Idle": return "idle"; case "Running": return "running" } }',
      `const Effect = { catch: (self: unknown, f: (error: Failure) => unknown) => f }
     export const recovered = Effect.catch(work, (error: Failure) => { switch (error._tag) { case "Expected": return 1; case "Retryable": return 2 } })`,
    ].map((code) => ({ code, filename })),
    invalid: [
      ...[
        'const label = (state: State) => { switch (state._tag) { case "Idle": return "idle"; case "Running": return "running" } }',
        'const grouped = (state: State) => { switch (state._tag) { case "Idle": case "Paused": return "waiting"; case "Running": return "running" } }',
        'const failing = (state: State) => { switch (state._tag) { case "Idle": return "idle"; case "Broken": throw new Error("broken") } }',
        'function label(state: State) { if (state._tag === "Idle") { return 1 } else if (state._tag === "Running") { return 2 } }',
        'const chain = (event: Event) => { if (event._tag === "Created") return "created"; else if (event._tag === "Updated") return "updated"; else if (event._tag === "Deleted") return "deleted" }',
        'const guards = (event: Event) => { if (event._tag === "Created") return "created"; if (event._tag === "Updated") return "updated"; if (event._tag === "Deleted") return "deleted" }',
      ].map((code) => inEffectFile(code)),
      `import { Effect } from "effect"
     export const recovered = Effect.catch(work, (error: Failure) => { switch (error._tag) { case "Expected": return Effect.void; case "Retryable": return retry } })`,
      `import * as E from "effect"
     export const label = (state: State) => { switch (state._tag) { case "Idle": return 1; case "Running": return 2 } }`,
      `import { Match as M } from "effect"
     export const label = (state: State) => { switch (state._tag) { case "Idle": return 1; case "Running": return 2 } }`,
    ].map((code) => ({
      code,
      filename,
      errors: [{ messageId: "tagsExhaustive" }],
    })),
  }
)
