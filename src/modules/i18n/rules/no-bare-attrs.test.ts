import { ruleTester } from "../../../../test/rule-tester.ts"
import { noBareAttrs } from "./no-bare-attrs.ts"

const bareAttr = (attribute: string) => ({
  messageId: "bareAttr",
  data: { attribute },
})

ruleTester("tsx").run("no-bare-attrs", noBareAttrs, {
  valid: [
    'import { useTranslation } from "react-i18next"\nexport const Email = () => {\n  const { t } = useTranslation()\n  return <input placeholder={t("form.email")} />\n}\n',
    'const node = <input id="email" type="email" name="email" autoComplete="email" className="input" data-title="ok" />\n',
    'const node = <div aria-labelledby="heading-id" aria-describedby="hint-id" role="dialog" />\n',
    'const node = <a href="/settings" target="_blank" rel="noreferrer">{label}</a>\n',
    'const node = <img alt="" src="/logo.svg" />\n',
    'const node = <img alt="—" />\n',
    "const node = <button aria-label={label} />\n",
    "const node = <Modal title />\n",
    "const node = <Modal title={42} />\n",
    'const node = <Screen options={{ title: "Home" }} />\n',
    "const node = <input {...props} />\n",
    'const node = <input Placeholder="Email" />\n',
    'const node = <span translate="no"><abbr title="Acme Cloud">AC</abbr></span>\n',
    'const node = <use xlink:title="Save" />\n',
    {
      code: 'const node = <input placeholder="Email" />\n',
      options: [{ attributes: ["label"] }],
    },
  ],
  invalid: [
    {
      code: 'export const Email = () => <input placeholder="Email address" />\n',
      errors: [{ ...bareAttr("placeholder"), line: 1, column: 46 }],
    },
    {
      code: "const node = <img alt='Logo' />\n",
      errors: [bareAttr("alt")],
    },
    {
      code: 'const node = <button aria-label={"Close"} title={`Close dialog`} />\n',
      errors: [bareAttr("aria-label"), bareAttr("title")],
    },
    {
      code: 'const node = <button aria-label={open ? "Close menu" : "Open menu"} />\n',
      errors: [bareAttr("aria-label"), bareAttr("aria-label")],
    },
    {
      code: "const node = <Field label={`${count} files`} />\n",
      errors: [bareAttr("label")],
    },
    {
      code: 'const node = <input placeholder="البريد الإلكتروني" />\n',
      errors: [bareAttr("placeholder")],
    },
    {
      code: 'const node = <Chip label="Save" subtitle="Right now" caption="Ignored" />\n',
      options: [{ attributes: ["label", "subtitle"] }],
      errors: [bareAttr("label"), bareAttr("subtitle")],
    },
    {
      code: 'const node = <use xlink:title="Save" />\n',
      options: [{ attributes: ["xlink:title"] }],
      errors: [bareAttr("xlink:title")],
    },
  ],
})
