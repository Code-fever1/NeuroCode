import * as fs from 'node:fs';
import * as path from 'node:path';

/** Files NeuroCode owns live under `.neurocode/` in the workspace. */
export function storePath(workspaceRoot: string, name: string): string {
  return path.join(workspaceRoot, '.neurocode', name);
}

export function readJson<T>(file: string): T | undefined {
  if (!fs.existsSync(file)) return undefined;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

/** Writes through a temporary file so an interrupted write keeps the previous content. */
export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}
