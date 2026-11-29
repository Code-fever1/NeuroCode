import { describe, expect, it } from 'vitest';
import { MockLlmProvider } from '../../src/llm/mockProvider';
import { OpenAiCompatibleProvider } from '../../src/llm/openaiProvider';
import { MAX_API_KEY_LENGTH, validateApiKey } from '../../src/llm/providerSettings';
import { generateStructuredCases } from '../../src/llm/structuredOutput';

const validCase = {
  id: 'TC-UNIT-014',
  category: 'boundary',
  priority: 'high',
  target: 'src/lib/validate.ts#validateUsername',
  title: 'Reject username longer than 20 characters',
  inputs: ['aaaaaaaaaaaaaaaaaaaaa'],
  mocks: [],
  expected: { returns: false },
  rationale: 'Field declares maxLength=20',
  provenance: 'ai-generated',
  status: 'proposed',
};

describe('provider settings and structured output', () => {
  it('rejects an empty key and accepts a 512-character key', () => {
    expect(validateApiKey('   ').ok).toBe(false);
    expect(validateApiKey('').ok).toBe(false);
    expect(validateApiKey('k'.repeat(MAX_API_KEY_LENGTH)).ok).toBe(true);
    expect(validateApiKey('k'.repeat(MAX_API_KEY_LENGTH + 1)).ok).toBe(false);
  });

  it('repairs invalid JSON once and marks an unknown target unverified', async () => {
    const broken = JSON.stringify({ cases: [{ id: 'TC-UNIT-001', title: 'missing fields' }] });
    const repaired = JSON.stringify({
      cases: [
        validCase,
        { ...validCase, id: 'TC-UNIT-015', target: 'src/missing.ts#nope', title: 'Unknown field' },
      ],
    });
    const provider = new MockLlmProvider([broken, repaired]);
    const result = await generateStructuredCases(provider, 'registration form', [
      'src/lib/validate.ts#validateUsername',
    ]);
    expect(provider.calls).toBe(2);
    expect(result.repaired).toBe(true);
    expect(result.accepted).toHaveLength(1);
    expect(result.unverified).toHaveLength(1);
    expect(result.unverified[0]?.unverified).toBe(true);
    const connection = await provider.testConnection();
    expect(connection.ok).toBe(true);
    expect(connection.message).toMatch(/No network call/);
  });

  it('reports a cloud connection error without echoing the API key', async () => {
    const secret = 'sk-testkey1234567890';
    const provider = new OpenAiCompatibleProvider({
      id: 'cloud',
      baseUrl: 'https://example.test/v1',
      model: 'gpt-4o-mini',
      apiKey: secret,
      fetchImpl: async () =>
        new Response(`unauthorized ${secret}`, { status: 401, statusText: 'Unauthorized' }),
    });
    const result = await provider.testConnection();
    expect(result.ok).toBe(false);
    expect(result.message).not.toContain(secret);
    expect(result.message).toContain('401');
  });

  it('reports success when the local endpoint returns a chat completion', async () => {
    const provider = new OpenAiCompatibleProvider({
      id: 'local',
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'llama3.2',
      fetchImpl: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), {
          status: 200,
        }),
    });
    const result = await provider.testConnection();
    expect(result.ok).toBe(true);
    expect(result.message).toContain('local');
  });
});
