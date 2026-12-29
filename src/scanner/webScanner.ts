import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  JsxOpeningElement,
  JsxSelfClosingElement,
  Node,
  Project,
  SourceFile,
  SyntaxKind,
  ts,
} from 'ts-morph';
import { ExtractedUnit, extractUnits } from './extractUnits';
import { ApiEndpoint } from './apiTypes';
import { isSkippedPath, relativePosix, SKIP_DIRECTORIES } from './paths';
import { firstSyntaxError } from './syntax';

export type RouteKind = 'app-router' | 'pages-router' | 'react-router';

export interface WebRoute {
  kind: RouteKind;
  path: string;
  file: string;
  line: number;
  dynamic: boolean;
}

export interface FormField {
  name?: string;
  type: string;
  label?: string;
  required: boolean;
  min?: string;
  max?: string;
  minLength?: string;
  maxLength?: string;
  pattern?: string;
  file: string;
  line: number;
}

export interface WebForm {
  file: string;
  line: number;
  fields: FormField[];
}

export interface NavElement {
  kind: 'link' | 'button';
  text?: string;
  target?: string;
  file: string;
  line: number;
}

export interface SkippedFile {
  file: string;
  line: number;
  message: string;
}

export interface Inventory {
  version: 1;
  routes: WebRoute[];
  forms: WebForm[];
  navigation: NavElement[];
  units: ExtractedUnit[];
  skipped: SkippedFile[];
  endpoints: ApiEndpoint[];
}

const SOURCE_FILE = /\.(tsx|ts|jsx|js)$/;
const PAGE_FILE = /^page\.(tsx|ts|jsx|js)$/;

/** Scans a React or Next.js project for routes, forms, navigation and exported units. */
export function scanWebProject(workspaceRoot: string): Inventory {
  return scanSourceFiles(workspaceRoot, listSourceFiles(workspaceRoot));
}

/**
 * `workspaceRoot` is what file paths are stored against. `projectRoot` is what routes are
 * derived from, so a child project keeps URLs such as `/register` and paths that open.
 */
export function scanSourceFiles(
  workspaceRoot: string,
  files: readonly string[],
  projectRoot: string = workspaceRoot,
): Inventory {
  const routes: WebRoute[] = [];
  const forms: WebForm[] = [];
  const navigation: NavElement[] = [];
  const units: ExtractedUnit[] = [];
  const skipped: SkippedFile[] = [];
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
      allowJs: true,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ESNext,
      strict: false,
    },
  });

  for (const full of files) {
    const file = relativePosix(workspaceRoot, full);
    if (isSkippedPath(file) || !SOURCE_FILE.test(file) || file.endsWith('.d.ts')) continue;
    let text: string;
    try {
      text = fs.readFileSync(full, 'utf8');
    } catch {
      skipped.push({ file, line: 1, message: 'File could not be read.' });
      continue;
    }
    const syntax = firstSyntaxError(full, text);
    if (syntax) {
      skipped.push({ file, line: syntax.line, message: syntax.message });
      continue;
    }

    const inProject = relativePosix(projectRoot, full);
    const appRoute = routeFromAppPage(inProject);
    if (appRoute) {
      routes.push({ kind: 'app-router', file, line: 1, ...appRoute });
    }
    const pagesRoute = routeFromPagesFile(inProject);
    if (pagesRoute) {
      routes.push({ kind: 'pages-router', file, line: 1, ...pagesRoute });
    }

    const sourceFile = project.createSourceFile(full, text, { overwrite: true });
    const line = exportedLine(sourceFile);
    for (const route of routes) {
      if (route.file === file && route.line === 1 && line) route.line = line;
    }
    routes.push(...extractReactRouterRoutes(sourceFile, file));
    forms.push(...extractForms(sourceFile, file));
    navigation.push(...extractNavigation(sourceFile, file));
    units.push(...extractUnits(sourceFile, file));
  }

  return sortInventory({ version: 1, routes, forms, navigation, units, skipped, endpoints: [] });
}

export function emptyInventory(): Inventory {
  return {
    version: 1,
    routes: [],
    forms: [],
    navigation: [],
    units: [],
    skipped: [],
    endpoints: [],
  };
}

export function routeFromAppPage(
  filePosix: string,
): { path: string; dynamic: boolean } | undefined {
  const parts = filePosix.split('/');
  const appIndex = parts.lastIndexOf('app');
  const pagesIndex = parts.lastIndexOf('pages');
  if (appIndex === -1) return undefined;
  if (pagesIndex !== -1 && pagesIndex < appIndex) return undefined;
  if (!PAGE_FILE.test(parts[parts.length - 1] ?? '')) return undefined;
  const segments = parts.slice(appIndex + 1, -1).filter((segment) => {
    if (segment.startsWith('@')) return false;
    if (segment.startsWith('(') && segment.endsWith(')')) return false;
    return true;
  });
  return {
    path: segments.length === 0 ? '/' : `/${segments.join('/')}`,
    dynamic: segments.some((segment) => segment.includes('[')),
  };
}

export function routeFromPagesFile(
  filePosix: string,
): { path: string; dynamic: boolean } | undefined {
  const parts = filePosix.split('/');
  const pagesIndex = parts.lastIndexOf('pages');
  const appIndex = parts.lastIndexOf('app');
  if (pagesIndex === -1) return undefined;
  if (appIndex !== -1 && appIndex < pagesIndex) return undefined;
  const fileName = parts[parts.length - 1] ?? '';
  if (!SOURCE_FILE.test(fileName) || fileName.startsWith('_')) return undefined;
  const after = parts.slice(pagesIndex + 1);
  if (after[0] === 'api' || fileName === 'middleware.ts' || fileName === 'middleware.js') {
    return undefined;
  }
  const base = fileName.replace(SOURCE_FILE, '');
  if (base.startsWith('_')) return undefined;
  const segments = [...after.slice(0, -1), base];
  if (segments[segments.length - 1] === 'index') segments.pop();
  return {
    path: segments.length === 0 ? '/' : `/${segments.join('/')}`,
    dynamic: segments.some((segment) => segment.includes('[')),
  };
}

export function listSourceFiles(workspaceRoot: string): string[] {
  const files: string[] = [];
  walk(workspaceRoot, workspaceRoot, files);
  return files.sort();
}

function walk(root: string, dir: string, files: string[]): void {
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (SKIP_DIRECTORIES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const relative = relativePosix(root, full);
    if (isSkippedPath(relative)) continue;
    if (entry.isDirectory()) walk(root, full, files);
    else if (entry.isFile() && SOURCE_FILE.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      files.push(full);
    }
  }
}

function exportedLine(sourceFile: SourceFile): number | undefined {
  for (const statement of sourceFile.getStatements()) {
    if (Node.isFunctionDeclaration(statement) && statement.isExported()) {
      return statement.getStartLineNumber();
    }
    if (Node.isVariableStatement(statement) && statement.isExported()) {
      return statement.getStartLineNumber();
    }
    if (Node.isExportAssignment(statement)) return statement.getStartLineNumber();
  }
  return undefined;
}

type JsxOpen = JsxOpeningElement | JsxSelfClosingElement;

function extractReactRouterRoutes(sourceFile: SourceFile, file: string): WebRoute[] {
  if (!sourceFile.getFullText().includes('react-router')) return [];
  const routes: WebRoute[] = [];
  for (const node of jsxOpens(sourceFile)) {
    if (node.getTagNameNode().getText() !== 'Route') continue;
    const routePath = attributeValue(node, 'path');
    if (!routePath || routePath === 'true') continue;
    const normalised = routePath.startsWith('/') ? routePath : `/${routePath}`;
    routes.push({
      kind: 'react-router',
      path: normalised,
      file,
      line: node.getStartLineNumber(),
      dynamic: normalised.includes(':') || normalised.includes('['),
    });
  }
  return routes;
}

const NATIVE_FIELDS = new Set(['input', 'select', 'textarea']);
const NOT_FIELDS = new Set(['ErrorMessage', 'Route', 'Link', 'FieldArray']);
type Constraint = 'min' | 'max' | 'minLength' | 'maxLength' | 'pattern';
const CONSTRAINTS: readonly Constraint[] = ['min', 'max', 'minLength', 'maxLength', 'pattern'];

function extractForms(sourceFile: SourceFile, file: string): WebForm[] {
  const forms: WebForm[] = [];
  const containers = sourceFile.getDescendantsOfKind(SyntaxKind.JsxElement).filter((element) => {
    const tag = element.getOpeningElement().getTagNameNode().getText();
    // Formik uses <Form>. A <Form> that only wraps a <form> is a provider, not a second form.
    return tag === 'form' || (tag === 'Form' && !containsNativeForm(element));
  });
  for (const element of containers) {
    const fields: FormField[] = [];
    for (const node of jsxOpens(element)) {
      const tag = node.getTagNameNode().getText();
      const registered = registerCall(node);
      const name = registered?.name ?? clean(attributeValue(node, 'name'));
      const component = /^[A-Z]/.test(tag) && !NOT_FIELDS.has(tag) && tag !== 'Form';
      if (!NATIVE_FIELDS.has(tag) && !(component && name)) continue;
      const declaredType = clean(attributeValue(node, 'type'));
      const as = clean(attributeValue(node, 'as'));
      const type =
        tag === 'select' || tag === 'textarea'
          ? tag
          : (declaredType ?? (as && fieldTag(as)) ?? 'text');
      const label = labelFor(node, sourceFile) ?? clean(attributeValue(node, 'label'));
      const field: FormField = {
        name,
        type,
        required: isRequired(node) || Boolean(registered?.rules.required),
        file,
        line: node.getStartLineNumber(),
      };
      if (label) field.label = label;
      for (const key of CONSTRAINTS) {
        assignOptional(field, key, attributeValue(node, key) ?? registered?.rules[key]);
      }
      fields.push(field);
    }
    fields.sort((left, right) => left.line - right.line);
    forms.push({ file, line: element.getStartLineNumber(), fields });
  }
  return forms;
}

function containsNativeForm(element: Node): boolean {
  return element
    .getDescendantsOfKind(SyntaxKind.JsxElement)
    .some((child) => child.getOpeningElement().getTagNameNode().getText() === 'form');
}

function fieldTag(value: string): string | undefined {
  return NATIVE_FIELDS.has(value) ? value : undefined;
}

/** react-hook-form: `{...register('email', { required: true, minLength: 8 })}`. */
function registerCall(
  open: JsxOpen,
): { name: string; rules: Partial<Record<Constraint | 'required', string>> } | undefined {
  for (const attribute of open.getAttributes()) {
    if (!Node.isJsxSpreadAttribute(attribute)) continue;
    const call = attribute.getExpression();
    if (!Node.isCallExpression(call)) continue;
    if (!/(^|\.)register$/.test(call.getExpression().getText())) continue;
    const [first, options] = call.getArguments();
    if (!first || !Node.isStringLiteral(first)) continue;
    const rules: Partial<Record<Constraint | 'required', string>> = {};
    if (options && Node.isObjectLiteralExpression(options)) {
      for (const key of ['required', ...CONSTRAINTS] as const) {
        const value = ruleValue(options, key);
        if (value !== undefined && value !== 'false') rules[key] = value;
      }
    }
    return { name: first.getLiteralValue(), rules };
  }
  return undefined;
}

/** A rule is a plain value or `{ value, message }`. */
function ruleValue(options: Node, key: string): string | undefined {
  if (!Node.isObjectLiteralExpression(options)) return undefined;
  const property = options.getProperty(key);
  if (!property || !Node.isPropertyAssignment(property)) return undefined;
  const value = property.getInitializer();
  if (value && Node.isObjectLiteralExpression(value)) return ruleValue(value, 'value');
  if (value && Node.isStringLiteral(value)) return value.getLiteralValue();
  return value?.getText();
}

function extractNavigation(sourceFile: SourceFile, file: string): NavElement[] {
  const items: NavElement[] = [];
  for (const node of jsxOpens(sourceFile)) {
    const tag = node.getTagNameNode().getText();
    let kind: NavElement['kind'] | undefined;
    let target: string | undefined;
    if (tag === 'a') {
      kind = 'link';
      target = clean(attributeValue(node, 'href'));
    } else if (tag === 'Link') {
      kind = 'link';
      target = clean(attributeValue(node, 'href') ?? attributeValue(node, 'to'));
    } else if (tag === 'button') {
      kind = 'button';
    }
    if (!kind) continue;
    const text = elementText(node);
    items.push({ kind, text, target, file, line: node.getStartLineNumber() });
  }
  return items;
}

function jsxOpens(node: Node): JsxOpen[] {
  return [
    ...node.getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement),
    ...node.getDescendantsOfKind(SyntaxKind.JsxOpeningElement),
  ];
}

function attributeValue(open: JsxOpen, name: string): string | undefined {
  const attribute = open.getAttribute(name);
  if (!attribute || !Node.isJsxAttribute(attribute)) return undefined;
  const initializer = attribute.getInitializer();
  if (!initializer) return 'true';
  if (Node.isStringLiteral(initializer)) return initializer.getLiteralValue();
  if (Node.isJsxExpression(initializer)) {
    const expression = initializer.getExpression();
    if (!expression) return undefined;
    if (Node.isStringLiteral(expression)) return expression.getLiteralValue();
    if (Node.isNumericLiteral(expression)) return expression.getLiteralText();
    if (expression.getKind() === SyntaxKind.TrueKeyword) return 'true';
    if (expression.getKind() === SyntaxKind.FalseKeyword) return 'false';
    return expression.getText();
  }
  return undefined;
}

function isRequired(open: JsxOpen): boolean {
  const value = attributeValue(open, 'required');
  return value !== undefined && value !== 'false';
}

function labelFor(open: JsxOpen, sourceFile: SourceFile): string | undefined {
  const aria = clean(attributeValue(open, 'aria-label'));
  if (aria) return aria;
  let parent: Node | undefined = open.getParent();
  while (parent) {
    if (
      Node.isJsxElement(parent) &&
      parent.getOpeningElement().getTagNameNode().getText() === 'label'
    ) {
      const text = directJsxText(parent);
      if (text) return text;
    }
    parent = parent.getParent();
  }
  const id = clean(attributeValue(open, 'id'));
  if (!id) return undefined;
  for (const element of sourceFile.getDescendantsOfKind(SyntaxKind.JsxElement)) {
    const opening = element.getOpeningElement();
    if (opening.getTagNameNode().getText() !== 'label') continue;
    if (clean(attributeValue(opening, 'htmlFor')) !== id) continue;
    const text = directJsxText(element);
    if (text) return text;
  }
  return undefined;
}

function directJsxText(element: Node): string | undefined {
  if (!Node.isJsxElement(element)) return undefined;
  const parts = element
    .getJsxChildren()
    .filter((child) => Node.isJsxText(child))
    .map((child) => child.getText().replace(/\s+/g, ' ').trim())
    .filter((value) => value.length > 0);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function elementText(open: JsxOpen): string | undefined {
  const parent = open.getParent();
  if (parent && Node.isJsxElement(parent)) return directJsxText(parent);
  return undefined;
}

function clean(value: string | undefined): string | undefined {
  if (!value || value === 'true') return undefined;
  return value;
}

function assignOptional(field: FormField, key: Constraint, value: string | undefined): void {
  const cleaned = clean(value);
  if (cleaned) field[key] = cleaned;
}

function sortInventory(inventory: Inventory): Inventory {
  const byFile = (left: { file: string; line: number }, right: { file: string; line: number }) =>
    left.file.localeCompare(right.file) || left.line - right.line;
  inventory.routes.sort(
    (left, right) => left.path.localeCompare(right.path) || byFile(left, right),
  );
  inventory.forms.sort(byFile);
  inventory.navigation.sort(byFile);
  inventory.units.sort((left, right) => left.symbol.localeCompare(right.symbol));
  inventory.skipped.sort(byFile);
  return inventory;
}
