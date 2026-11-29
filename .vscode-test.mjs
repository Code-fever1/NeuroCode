import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
  files: 'out/extension-test/**/*.test.js',
  version: 'stable',
  workspaceFolder: './fixtures/NC-Shop',
  mocha: {
    ui: 'bdd',
    timeout: 30000,
  },
  launchArgs: ['--disable-extensions'],
});
