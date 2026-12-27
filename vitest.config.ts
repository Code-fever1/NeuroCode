import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.ts', 'test/integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    coverage: {
      provider: 'v8',
      include: [
        'src/scanner/**/*.ts',
        'src/schema/**/*.ts',
        'src/security/**/*.ts',
        'src/llm/**/*.ts',
        'src/adapters/**/*.ts',
        'src/architecture/**/*.ts',
        'src/generation/**/*.ts',
        'src/requirements/**/*.ts',
        'src/storage/**/*.ts',
      ],
      thresholds: {
        lines: 70,
        statements: 70,
        functions: 70,
        branches: 60,
      },
    },
  },
});
