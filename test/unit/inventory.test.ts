import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readInventory, rescanFile, writeInventory } from '../../src/scanner/inventory';
import { sourceLocation } from '../../src/scanner/inventoryTree';
import { emptyInventory, scanWebProject } from '../../src/scanner/webScanner';

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('inventory store', () => {
  it('writes and reads inventory atomically', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'nc-inv-'));
    created.push(dir);
    writeFileSync(path.join(dir, 'page.tsx'), 'export default function Home() { return null; }\n');
    const inventory = scanWebProject(dir);
    writeInventory(dir, inventory);
    const loaded = readInventory(dir);
    expect(loaded?.routes).toEqual(inventory.routes);
    expect(loaded?.scannedAt).toBeTypeOf('string');
  });

  it('rescans one changed file and drops a deleted file', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'nc-rescan-'));
    created.push(dir);
    const home = path.join(dir, 'home.ts');
    const other = path.join(dir, 'other.ts');
    writeFileSync(home, 'export function home(): string { return "a"; }\n');
    writeFileSync(other, 'export function other(): string { return "b"; }\n');
    let inventory = scanWebProject(dir);
    expect(inventory.units.map((unit) => unit.name).sort()).toEqual(['home', 'other']);
    writeFileSync(
      home,
      'export function home(): string { return helper(); }\nfunction helper(): string { return "c"; }\n',
    );
    inventory = rescanFile(inventory, dir, 'home.ts');
    expect(inventory.units.find((unit) => unit.name === 'home')?.callDependencies).toEqual([
      'helper',
    ]);
    expect(inventory.units.some((unit) => unit.name === 'other')).toBe(true);
    rmSync(other);
    inventory = rescanFile(inventory, dir, 'other.ts');
    expect(inventory.units.map((unit) => unit.name)).toEqual(['home']);
  });

  it('points a tree node at a 1-based source line', () => {
    const location = sourceLocation('/work/shop', { file: 'app/register/page.tsx', line: 4 });
    expect(location).toEqual({ path: '/work/shop/app/register/page.tsx', line: 4 });
    expect(sourceLocation('/work/shop', { file: undefined, line: undefined })).toBeUndefined();
    expect(emptyInventory().routes).toEqual([]);
  });
});
