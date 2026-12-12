import { execFile } from "node:child_process"
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)

const ROOT = resolve(import.meta.dirname, "..")
const OXLINT = join(ROOT, "node_modules", ".bin", "oxlint")

/** oxlint finds its type-aware backend through `node_modules/.bin`, as in a real install. */
const LINKED_BINS: ReadonlyArray<string> = ["tsrs", "tsrs-lint"]

const LINKED_PACKAGES: ReadonlyArray<string> = [
  "oxlint",
  "@oxlint",
  "tsrs",
  "effect",
  "react",
  "vitest",
  "@types",
]

/** A failed child process carries what it printed; oxlint exits non-zero whenever it reports. */
const outputOf = (error: unknown, stream: "stdout" | "stderr"): string => {
  const value: unknown =
    typeof error === "object" && error !== null && stream in error
      ? Object.getOwnPropertyDescriptor(error, stream)?.value
      : undefined
  return typeof value === "string" ? value : ""
}

export interface Diagnostic {
  readonly code: string
  readonly severity: string
  readonly message: string
  readonly filename: string
  readonly line: number
}

interface RawDiagnostic {
  readonly code?: string
  readonly severity: string
  readonly message: string
  readonly filename: string
  readonly labels?: ReadonlyArray<{ readonly span: { readonly line: number } }>
}

export interface Project {
  /** File path relative to the project root, to its contents. */
  readonly files: Readonly<Record<string, string>>
  /** The body of `oxlint.config.mts`. Entries import from `dahaleez-oxlint-config/<entry>`, resolved to this repo's `dist`. */
  readonly config: string
  readonly dependencies?: Readonly<Record<string, string>>
}

/**
 * Lint a throwaway project, its `oxlint.config.mts` included, with the real
 * oxlint binary and the built package,
 * the way a consumer runs it. The project gets its own `.git` so dependency
 * detection stops at its root, and a `node_modules/dahaleez-oxlint-config` link to `dist`.
 */
export const lintProject = async (
  project: Project
): Promise<ReadonlyArray<Diagnostic>> => {
  const dir = mkdtempSync(join(tmpdir(), "dahaleez-"))
  try {
    mkdirSync(join(dir, ".git"))
    mkdirSync(join(dir, "node_modules"))
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({
        name: "fixture",
        type: "module",
        private: true,
        dependencies: project.dependencies ?? {},
      })
    )
    writeFileSync(
      join(dir, "tsconfig.json"),
      JSON.stringify({
        extends: join(ROOT, "tsconfig", "react.json"),
        include: ["**/*"],
      })
    )
    symlinkSync(ROOT, join(dir, "node_modules", "dahaleez-oxlint-config"))
    mkdirSync(join(dir, "node_modules", ".bin"))
    for (const bin of LINKED_BINS) {
      symlinkSync(
        join(ROOT, "node_modules", "tsrs", "bin", bin),
        join(dir, "node_modules", ".bin", bin)
      )
    }
    for (const name of LINKED_PACKAGES) {
      mkdirSync(dirname(join(dir, "node_modules", name)), { recursive: true })
      symlinkSync(
        join(ROOT, "node_modules", name),
        join(dir, "node_modules", name)
      )
    }
    writeFileSync(join(dir, "oxlint.config.mts"), project.config)
    for (const [path, contents] of Object.entries(project.files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), contents)
    }
    const { stdout, stderr } = await run(
      OXLINT,
      // why: Limit per-thread parser buffers so Linux runners can fork tsrs while Vitest runs fixtures in parallel.
      [
        "--threads=1",
        "--format",
        "json",
        "oxlint.config.mts",
        ...Object.keys(project.files),
      ],
      { cwd: dir, maxBuffer: 64 * 1024 * 1024 }
    ).catch((error: unknown) => {
      const printed = outputOf(error, "stdout")
      if (printed === "") {
        throw new Error(`oxlint failed: ${outputOf(error, "stderr")}`, {
          cause: error,
        })
      }
      return { stdout: printed, stderr: outputOf(error, "stderr") }
    })
    if (stderr.includes("dahaleez: tsrs request failed")) {
      throw new Error(stderr)
    }
    if (!stdout.trimStart().startsWith("{")) {
      throw new Error(`oxlint did not lint:\n${stdout}`)
    }
    const parsed: { readonly diagnostics: ReadonlyArray<RawDiagnostic> } =
      JSON.parse(stdout)
    return parsed.diagnostics.map((diagnostic) => ({
      code: diagnostic.code ?? "",
      severity: diagnostic.severity,
      message: diagnostic.message,
      filename: diagnostic.filename,
      line: diagnostic.labels?.[0]?.span.line ?? 0,
    }))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Each diagnostic as `file rule`, sorted, so a test pins the exact set a project reports. */
export const findingsOf = (
  diagnostics: ReadonlyArray<Diagnostic>
): ReadonlyArray<string> =>
  diagnostics
    .map((diagnostic) => `${diagnostic.filename} ${diagnostic.code}`)
    .toSorted()
