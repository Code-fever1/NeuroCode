export const SECRET_STORAGE_KEY = 'neurocode.llm.apiKey';
/** The service the saved key belongs to. The key is sent nowhere else. */
export const SECRET_STORAGE_HOST = 'neurocode.llm.apiKeyHost';
export const MAX_API_KEY_LENGTH = 512;

export interface KeyValidation {
  ok: boolean;
  message: string;
}

export interface ServicePreset {
  id: 'openrouter' | 'openai' | 'other' | 'local';
  label: string;
  description: string;
  baseUrl: string;
  model: string;
}

export const SERVICES: readonly ServicePreset[] = [
  {
    id: 'openrouter',
    label: 'OpenRouter',
    description: 'One key for many models, some of them free',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-oss-120b',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    description: 'GPT models',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    id: 'other',
    label: 'Another online service',
    description: 'Any service with an OpenAI-compatible address',
    baseUrl: '',
    model: '',
  },
  {
    id: 'local',
    label: 'A model on this computer',
    description: 'For example Ollama. Free, and nothing leaves this computer',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'llama3.2',
  },
];

export function hostOf(baseUrl: string): string | undefined {
  try {
    const url = new URL(baseUrl);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.host : undefined;
  } catch {
    return undefined;
  }
}

export function validateBaseUrl(value: string): string | undefined {
  if (!hostOf(value.trim()))
    return 'Enter a full address, for example https://openrouter.ai/api/v1';
  return undefined;
}

/** Accepts a trimmed key of 1 to 512 characters. Empty and whitespace-only keys are rejected. */
export function validateApiKey(key: string): KeyValidation {
  if (typeof key !== 'string') {
    return { ok: false, message: 'API key must be a string.' };
  }
  const trimmed = key.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      message: 'API key is empty. Enter a key, or choose a local model that does not need one.',
    };
  }
  if (trimmed.length > MAX_API_KEY_LENGTH) {
    return {
      ok: false,
      message: `API key is longer than ${MAX_API_KEY_LENGTH} characters.`,
    };
  }
  return { ok: true, message: 'API key is valid.' };
}

export function normalisedApiKey(key: string): string {
  return key.trim();
}
