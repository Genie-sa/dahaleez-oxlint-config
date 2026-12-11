/**
 * Type information for dahaleez rules from tsrs, the Rust port of the
 * TypeScript 7 compiler. oxlint gives JS plugins no types, so typed rules ask
 * one tsrs API process per lint run, with the programs a project service would
 * build: one per nearest `tsconfig.json`, a one-file program for a file on
 * disk outside its project, and a one-file program over an overlay for text
 * that is not on disk (RuleTester cases, unsaved buffers).
 *
 * Every request is a round trip, so the API is shaped for batching: collect
 * nodes during the walk, then resolve them all in `Program:exit` inside `run`.
 *
 * Type-aware rules are on by default. Opt out with oxlint
 * `settings: { dahaleez: { typeAware: false } }` or `DAHALEEZ_TYPE_AWARE=0`.
 * `tsrsServices` returns `undefined` when that is off, tsrs is not installed,
 * or the tsrs process broke earlier in the run; typed rules then take their
 * syntax-only path.
 */
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

import type { Context, ESTree, SourceCode } from "@oxlint/plugins"

import {
  configEntry,
  nearestConfig,
  NO_PROJECT_OPTIONS,
  openFile,
} from "./tsrs-programs.ts"
import type { OpenedFile } from "./tsrs-programs.ts"
import type {
  TsrsRequest,
  TsrsNode,
  TsrsSourceFile,
  TsrsApi,
  TsrsAst,
  TsrsSync,
  TsrsModules,
  TsrsFile,
  TsrsServices,
} from "./tsrs-types.ts"

export type {
  TsrsRequest,
  TsrsNode,
  TsrsSourceFile,
  TsrsNodeHandle,
  TsrsSymbol,
  TsrsType,
  TsrsSignature,
  TsrsChecker,
  TsrsOptionValue,
  TsrsCompilerOptions,
  TsrsProgram,
  TsrsTypeFlags,
  TsrsFile,
  TsrsServices,
} from "./tsrs-types.ts"

const TYPE_AWARE_ENV = "DAHALEEZ_TYPE_AWARE"

let modules: TsrsModules | null | undefined
let failed = false
let servicesAst: Context["sourceCode"]["ast"] | undefined
let servicesValue: TsrsServices | undefined

const describe = (error: unknown): string =>
  error instanceof Error && error.stack !== undefined
    ? error.stack
    : String(error)

const fail = (error: unknown): void => {
  if (!failed) {
    failed = true
    process.stderr.write(
      `dahaleez: tsrs request failed, type-aware rules take their syntax-only path for the rest of the run: ${describe(error)}\n`
    )
  }
}

const answers = (api: TsrsApi): boolean => {
  try {
    api.parseCommandLine([])
    return true
  } catch {
    return false
  }
}

const requestFailed = (
  tsrs: TsrsModules,
  filename: string,
  error: unknown
): void => {
  if (!answers(tsrs.api)) {
    fail(error)
    return
  }
  process.stderr.write(
    `dahaleez: tsrs request failed on ${filename}, type-aware rules take their syntax-only path for this file: ${describe(error)}\n`
  )
}

const loadTsrs = (cwd: string): TsrsModules | null => {
  for (const base of [join(cwd, "package.json"), import.meta.url]) {
    let sync: TsrsSync
    let ast: TsrsAst
    try {
      const require = createRequire(base)
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- tsrs ships untyped entry points; TsrsSync is the subset used here
      sync = require("tsrs/sync")
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- tsrs ships untyped entry points; TsrsAst is the subset used here
      ast = require("tsrs/ast")
    } catch {
      continue
    }
    return { api: new sync.API({ cwd }), sync, ast }
  }
  return null
}

const typeAwareEnabled = (context: Context): boolean => {
  const settings: { readonly dahaleez?: { readonly typeAware?: unknown } } =
    context.settings
  return (
    settings.dahaleez?.typeAware !== false &&
    process.env[TYPE_AWARE_ENV] !== "0"
  )
}

const modifierStarts = (
  tsrs: TsrsModules,
  source: TsrsSourceFile,
  node: TsrsNode
): ReadonlyArray<number> | undefined => {
  const { modifiers } = node
  if (modifiers === undefined || modifiers.length === 0) {
    return undefined
  }
  const lastEnd = Math.max(...modifiers.map((modifier) => modifier.end))
  return [
    ...modifiers.map((modifier) => modifier.getStart(source)),
    tsrs.ast.skipTrivia(source.text, lastEnd),
  ]
}

/** ESTree ranges leave out leading modifiers that TypeScript ranges include, so a match is the same range or a start after them. */
const tsNodeAt = (
  tsrs: TsrsModules,
  source: TsrsSourceFile,
  start: number,
  end: number
): TsrsNode | undefined => {
  let exact: TsrsNode | undefined
  let modified: TsrsNode | undefined
  const visit = (node: TsrsNode): undefined => {
    if (node.getEnd() === end) {
      const nodeStart = node.getStart(source)
      if (nodeStart === start) {
        exact = node
      } else if (
        nodeStart < start &&
        modifierStarts(tsrs, source, node)?.includes(start) === true
      ) {
        modified = node
      }
    }
    node.forEachChild((child) => {
      if (child.pos <= start && end <= child.end) {
        visit(child)
      }
      return undefined
    })
    return undefined
  }
  visit(source)
  return exact ?? modified
}

const createFile = (tsrs: TsrsModules, opened: OpenedFile): TsrsFile => {
  const { program, sourceFile } = opened
  const { checker } = program.getProject()
  const toTs = new Map<ESTree.Node, TsrsNode | undefined>()
  const tsNode = (node: ESTree.Node): TsrsNode | undefined => {
    if (!toTs.has(node)) {
      const target =
        node.type === "TSTypeAnnotation" ? node.typeAnnotation : node
      toTs.set(
        node,
        node.type === "Program"
          ? sourceFile
          : tsNodeAt(tsrs, sourceFile, target.range[0], target.range[1])
      )
    }
    return toTs.get(node)
  }
  const query = <T>(
    nodes: ReadonlyArray<ESTree.Node>,
    request: (found: Array<TsrsNode>) => ReadonlyArray<T>
  ): Array<T | undefined> => {
    const mapped = nodes.map((node) => tsNode(node))
    const found = mapped.filter((node) => node !== undefined)
    const results = found.length === 0 ? [] : request(found)
    let next = 0
    return mapped.map((node) => {
      if (node === undefined) {
        return undefined
      }
      const result = results[next]
      next += 1
      return result
    })
  }
  return {
    flags: tsrs.sync.TypeFlags,
    checker,
    program,
    sourceFile,
    tsNode,
    typesOf: (nodes) =>
      query(nodes, (found) => checker.getTypeAtLocation(found)),
    symbolsOf: (nodes) =>
      query(nodes, (found) => checker.getSymbolAtLocation(found)),
    isDefaultLibrarySymbol: (symbol) => {
      const declarations = symbol?.declarations ?? []
      return (
        declarations.length > 0 &&
        declarations.every(
          ({ path }) =>
            program.getSourceFileMetadataByPath(path)?.isDefaultLibrary === true
        )
      )
    },
    batch: <T>(requests: ReadonlyArray<TsrsRequest<T>>): Array<T> =>
      requests.length === 0 ? [] : tsrs.api.batch(...requests),
  }
}

const buildServices = (
  tsrs: TsrsModules,
  filename: string,
  sourceCode: SourceCode
): TsrsServices => {
  const config = nearestConfig(dirname(filename))
  const entry = config === null ? null : configEntry(tsrs.api, config)
  const { text } = sourceCode
  let file: TsrsFile | null | undefined
  return {
    compilerOptions: entry?.options ?? NO_PROJECT_OPTIONS,
    run: (work) => {
      if (failed) {
        return undefined
      }
      try {
        if (file === undefined) {
          const openedFile = openFile(tsrs, filename, text, entry)
          file = openedFile === null ? null : createFile(tsrs, openedFile)
        }
        return file === null ? undefined : work(file)
      } catch (error) {
        file = null
        requestFailed(tsrs, filename, error)
        return undefined
      }
    },
  }
}

const openServices = (context: Context): TsrsServices | undefined => {
  try {
    if (modules === undefined) {
      modules = loadTsrs(context.cwd)
    }
    return modules === null
      ? undefined
      : buildServices(modules, context.filename, context.sourceCode)
  } catch (error) {
    fail(error)
    return undefined
  }
}

/** tsrs type services for the current file, or `undefined` when off, unavailable, or failed. */
export const tsrsServices = (context: Context): TsrsServices | undefined => {
  if (failed) {
    return undefined
  }
  const { ast } = context.sourceCode
  if (ast !== servicesAst) {
    servicesAst = ast
    servicesValue = typeAwareEnabled(context)
      ? openServices(context)
      : undefined
  }
  return servicesValue
}
