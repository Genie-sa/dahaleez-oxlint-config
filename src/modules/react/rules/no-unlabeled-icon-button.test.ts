import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnlabeledIconButton } from "./no-unlabeled-icon-button.ts"

const header =
  "declare const TrashIcon: () => JSX.Element\ndeclare const label: string\n"
const errors = [{ messageId: "missingName" }]

ruleTester("tsx").run("no-unlabeled-icon-button", noUnlabeledIconButton, {
  valid: [
    '<button type="button" aria-label="Delete this row"><TrashIcon /></button>',
    '<button type="button" aria-labelledby="delete-label"><TrashIcon /></button>',
    '<button type="button" aria-label={label}><TrashIcon /></button>',
    '<button type="button"><TrashIcon /> Delete</button>',
    '<button type="button"><TrashIcon />{label}</button>',
    '<button type="button"><span><img src="/me.png" alt="Open your profile" /></span></button>',
    '<button type="button">Save</button>',
    "<div><TrashIcon /></div>",
    "<Toolbar.Button><TrashIcon /></Toolbar.Button>",
  ].map((jsx) => `${header}export const Delete = () => ${jsx}\n`),
  invalid: [
    '<button type="button"><TrashIcon /></button>',
    '<button type="button"><><TrashIcon /></></button>',
    '<button type="button"><TrashIcon />{false}</button>',
    '<button type="button"><TrashIcon />{null}</button>',
    '<button type="button"><TrashIcon />{}</button>',
    '<button type="button" {...{ id: "x" }}><TrashIcon /></button>',
    '<button type="button" aria-label="   "><TrashIcon /></button>',
    "<Button><TrashIcon /></Button>",
    '<button type="button"><img src="/me.png" /></button>',
    '<button type="button"><img src="/me.png" alt="" /></button>',
  ].map((jsx) => ({
    code: `${header}export const Delete = () => ${jsx}\n`,
    errors,
  })),
})
