import { ruleTester } from "../../../../test/rule-tester.ts"
import { nameTestHarnessesByKind } from "./name-test-harnesses-by-kind.ts"

const test = (body: string): string =>
  `import { Story, Scene, Play } from "effect/ui/testing"
   import { HtmlScene, HtmlPlay } from "effect/ui/html/testing"
   function* run() { ${body} }`

const errors = [{ messageId: "harness" }]

ruleTester().run("name-test-harnesses-by-kind", nameTestHarnessesByKind, {
  valid: [
    test("const story = yield* Story.make(App)"),
    test("const guestScene = yield* HtmlScene.make(App)"),
    test("const play = yield* Play.make(App)"),
    test("const start = HtmlPlay.make(App)"),
    test("const Story = local; const s = yield* Story.make(App)"),
    test("const s = yield* Scene.other(App)"),
    'import { Story } from "other"; function* run() { const s = yield* Story.make(App) }',
  ],
  invalid: [
    { code: test("const s = yield* Story.make(App)"), errors },
    {
      code: test("const make = HtmlPlay.make(App); const p = yield* make"),
      errors,
    },
    { code: test("const story = yield* Scene.make(App)"), errors },
    { code: test("const history = yield* Story.make(App)"), errors },
    {
      code: 'import { HtmlScene as H } from "effect/ui/html/testing"; function* run() { const x = yield* H.make(App) }',
      errors,
    },
  ],
})
