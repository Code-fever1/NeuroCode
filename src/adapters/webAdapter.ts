import { listSourceFiles, scanSourceFiles } from '../scanner/webScanner';
import { elementContext } from './context';
import { ExecutionAdapter } from './types';

export const webAdapter: ExecutionAdapter = {
  id: 'web',
  detect: (types) => types.includes('nextjs') || types.includes('react-vite'),
  scan: ({ workspaceRoot, projectRoot }) =>
    scanSourceFiles(workspaceRoot, listSourceFiles(projectRoot), projectRoot),
  buildContext: elementContext,
  execute: () => Promise.reject(new Error('Vitest execution is Sprint 9 (US-13).')),
};
