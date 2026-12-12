import { ruleTester } from "../../../../test/rule-tester.ts"
import { component, shadowedEffect } from "../../../../test/use-effect.ts"
import { noExternalStoreSubscription } from "./no-external-store-subscription.ts"

ruleTester("tsx").run(
  "no-external-store-subscription",
  noExternalStoreSubscription,
  {
    valid: [
      component(
        'useEffect(() => { const click = () => setOpen(true); window.addEventListener("click", click); return () => window.removeEventListener("click", click) }, [])'
      ),
      shadowedEffect(
        "useEffect(() => { const refresh = () => setTitle(store.read()); refresh(); store.subscribe(refresh); return () => store.unsubscribe(refresh) }, [])"
      ),
      component("useEffect(() => store.subscribe(log), [])"),
      component(
        "useEffect(() => { store.subscribe(() => setTitle(read())) }, [])"
      ),
      component(
        "useEffect(() => { const f = () => log(title); store.subscribe(f); return () => store.unsubscribe(f) }, [title])"
      ),
      component(
        "useEffect(() => { setTitle(read()); return () => release() }, [])"
      ),
      component(
        "useEffect(() => { const setTitle = other; return store.subscribe(setTitle) }, [])"
      ),
    ],
    invalid: [
      {
        code: component(
          "useEffect(() => { const refresh = () => setTitle(read()); refresh(); return watchStore(refresh) }, [])"
        ),
        errors: [{ messageId: "avoidExternalStoreSubscription" }],
      },
      {
        code: component(
          "useEffect(() => { const refresh = () => setTitle(store.read()); refresh(); store.subscribe(refresh); return () => store.unsubscribe(refresh) }, [])"
        ),
        errors: [{ messageId: "avoidExternalStoreSubscription" }],
      },
      {
        code: component("useEffect(() => store.subscribe(setTitle), [])"),
        errors: [{ messageId: "avoidExternalStoreSubscription" }],
      },
      {
        code: component(
          "useEffect(() => { return store.subscribe(() => setOpen(store.ready)) }, [store])"
        ),
        errors: [{ messageId: "avoidExternalStoreSubscription" }],
      },
      {
        code: component(
          'useEffect(() => { function refresh() { setOpen(navigator.onLine) } refresh(); window.addEventListener("online", refresh); return () => window.removeEventListener("online", refresh) }, [])'
        ),
        errors: [{ messageId: "avoidExternalStoreSubscription" }],
      },
      {
        code: component(
          "sync(() => { const refresh = () => setTitle(store.read()); refresh(); store.subscribe(refresh); return () => store.unsubscribe(refresh) }, [])",
          "Widget",
          "alias"
        ),
        errors: [{ messageId: "avoidExternalStoreSubscription" }],
      },
      {
        code: component(
          "R.useEffect(() => { const refresh = () => setTitle(store.read()); refresh(); store.subscribe(refresh); return () => store.unsubscribe(refresh) }, [])",
          "Widget",
          "namespace"
        ),
        errors: [{ messageId: "avoidExternalStoreSubscription" }],
      },
    ],
  }
)
