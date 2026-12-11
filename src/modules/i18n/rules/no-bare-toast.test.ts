import { ruleTester } from "../../../../test/rule-tester.ts"
import { noBareToast } from "./no-bare-toast.ts"

const sonner = 'import { toast } from "sonner"\n'
const bareToast = { messageId: "bareToast" }

ruleTester("ts").run("no-bare-toast", noBareToast, {
  valid: [
    `${sonner}import { useTranslation } from "react-i18next"\nexport const useSave = () => {\n  const { t } = useTranslation()\n  return () => toast.success(t("todo.saved"), { description: t("todo.savedHint") })\n}\n`,
    `${sonner}toast.error(error instanceof Error ? error.message : t("common.failed"))\n`,
    `${sonner}toast.success("✓")\ntoast("")\ntoast.info(42)\n`,
    `${sonner}toast.custom("Saved")\ntoast.dismiss("toast-id")\n`,
    `${sonner}toast.success(message, { id: "save-toast", duration: 2000 })\n`,
    'const toast = { success: (message: string) => message }\ntoast.success("Saved")\n',
    'toast.success("Saved")\n',
    'import { toast } from "./local-toast"\ntoast.success("Saved")\n',
    'logger.info("Saved")\nresult.error("Failed")\n',
    {
      code: 'notify("Saved")\n',
      options: [{ callees: ["announce"] }],
    },
  ],
  invalid: [
    {
      code: `${sonner}export const onSaved = () => toast.success("Your changes were saved")\n`,
      errors: [{ ...bareToast, line: 2, column: 43 }],
    },
    {
      code: `${sonner}toast("Plain")\ntoast.error('Single quoted')\ntoast.info(\`Saved just now\`)\ntoast.warning("a")\ntoast.loading("Saving")\ntoast.message("Hello")\n`,
      errors: [
        bareToast,
        bareToast,
        bareToast,
        bareToast,
        bareToast,
        bareToast,
      ],
    },
    {
      code: `${sonner}toast.success(\`Saved \${name}\`, { description: "It is on the server now", action: { label: "Undo", onClick: undo } })\n`,
      errors: [bareToast, bareToast, bareToast],
    },
    {
      code: `${sonner}toast.promise(save(), { loading: "Saving…", success: (data) => \`\${data.name} saved\`, error: "Could not save" })\n`,
      errors: [bareToast, bareToast, bareToast],
    },
    {
      code: `${sonner}toast.error(failed ? "Could not save" : t("common.saved"))\n`,
      errors: [bareToast],
    },
    {
      code: 'import { toast as notify } from "sonner"\nnotify.success("Saved")\n',
      errors: [bareToast],
    },
    {
      code: 'import * as Sonner from "sonner"\nSonner.toast("Saved")\nSonner.toast.error("Failed")\n',
      errors: [bareToast, bareToast],
    },
    {
      code: 'import toast from "react-hot-toast"\ntoast("Saved")\ntoast.error("تعذر الحفظ")\n',
      errors: [bareToast, bareToast],
    },
    {
      code: 'import { toast } from "react-toastify"\ntoast.warn("Careful")\n',
      errors: [bareToast],
    },
    {
      code: 'notify("Saved")\nnotify.error("Failed")\n',
      options: [{ callees: ["notify"] }],
      errors: [bareToast, bareToast],
    },
  ],
})
