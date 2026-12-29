const MASK = '[REDACTED]';

/** Token shapes that are secrets wherever they appear. */
const TOKEN_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bsk-[A-Za-z0-9_-]{10,}\b/g, replacement: MASK },
  {
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    replacement: MASK,
  },
  { pattern: /\bAKIA[0-9A-Z]{16}\b/g, replacement: MASK },
  { pattern: /\bAIza[0-9A-Za-z_-]{30,}/g, replacement: MASK },
  { pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, replacement: MASK },
  {
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
    replacement: MASK,
  },
  { pattern: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: `Bearer ${MASK}` },
  {
    pattern: /\b([a-z][a-z0-9+.-]*:\/\/[^:\s/]*):([^@\s/]+)@/gi,
    replacement: `$1:${MASK}@`,
  },
];

const SECRET_NAME = String.raw`[A-Za-z0-9_.-]*(?:password|passwd|pwd|secret|api[_-]?key|token)[A-Za-z0-9_.-]*`;

/** `password = "hunter2"`, `"password": "hunter2"`, `apiKey: 'abc'`. */
const QUOTED = new RegExp(
  String.raw`(${SECRET_NAME}["'\x60]?\s*[:=]\s*)(["'\x60])((?:\\.|(?!\2)[^\\\n])+)\2`,
  'gi',
);

/** `.env`, YAML and ini lines: `DB_PASSWORD=hunter2`, `password: hunter2`. */
const UNQUOTED = new RegExp(
  String.raw`(^|[\s"'\x60(,{])(${SECRET_NAME})(\s*[:=]\s*)([^\s,;'"\x60(){}[\]<>|&=]+)`,
  'gim',
);

/** Type names, keywords and property reads are code, not secret values. */
const CODE_VALUE =
  /^(?:string|number|boolean|unknown|any|never|void|object|undefined|null|true|false|await|new|typeof|[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*)+)$/;

/**
 * Replaces API keys, bearer tokens, private keys, password assignments and connection-string
 * passwords with [REDACTED]. Non-strings throw. Other text is unchanged.
 */
export function redactSecrets(input: string, extraSecrets: readonly string[] = []): string {
  if (typeof input !== 'string') {
    throw new TypeError('redactSecrets expects a string');
  }
  let output = input;
  for (const secret of extraSecrets) {
    if (secret.length < 4) continue;
    output = output.split(secret).join(MASK);
  }
  for (const rule of TOKEN_PATTERNS) {
    output = output.replace(rule.pattern, rule.replacement);
  }
  output = output.replace(QUOTED, (_all, head: string, quote: string) => {
    return `${head}${quote}${MASK}${quote}`;
  });
  return output.replace(
    UNQUOTED,
    (all: string, before: string, name: string, sign: string, value: string) =>
      CODE_VALUE.test(value) ? all : `${before}${name}${sign}${MASK}`,
  );
}
