/**
 * Provider abstraction — every LLM/STT provider implements these interfaces.
 * Swapping providers = change one line in factory.ts, nothing else.
 */

export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMProvider {
  name: string;
  streamChat(messages: Message[], onToken: (token: string) => void): Promise<string>;
}

export interface STTProvider {
  name: string;
  transcribe(audioBlob: Blob): Promise<{
    text: string;
    duration_ms: number;
  }>;
}

export type ProviderKey =
  | { provider: "groq";      apiKey: string }
  | { provider: "openai";    apiKey: string }
  | { provider: "anthropic"; apiKey: string };

/** Detect provider from API key prefix */
export function detectProvider(apiKey: string): ProviderKey["provider"] {
  if (apiKey.startsWith("gsk_"))    return "groq";
  if (apiKey.startsWith("sk-ant-")) return "anthropic";
  if (apiKey.startsWith("sk-"))     return "openai";
  // default
  return "groq";
}
