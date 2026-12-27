import * as fs from 'node:fs';
import * as path from 'node:path';
import ts from 'typescript';
import { CallExpression, Node, Project, SourceFile, SyntaxKind } from 'ts-morph';
import { ApiEndpoint, HTTP_METHODS } from './apiTypes';
import { relativePosix } from './paths';
import { firstSyntaxError } from './syntax';

const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.js'];
const METHODS = new Set<string>(HTTP_METHODS);

interface Router {
  key: string;
  isApp: boolean;
}

interface Mount {
  parent: string;
  prefix: string;
  unresolved: boolean;
}

interface Analysis {
  root: string;
  files: Map<string, SourceFile>;
  routers: Map<string, Router>;
}

/** Finds Express routes, mount prefixes, handlers and services by static analysis (FR-11). */
export function scanExpress(workspaceRoot: string, sourceFiles: readonly string[]): ApiEndpoint[] {
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { allowJs: true, target: ts.ScriptTarget.ESNext },
  });
  const analysis: Analysis = { root: workspaceRoot, files: new Map(), routers: new Map() };
  for (const file of sourceFiles) {
    const text = fs.readFileSync(file, 'utf8');
    if (firstSyntaxError(file, text)) continue;
    analysis.files.set(
      path.resolve(file),
      project.createSourceFile(file, text, { overwrite: true }),
    );
  }

  for (const [file, source] of analysis.files) {
    if (!/['"]express['"]/.test(source.getFullText())) continue;
    for (const declaration of source.getDescendantsOfKind(SyntaxKind.VariableDeclaration)) {
      const text = declaration.getInitializer()?.getText() ?? '';
      const isApp = /^express\(\s*\)$/.test(text);
      if (!isApp && !/(^|\.)Router\(/.test(text)) continue;
      const key = `${file}#${declaration.getName()}`;
      analysis.routers.set(key, { key, isApp });
    }
  }

  const mounts = new Map<string, Mount[]>();
  const routes: Array<Omit<ApiEndpoint, 'path'> & { router: string; local: string }> = [];
  for (const [file, source] of analysis.files) {
    for (const call of source.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const expression = call.getExpression();
      if (!Node.isPropertyAccessExpression(expression)) continue;
      const name = expression.getName();
      const args = call.getArguments();

      if (name === 'use') {
        const parent = routerFor(analysis, file, expression.getExpression());
        if (!parent) continue;
        const literal = args.length > 1 ? stringValue(args[0]) : '';
        for (const arg of args) {
          const child = routerFor(analysis, file, arg);
          if (!child || child === parent) continue;
          const list = mounts.get(child) ?? [];
          list.push({
            parent,
            prefix: literal ?? args[0].getText(),
            unresolved: literal === undefined,
          });
          mounts.set(child, list);
        }
        continue;
      }

      if (!METHODS.has(name)) continue;
      // `router.get(path, handler)` or `router.route(path).get(handler)`.
      let owner: Node = expression.getExpression();
      let chainedPath: Node | undefined;
      while (Node.isCallExpression(owner)) {
        const inner = owner.getExpression();
        if (!Node.isPropertyAccessExpression(inner)) break;
        if (inner.getName() === 'route') chainedPath = owner.getArguments()[0];
        owner = inner.getExpression();
      }
      const router = routerFor(analysis, file, owner);
      if (!router) continue;
      const pathNode = chainedPath ?? args[0];
      if (!pathNode || (!chainedPath && args.length < 2)) continue;
      const literal = stringValue(pathNode);
      const resolved = resolveHandler(analysis, file, args[args.length - 1]);
      routes.push({
        router,
        local: literal ?? pathNode.getText(),
        source: 'express',
        method: name.toUpperCase(),
        file: relativePosix(workspaceRoot, file),
        line: expression.getNameNode().getStartLineNumber(),
        parameters: pathParameters(literal ?? ''),
        responses: {},
        security: [],
        handler: resolved.handler,
        services: resolved.services,
        unresolved: literal === undefined ? 'path is not a string literal' : resolved.unresolved,
      });
    }
  }

  const endpoints: ApiEndpoint[] = [];
  for (const { router, local, ...route } of routes) {
    for (const prefix of prefixesOf(analysis, mounts, router, new Set())) {
      const unresolved =
        route.unresolved ??
        (prefix.unresolved ? 'mount prefix is not statically known' : undefined);
      endpoints.push({ ...route, path: joinPath(prefix.value, local), unresolved });
    }
  }
  return endpoints.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

function prefixesOf(
  analysis: Analysis,
  mounts: Map<string, Mount[]>,
  router: string,
  seen: Set<string>,
): Array<{ value: string; unresolved: boolean }> {
  if (analysis.routers.get(router)?.isApp) return [{ value: '', unresolved: false }];
  const parents = seen.has(router) ? [] : (mounts.get(router) ?? []);
  if (parents.length === 0) return [{ value: '', unresolved: true }];
  seen.add(router);
  const result = parents.flatMap((mount) =>
    prefixesOf(analysis, mounts, mount.parent, new Set(seen)).map((above) => ({
      value: joinPath(above.value, mount.prefix),
      unresolved: above.unresolved || mount.unresolved,
    })),
  );
  return result;
}

function routerFor(analysis: Analysis, file: string, node: Node): string | undefined {
  if (!Node.isIdentifier(node)) return undefined;
  const target = resolveName(analysis, file, node.getText());
  if (!target) return undefined;
  const key = `${target.file}#${target.name}`;
  return analysis.routers.has(key) ? key : undefined;
}

/** Follows a local name through imports and `require` to the file that declares it. */
function resolveName(
  analysis: Analysis,
  file: string,
  name: string,
): { file: string; name: string } | undefined {
  const source = analysis.files.get(file);
  if (!source) return undefined;
  if (source.getVariableDeclaration(name)) {
    const required = /^require\(\s*['"](\.[^'"]+)['"]\s*\)$/.exec(
      source.getVariableDeclaration(name)!.getInitializer()?.getText() ?? '',
    );
    return required ? exported(analysis, file, required[1], 'default') : { file, name };
  }
  if (source.getFunction(name)) return { file, name };
  for (const declaration of source.getImportDeclarations()) {
    const specifier = declaration.getModuleSpecifierValue();
    if (!specifier.startsWith('.')) continue;
    if (declaration.getDefaultImport()?.getText() === name) {
      return exported(analysis, file, specifier, 'default');
    }
    if (declaration.getNamespaceImport()?.getText() === name) {
      return exported(analysis, file, specifier, '*');
    }
    for (const named of declaration.getNamedImports()) {
      if ((named.getAliasNode()?.getText() ?? named.getName()) === name) {
        return exported(analysis, file, specifier, named.getName());
      }
    }
  }
  return undefined;
}

function exported(
  analysis: Analysis,
  from: string,
  specifier: string,
  name: string,
): { file: string; name: string } | undefined {
  const base = path.resolve(path.dirname(from), specifier.replace(/\.js$/, ''));
  const file = EXTENSIONS.map((ext) => base + ext).find((item) => analysis.files.has(item));
  if (!file) return undefined;
  if (name !== 'default') return { file, name };
  const source = analysis.files.get(file)!;
  const assignment = source.getExportAssignment((item) => !item.isExportEquals());
  if (assignment && Node.isIdentifier(assignment.getExpression())) {
    return { file, name: assignment.getExpression().getText() };
  }
  const commonJs = /module\.exports\s*=\s*([A-Za-z_$][\w$]*)/.exec(source.getFullText());
  if (commonJs) return { file, name: commonJs[1] };
  const declared = source.getFunctions().find((fn) => fn.isDefaultExport());
  return { file, name: declared?.getName() ?? 'default' };
}

function symbolFor(analysis: Analysis, file: string, node: Node): string | undefined {
  if (Node.isIdentifier(node)) {
    const target = resolveName(analysis, file, node.getText());
    return target && `${relativePosix(analysis.root, target.file)}#${target.name}`;
  }
  if (Node.isPropertyAccessExpression(node) && Node.isIdentifier(node.getExpression())) {
    const target = resolveName(analysis, file, node.getExpression().getText());
    return target && `${relativePosix(analysis.root, target.file)}#${node.getName()}`;
  }
  return undefined;
}

function resolveHandler(
  analysis: Analysis,
  file: string,
  node: Node | undefined,
): { handler?: string; services: string[]; unresolved?: string } {
  if (!node) return { services: [], unresolved: 'route has no handler' };
  if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) {
    return { services: servicesCalled(analysis, file, node) };
  }
  const handler = symbolFor(analysis, file, node);
  if (!handler) return { services: [], unresolved: 'handler could not be resolved statically' };
  const [relative, name] = handler.split('#');
  const target = path.resolve(analysis.root, relative);
  const source = analysis.files.get(target);
  const body = source?.getFunction(name) ?? source?.getVariableDeclaration(name)?.getInitializer();
  return { handler, services: body ? servicesCalled(analysis, target, body) : [] };
}

/** Calls inside a handler that resolve to functions in other project files. */
function servicesCalled(analysis: Analysis, file: string, body: Node): string[] {
  const own = relativePosix(analysis.root, file);
  const services = new Set<string>();
  for (const call of body.getDescendantsOfKind(SyntaxKind.CallExpression) as CallExpression[]) {
    const symbol = symbolFor(analysis, file, call.getExpression());
    if (symbol && !symbol.startsWith(`${own}#`)) services.add(symbol);
  }
  return [...services].sort();
}

function stringValue(node: Node | undefined): string | undefined {
  if (!node) return undefined;
  if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) {
    return node.getLiteralValue();
  }
  return undefined;
}

function pathParameters(route: string): ApiEndpoint['parameters'] {
  return [...route.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => ({
    name: match[1],
    in: 'path',
    required: true,
  }));
}

function joinPath(prefix: string, route: string): string {
  const joined = `${prefix}/${route}`.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
  return joined.startsWith('/') ? joined : `/${joined}`;
}
