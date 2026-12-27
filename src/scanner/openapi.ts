import * as fs from 'node:fs';
import * as path from 'node:path';
import { load, YAMLException } from 'js-yaml';
import { ApiEndpoint, ApiParameter, HTTP_METHODS } from './apiTypes';
import { relativePosix } from './paths';

export interface SpecError {
  file: string;
  line: number;
  message: string;
}

export interface SpecResult {
  endpoints: ApiEndpoint[];
  errors: SpecError[];
}

type Json = Record<string, unknown>;

interface Context {
  workspaceRoot: string;
  documents: Map<string, unknown>;
  errors: SpecError[];
}

/** Parses an OpenAPI 3.0 or 3.1 document (JSON or YAML) and resolves `$ref` references (FR-10). */
export function parseOpenApiFile(workspaceRoot: string, specPath: string): SpecResult {
  const file = relativePosix(workspaceRoot, specPath);
  const context: Context = { workspaceRoot, documents: new Map(), errors: [] };
  const document = loadDocument(context, specPath);
  if (document === undefined) return { endpoints: [], errors: context.errors };

  const version = isObject(document) ? String(document.openapi ?? '') : '';
  if (!isObject(document) || !/^3\.[01](\.|$)/.test(version)) {
    context.errors.push({ file, line: 1, message: 'Not an OpenAPI 3.0 or 3.1 document.' });
    return { endpoints: [], errors: context.errors };
  }
  if (document.paths !== undefined && !isObject(document.paths)) {
    context.errors.push({ file, line: 1, message: '"paths" must be an object.' });
    return { endpoints: [], errors: context.errors };
  }

  const text = fs.readFileSync(specPath, 'utf8');
  const resolve = (value: unknown) => resolveRefs(context, value, specPath, new Set());
  const endpoints: ApiEndpoint[] = [];
  for (const [route, rawItem] of Object.entries((document.paths ?? {}) as Json)) {
    const item = resolve(rawItem);
    if (!isObject(item)) continue;
    const shared = toParameters(item.parameters);
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (!isObject(operation)) continue;
      const parameters = new Map(shared.map((p) => [`${p.in}:${p.name}`, p]));
      for (const p of toParameters(operation.parameters)) parameters.set(`${p.in}:${p.name}`, p);
      const responses: Record<string, unknown> = {};
      for (const [status, response] of Object.entries((operation.responses ?? {}) as Json)) {
        responses[status] = contentSchema(response) ?? null;
      }
      const security = (operation.security ?? document.security ?? []) as unknown;
      endpoints.push({
        source: 'openapi',
        method: method.toUpperCase(),
        path: route,
        file,
        line: lineOfOperation(text, route, method),
        operationId: typeof operation.operationId === 'string' ? operation.operationId : undefined,
        parameters: [...parameters.values()],
        requestBody: contentSchema(operation.requestBody),
        responses,
        security: Array.isArray(security)
          ? security.flatMap((entry) => (isObject(entry) ? Object.keys(entry) : []))
          : [],
        services: [],
      });
    }
  }
  return { endpoints, errors: context.errors };
}

function loadDocument(context: Context, file: string): unknown {
  if (context.documents.has(file)) return context.documents.get(file);
  let document: unknown;
  try {
    // JSON is a subset of YAML, so one parser gives line numbers for both.
    document = load(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    const line = err instanceof YAMLException ? (err.mark?.line ?? 0) + 1 : 1;
    const message =
      err instanceof YAMLException ? err.reason : err instanceof Error ? err.message : String(err);
    context.errors.push({ file: relativePosix(context.workspaceRoot, file), line, message });
    document = undefined;
  }
  context.documents.set(file, document);
  return document;
}

function resolveRefs(context: Context, value: unknown, file: string, seen: Set<string>): unknown {
  if (Array.isArray(value)) return value.map((item) => resolveRefs(context, item, file, seen));
  if (!isObject(value)) return value;
  const ref = value.$ref;
  if (typeof ref !== 'string') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolveRefs(context, item, file, seen)]),
    );
  }
  const fail = (message: string) => {
    context.errors.push({
      file: relativePosix(context.workspaceRoot, file),
      line: lineContaining(file, ref),
      message,
    });
    return { $ref: ref };
  };
  if (/^[a-z]+:\/\//i.test(ref)) return fail(`Remote $ref is not fetched: ${ref}`);
  const [target, pointer = ''] = ref.split('#');
  const targetFile = target ? path.resolve(path.dirname(file), target) : file;
  if (relativePosix(context.workspaceRoot, targetFile).startsWith('..')) {
    return fail(`$ref points outside the workspace: ${ref}`);
  }
  const key = `${targetFile}#${pointer}`;
  if (seen.has(key)) return { $ref: ref };
  if (!fs.existsSync(targetFile)) return fail(`$ref file does not exist: ${ref}`);
  let node: unknown = loadDocument(context, targetFile);
  for (const part of pointer.split('/').filter(Boolean)) {
    const name = part.replace(/~1/g, '/').replace(/~0/g, '~');
    node = isObject(node) ? node[name] : undefined;
  }
  if (node === undefined) return fail(`$ref target does not exist: ${ref}`);
  return resolveRefs(context, node, targetFile, new Set([...seen, key]));
}

function toParameters(value: unknown): ApiParameter[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isObject).map((p) => ({
    name: String(p.name ?? ''),
    in: String(p.in ?? ''),
    required: p.required === true,
    schema: p.schema,
  }));
}

function contentSchema(value: unknown): unknown {
  if (!isObject(value) || !isObject(value.content)) return undefined;
  const media = Object.values(value.content)[0];
  return isObject(media) ? media.schema : undefined;
}

function lineOfOperation(text: string, route: string, method: string): number {
  const lines = text.split('\n');
  const escaped = route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = lines.findIndex((line) => new RegExp(`^\\s*["']?${escaped}["']?\\s*:`).test(line));
  if (start === -1) return 1;
  const offset = lines
    .slice(start)
    .findIndex((line) => new RegExp(`(^|[{,])\\s*["']?${method}["']?\\s*:`).test(line));
  return start + Math.max(offset, 0) + 1;
}

function lineContaining(file: string, needle: string): number {
  const index = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .findIndex((line) => line.includes(needle));
  return index + 1 || 1;
}

function isObject(value: unknown): value is Json {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
