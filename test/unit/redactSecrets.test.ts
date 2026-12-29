import { describe, expect, it } from 'vitest';
import { redactSecrets } from '../../src/security/redactSecrets';

describe('redactSecrets', () => {
  it('replaces keys, bearer tokens, env passwords and connection strings', () => {
    const input = [
      'key sk-abc1234567890xyz at the start',
      'Authorization: Bearer abc.def.ghi',
      'PASSWORD=hunter2',
      'postgres://app:s3cret@localhost:5432/shop',
      'task-id stays',
      'ends with sk-zzzzzzzzzzzzzz',
    ].join('\n');
    const output = redactSecrets(input);
    expect(output).not.toContain('sk-abc1234567890xyz');
    expect(output).not.toContain('sk-zzzzzzzzzzzzzz');
    expect(output).not.toContain('abc.def.ghi');
    expect(output).not.toContain('hunter2');
    expect(output).not.toContain('s3cret');
    expect(output).toContain('task-id stays');
    expect(output).toContain('[REDACTED]');
    expect(output).toContain('postgres://app:[REDACTED]@localhost:5432/shop');
  });

  it('rejects a non-string and redacts a long input quickly', () => {
    expect(() => redactSecrets(12 as unknown as string)).toThrow(TypeError);
    const input = `${'task-id '.repeat(1000)}sk-abc1234567890xyz`;
    const started = Date.now();
    const output = redactSecrets(input);
    expect(Date.now() - started).toBeLessThan(50);
    expect(output.endsWith('[REDACTED]')).toBe(true);
    expect(output).toContain('task-id');
  });

  it('removes an explicitly supplied secret', () => {
    expect(redactSecrets('stored nc-test-key-value here', ['nc-test-key-value'])).toBe(
      'stored [REDACTED] here',
    );
  });

  it('hides secrets written in source code and leaves ordinary code readable', () => {
    const secrets = [
      'const password = "hunter2";',
      "const apiKey = 'hunter2';",
      '{"password":"hunter2"}',
      'AWS_SECRET_ACCESS_KEY="hunter2"',
      'db_password: hunter2',
      'redis://:hunter2@localhost',
      'const t = "ghp_abcdefghijklmnopqrstuvwxyz0123456789";',
      'AKIAIOSFODNN7EXAMPLE',
      '-----BEGIN PRIVATE KEY-----\nhunter2\n-----END PRIVATE KEY-----',
    ];
    for (const line of secrets) {
      expect(redactSecrets(line), line).toContain('[REDACTED]');
      expect(redactSecrets(line), line).not.toMatch(/hunter2|ghp_abc|AKIAIOS/);
    }
    for (const line of [
      'function login(password: string, token: string) {}',
      'const token = req.headers.token;',
      'password: { minLength: 8 }',
      'if (password === undefined) return;',
    ]) {
      expect(redactSecrets(line)).toBe(line);
    }
  });
});
