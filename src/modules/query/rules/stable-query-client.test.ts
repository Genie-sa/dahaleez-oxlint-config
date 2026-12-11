import { ruleTester } from "../../../../test/rule-tester.ts"
import { stableQueryClient } from "./stable-query-client.ts"

const imports = 'import { QueryClient } from "@tanstack/react-query"\n'
const unstable = { messageId: "unstable" }

ruleTester("tsx").run("stable-query-client", stableQueryClient, {
  valid: [
    `${imports}import { useRef as ref } from "react"\nconst App = () => { const client = ref(null); if (!client.current) client.current = new QueryClient(); return client.current }\n`,
    `${imports}import React from "react"\nconst App = () => { const client = React.useRef(null); if (client.current === null) { client.current = new QueryClient() } }\n`,
    `${imports}import { useRef } from "react"\nconst useCache = () => { const client = useRef(null); return client.current ??= new QueryClient() }\n`,
    `${imports}const client = new QueryClient()\n`,
    `${imports}const makeClient = () => new QueryClient()\n`,
    `${imports}async function Page() { const client = new QueryClient(); return <PageView client={client}/> }\n`,
    `${imports}const Page = async () => new QueryClient()\n`,
    `${imports}const App = () => { const [client] = useState(() => new QueryClient()); return null }\n`,
    `${imports}const useClient = () => useMemo(() => new QueryClient(), [])\n`,
    `${imports}function App() { return <button onClick={() => reset(new QueryClient())}/> }\n`,
    `${imports}const App = (QueryClient) => new QueryClient()\n`,
    'import { QueryClient } from "./local"\nconst App = () => new QueryClient()\n',
    `${imports}import { memo } from "react"\nfunction wrap(memo) { return memo(() => new QueryClient()) }\n`,
  ],
  invalid: [
    {
      code: `${imports}import { useRef } from "react"\nconst App = () => { const ref = useRef(null); if (!other.current) ref.current = new QueryClient() }\n`,
      errors: [unstable],
    },
    {
      code: `${imports}function App() {\n  const client = new QueryClient()\n  return <Provider client={client}/>\n}\n`,
      errors: [{ ...unstable, line: 3, column: 17 }],
    },
    {
      code: 'import { QueryClient as Client } from "@tanstack/query-core"\nconst useCache = () => new Client(options)\n',
      errors: [unstable],
    },
    {
      code: 'import * as RQ from "@tanstack/react-query"\nconst App = () => <Provider client={new RQ.QueryClient()}/>\n',
      errors: [unstable],
    },
    {
      code: `${imports}const App = () => { const [client] = useState(new QueryClient()); return useRef(new QueryClient()) }\n`,
      errors: [unstable, unstable],
    },
    {
      code: `${imports}import { memo as wrap } from "react"\nconst App = wrap(() => new QueryClient())\n`,
      errors: [unstable],
    },
    {
      code: `${imports}import * as React from "react"\nconst App = React.forwardRef((props, ref) => new QueryClient())\n`,
      errors: [unstable],
    },
    {
      code: `${imports}export default () => (() => new QueryClient())()\n`,
      errors: [unstable],
    },
  ],
})
