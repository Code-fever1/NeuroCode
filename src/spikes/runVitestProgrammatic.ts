export interface VitestSpikeResult {
  passed: number;
  failed: number;
  files: number;
}

/**
 * Sprint 2 spike (EN-04): run Vitest through its Node API.
 * The product runner that renders approved cases is Sprint 9 (US-13).
 * vitest/node is ESM, so it is loaded with a dynamic import.
 */
export async function runVitestProgrammatic(
  root: string,
  testFiles: readonly string[],
): Promise<VitestSpikeResult> {
  const { startVitest } = await import('vitest/node');
  const ctx = await startVitest(
    'test',
    [...testFiles],
    {
      root,
      watch: false,
      reporters: ['dot'],
      config: false,
    },
    {
      test: {
        include: [...testFiles],
        exclude: [],
        watch: false,
      },
    },
  );
  if (!ctx) return { passed: 0, failed: 0, files: 0 };
  let passed = 0;
  let failed = 0;
  const modules = ctx.state.getTestModules();
  for (const testModule of modules) {
    for (const testCase of testModule.children.allTests()) {
      const state = testCase.result().state;
      if (state === 'passed') passed += 1;
      if (state === 'failed') failed += 1;
    }
  }
  await ctx.close();
  return { passed, failed, files: modules.length };
}
