import { redactSecrets } from '../security/redactSecrets';
import { ConnectionResult, LlmProvider, LlmRequest, LlmResponse } from './types';

export interface OpenAiProviderOptions {
  id?: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  /** First wait before a busy service is asked again. It doubles each time. */
  retryDelayMs?: number;
}

interface ServiceError {
  message?: string;
  code?: number | string;
  metadata?: { raw?: string };
}

interface ChatCompletionBody {
  choices?: Array<{ message?: { content?: string | null } }>;
  error?: ServiceError | string;
}

const ATTEMPTS = 3;
const MAX_WAIT_MS = 15_000;
const TRY_AGAIN = new Set([408, 429, 500, 502, 503, 504]);

/** Carries whether asking again could help. */
class ServiceFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly waitMs?: number,
  ) {
    super(message);
  }
}

/** Calls any OpenAI-compatible `/chat/completions` endpoint, including a local Ollama server. */
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly id: string;
  private readonly fetchImpl: typeof fetch;
  /** Some models reject `response_format`. The prompt already asks for JSON. */
  private jsonMode = true;

  constructor(private readonly options: OpenAiProviderOptions) {
    this.id = options.id ?? 'openai-compatible';
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    let wait = this.options.retryDelayMs ?? 2000;
    for (let attempt = 1; ; attempt += 1) {
      try {
        return { text: await this.send(request), provider: this.id };
      } catch (err) {
        if (!(err instanceof ServiceFailure)) throw err;
        if (err.status === 400 && this.jsonMode && /response_format|json/i.test(err.message)) {
          this.jsonMode = false;
          continue;
        }
        if (attempt >= ATTEMPTS || !TRY_AGAIN.has(err.status)) throw new Error(err.message);
        await pause(Math.min(err.waitMs ?? wait, MAX_WAIT_MS), request.signal);
        wait *= 2;
      }
    }
  }

  async testConnection(): Promise<ConnectionResult> {
    try {
      await this.complete({
        messages: [{ role: 'user', content: 'Reply with a JSON object {"ok":true}.' }],
        temperature: 0,
        timeoutMs: 20_000,
      });
      return {
        ok: true,
        message: `Connected to the ${this.id} service. The model ${this.options.model} is ready.`,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connection failed.';
      return { ok: false, message: this.safe(message) };
    }
  }

  private async send(request: LlmRequest): Promise<string> {
    const model = request.model ?? this.options.model;
    const timeoutMs = request.timeoutMs ?? 20_000;
    const timeout = AbortSignal.timeout(timeoutMs);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.options.apiKey) headers.Authorization = `Bearer ${this.options.apiKey}`;
    let status: number;
    let retryAfter: string | null;
    let body: string;
    try {
      const response = await this.fetchImpl(joinUrl(this.options.baseUrl, '/chat/completions'), {
        method: 'POST',
        headers,
        signal: request.signal ? AbortSignal.any([timeout, request.signal]) : timeout,
        body: JSON.stringify({
          model,
          temperature: request.temperature ?? 0,
          messages: request.messages,
          ...(this.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      status = response.status;
      retryAfter = response.headers?.get('retry-after') ?? null;
      body = await response.text();
    } catch (err) {
      if (request.signal?.aborted) throw new Error('Cancelled.');
      if (timeout.aborted) {
        throw new Error(
          `The model did not answer within ${Math.round(timeoutMs / 1000)} seconds. Try again, or choose a faster model.`,
        );
      }
      const detail = err instanceof Error ? err.message : 'Network request failed.';
      throw new Error(
        this.safe(
          `Could not reach the AI service at ${this.options.baseUrl}. Check the address and your internet connection. (${detail})`,
        ),
      );
    }

    let parsed: ChatCompletionBody | undefined;
    try {
      parsed = JSON.parse(body) as ChatCompletionBody;
    } catch {
      parsed = undefined;
    }
    // Some services answer 200 and put the failure in the body.
    const failure = parsed?.error;
    if (status < 200 || status > 299 || failure) {
      const code = typeof failure === 'object' ? Number(failure.code) : Number.NaN;
      const effective =
        status >= 200 && status <= 299 ? (Number.isFinite(code) ? code : 502) : status;
      const seconds = Number(retryAfter);
      throw new ServiceFailure(
        this.safe(explain(effective, model, detailOf(failure, body))),
        effective,
        retryAfter && Number.isFinite(seconds) ? seconds * 1000 : undefined,
      );
    }
    if (!parsed) {
      throw new Error('The AI service sent an unreadable answer. Check the service address.');
    }
    const text = parsed.choices?.[0]?.message?.content ?? '';
    if (!text.trim()) throw new ServiceFailure('The model sent an empty answer.', 502);
    return text;
  }

  private safe(message: string): string {
    return redactSecrets(message, this.options.apiKey ? [this.options.apiKey] : []);
  }
}

/** One plain sentence about what went wrong and what the user can do. */
function explain(status: number, model: string, detail: string): string {
  const because = detail ? ` (${detail})` : '';
  if (status === 401 || status === 403) {
    return `The AI service did not accept the API key (${status}). Enter the key again.${because}`;
  }
  if (status === 402) return `The AI service account does not have enough credit.${because}`;
  const unknownModel = status === 400 && /model/i.test(detail) && /valid|exist|found/i.test(detail);
  if (status === 404 || unknownModel)
    return `The AI service does not know the model "${model}".${because}`;
  if (status === 429) {
    return `The model is busy or its free limit is used up. Wait a minute, or choose another model.${because}`;
  }
  if (status >= 500) return `The AI service has a problem right now. Try again shortly.${because}`;
  return `The AI service refused the request (${status}).${because}`;
}

function detailOf(failure: ServiceError | string | undefined, body: string): string {
  const text =
    typeof failure === 'string'
      ? failure
      : (failure?.metadata?.raw ?? failure?.message ?? (failure ? '' : body));
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 160 ? `${line.slice(0, 157)}…` : line;
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new Error('Cancelled.'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel, { once: true });
  });
}

export function joinUrl(base: string, suffix: string): string {
  return `${base.replace(/\/+$/, '')}${suffix}`;
}
