const SECRET_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bsk-[A-Za-z0-9_-]{10,}\b/g, replacement: '[REDACTED]' },
  { pattern: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: 'Bearer [REDACTED]' },
  {
    pattern:
      /((?:^|[\s"'`])[A-Za-z0-9_.-]*(?:password|passwd|pwd|secret|api[_-]?key|token)[A-Za-z0-9_.-]*\s*[:=]\s*)([^\s,;'"`]+)/gi,
    replacement: '$1[REDACTED]',
  },
  {
    pattern: /\b([a-z][a-z0-9+.-]*:\/\/[^:\s/]+):([^@\s/]+)@/gi,
    replacement: '$1:[REDACTED]@',
  },
];

/**
 * Replaces API keys, bearer tokens, .env password assignments and connection-string
 * passwords with [REDACTED]. Non-strings throw. Other text is unchanged.
 */
export function redactSecrets(input: string, extraSecrets: readonly string[] = []): string {
  if (typeof input !== 'string') {
    throw new TypeError('redactSecrets expects a string');
  }
  let output = input;
  for (const secret of extraSecrets) {
    if (secret.length < 4) continue;
    output = output.split(secret).join('[REDACTED]');
  }
  for (const rule of SECRET_PATTERNS) {
    output = output.replace(rule.pattern, rule.replacement);
  }
  return output;
}
