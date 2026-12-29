import { describe, expect, it } from 'vitest';
import { OpenAiCompatibleProvider } from '../../src/llm/openaiProvider';
import { hostOf, SERVICES, validateBaseUrl } from '../../src/llm/providerSettings';
import { parseIgnore } from '../../src/security/ignoreFile';

const good = { choices: [{ message: { content: '{"ok":true}' } }] };

/** Answers each request with the next reply and records the request bodies. */
function service(...replies: Array<[status: number, body: unknown, headers?: object]>) {
  const bodies: Array<Record<string, unknown>> = [];
  const provider = new OpenAiCompatibleProvider({
    id: 'cloud',
    baseUrl: 'https://ai.example/v1',
    model: 'some-model',
    apiKey: 'nc-test-key-value',
    retryDelayMs: 1,
    fetchImpl: (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const [status, body, headers] = replies.shift()!;
      return Promise.resolve(
        new Response(JSON.stringify(body), { status, headers: headers as HeadersInit }),
      );
    },
  });
  return { provider, bodies };
}
const ask = { messages: [{ role: 'user' as const, content: 'hi' }] };

describe('AI service client (US-08)', () => {
  it('asks again when the service is busy', async () => {
    const busy: [number, unknown, object] = [429, {}, { 'retry-after': '0' }];
    const { provider, bodies } = service(busy, [503, {}], [200, good]);
    expect((await provider.complete(ask)).text).toBe('{"ok":true}');
    expect(bodies).toHaveLength(3);
  });

  it.each([
    [401, /did not accept the API key/],
    [402, /enough credit/],
    [404, /does not know the model "some-model"/],
  ])('explains a %i answer in plain words and does not repeat it', async (status, words) => {
    const { provider, bodies } = service([status, { error: { message: 'nc-test-key-value' } }]);
    const result = await provider.testConnection();
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(words);
    expect(result.message).not.toContain('nc-test-key-value');
    expect(result.message).not.toContain('{');
    expect(bodies).toHaveLength(1);
  });

  it('notices a failure hidden in a 200 answer, and an empty answer', async () => {
    const hidden = service([200, { error: { code: 401, message: 'no' } }]);
    await expect(hidden.provider.complete(ask)).rejects.toThrow(/API key/);
    const empty = service([200, { choices: [] }], [200, { choices: [] }], [200, { choices: [] }]);
    await expect(empty.provider.complete(ask)).rejects.toThrow(/empty answer/);
  });

  it('works with a model that does not support JSON mode', async () => {
    const refused = { error: { message: 'response_format is not supported' } };
    const { provider, bodies } = service([400, refused], [200, good]);
    await provider.complete(ask);
    expect(bodies[0]).toHaveProperty('response_format');
    expect(bodies[1]).not.toHaveProperty('response_format');
  });

  it('recognises an unknown model reported as a bad request', async () => {
    const { provider } = service([400, { error: { message: 'x is not a valid model ID' } }]);
    await expect(provider.complete(ask)).rejects.toThrow(/does not know the model/);
  });

  it('stops waiting when the user cancels', async () => {
    const { provider } = service([429, {}, { 'retry-after': '10' }]);
    const stop = new AbortController();
    const running = provider.complete({ ...ask, signal: stop.signal });
    setTimeout(() => stop.abort(), 10);
    await expect(running).rejects.toThrow('Cancelled.');
  });

  it('checks service addresses', () => {
    for (const item of SERVICES) {
      if (item.baseUrl) expect(validateBaseUrl(item.baseUrl)).toBeUndefined();
    }
    expect(validateBaseUrl('openrouter')).toMatch(/full address/);
    expect(hostOf('file:///etc/passwd')).toBeUndefined();
    expect(hostOf('https://ai.example/v1')).toBe('ai.example');
  });
});

describe('.neurocodeignore (US-24)', () => {
  it('follows the basic .gitignore rules', () => {
    const ignored = parseIgnore('# private\nsecrets/\n*.key.ts\nsrc/billing/**\n/config.ts\n');
    for (const file of ['secrets/a.ts', 'src/secrets/b.ts', 'src/x.key.ts', 'src/billing/a/b.ts']) {
      expect(ignored(file), file).toBe(true);
    }
    expect(ignored('config.ts')).toBe(true);
    for (const file of ['src/config.ts', 'src/secrets.ts', 'src/billing.ts', 'src/key.ts']) {
      expect(ignored(file), file).toBe(false);
    }
  });
});
