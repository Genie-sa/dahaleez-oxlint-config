import { existsSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"

import type {
  SnapshotParams,
  TsrsApi,
  TsrsCompilerOptions,
  TsrsModules,
  TsrsParsedCommandLine,
  TsrsProgram,
  TsrsProject,
  TsrsSnapshot,
  TsrsSourceFile,
} from "./tsrs-types.ts"

export const NO_PROJECT_OPTIONS: TsrsCompilerOptions = { strict: true }

const configByDir = new Map<string, string | null>()

export const nearestConfig = (dir: string): string | null => {
  const cached = configByDir.get(dir)
  if (cached !== undefined) {
    return cached
  }
  const candidate = join(dir, "tsconfig.json")
  const parent = dirname(dir)
  let config: string | null = null
  if (existsSync(candidate)) {
    config = candidate
  } else if (parent !== dir) {
    config = nearestConfig(parent)
  }
  configByDir.set(dir, config)
  return config
}

export interface ConfigEntry {
  readonly config: string
  readonly options: TsrsCompilerOptions
  readonly references: ReadonlyArray<{ readonly path: string }> | undefined
}

const configs = new Map<string, ConfigEntry | null>()

export const configEntry = (
  api: TsrsApi,
  config: string
): ConfigEntry | null => {
  const cached = configs.get(config)
  if (cached !== undefined) {
    return cached
  }
  let parsed: TsrsParsedCommandLine | null
  try {
    parsed = api.parseConfigFile(config)
  } catch {
    parsed = null
  }
  const configDir = dirname(config)
  const entry =
    parsed === null
      ? null
      : {
          config,
          options: parsed.options,
          references: parsed.raw?.references?.map((reference) => ({
            ...reference,
            path: join(configDir, reference.path),
          })),
        }
  configs.set(config, entry)
  return entry
}

interface OpenedProject {
  readonly snapshot: TsrsSnapshot
  readonly project: TsrsProject
}

const openedProjects = new Map<ConfigEntry, OpenedProject | null>()
let projectSnapshot: TsrsSnapshot | undefined

const openProject = (
  api: TsrsApi,
  entry: ConfigEntry
): OpenedProject | null => {
  const cached = openedProjects.get(entry)
  if (cached !== undefined) {
    return cached
  }
  const params = { openProjects: [entry.config] }
  const snapshot =
    projectSnapshot === undefined
      ? api.createSnapshot(params)
      : projectSnapshot.update(params)
  projectSnapshot = snapshot
  const project = snapshot.getConfiguredProject(entry.config)
  const result = project === undefined ? null : { snapshot, project }
  openedProjects.set(entry, result)
  return result
}

const defaultOptions = (entry: ConfigEntry | null): TsrsCompilerOptions => {
  const {
    rootDir: _rootDir,
    outDir: _outDir,
    tsBuildInfoFile: _tsBuildInfoFile,
    ...options
  } = entry?.options ?? NO_PROJECT_OPTIONS
  return {
    ...options,
    noEmit: true,
    composite: false,
    declaration: false,
    declarationMap: false,
    incremental: false,
  }
}

const DISK_BATCH = 64
const DISK_UNTAKEN = 256
const SCRIPT_EXTENSION = /\.[cm]?([jt])sx?$/u

interface DiskBatch {
  readonly snapshot: TsrsSnapshot
  untaken: number
}

interface DiskProgram {
  readonly program: TsrsProgram | undefined
  readonly batch: DiskBatch
}

const diskPrograms = new Map<string, DiskProgram>()
const diskTaken = new Set<string>()
let diskUntaken = 0
let retiredBatch: DiskBatch | undefined

const siblings = (filename: string): ReadonlyArray<string> => {
  const dir = dirname(filename)
  const language = SCRIPT_EXTENSION.exec(filename)?.[1]
  if (language === undefined) {
    return []
  }
  return readdirSync(dir)
    .filter((name) => SCRIPT_EXTENSION.exec(name)?.[1] === language)
    .map((name) => join(dir, name))
    .filter(
      (file) =>
        file !== filename && !diskPrograms.has(file) && !diskTaken.has(file)
    )
}

/**
 * A snapshot update costs more than the one-file program it creates, so the
 * first file of a directory outside its project creates its siblings'
 * programs in the same update, capped by how many are still untaken.
 */
const createDiskBatch = (
  api: TsrsApi,
  filename: string,
  entry: ConfigEntry | null,
  project: OpenedProject | null
): DiskProgram => {
  const size = Math.max(1, Math.min(DISK_BATCH, DISK_UNTAKEN - diskUntaken))
  const files = [filename, ...siblings(filename)].slice(0, size)
  const references = project === null ? undefined : entry?.references
  const compilerOptions = defaultOptions(entry)
  const params: SnapshotParams = {
    createPrograms: files.map((file) =>
      references === undefined
        ? { rootFiles: [file], compilerOptions }
        : {
            rootFiles: [file],
            compilerOptions,
            options: { projectReferences: references },
          }
    ),
  }
  const snapshot =
    project === null
      ? api.createSnapshot(params)
      : project.snapshot.update(params)
  const batch: DiskBatch = { snapshot, untaken: files.length }
  diskUntaken += files.length
  const programs = snapshot.operation.createdPrograms ?? []
  for (const [index, file] of files.entries()) {
    diskPrograms.set(file, { program: programs[index], batch })
  }
  return { program: programs[0], batch }
}

const diskProgram = (
  api: TsrsApi,
  filename: string,
  entry: ConfigEntry | null,
  project: OpenedProject | null
): TsrsProgram | undefined => {
  retiredBatch?.snapshot.dispose()
  retiredBatch = undefined
  const { program, batch } =
    diskPrograms.get(filename) ?? createDiskBatch(api, filename, entry, project)
  diskPrograms.delete(filename)
  diskTaken.add(filename)
  diskUntaken -= 1
  batch.untaken -= 1
  if (batch.untaken === 0) {
    retiredBatch = batch
  }
  return program
}

let syntheticSnapshot: TsrsSnapshot | undefined

const syntheticProgram = (
  api: TsrsApi,
  base: TsrsSnapshot | undefined,
  params: SnapshotParams
): TsrsProgram | undefined => {
  const snapshot =
    base === undefined ? api.createSnapshot(params) : base.update(params)
  syntheticSnapshot?.dispose()
  syntheticSnapshot = snapshot
  return snapshot.operation.createdPrograms?.[0]
}

export interface OpenedFile {
  readonly program: TsrsProgram
  readonly sourceFile: TsrsSourceFile
}

export const openFile = (
  tsrs: TsrsModules,
  filename: string,
  text: string,
  entry: ConfigEntry | null
): OpenedFile | null => {
  const project = entry === null ? null : openProject(tsrs.api, entry)
  const inProject = project?.project.program.getSourceFile(filename)
  if (project !== null && inProject?.text === text) {
    return { program: project.project.program, sourceFile: inProject }
  }
  if (inProject === undefined && existsSync(filename)) {
    const program = diskProgram(tsrs.api, filename, entry, project ?? null)
    const sourceFile = program?.getSourceFile(filename)
    if (program !== undefined && sourceFile?.text === text) {
      return { program, sourceFile }
    }
  }
  const program = syntheticProgram(tsrs.api, project?.snapshot, {
    fileSystem: { kind: "layer", files: { [filename]: text } },
    createPrograms: [
      {
        rootFiles: [filename],
        compilerOptions: {
          ...(entry?.options ?? NO_PROJECT_OPTIONS),
          noEmit: true,
        },
      },
    ],
  })
  const sourceFile = program?.getSourceFile(filename)
  return program !== undefined && sourceFile?.text === text
    ? { program, sourceFile }
    : null
}
