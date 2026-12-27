import { redactSecrets } from '../security/redactSecrets';
import { ConnectionResult, LlmProvider, LlmRequest, LlmResponse } from './types';

export interface OpenAiProviderOptions {
  id?: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

interface ChatCompletionBody {
  choices?: Array<{ message?: { content?: string } }>;
}

/** Calls any OpenAI-compatible `/chat/completions` endpoint, including a local Ollama server. */
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly id: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: OpenAiProviderOptions) {
    this.id = options.id ?? 'openai-compatible';
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const url = joinUrl(this.options.baseUrl, '/chat/completions');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.options.apiKey) headers.Authorization = `Bearer ${this.options.apiKey}`;
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(request.timeoutMs ?? 8000),
        body: JSON.stringify({
          model: request.model ?? this.options.model,
          temperature: request.temperature ?? 0,
          messages: request.messages,
          response_format: { type: 'json_object' },
        }),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network request failed.';
      throw new Error(this.safe(`Could not reach the LLM endpoint. ${message}`));
    }
    const body = await response.text();
    if (!response.ok) {
      throw new Error(this.safe(`LLM request failed (${response.status}). ${body.slice(0, 500)}`));
    }
    let parsed: ChatCompletionBody;
    try {
      parsed = JSON.parse(body) as ChatCompletionBody;
    } catch {
      throw new Error(this.safe('LLM response was not JSON.'));
    }
    const text = parsed.choices?.[0]?.message?.content ?? '';
    return { text, provider: this.id };
  }

  async testConnection(): Promise<ConnectionResult> {
    try {
      await this.complete({
        messages: [{ role: 'user', content: 'Reply with a JSON object {"ok":true}.' }],
        temperature: 0,
      });
      return {
        ok: true,
        message: `Connection succeeded (${this.id}, model ${this.options.model}).`,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connection failed.';
      return { ok: false, message: this.safe(message) };
    }
  }

  private safe(message: string): string {
    return redactSecrets(message, this.options.apiKey ? [this.options.apiKey] : []);
  }
}

export function joinUrl(base: string, suffix: string): string {
  return `${base.replace(/\/+$/, '')}${suffix}`;
}
