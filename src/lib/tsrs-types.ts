import type { ESTree } from "@oxlint/plugins"

export type TsrsRequest<T> = Generator<unknown, T, unknown>

export type Batched<Args extends ReadonlyArray<unknown>, Result> = ((
  ...args: Args
) => Result) & {
  gen(...args: Args): TsrsRequest<Result>
}

export interface TsrsNode {
  readonly kind: number
  readonly pos: number
  readonly end: number
  readonly parent?: TsrsNode | undefined
  readonly modifiers?: ReadonlyArray<TsrsNode> | undefined
  getStart(sourceFile?: TsrsSourceFile): number
  getEnd(): number
  forEachChild<T>(visitor: (node: TsrsNode) => T | undefined): T | undefined
}

export interface TsrsSourceFile extends TsrsNode {
  readonly text: string
  readonly fileName: string
}

export interface TsrsNodeHandle {
  readonly path: string
}

export interface TsrsSymbol {
  readonly name: string
  readonly flags: number
  readonly declarations: ReadonlyArray<TsrsNodeHandle>
}

export interface TsrsType {
  readonly id: number
  readonly flags: number
  readonly objectFlags: number
  isUnionType(): boolean
  isIntersectionType(): boolean
  readonly getTypes: Batched<[], ReadonlyArray<TsrsType> | undefined>
  readonly getSymbol: Batched<[], TsrsSymbol | undefined>
  readonly getProperty: Batched<[name: string], TsrsSymbol | undefined>
}

export interface TsrsSignature {
  readonly declaration?: TsrsNodeHandle | undefined
}

export interface TsrsChecker {
  readonly getTypeAtLocation: ((
    nodes: ReadonlyArray<TsrsNode>
  ) => Array<TsrsType>) & {
    gen(nodes: ReadonlyArray<TsrsNode>): TsrsRequest<Array<TsrsType>>
  }
  readonly getSymbolAtLocation: ((
    nodes: ReadonlyArray<TsrsNode>
  ) => Array<TsrsSymbol | undefined>) & {
    gen(
      nodes: ReadonlyArray<TsrsNode>
    ): TsrsRequest<Array<TsrsSymbol | undefined>>
  }
  readonly isArrayType: Batched<[type: TsrsType], boolean>
  readonly typeToString: Batched<[type: TsrsType], string>
  readonly getPropertiesOfType: Batched<
    [type: TsrsType],
    ReadonlyArray<TsrsSymbol>
  >
}

/** A compiler option's value as tsrs parses it from a tsconfig. */
export type TsrsOptionValue =
  | boolean
  | number
  | string
  | ReadonlyArray<string>
  | Readonly<Record<string, ReadonlyArray<string>>>
  | undefined

export interface TsrsCompilerOptions {
  readonly strict?: boolean | undefined
  readonly strictNullChecks?: boolean | undefined
  readonly [option: string]: TsrsOptionValue
}

export interface TsrsProgram {
  getCompilerOptions(): TsrsCompilerOptions
  readonly getSourceFile: Batched<[file: string], TsrsSourceFile | undefined>
  readonly getSourceFileMetadataByPath: Batched<
    [path: string],
    { readonly isDefaultLibrary: boolean } | undefined
  >
  getProject(): TsrsProject
}

export interface TsrsProject {
  readonly program: TsrsProgram
  readonly checker: TsrsChecker
}

export interface TsrsParsedCommandLine {
  readonly options: TsrsCompilerOptions
  readonly raw?:
    | { readonly references?: ReadonlyArray<{ readonly path: string }> }
    | undefined
}

export interface SnapshotParams {
  readonly openProjects?: ReadonlyArray<string>
  readonly fileSystem?: {
    readonly kind: "layer"
    readonly files: Readonly<Record<string, string>>
  }
  readonly createPrograms?: ReadonlyArray<{
    readonly rootFiles: ReadonlyArray<string>
    readonly compilerOptions: TsrsCompilerOptions
    readonly options?: {
      readonly projectReferences?: ReadonlyArray<{ readonly path: string }>
    }
  }>
}

export interface TsrsSnapshot {
  readonly operation: { readonly createdPrograms?: ReadonlyArray<TsrsProgram> }
  getConfiguredProject(configFileName: string): TsrsProject | undefined
  update(params: SnapshotParams): TsrsSnapshot
  dispose(): void
}

export interface TsrsApi {
  parseConfigFile(file: string): TsrsParsedCommandLine
  parseCommandLine(commandLine: ReadonlyArray<string>): void
  createSnapshot(params?: SnapshotParams): TsrsSnapshot
  batch<T>(...requests: ReadonlyArray<TsrsRequest<T>>): Array<T>
}

export interface TsrsAst {
  skipTrivia(text: string, position: number): number
}

/** TypeScript 7 `TypeFlags`, as tsrs numbers them. */
export type TsrsTypeFlags = Readonly<
  Record<
    | "Any"
    | "Unknown"
    | "String"
    | "Number"
    | "Boolean"
    | "BigInt"
    | "StringLiteral"
    | "NumberLiteral"
    | "BooleanLiteral"
    | "EnumLiteral"
    | "BigIntLiteral"
    | "UniqueESSymbol"
    | "Void"
    | "Undefined"
    | "Null"
    | "Never"
    | "TypeParameter"
    | "Object"
    | "Union"
    | "Intersection"
    | "NonPrimitive"
    | "StringLike"
    | "NumberLike",
    number
  >
>

export interface TsrsSync {
  readonly API: new (options: { readonly cwd: string }) => TsrsApi
  readonly TypeFlags: TsrsTypeFlags
}

export interface TsrsModules {
  readonly api: TsrsApi
  readonly ast: TsrsAst
  readonly sync: TsrsSync
}

/** One linted file's program in tsrs, with ESTree-to-tsrs node lookup and batched queries. */
export interface TsrsFile {
  readonly flags: TsrsTypeFlags
  readonly checker: TsrsChecker
  readonly program: TsrsProgram
  readonly sourceFile: TsrsSourceFile
  /** The innermost tsrs node with this ESTree node's range. */
  tsNode(node: ESTree.Node): TsrsNode | undefined
  /** `getTypeAtLocation` for many nodes in one request; `undefined` where no tsrs node matches. */
  typesOf(nodes: ReadonlyArray<ESTree.Node>): Array<TsrsType | undefined>
  /** `getSymbolAtLocation` for many nodes in one request. */
  symbolsOf(nodes: ReadonlyArray<ESTree.Node>): Array<TsrsSymbol | undefined>
  /** Every declaration of the symbol sits in a default library file (`lib.*.d.ts`). */
  isDefaultLibrarySymbol(symbol: TsrsSymbol | undefined): boolean
  /** Run request generators (`type.getTypes.gen()`, `checker.typeToString.gen(type)`) in one round trip. */
  batch<T>(requests: ReadonlyArray<TsrsRequest<T>>): Array<T>
}

export interface TsrsServices {
  readonly compilerOptions: TsrsCompilerOptions
  /**
   * Run typed work on the file's program, built on first call. `undefined`
   * when no program can hold the file or a request failed; work that throws
   * turns tsrs off for the rest of this file. Make every request before the
   * first report, so a failure leaves nothing half reported.
   */
  run<T>(work: (file: TsrsFile) => T): T | undefined
}
