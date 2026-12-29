import { ts } from 'ts-morph';

export interface SyntaxError {
  line: number;
  message: string;
}

/** Returns the first parse error, if the file is not valid TypeScript or JavaScript. */
export function firstSyntaxError(fileName: string, text: string): SyntaxError | undefined {
  const scriptKind = scriptKindFor(fileName);
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, scriptKind);
  const diagnostics =
    (source as ts.SourceFile & { parseDiagnostics?: readonly ts.Diagnostic[] }).parseDiagnostics ??
    [];
  if (diagnostics.length === 0) return undefined;
  const diagnostic = diagnostics[0];
  const position = source.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
  return {
    line: position.line + 1,
    message: ts.flattenDiagnosticMessageText(diagnostic.messageText, ' '),
  };
}

function scriptKindFor(fileName: string): ts.ScriptKind {
  if (fileName.endsWith('.tsx') || fileName.endsWith('.jsx')) return ts.ScriptKind.TSX;
  if (fileName.endsWith('.js') || fileName.endsWith('.mjs') || fileName.endsWith('.cjs')) {
    return ts.ScriptKind.JS;
  }
  return ts.ScriptKind.TS;
}
