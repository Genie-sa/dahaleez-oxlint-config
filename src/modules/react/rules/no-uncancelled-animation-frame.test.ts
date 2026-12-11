import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUncancelledAnimationFrame } from "./no-uncancelled-animation-frame.ts"

const effect = (body: string): string => `import { useEffect } from "react"
useEffect(() => {
  ${body}
}, [])`

const uncancelled = { messageId: "uncancelledFrame" }

ruleTester("tsx").run(
  "no-uncancelled-animation-frame",
  noUncancelledAnimationFrame,
  {
    valid: [
      `import { useEffect } from "react"
export const run = (useEffect: Function) => useEffect(() => requestAnimationFrame(render))`,
      `import * as React from "react"
React.useLayoutEffect(() => {
  const id = window.requestAnimationFrame(render)
  return () => cancelAnimationFrame(id)
}, [])`,
      "export const draw = () => requestAnimationFrame(render)",
      effect(`const requestAnimationFrame = scheduler.schedule
  requestAnimationFrame(render)`),
      effect(`const window = scheduler
  window.requestAnimationFrame(render)
  widget.requestAnimationFrame(render)`),
      effect(`const neverCalled = () => requestAnimationFrame(render)
  return () => requestAnimationFrame(onUnmount)`),
      effect(`let id: number
  function tick() {
    draw()
    id = requestAnimationFrame(tick)
  }
  tick()
  return () => window.cancelAnimationFrame(id)`),
      effect(`const tick = () => {
    frame.current = requestAnimationFrame(tick)
  }
  frame.current = requestAnimationFrame(tick)
  return () => {
    if (frame.current != null) cancelAnimationFrame(frame.current!)
  }`),
      effect(`const id = globalThis.requestAnimationFrame(render) as number
  const stop = () => self.cancelAnimationFrame(id)
  return stop`),
      effect(`const id = requestAnimationFrame(render)
  function stop() { cancelAnimationFrame(id) }
  return () => stop()`),
    ],
    invalid: [
      {
        code: effect(`const id = requestAnimationFrame(render)
  cancelAnimationFrame(id)
  const next = requestAnimationFrame(draw)
  return () => cancelAnimationFrame(id)`),
        errors: [{ ...uncancelled, line: 5 }],
      },
      {
        code: effect(`function tick() { requestAnimationFrame(tick) }
  requestAnimationFrame(tick)`),
        errors: [uncancelled],
      },
      {
        code: `import { useEffect as effect } from "react"
effect(() => requestAnimationFrame(render), [])`,
        errors: [uncancelled],
      },
      {
        code: `import React from "react"
React.useInsertionEffect(() => {
  const id = window.requestAnimationFrame(render)
  return () => window.cancelAnimationFrame(other)
}, [])`,
        errors: [uncancelled],
      },
      {
        code: effect(`let id: number
  const tick = () => { id = requestAnimationFrame(tick) }
  id = requestAnimationFrame(tick)`),
        errors: [uncancelled],
      },
      {
        code: effect(`function tick() { requestAnimationFrame(tick) }
  tick()
  return () => stop()`),
        errors: [uncancelled],
      },
      {
        code: effect(`const tick = () => requestAnimationFrame(tick)
  const first = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(first)`),
        errors: [{ ...uncancelled, line: 3 }],
      },
      {
        code: effect(`const first = requestAnimationFrame(() => {
    requestAnimationFrame(render)
  })
  return () => cancelAnimationFrame(first)`),
        errors: [{ ...uncancelled, line: 4 }],
      },
      {
        code: effect(`const a = requestAnimationFrame(render)
  const b = requestAnimationFrame(draw)
  return () => cancelAnimationFrame(a)`),
        errors: [{ ...uncancelled, line: 4 }],
      },
      {
        code: effect(`frame.current = requestAnimationFrame(draw)
  return () => cancelAnimationFrame(other.current)`),
        errors: [uncancelled],
      },
      {
        code: effect(`const id = requestAnimationFrame(render)
  return () => {
    const id = other()
    cancelAnimationFrame(id)
  }`),
        errors: [uncancelled],
      },
      {
        code: effect(`const id = requestAnimationFrame(render)
  const cancelAnimationFrame = scheduler.cancel
  return () => cancelAnimationFrame(id)`),
        errors: [uncancelled],
      },
      {
        code: effect(`const id = requestAnimationFrame(render)
  return () => {
    const unused = () => cancelAnimationFrame(id)
  }`),
        errors: [uncancelled],
      },
    ],
  }
)
