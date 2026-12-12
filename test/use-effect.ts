const imports = {
  named: 'import { useEffect, useLayoutEffect, useState, useRef } from "react"',
  alias: 'import { useEffect as sync, useState as state } from "react"',
  namespace: 'import * as R from "react"',
}

export const component = (
  body: string,
  name = "Widget",
  style: keyof typeof imports = "named"
): string => {
  const state = { named: "useState", namespace: "R.useState", alias: "state" }[
    style
  ]
  return `${imports[style]}
export function ${name}({id, notify}) {
  const [title, setTitle] = ${state}("")
  const [open, setOpen] = ${state}(false)
  ${body}
  return open ? title : null
}`
}

export const shadowedEffect = (body: string): string =>
  component(`const useEffect = scheduler; ${body}`)
