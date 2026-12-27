import { describe, expect, it } from 'vitest';
import { detectProjectType } from '../../src/scanner/detectProjectType';
import { endpointSymbol } from '../../src/scanner/apiTypes';
import { parseOpenApiFile } from '../../src/scanner/openapi';
import { defaultRegistry, scanWorkspace } from '../../src/scanner/projectScan';
import { manualEndpoint, writeEdits, emptyEdits } from '../../src/scanner/inventoryEdits';
import { emptyInventory } from '../../src/scanner/webScanner';
import { copyFixture, tempWorkspace } from '../helpers';

const scan = (root: string) => scanWorkspace(root, detectProjectType(root));

describe('OpenAPI parsing (US-05)', () => {
  it('lists each operation with resolved schemas, responses and source line', () => {
    const root = tempWorkspace();
    copyFixture('NC-API', root);
    const orders = scan(root).endpoints.find((e) => endpointSymbol(e) === 'POST /orders')!;
    expect(orders.source).toBe('openapi');
    expect(orders.file).toBe('openapi/openapi.yaml');
    expect(orders.line).toBeGreaterThan(1);
    expect(orders.requestBody).toMatchObject({
      required: ['sku', 'quantity'],
      properties: { quantity: { minimum: 1 } },
    });
    expect(Object.keys(orders.responses)).toEqual(['201', '400']);
    expect(orders.handler).toBe('src/orders/orderHandler.ts#createOrder');
    expect(orders.services).toEqual(['src/orders/orderService.ts#placeOrder']);
  });

  it('reports the location of an invalid document and an unresolved $ref', () => {
    const root = tempWorkspace({
      'openapi.yaml': 'openapi: 3.1.0\npaths:\n  /a:\n    get: [unclosed\n',
      'swagger.json':
        '{"openapi":"3.0.0","paths":{"/b":{"get":{"parameters":[{"$ref":"#/components/x"}]}}}}',
    });
    const broken = parseOpenApiFile(root, `${root}/openapi.yaml`);
    expect(broken.errors[0]).toMatchObject({ file: 'openapi.yaml' });
    expect(broken.errors[0].line).toBeGreaterThan(3);
    const missing = parseOpenApiFile(root, `${root}/swagger.json`);
    expect(missing.errors[0].message).toContain('$ref target does not exist');
    expect(missing.endpoints).toHaveLength(1);
  });
});

describe('Express extraction (US-06)', () => {
  it('follows router mounts across files and flags what it cannot resolve', () => {
    const root = tempWorkspace({
      'package.json': '{"dependencies":{"express":"4"}}',
      'src/app.ts': [
        "import express from 'express';",
        "import users from './routes/users';",
        'const app = express();',
        "app.use('/api/v1', users);",
        "app.get('/health', (_req, res) => res.send('ok'));",
        'const prefix = process.env.PREFIX;',
        'app.get(`${prefix}/dynamic`, (_req, res) => res.end());',
      ].join('\n'),
      'src/routes/users.ts': [
        "import { Router } from 'express';",
        "import * as controller from '../controllers/userController';",
        'const router = Router();',
        "router.get('/users/:id', controller.getUser);",
        "router.route('/users').post(controller.createUser).delete(controller.removeUser);",
        'export default router;',
      ].join('\n'),
      'src/controllers/userController.ts': [
        "import { findUser } from '../services/userService';",
        'export function getUser(req: unknown) { return findUser(1); }',
        'export function createUser() {}',
        'export function removeUser() {}',
      ].join('\n'),
      'src/services/userService.ts': 'export function findUser(id: number) { return id; }',
    });
    const inventory = scan(root);
    const symbols = inventory.endpoints.map(endpointSymbol);
    expect(symbols).toEqual(
      expect.arrayContaining([
        'GET /api/v1/users/:id',
        'POST /api/v1/users',
        'DELETE /api/v1/users',
        'GET /health',
      ]),
    );
    const getUser = inventory.endpoints.find((e) => e.path === '/api/v1/users/:id')!;
    expect(getUser.handler).toBe('src/controllers/userController.ts#getUser');
    expect(getUser.services).toEqual(['src/services/userService.ts#findUser']);
    expect(inventory.endpoints.find((e) => e.path.includes('dynamic'))?.unresolved).toBeDefined();
    const kind = (name: string) => inventory.units.find((u) => u.name === name)?.kind;
    expect(kind('getUser')).toBe('handler');
    expect(kind('findUser')).toBe('service');
  });
});

describe('adapter registry (US-34)', () => {
  it('runs a new adapter without changing the core scanner', () => {
    const registry = defaultRegistry().register({
      id: 'stub',
      detect: (types) => types.includes('unknown'),
      scan: () => ({ ...emptyInventory(), endpoints: [manualEndpoint('get', '/stub')] }),
      buildContext: () => undefined,
      execute: () => Promise.reject(new Error('stub')),
    });
    const root = tempWorkspace();
    const inventory = scanWorkspace(root, detectProjectType(root), registry);
    expect(inventory.endpoints.map(endpointSymbol)).toEqual(['GET /stub']);
    expect(() => registry.register(registry.all()[0])).toThrow(/already registered/);
  });
});

describe('manual inventory changes (FR-12)', () => {
  it('keeps additions and removals across rescans', () => {
    const root = tempWorkspace();
    copyFixture('NC-API', root);
    writeEdits(root, {
      ...emptyEdits(),
      addedEndpoints: [manualEndpoint('patch', 'orders/:id')],
      removed: ['endpoint:GET /health'],
    });
    const symbols = scan(root).endpoints.map(endpointSymbol);
    expect(symbols).toContain('PATCH /orders/:id');
    expect(symbols).not.toContain('GET /health');
  });
});
