import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runVitestProgrammatic } from '../../src/spikes/runVitestProgrammatic';

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('Vitest API spike', () => {
  it('runs a sample test through the Vitest Node API', async () => {
    const dir = mkdtempSync(path.join(process.cwd(), '.spike-tmp-'));
    created.push(dir);
    const file = path.join(dir, 'sample.test.ts');
    writeFileSync(
      file,
      "import { expect, test } from 'vitest';\ntest('adds', () => { expect(2 + 2).toBe(4); });\n",
    );
    const result = await runVitestProgrammatic(dir, [file]);
    expect(result.failed).toBe(0);
    expect(result.passed).toBeGreaterThan(0);
  }, 60_000);
});
