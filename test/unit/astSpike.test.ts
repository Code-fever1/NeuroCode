import { describe, expect, it } from 'vitest';
import { parseAndExtractUnits } from '../../src/spikes/astParsing';

describe('AST parsing spike', () => {
  it('extracts an exported function and reports a syntax error without throwing', () => {
    const parsed = parseAndExtractUnits(
      'src/lib/validate.ts',
      'export function validateUsername(value: string): boolean { return value.length > 0; }\n',
    );
    expect(parsed.syntaxError).toBeUndefined();
    expect(parsed.units[0]?.kind).toBe('validator');
    const broken = parseAndExtractUnits('broken.tsx', 'export function broken( {\n');
    expect(broken.units).toEqual([]);
    expect(broken.syntaxError?.line).toBeGreaterThan(0);
  });
});
