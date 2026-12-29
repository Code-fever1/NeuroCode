import * as fs from 'node:fs';
import * as path from 'node:path';

export const IGNORE_FILE = '.neurocodeignore';

/** Workspace-relative paths whose content must never be sent to a model (FR-48). */
export function readIgnore(workspaceRoot: string): (file: string) => boolean {
  const file = path.join(workspaceRoot, IGNORE_FILE);
  if (!fs.existsSync(file)) return () => false;
  return parseIgnore(fs.readFileSync(file, 'utf8'));
}

/** Same basic rules as .gitignore: comments, `*`, `**`, `?`, a trailing `/` and a leading `/`. */
export function parseIgnore(text: string): (file: string) => boolean {
  const rules = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map(toRegExp);
  return (file) => rules.some((rule) => rule.test(file));
}

function toRegExp(line: string): RegExp {
  const pattern = line.replace(/\/+$/, '');
  // A pattern with an inner slash is anchored to the workspace root, as in .gitignore.
  const anchored = pattern.includes('/');
  const body = pattern
    .replace(/^\//, '')
    .split(/(\*\*\/|\*\*|\*|\?)/)
    .map((part) => {
      if (part === '**/') return '(?:.*/)?';
      if (part === '**') return '.*';
      if (part === '*') return '[^/]*';
      if (part === '?') return '[^/]';
      return part.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return new RegExp(`${anchored ? '^' : '(?:^|/)'}${body}(?:/|$)`);
}
