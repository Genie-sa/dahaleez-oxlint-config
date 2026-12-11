import { ruleTester } from "../../../../test/rule-tester.ts"
import { noBareText } from "./no-bare-text.ts"

const bareText = { messageId: "bareText" }

ruleTester("tsx").run("no-bare-text", noBareText, {
  valid: [
    'import { useTranslation } from "react-i18next"\nexport const Title = () => {\n  const { t } = useTranslation()\n  return <h1>{t("checkout.title")}</h1>\n}\n',
    "const node = <Trans>Save your changes</Trans>\n",
    "const node = <Trans>Hello <strong>bold text</strong></Trans>\n",
    'import { Trans as T } from "react-i18next"\nconst node = <T>Save your changes</T>\n',
    'import * as Lingui from "@lingui/react/macro"\nconst node = <Lingui.Plural value={count} one="# item" other="# items">Items</Lingui.Plural>\n',
    {
      code: "const node = <I18n.Trans>Save your changes</I18n.Trans>\n",
      options: [{ components: ["I18n.Trans"] }],
    },
    "const node = <p>1 · 23 — 456</p>\n",
    "const node = <span>→ ✓ 🎉</span>\n",
    "const node = <p>   </p>\n",
    "const node = <p>{count}</p>\n",
    "const node = <p>{t`Hello ${name}`}</p>\n",
    'const node = <span translate="no">Acme Cloud</span>\n',
    'const node = <p translate={"no"}><span>preview.example.test</span></p>\n',
    "const node = <code>npm install dahaleez</code>\n",
    'const node = <Field label={label} title={"x"} />\n',
    {
      code: "const node = <Message>Save your changes</Message>\n",
      options: [{ components: ["Message"] }],
    },
  ],
  invalid: [
    {
      code: "export const Save = () => (\n  <button onClick={save}>\n    <span>Save changes</span>\n  </button>\n)\n",
      errors: [{ ...bareText, line: 3, column: 10 }],
    },
    { code: '<p className="lead">Hello there</p>\n', errors: [bareText] },
    { code: "<>Fragment text</>\n", errors: [bareText] },
    { code: "<p>OK</p>\n", errors: [bareText] },
    {
      code: "<p>Hello {name}, welcome back</p>\n",
      errors: [bareText, bareText],
    },
    { code: "<Button><Icon />Try again</Button>\n", errors: [bareText] },
    { code: "<p>مرحبا بالعالم</p>\n", errors: [bareText] },
    {
      code: "<>\n  <p>{\"Save your changes\"}</p>\n  <p>{'Single quoted'}</p>\n  <p>{`Template`}</p>\n</>\n",
      errors: [bareText, bareText, bareText],
    },
    { code: "<p>{`${count} items left`}</p>\n", errors: [bareText] },
    {
      code: '<>\n  <p>{open ? "Close" : "Open"}</p>\n  <p>{error && "Something went wrong"}</p>\n</>\n',
      errors: [bareText, bareText, bareText],
    },
    { code: '<span translate="yes">Visible text</span>\n', errors: [bareText] },
    { code: "<Select>Choose one</Select>\n", errors: [bareText] },
    {
      code: "const Plural = (props: { children: string }) => props.children\nconst node = <Plural>Some items</Plural>\n",
      errors: [bareText],
    },
    {
      code: "<Transition>Save your changes</Transition>\n",
      errors: [bareText],
    },
    {
      code: "const node = <Trans>Save your changes</Trans>\n",
      options: [{ components: ["Message"] }],
      errors: [bareText],
    },
  ],
})
