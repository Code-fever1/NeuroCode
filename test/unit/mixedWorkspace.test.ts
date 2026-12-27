import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectProjectType } from '../../src/scanner/detectProjectType';
import { rescanFile } from '../../src/scanner/inventory';
import { scanWorkspace } from '../../src/scanner/projectScan';
import { copyFixture, tempWorkspace } from '../helpers';

function mixed(): string {
  const root = tempWorkspace();
  copyFixture('NC-Shop', path.join(root, 'web'));
  copyFixture('NC-API', path.join(root, 'api'));
  return root;
}

describe('workspace with a web and an API child project', () => {
  it('does not report a root project for a child spec', () => {
    expect(detectProjectType(mixed()).projects.map((p) => p.root)).toEqual(['api', 'web']);
  });

  it('stores paths that open from the workspace and keeps route URLs', () => {
    const root = mixed();
    const inventory = scanWorkspace(root, detectProjectType(root));
    for (const item of [...inventory.routes, ...inventory.units, ...inventory.endpoints]) {
      expect(fs.existsSync(path.join(root, item.file)), item.file).toBe(true);
    }
    expect(inventory.routes.map((r) => r.path)).toContain('/register');
    const updated = rescanFile(
      inventory,
      root,
      'web/app/register/page.tsx',
      path.join(root, 'web'),
    );
    expect(updated.routes.map((r) => r.path)).toEqual(inventory.routes.map((r) => r.path));
  });
});
