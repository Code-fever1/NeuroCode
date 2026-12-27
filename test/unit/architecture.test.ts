import * as fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  architecturePath,
  confirmArchitecture,
  generateArchitecture,
  isArchitectureConfirmed,
  loadArchitecture,
  parseOutline,
  readProjectDetails,
  reportArchitecture,
  saveArchitecture,
} from '../../src/architecture/architectureFile';
import { validateArchitectureFile } from '../../src/schema/validate';
import { detectProjectType } from '../../src/scanner/detectProjectType';
import { scanWorkspace } from '../../src/scanner/projectScan';
import { copyFixture, tempWorkspace } from '../helpers';

function scanned(fixture: string) {
  const root = tempWorkspace();
  copyFixture(fixture, root);
  return { root, inventory: scanWorkspace(root, detectProjectType(root)) };
}

const nothing = { units: new Set<string>(), integrations: new Set<string>() };

describe('architecture file (US-35)', () => {
  it('generates a valid file with every unit and the handler to service chain', () => {
    const { inventory } = scanned('NC-API');
    const file = generateArchitecture(inventory);
    expect(validateArchitectureFile(file).errors).toEqual([]);
    expect(file.units).toHaveLength(inventory.units.length);
    const symbol = new Map(file.units.map((u) => [u.id, u.symbol]));
    expect(file.integrations.map((i) => i.modules.map((m) => symbol.get(m)))).toContainEqual([
      'src/orders/orderHandler.ts#createOrder',
      'src/orders/orderService.ts#placeOrder',
    ]);
    const report = reportArchitecture(file, inventory, nothing);
    expect(report.unverifiedUnits).toEqual([]);
    expect(report.notInArchitectureFile).toEqual([]);
    expect(report.uncoveredUnits).toHaveLength(file.units.length);
    expect(report.uncoveredIntegrations).toHaveLength(file.integrations.length);
  });

  it('marks unknown symbols and lists units missing from a supplied file', () => {
    const { inventory } = scanned('NC-API');
    const report = reportArchitecture(
      {
        features: [{ id: 'F-01', name: 'Orders', requirements: [] }],
        units: [
          {
            id: 'U-01',
            symbol: 'src/ghost.ts#boo',
            kind: 'function',
            inputs: [],
            outputs: [],
            feature: 'F-01',
          },
        ],
        integrations: [],
      },
      inventory,
      nothing,
    );
    expect(report.unverifiedUnits).toEqual(['U-01']);
    expect(report.notInArchitectureFile).toContain('src/orders/orderService.ts#placeOrder');
  });

  it('derives units into a supplied feature list and reads a Markdown outline', () => {
    const { inventory } = scanned('NC-Shop');
    const derived = generateArchitecture(inventory, [
      { id: 'F-01', name: 'Cart', requirements: ['REQ-01'] },
    ]);
    const cart = derived.units.find((u) => u.symbol === 'src/lib/cart.ts#addToCart')!;
    expect(cart.feature).toBe('F-01');
    expect(derived.features.map((f) => f.name)).toContain('Unassigned');

    const outline = parseOutline(
      [
        '# Cart',
        '- Quantity below 1 is rejected',
        '- `src/lib/cart.ts#addToCart`',
        '- src/lib/cart.ts#addToCart -> src/lib/cart.ts#normaliseQuantity (mocks: storage)',
      ].join('\n'),
    );
    expect(validateArchitectureFile(outline).valid).toBe(true);
    expect(outline.features[0].requirements).toEqual(['Quantity below 1 is rejected']);
    expect(outline.integrations[0].mocks).toEqual(['storage']);
  });

  it('needs a new confirmation whenever the file changes', () => {
    const { root, inventory } = scanned('NC-API');
    expect(isArchitectureConfirmed(root)).toBe(false);
    expect(() => confirmArchitecture(root, 'x')).toThrow(/no architecture file/i);
    const file = generateArchitecture(inventory);
    saveArchitecture(root, file);
    confirmArchitecture(root, 'NC-API');
    expect(isArchitectureConfirmed(root)).toBe(true);
    expect(readProjectDetails(root)?.projectName).toBe('NC-API');
    saveArchitecture(root, { ...file, integrations: [] });
    expect(isArchitectureConfirmed(root)).toBe(false);
  });

  it('explains an invalid file instead of throwing', () => {
    const root = tempWorkspace({ '.neurocode/architecture.json': '{"units": 1}' });
    expect(loadArchitecture(root).errors.length).toBeGreaterThan(0);
    fs.writeFileSync(architecturePath(root), '{');
    expect(loadArchitecture(root).errors[0]).toMatch(/not valid JSON/);
  });

  it('handles 300 units well inside the 30 second budget (NFR-32)', () => {
    const { inventory } = scanned('NC-API');
    const units = Array.from({ length: 300 }, (_, i) => ({
      ...inventory.units[0],
      name: `f${i}`,
      symbol: `src/f.ts#f${i}`,
      callDependencies: [`f${(i + 1) % 300}`],
    }));
    const start = Date.now();
    const file = generateArchitecture({ ...inventory, units });
    reportArchitecture(file, { ...inventory, units }, nothing);
    expect(Date.now() - start).toBeLessThan(5000);
  });
});
