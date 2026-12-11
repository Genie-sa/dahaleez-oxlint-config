import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { isPlainObject } from "./decode.ts"

interface PackageJson {
  readonly version?: string
  readonly dependencies?: Readonly<Record<string, string>>
  readonly devDependencies?: Readonly<Record<string, string>>
  readonly peerDependencies?: Readonly<Record<string, string>>
  readonly optionalDependencies?: Readonly<Record<string, string>>
}

const rangesOf = (value: unknown): Readonly<Record<string, string>> =>
  isPlainObject(value)
    ? Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string"
        )
      )
    : {}

/** The fields detection reads, kept only when they have the shape npm gives them. */
const decodePackageJson = (value: unknown): PackageJson | undefined => {
  if (!isPlainObject(value)) {
    return undefined
  }
  const ranges = {
    dependencies: rangesOf(
      "dependencies" in value ? value.dependencies : undefined
    ),
    devDependencies: rangesOf(
      "devDependencies" in value ? value.devDependencies : undefined
    ),
    peerDependencies: rangesOf(
      "peerDependencies" in value ? value.peerDependencies : undefined
    ),
    optionalDependencies: rangesOf(
      "optionalDependencies" in value ? value.optionalDependencies : undefined
    ),
  }
  return "version" in value && typeof value.version === "string"
    ? { ...ranges, version: value.version }
    : ranges
}

const readPackageJson = (dir: string): PackageJson | undefined => {
  const path = join(dir, "package.json")
  if (!existsSync(path)) {
    return undefined
  }
  try {
    return decodePackageJson(JSON.parse(readFileSync(path, "utf8")))
  } catch {
    return undefined
  }
}

const isRepoRoot = (dir: string): boolean => existsSync(join(dir, ".git"))

/** `start` and each parent up to the directory holding `.git`, nearest first. */
const dirsUpToRepoRoot = (start: string): ReadonlyArray<string> => {
  const dirs: Array<string> = []
  let dir = start
  for (;;) {
    dirs.push(dir)
    const parent = dirname(dir)
    if (isRepoRoot(dir) || parent === dir) {
      return dirs
    }
    dir = parent
  }
}

const dependencyEntriesOf = (
  pkg: PackageJson
): ReadonlyArray<readonly [string, string]> => [
  ...Object.entries(pkg.dependencies ?? {}),
  ...Object.entries(pkg.devDependencies ?? {}),
  ...Object.entries(pkg.peerDependencies ?? {}),
  ...Object.entries(pkg.optionalDependencies ?? {}),
]

const declaredByStart = new Map<string, ReadonlyMap<string, string>>()

/**
 * Every dependency declared in a package.json between `start` and the repo
 * root, with the range the nearest one declares. In a monorepo the workspace
 * package and the root both count; a package.json above the repo root never
 * does.
 */
const declaredRanges = (start: string): ReadonlyMap<string, string> => {
  const cached = declaredByStart.get(start)
  if (cached !== undefined) {
    return cached
  }
  const ranges = new Map<string, string>()
  for (const dir of dirsUpToRepoRoot(start)) {
    const pkg = readPackageJson(dir)
    if (pkg === undefined) {
      continue
    }
    for (const [name, range] of dependencyEntriesOf(pkg)) {
      if (!ranges.has(name)) {
        ranges.set(name, range)
      }
    }
  }
  declaredByStart.set(start, ranges)
  return ranges
}

const declaredDependencies = (
  start: string = process.cwd()
): ReadonlySet<string> => new Set(declaredRanges(start).keys())

/**
 * The lowest major a version or range allows: `19.1.0`, `^19`, `~19.1`,
 * `>=19 <20`, `workspace:^19` and `npm:react@^19` all read as 19. `undefined`
 * for anything with no leading number, such as `*`, `latest` or a git URL.
 */
export const leadingMajor = (range: string | undefined): number | undefined => {
  if (range === undefined) {
    return undefined
  }
  const version = range.slice(
    Math.max(range.lastIndexOf("@"), range.lastIndexOf(":")) + 1
  )
  const match = /^\s*(?:[~^]|>=?|=)?\s*v?(\d+)/.exec(version)
  return match?.[1] === undefined ? undefined : Number(match[1])
}

/** The installed major of `name`, else the lowest major its declared range allows. */
export const majorOf = (
  name: string,
  start: string = process.cwd()
): number | undefined => {
  for (const dir of dirsUpToRepoRoot(start)) {
    const installed = readPackageJson(join(dir, "node_modules", name))
    if (installed !== undefined) {
      return leadingMajor(installed.version)
    }
  }
  return leadingMajor(declaredRanges(start).get(name))
}

/**
 * Whether a gated group ships on. An explicit option wins; otherwise the group
 * is on when any of `packages` is declared, and always on without `packages`.
 */
export const isEnabled = (
  option: boolean | undefined,
  packages: ReadonlyArray<string> | undefined,
  start?: string
): boolean => {
  if (option !== undefined) {
    return option
  }
  if (packages === undefined) {
    return true
  }
  const declared = declaredDependencies(start)
  return packages.some((name) => declared.has(name))
}
