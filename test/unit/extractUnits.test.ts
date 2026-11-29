import { Project, ScriptTarget } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { extractUnits } from '../../src/scanner/extractUnits';

function unitsFrom(source: string, file = 'sample.ts') {
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { target: ScriptTarget.ESNext },
  });
  return extractUnits(project.createSourceFile(file, source), file);
}

describe('extractUnits', () => {
  it('returns an empty list when a file has no exports', () => {
    expect(unitsFrom('const hidden = 1;\nfunction local(): number { return 1; }\n')).toEqual([]);
  });

  it('keeps the implementation of an overloaded function and a default export', () => {
    const units = unitsFrom(`
      export function label(id: string): string;
      export function label(id: string, name: string): string;
      export function label(id: string, name?: string): string { return name ?? id; }
      export default function ping(): string { return 'ok'; }
    `);
    expect(units.map((unit) => unit.name).sort()).toEqual(['label', 'ping']);
    expect(units.find((unit) => unit.name === 'label')?.parameters[1]?.name).toBe('name?');
  });

  it('records an arrow-function constant', () => {
    const units = unitsFrom('export const isInStock = (qty: number): boolean => qty > 0;\n');
    expect(units[0]?.signature).toBe('isInStock(qty: number): boolean');
  });
});
