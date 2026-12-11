import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { isEffectSource } from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"

const DEPS_BAG = /(Deps|Dependencies|Factories|Port|Ports|Collaborators)$/

const SCALAR_TYPES: ReadonlySet<string> = new Set([
  "TSBigIntKeyword",
  "TSBooleanKeyword",
  "TSLiteralType",
  "TSNullKeyword",
  "TSNumberKeyword",
  "TSStringKeyword",
  "TSSymbolKeyword",
  "TSTemplateLiteralType",
  "TSUndefinedKeyword",
])

const isScalar = (type: ESTree.TSType): boolean =>
  type.type === "TSUnionType"
    ? type.types.every((member) => isScalar(member))
    : SCALAR_TYPES.has(type.type)

/** Every member is a property holding a scalar, as in `{ host: string; port: number }`: a value shape, not collaborators. */
const isScalarRecord = (members: ReadonlyArray<ESTree.TSSignature>): boolean =>
  members.length > 0 &&
  members.every(
    (member) =>
      member.type === "TSPropertySignature" &&
      member.typeAnnotation !== null &&
      isScalar(member.typeAnnotation.typeAnnotation)
  )

const isValueShape = (type: ESTree.TSType): boolean => {
  if (isScalar(type)) {
    return true
  }
  if (type.type === "TSTypeLiteral") {
    return isScalarRecord(type.members)
  }
  if (type.type !== "TSTypeReference") {
    return false
  }
  const [only, ...rest] = type.typeArguments?.params ?? []
  return (
    type.typeName.type === "Identifier" &&
    type.typeName.name === "Readonly" &&
    only !== undefined &&
    rest.length === 0 &&
    isValueShape(only)
  )
}

const importedNames = (program: ESTree.Program): ReadonlySet<string> =>
  new Set(
    program.body.flatMap((statement) =>
      statement.type === "ImportDeclaration"
        ? statement.specifiers.map((specifier) => specifier.local.name)
        : []
    )
  )

const referencedTypes = (
  type: ESTree.TSType
): ReadonlyArray<ESTree.TSTypeName> => {
  if (type.type === "TSTypeReference") {
    return [
      type.typeName,
      ...(type.typeArguments?.params.flatMap((param) =>
        referencedTypes(param)
      ) ?? []),
    ]
  }
  return type.type === "TSIntersectionType" || type.type === "TSUnionType"
    ? type.types.flatMap((member) => referencedTypes(member))
    : []
}

const rootName = (name: ESTree.TSTypeName): string | undefined => {
  if (name.type === "Identifier") {
    return name.name
  }
  return name.type === "TSQualifiedName" ? rootName(name.left) : undefined
}

const lastName = (name: ESTree.TSTypeName): string | undefined => {
  if (name.type === "Identifier") {
    return name.name
  }
  return name.type === "TSQualifiedName" ? name.right.name : undefined
}

const parameterType = (param: ESTree.Node): ESTree.TSType | undefined => {
  const declared =
    param.type === "TSParameterProperty" ? param.parameter : param
  const annotated =
    declared.type === "AssignmentPattern" ? declared.left : declared
  return annotated.type === "Identifier" || annotated.type === "ObjectPattern"
    ? annotated.typeAnnotation?.typeAnnotation
    : undefined
}

export const noDepsInterface: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow hand-rolled dependency bags (`*Deps`, `*Factories`, `*Port`, …) in Effect code, where each collaborator is a service.",
    },
    schema: [],
    messages: {
      depsBag:
        "`{{name}}` is a hand-rolled dependency bag; model each collaborator as a `Context.Service`, read it with `yield* Service`, and let the layer graph provide it.",
    },
  },
  createOnce(context) {
    let imported: ReadonlySet<string> = new Set()
    const reportName = (id: ESTree.BindingIdentifier): void => {
      context.report({
        node: id,
        messageId: "depsBag",
        data: { name: id.name },
      })
    }
    // why: a bag declared in this file is reported once at its declaration; an imported one, at each parameter.
    const checkParams = (
      fn: ESTree.Function | ESTree.ArrowFunctionExpression
    ): void => {
      for (const param of fn.params) {
        const type = parameterType(param)
        const bag = (type === undefined ? [] : referencedTypes(type)).find(
          (name) =>
            imported.has(rootName(name) ?? "") &&
            DEPS_BAG.test(lastName(name) ?? "")
        )
        if (bag !== undefined) {
          context.report({
            node: param,
            messageId: "depsBag",
            data: { name: lastName(bag) },
          })
        }
      }
    }
    return {
      before() {
        const { ast } = context.sourceCode
        imported = importedNames(ast)
        return importsFrom(ast, isEffectSource)
      },
      TSInterfaceDeclaration(node) {
        const isValueRecord =
          node.extends.length === 0 && isScalarRecord(node.body.body)
        if (DEPS_BAG.test(node.id.name) && !isValueRecord) {
          reportName(node.id)
        }
      },
      TSTypeAliasDeclaration(node) {
        if (DEPS_BAG.test(node.id.name) && !isValueShape(node.typeAnnotation)) {
          reportName(node.id)
        }
      },
      FunctionDeclaration: checkParams,
      FunctionExpression: checkParams,
      ArrowFunctionExpression: checkParams,
    }
  },
})
