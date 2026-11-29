import ts from 'typescript';
import { Project } from 'ts-morph';
import { extractUnits, ExtractedUnit } from '../scanner/extractUnits';
import { firstSyntaxError } from '../scanner/syntax';

export interface AstSpikeResult {
  units: ExtractedUnit[];
  syntaxError?: { line: number; message: string };
}

/**
 * Sprint 2 spike (EN-04): parse one TypeScript or TSX buffer with ts-morph
 * and list exported units. The web scanner uses the same extractor.
 */
export function parseAndExtractUnits(fileName: string, source: string): AstSpikeResult {
  const syntaxError = firstSyntaxError(fileName, source);
  if (syntaxError) return { units: [], syntaxError };
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { allowJs: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ESNext },
  });
  const sourceFile = project.createSourceFile(fileName, source, { overwrite: true });
  return { units: extractUnits(sourceFile, fileName) };
}
