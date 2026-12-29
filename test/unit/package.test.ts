import { readdirSync, readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
  contributes: { commands: Array<{ command: string }> };
};

/** Product sources. The spikes are not loaded by the extension. */
const sources = readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts') && !file.startsWith('spikes'))
  .map((file) => ({ file, text: readFileSync(path.join(root, 'src', file), 'utf8') }));

describe('installable package (US-32)', () => {
  it('uses only libraries that are shipped with the extension', () => {
    const missing = sources.flatMap(({ file, text }) =>
      [...text.matchAll(/(?:from|import\(|require\()\s*'([^'.][^']*)'/g)]
        .map((match) => match[1])
        .filter((name) => name !== 'vscode' && !isBuiltin(name))
        .map((name) =>
          name
            .split('/')
            .slice(0, name.startsWith('@') ? 2 : 1)
            .join('/'),
        )
        .filter((name) => !(name in manifest.dependencies))
        .map((name) => `${file}: ${name}`),
    );
    expect(missing).toEqual([]);
  });

  it('registers every command it offers', () => {
    const code = sources.map(({ text }) => text).join('\n');
    const unknown = manifest.contributes.commands
      .map(({ command }) => command)
      .filter((command) => !code.includes(`'${command}'`));
    expect(unknown).toEqual([]);
  });
});
