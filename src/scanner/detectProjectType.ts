import * as fs from 'node:fs';
import * as path from 'node:path';
import { isSkippedPath, relativePosix, SKIP_DIRECTORIES, toPosix } from './paths';

export type DetectedProjectType = 'nextjs' | 'react-vite' | 'express' | 'openapi' | 'unknown';

export type EvidenceKind = 'dependency' | 'config' | 'directory' | 'spec' | 'override';

export interface DetectionEvidence {
  kind: EvidenceKind;
  path: string;
  detail: string;
}

export interface SubProjectDetection {
  root: string;
  types: DetectedProjectType[];
  evidence: DetectionEvidence[];
  warnings: string[];
}

export interface WorkspaceDetection {
  projects: SubProjectDetection[];
  warnings: string[];
}

const UNSUPPORTED_WARNING =
  'No supported project type was detected (React/Vite, Next.js, Express, or OpenAPI). Set neurocode.projectTypeOverride to choose a type.';

const OVERRIDE_VALUES = new Set<DetectedProjectType>([
  'nextjs',
  'react-vite',
  'express',
  'openapi',
]);

/**
 * Detects React/Vite, Next.js, Express and OpenAPI projects.
 * A malformed manifest adds a warning and does not throw.
 * A workspace may contain one web project and one API project as child folders.
 */
export function detectProjectType(workspaceRoot: string): WorkspaceDetection {
  try {
    return detectProjectTypeInner(workspaceRoot);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const warning = `Detection failed (${message}). The project type is unknown.`;
    return {
      projects: [{ root: '.', types: ['unknown'], evidence: [], warnings: [warning] }],
      warnings: [warning],
    };
  }
}

export function readProjectTypeOverride(
  values: readonly string[] | undefined,
): DetectedProjectType[] {
  if (!values) return [];
  return values.filter((value): value is DetectedProjectType =>
    OVERRIDE_VALUES.has(value as DetectedProjectType),
  );
}

/** Applies a manual override to a single-project workspace. Mixed workspaces keep automatic detection. */
export function applyOverride(
  detection: WorkspaceDetection,
  override: readonly DetectedProjectType[],
): WorkspaceDetection {
  if (override.length === 0) return detection;
  if (detection.projects.length > 1) {
    const warning =
      'neurocode.projectTypeOverride is not applied because this workspace has more than one project. Automatic detection is unchanged.';
    return { ...detection, warnings: [...detection.warnings, warning] };
  }
  const project = detection.projects[0];
  const warnings = project.warnings.filter((warning) => warning !== UNSUPPORTED_WARNING);
  return {
    warnings: [...warnings],
    projects: [
      {
        ...project,
        types: [...override],
        warnings,
        evidence: [
          ...project.evidence,
          {
            kind: 'override',
            path: project.root,
            detail: `manual override: ${override.join(', ')}`,
          },
        ],
      },
    ],
  };
}

function detectProjectTypeInner(workspaceRoot: string): WorkspaceDetection {
  if (!fs.existsSync(workspaceRoot) || !fs.statSync(workspaceRoot).isDirectory()) {
    const warning = 'Workspace path does not exist.';
    return {
      projects: [{ root: '.', types: ['unknown'], evidence: [], warnings: [warning] }],
      warnings: [warning],
    };
  }

  const rootHasPackage = fs.existsSync(path.join(workspaceRoot, 'package.json'));
  const children = fs
    .readdirSync(workspaceRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !SKIP_DIRECTORIES.has(entry.name))
    .map((entry) => entry.name)
    .filter((name) => {
      const dir = path.join(workspaceRoot, name);
      // Under a root package, a folder that only holds a spec (docs/, openapi/) is not a project.
      return rootHasPackage ? fs.existsSync(path.join(dir, 'package.json')) : looksLikeProject(dir);
    });

  const projects: SubProjectDetection[] = [];
  // A child's OpenAPI file belongs to the child, not to the workspace root.
  if (looksLikeProject(workspaceRoot, children) || children.length === 0) {
    projects.push(detectSingle(workspaceRoot, '.', children));
  }
  for (const name of children) {
    projects.push(detectSingle(path.join(workspaceRoot, name), name));
  }
  return { projects, warnings: projects.flatMap((project) => project.warnings) };
}

function looksLikeProject(dir: string, childProjects: readonly string[] = []): boolean {
  return (
    fs.existsSync(path.join(dir, 'package.json')) || findSpecFiles(dir, childProjects).length > 0
  );
}

function detectSingle(
  dir: string,
  rootLabel: string,
  childProjects: readonly string[] = [],
): SubProjectDetection {
  const evidence: DetectionEvidence[] = [];
  const warnings: string[] = [];
  const types = new Set<DetectedProjectType>();
  const pkgPath = path.join(dir, 'package.json');
  let deps: Record<string, unknown> = {};

  if (fs.existsSync(pkgPath)) {
    const parsed = readPackageJson(pkgPath);
    if (!parsed.ok) {
      warnings.push(
        'package.json is not valid JSON. Detection continued without dependencies from that file.',
      );
    } else {
      deps = { ...(parsed.dependencies ?? {}), ...(parsed.devDependencies ?? {}) };
    }
  }

  const depNames = Object.keys(deps);
  const hasNext = depNames.includes('next');
  const hasReact = depNames.includes('react') || depNames.includes('react-dom');
  const hasViteDep = depNames.includes('vite');
  const hasExpress = depNames.includes('express');
  const nextConfig = findConfig(dir, 'next.config');
  const viteConfig = findConfig(dir, 'vite.config');

  if (hasNext) {
    types.add('nextjs');
    evidence.push({ kind: 'dependency', path: rootLabel, detail: 'dependency "next"' });
  }
  if (nextConfig) {
    types.add('nextjs');
    evidence.push({
      kind: 'config',
      path: toPosix(path.join(rootLabel === '.' ? '' : rootLabel, nextConfig)),
      detail: `config file ${nextConfig}`,
    });
  }
  if (hasReact) {
    evidence.push({
      kind: 'dependency',
      path: rootLabel,
      detail: depNames.includes('react') ? 'dependency "react"' : 'dependency "react-dom"',
    });
  }
  if ((hasViteDep || viteConfig) && hasReact && !types.has('nextjs')) {
    types.add('react-vite');
    if (hasViteDep) {
      evidence.push({ kind: 'dependency', path: rootLabel, detail: 'dependency "vite"' });
    }
    if (viteConfig) {
      evidence.push({
        kind: 'config',
        path: toPosix(path.join(rootLabel === '.' ? '' : rootLabel, viteConfig)),
        detail: `config file ${viteConfig}`,
      });
    }
  } else if (hasReact && !types.has('nextjs') && !hasViteDep && !viteConfig) {
    evidence.push({
      kind: 'dependency',
      path: rootLabel,
      detail: 'react is present without Vite or Next.js, so it is not classified as React/Vite',
    });
  }
  if (hasExpress) {
    types.add('express');
    evidence.push({ kind: 'dependency', path: rootLabel, detail: 'dependency "express"' });
  }

  for (const spec of findSpecFiles(dir, childProjects)) {
    types.add('openapi');
    evidence.push({ kind: 'spec', path: spec, detail: `OpenAPI document ${spec}` });
  }

  if (types.has('nextjs')) {
    for (const directory of ['app', path.join('src', 'app'), 'pages', path.join('src', 'pages')]) {
      if (fs.existsSync(path.join(dir, directory))) {
        evidence.push({
          kind: 'directory',
          path: toPosix(directory),
          detail: `directory ${toPosix(directory)}/`,
        });
      }
    }
  }

  if (types.size === 0) {
    types.add('unknown');
    warnings.push(UNSUPPORTED_WARNING);
  }

  return { root: rootLabel, types: [...types], evidence, warnings };
}

function readPackageJson(file: string): {
  ok: boolean;
  dependencies?: Record<string, unknown>;
  devDependencies?: Record<string, unknown>;
} {
  try {
    const value: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false };
    const record = value as Record<string, unknown>;
    return {
      ok: true,
      dependencies: asRecord(record.dependencies),
      devDependencies: asRecord(record.devDependencies),
    };
  } catch {
    return { ok: false };
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function findConfig(dir: string, prefix: string): string | undefined {
  let entries: string[] = [];
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return undefined;
  }
  return entries.find((name) => name === prefix || name.startsWith(`${prefix}.`));
}

const SPEC_NAME = /^(openapi|swagger)\.(json|ya?ml)$/i;

export function findSpecFiles(dir: string, childProjects: readonly string[] = []): string[] {
  const found: string[] = [];
  walk(dir, dir, 0, found);
  return found.filter((file) => !childProjects.some((name) => file.startsWith(`${name}/`))).sort();
}

function walk(root: string, dir: string, depth: number, found: string[]): void {
  if (depth > 4) return;
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (SKIP_DIRECTORIES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = relativePosix(root, full);
    if (isSkippedPath(rel)) continue;
    if (entry.isDirectory()) {
      walk(root, full, depth + 1, found);
    } else if (SPEC_NAME.test(entry.name)) {
      found.push(rel);
    }
  }
}
