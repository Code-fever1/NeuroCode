import {
  ArrowFunction,
  FunctionDeclaration,
  FunctionExpression,
  Node,
  SourceFile,
  SyntaxKind,
} from 'ts-morph';

export type UnitKind = 'function' | 'hook' | 'validator' | 'utility' | 'handler' | 'service';

export interface UnitParameter {
  name: string;
  type: string;
}

export interface ExtractedUnit {
  symbol: string;
  name: string;
  kind: UnitKind;
  file: string;
  line: number;
  signature: string;
  parameters: UnitParameter[];
  returnType: string;
  callDependencies: string[];
}

type FunctionLike = FunctionDeclaration | ArrowFunction | FunctionExpression;

const GLOBAL_CALLEES = new Set([
  'String',
  'Number',
  'Boolean',
  'Array',
  'Object',
  'Math',
  'JSON',
  'Date',
  'parseInt',
  'parseFloat',
  'isNaN',
  'isFinite',
  'require',
]);

/** Lists exported functions, hooks, validators and utilities in one source file. */
export function extractUnits(sourceFile: SourceFile, file: string): ExtractedUnit[] {
  const units: ExtractedUnit[] = [];
  for (const statement of sourceFile.getStatements()) {
    if (Node.isFunctionDeclaration(statement)) {
      if (!statement.isExported() || !statement.hasBody()) continue;
      units.push(
        toUnit(statement, statement.getName() ?? 'default', file, statement.getStartLineNumber()),
      );
      continue;
    }
    if (Node.isVariableStatement(statement) && statement.isExported()) {
      for (const declaration of statement.getDeclarations()) {
        const initializer = declaration.getInitializer();
        if (!initializer) continue;
        if (Node.isArrowFunction(initializer) || Node.isFunctionExpression(initializer)) {
          units.push(
            toUnit(initializer, declaration.getName(), file, declaration.getStartLineNumber()),
          );
        }
      }
      continue;
    }
    if (Node.isExportAssignment(statement)) {
      const expression = statement.getExpression();
      if (Node.isFunctionExpression(expression)) {
        units.push(
          toUnit(
            expression,
            expression.getName() ?? 'default',
            file,
            statement.getStartLineNumber(),
          ),
        );
      } else if (Node.isArrowFunction(expression)) {
        units.push(toUnit(expression, 'default', file, statement.getStartLineNumber()));
      }
    }
  }
  return units;
}

export function classifyUnit(name: string, file: string): UnitKind {
  if (/^use[A-Z0-9]/.test(name)) return 'hook';
  if (/validat/i.test(name)) return 'validator';
  const fileName = file.slice(file.lastIndexOf('/') + 1);
  if (/handler|controller/i.test(name) || /(handler|controller)s?\./i.test(fileName)) {
    return 'handler';
  }
  if (/service/i.test(name) || /services?\./i.test(fileName)) return 'service';
  if (/^format[A-Z0-9]/.test(name) || file.includes('/utils/')) return 'utility';
  return 'function';
}

function toUnit(node: FunctionLike, name: string, file: string, line: number): ExtractedUnit {
  const parameters = node.getParameters().map((parameter) => {
    const dots = parameter.isRestParameter() ? '...' : '';
    const optional = parameter.isOptional() ? '?' : '';
    const type = parameter.getTypeNode()?.getText() ?? 'implicit';
    return { name: `${dots}${parameter.getName()}${optional}`, type };
  });
  const returnType = node.getReturnTypeNode()?.getText() ?? 'implicit';
  const signature = `${name}(${parameters.map((parameter) => `${parameter.name}: ${parameter.type}`).join(', ')}): ${returnType}`;
  const calls = new Set<string>();
  for (const call of node.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expression = call.getExpression();
    if (!Node.isIdentifier(expression)) continue;
    const callee = expression.getText();
    if (callee !== name && !GLOBAL_CALLEES.has(callee)) calls.add(callee);
  }
  return {
    symbol: `${file}#${name}`,
    name,
    kind: classifyUnit(name, file),
    file,
    line,
    signature,
    parameters,
    returnType,
    callDependencies: [...calls].sort(),
  };
}
