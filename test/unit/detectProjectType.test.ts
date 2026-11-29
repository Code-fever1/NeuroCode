import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyOverride,
  detectProjectType,
  readProjectTypeOverride,
} from '../../src/scanner/detectProjectType';

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function temp(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'nc-detect-'));
  created.push(dir);
  return dir;
}

describe('detectProjectType', () => {
  it('identifies the NC-Shop Next.js fixture, including app and pages directories', () => {
    const detection = detectProjectType(path.resolve('fixtures/NC-Shop'));
    expect(detection.projects).toHaveLength(1);
    expect(detection.projects[0]?.types).toEqual(['nextjs']);
    const details = detection.projects[0]?.evidence.map((item) => item.detail).join('\n') ?? '';
    expect(details).toContain('dependency "next"');
    expect(details).toContain('dependency "react"');
    expect(details).toContain('config file next.config.mjs');
    expect(details).toContain('directory app/');
    expect(details).toContain('directory pages/');
    expect(detection.warnings).toEqual([]);
  });

  it('identifies the NC-API Express project and its OpenAPI document', () => {
    const detection = detectProjectType(path.resolve('fixtures/NC-API'));
    expect(detection.projects[0]?.types.sort()).toEqual(['express', 'openapi']);
    const details = detection.projects[0]?.evidence.map((item) => item.detail).join('\n') ?? '';
    expect(details).toContain('dependency "express"');
    expect(details).toContain('OpenAPI document openapi/openapi.yaml');
  });

  it('identifies a React and Vite project', () => {
    const dir = temp();
    writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ dependencies: { react: '18.3.1', vite: '5.4.0' } }),
    );
    writeFileSync(path.join(dir, 'vite.config.ts'), 'export default {};\n');
    const detection = detectProjectType(dir);
    expect(detection.projects[0]?.types).toEqual(['react-vite']);
    expect(detection.projects[0]?.evidence.map((item) => item.detail).join('\n')).toContain(
      'config file vite.config.ts',
    );
  });

  it('returns unknown with a warning for a malformed package.json and does not throw', () => {
    const dir = temp();
    writeFileSync(path.join(dir, 'package.json'), '{');
    const detection = detectProjectType(dir);
    expect(detection.projects[0]?.types).toEqual(['unknown']);
    expect(detection.warnings.join(' ')).toMatch(/not valid JSON/i);
  });

  it('returns unknown with a clear message for an empty folder', () => {
    const detection = detectProjectType(temp());
    expect(detection.projects[0]?.types).toEqual(['unknown']);
    expect(detection.warnings.join(' ')).toMatch(/No supported project type/);
    expect(detection.warnings.join(' ')).toMatch(/projectTypeOverride/);
  });

  it('detects a workspace with one web and one API sub-project', () => {
    const dir = temp();
    mkdirSync(path.join(dir, 'web'));
    mkdirSync(path.join(dir, 'api'));
    writeFileSync(
      path.join(dir, 'web', 'package.json'),
      JSON.stringify({ dependencies: { react: '18.3.1', vite: '5.4.0' } }),
    );
    writeFileSync(
      path.join(dir, 'api', 'package.json'),
      JSON.stringify({ dependencies: { express: '4.21.2' } }),
    );
    writeFileSync(path.join(dir, 'api', 'openapi.yaml'), 'openapi: 3.1.0\n');
    const detection = detectProjectType(dir);
    const byRoot = Object.fromEntries(
      detection.projects.map((project) => [project.root, project.types]),
    );
    expect(byRoot.web).toEqual(['react-vite']);
    expect(byRoot.api?.sort()).toEqual(['express', 'openapi']);
  });

  it('applies a manual override for one project and leaves a mixed workspace unchanged', () => {
    const single = detectProjectType(temp());
    const overridden = applyOverride(single, readProjectTypeOverride(['express']));
    expect(overridden.projects[0]?.types).toEqual(['express']);
    expect(overridden.projects[0]?.evidence.some((item) => item.kind === 'override')).toBe(true);
    expect(overridden.projects[0]?.warnings.join(' ')).not.toMatch(/No supported project type/);

    const mixed = temp();
    mkdirSync(path.join(mixed, 'web'));
    mkdirSync(path.join(mixed, 'api'));
    writeFileSync(
      path.join(mixed, 'web', 'package.json'),
      JSON.stringify({ dependencies: { next: '14.2.15' } }),
    );
    writeFileSync(
      path.join(mixed, 'api', 'package.json'),
      JSON.stringify({ dependencies: { express: '4.21.2' } }),
    );
    const unchanged = applyOverride(detectProjectType(mixed), ['openapi']);
    expect(unchanged.warnings.join(' ')).toMatch(/not applied/);
    expect(unchanged.projects.map((project) => project.types[0]).sort()).toEqual([
      'express',
      'nextjs',
    ]);
  });
});
