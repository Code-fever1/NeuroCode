import * as path from 'node:path';
import { ApiEndpoint, routeShape } from '../scanner/apiTypes';
import { findSpecFiles } from '../scanner/detectProjectType';
import { scanExpress } from '../scanner/express';
import { parseOpenApiFile } from '../scanner/openapi';
import { emptyInventory, listSourceFiles, scanSourceFiles } from '../scanner/webScanner';
import { elementContext } from './context';
import { ExecutionAdapter } from './types';

/**
 * OpenAPI describes the contract when a document exists; Express analysis supplies the
 * handler and service behind each operation, and the routes when there is no document.
 */
export const apiAdapter: ExecutionAdapter = {
  id: 'api',
  detect: (types) => types.includes('express') || types.includes('openapi'),
  scan({ workspaceRoot, projectRoot, types }) {
    const inventory = emptyInventory();
    const specified: ApiEndpoint[] = [];
    for (const spec of findSpecFiles(projectRoot)) {
      const result = parseOpenApiFile(workspaceRoot, path.join(projectRoot, spec));
      specified.push(...result.endpoints);
      inventory.skipped.push(...result.errors);
    }
    let coded: ApiEndpoint[] = [];
    if (types.includes('express')) {
      const files = listSourceFiles(projectRoot);
      const source = scanSourceFiles(workspaceRoot, files, projectRoot);
      inventory.units = source.units;
      inventory.skipped.push(...source.skipped);
      coded = scanExpress(workspaceRoot, files);
    }
    const byShape = new Map(coded.map((item) => [routeShape(item.method, item.path), item]));
    for (const endpoint of specified) {
      const match = byShape.get(routeShape(endpoint.method, endpoint.path));
      if (match) {
        endpoint.handler = match.handler;
        endpoint.services = match.services;
      }
    }
    const documented = new Set(specified.map((item) => routeShape(item.method, item.path)));
    inventory.endpoints = [
      ...specified,
      ...coded.filter((item) => !documented.has(routeShape(item.method, item.path))),
    ];
    const handlers = new Set(coded.map((item) => item.handler));
    const services = new Set(coded.flatMap((item) => item.services));
    for (const unit of inventory.units) {
      if (handlers.has(unit.symbol)) unit.kind = 'handler';
      else if (services.has(unit.symbol)) unit.kind = 'service';
    }
    return inventory;
  },
  buildContext: elementContext,
  execute: () => Promise.reject(new Error('Vitest execution is Sprint 9 (US-13).')),
};
