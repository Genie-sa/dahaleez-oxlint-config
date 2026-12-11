import { ruleTester } from "../../../../test/rule-tester.ts"
import { noContextProvider } from "./no-context-provider.ts"

const error = (name: string, line?: number) => {
  const expected = { messageId: "noContextProvider", data: { name } }
  return line === undefined ? expected : { ...expected, line }
}

ruleTester("tsx").run("no-context-provider", noContextProvider, {
  valid: [
    'import { createContext } from "react"\nconst ThemeContext = createContext("light")\nexport const App = ({ children }: { children: unknown }) => <ThemeContext value="dark">{children}</ThemeContext>\n',
    "const Composer = { Provider: ({ children }: { children: unknown }) => children }\nexport const App = ({ children }: { children: unknown }) => <Composer.Provider>{children}</Composer.Provider>\n",
    'import { createContext } from "use-context-selector"\nconst Store = createContext(null)\nexport const App = ({ children }: { children: unknown }) => <Store.Provider value={null}>{children}</Store.Provider>\n',
    'import { createContext } from "react"\nconst Theme = createContext("light")\nexport const App = () => { const Theme = { Provider: () => null }; return <Theme.Provider /> }\nvoid Theme\n',
  ],
  invalid: [
    {
      code: 'import { createContext } from "react"\nconst ThemeContext = createContext("light")\nexport const App = ({ children }: { children: unknown }) => <ThemeContext.Provider value="dark">{children}</ThemeContext.Provider>\n',
      errors: [error("ThemeContext", 3)],
    },
    {
      code: 'import React, { createContext as make } from "react"\nconst A = React.createContext(0)\nconst B = make<number | null>(null)\nexport const App = () => (\n  <A.Provider value={1}>\n    <B.Provider value={2} />\n  </A.Provider>\n)\n',
      errors: [error("A", 5), error("B", 6)],
    },
    {
      code: 'import * as React from "react"\nconst Session = React.createContext<string | null>(null) as React.Context<string | null>\nexport const App = () => <Session.Provider value="id" />\n',
      errors: [error("Session", 3)],
    },
  ],
})
