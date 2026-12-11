import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireEffectCleanup } from "./require-effect-cleanup.ts"

const missing = (registered: string, line?: number) => {
  const error = { messageId: "missingCleanup", data: { registered } }
  return line === undefined ? error : { ...error, line }
}

ruleTester("tsx").run("require-effect-cleanup", requireEffectCleanup, {
  valid: [
    `import { useEffect } from "react"
export const useResize = (onResize: () => void) => {
  useEffect(() => {
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [onResize])
}
`,
    `import { useEffect } from "react"
export const useSync = (store: { subscribe(fn: () => void): () => void }, render: () => void) => {
  useEffect(() => store.subscribe(render), [store, render])
}
`,
    `import { useEffect } from "react"
export const useHint = (show: () => void) => {
  useEffect(() => {
    setTimeout(show, 1000)
  }, [show])
}
`,
    `import { useLayoutEffect } from "react"
export const useTicker = (enabled: boolean, tick: () => void) => {
  useLayoutEffect(() => {
    if (!enabled) return
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [enabled, tick])
}
`,
    `export const start = (log: () => void) => window.addEventListener("resize", log)
`,
    `const useEffect = (run: () => void) => run()
export const useResize = (onResize: () => void) => {
  useEffect(() => {
    window.addEventListener("resize", onResize)
  })
}
`,
    `import { useEffect } from "react"
class WebSocket { constructor(readonly url: string) {} }
export const useFeed = (url: string) => {
  useEffect(() => {
    const socket = new WebSocket(url)
    void socket
  }, [url])
}
`,
    `import * as React from "react"
export const useObserve = (element: Element, onResize: () => void) => {
  React.useEffect(() => {
    const observer = new ResizeObserver(onResize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, onResize])
}
`,
  ],
  invalid: [
    {
      code: `import { useEffect } from "react"
export const useKeyboard = (target: EventTarget, onKey: () => void) => {
  useEffect(() => {
    target.addEventListener("keydown", onKey)
  }, [target, onKey])
}
`,
      errors: [missing("addEventListener", 4)],
    },
    {
      code: `import { useLayoutEffect } from "react"
export const useTicker = (tick: () => void) => {
  useLayoutEffect(() => {
    setInterval(tick, 1000)
  }, [tick])
}
`,
      errors: [missing("setInterval", 4)],
    },
    {
      code: `import { useEffect as effect } from "react"
export const useFeed = (url: string) => {
  effect(() => {
    const socket = new WebSocket(url)
    socket.onmessage = () => {}
  }, [url])
  effect(function load() {
    const controller = new AbortController()
    void fetch(url, { signal: controller.signal })
  }, [url])
}
`,
      errors: [missing("new WebSocket", 4), missing("new AbortController", 8)],
    },
    {
      code: `import React from "react"
export const useTicker = (tick: () => void, url: string) => {
  React.useEffect(() => setInterval(tick, 1000), [tick])
  React.useEffect(() => {
    return new EventSource(url)
  }, [url])
  React.useEffect(() => window.addEventListener("focus", tick), [tick])
}
`,
      errors: [
        missing("setInterval", 3),
        missing("new EventSource", 5),
        missing("addEventListener", 7),
      ],
    },
    {
      code: `import { useEffect } from "react"
export const useStore = (store: { subscribe(fn: () => unknown): void }, render: () => void) => {
  useEffect(() => {
    store.subscribe(() => {
      return render()
    })
  }, [store, render])
}
`,
      errors: [missing("subscribe", 4)],
    },
  ],
})
