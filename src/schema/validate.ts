import * as fs from 'node:fs';
import * as path from 'node:path';
import Ajv, { ErrorObject, ValidateFunction } from 'ajv';

export interface SchemaIssue {
  path: string;
  message: string;
}

export interface SchemaValidation {
  valid: boolean;
  errors: SchemaIssue[];
}

export interface ArchitectureFeature {
  id: string;
  name: string;
  requirements: string[];
}

export interface ArchitectureUnit {
  id: string;
  symbol: string;
  kind: 'function' | 'hook' | 'validator' | 'handler' | 'service';
  inputs: string[];
  outputs: string[];
  feature: string;
}

export interface ArchitectureIntegration {
  id: string;
  modules: string[];
  mocks: string[];
  feature: string;
}

export interface ArchitectureFile {
  features: ArchitectureFeature[];
  units: ArchitectureUnit[];
  integrations: ArchitectureIntegration[];
}

export interface ArchitectureCrossCheck {
  unverifiedUnits: string[];
  unverifiedIntegrations: string[];
  notInArchitectureFile: string[];
  duplicateUnitIds: string[];
}

let testCaseValidator: ValidateFunction | undefined;
let batchValidator: ValidateFunction | undefined;
let architectureValidator: ValidateFunction | undefined;

export function validateTestCase(value: unknown): SchemaValidation {
  return run(getTestCaseValidator(), value);
}

export function validateTestCaseBatch(value: unknown): SchemaValidation {
  return run(getBatchValidator(), value);
}

export function validateArchitectureFile(value: unknown): SchemaValidation {
  return run(getArchitectureValidator(), value);
}

/**
 * Checks units and integrations against inventory symbols.
 * Unit symbols missing from the inventory are Unverified.
 * Inventory symbols missing from units[] are Not in architecture file.
 * Integration modules must name a unit id or an inventory symbol.
 */
export function crossCheckArchitecture(
  file: ArchitectureFile,
  inventorySymbols: readonly string[],
): ArchitectureCrossCheck {
  const symbols = new Set(inventorySymbols);
  const seenIds = new Set<string>();
  const duplicateUnitIds: string[] = [];
  const unverifiedUnits: string[] = [];
  for (const unit of file.units) {
    if (seenIds.has(unit.id)) duplicateUnitIds.push(unit.id);
    seenIds.add(unit.id);
    if (!symbols.has(unit.symbol)) unverifiedUnits.push(unit.id);
  }
  const listed = new Set(file.units.map((unit) => unit.symbol));
  const notInArchitectureFile = inventorySymbols.filter((symbol) => !listed.has(symbol));
  const unverifiedIntegrations: string[] = [];
  for (const integration of file.integrations) {
    const known = integration.modules.every(
      (moduleId) => seenIds.has(moduleId) || symbols.has(moduleId),
    );
    if (!known) unverifiedIntegrations.push(integration.id);
  }
  return { unverifiedUnits, unverifiedIntegrations, notInArchitectureFile, duplicateUnitIds };
}

function run(validator: ValidateFunction, value: unknown): SchemaValidation {
  const valid = validator(value);
  if (valid) return { valid: true, errors: [] };
  return { valid: false, errors: (validator.errors ?? []).map(formatError) };
}

function formatError(error: ErrorObject): SchemaIssue {
  const instancePath =
    error.instancePath && error.instancePath.length > 0 ? error.instancePath : '/';
  return { path: instancePath, message: error.message ?? 'invalid' };
}

function getTestCaseValidator(): ValidateFunction {
  testCaseValidator ??= compile('test-case.schema.json');
  return testCaseValidator;
}

function getBatchValidator(): ValidateFunction {
  if (!batchValidator) {
    const ajv = createAjv();
    const testCase = readSchema('test-case.schema.json');
    const batch = readSchema('test-case-batch.schema.json');
    ajv.addSchema(testCase);
    batchValidator = ajv.compile(batch);
  }
  return batchValidator;
}

function getArchitectureValidator(): ValidateFunction {
  architectureValidator ??= compile('architecture.schema.json');
  return architectureValidator;
}

function compile(name: string): ValidateFunction {
  return createAjv().compile(readSchema(name));
}

function createAjv(): Ajv {
  return new Ajv({ allErrors: true, strict: false });
}

function readSchema(name: string): object {
  const file = path.join(schemaDirectory(), name);
  return JSON.parse(fs.readFileSync(file, 'utf8')) as object;
}

function schemaDirectory(): string {
  const candidates = [
    path.join(__dirname, '../../schemas'),
    path.join(__dirname, '../../../schemas'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('NeuroCode JSON schemas were not found next to the compiled extension.');
}
