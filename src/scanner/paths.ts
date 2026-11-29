import * as path from 'node:path';

export const SKIP_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'out',
  'coverage',
  '.git',
  '.neurocode',
  '.next',
  'build',
  '.vscode-test',
  '.spike-tmp',
]);

export function toPosix(filePath: string): string {
  return filePath.split(path.sep).join('/');
}

export function relativePosix(root: string, file: string): string {
  return toPosix(path.relative(root, file));
}

export function isSkippedPath(relativePosixPath: string): boolean {
  return relativePosixPath.split('/').some((segment) => SKIP_DIRECTORIES.has(segment));
}
