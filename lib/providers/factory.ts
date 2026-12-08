/**
 * Provider factory — the ONE place you change to swap providers.
 *
 * To switch default LLM to Claude:
 *   Change DEFAULT_LLM_PROVIDER = "anthropic"
 * That's it. Nothing else changes.
 */
import { detectProvider } from "./types";
import { createGroqLLM, createGroqSTT } from "./groq";
import { createOpenAILLM, createOpenAISTT } from "./openai";
import { createAnthropicLLM } from "./anthropic";
import type { LLMProvider, STTProvider } from "./types";

// ── Change this one line to swap the default provider ─────────────────────────
const DEFAULT_LLM_PROVIDER = "groq" as const;
const DEFAULT_STT_PROVIDER = "groq" as const;

export function getLLMProvider(apiKey: string): LLMProvider {
  const provider = detectProvider(apiKey) ?? DEFAULT_LLM_PROVIDER;
  switch (provider) {
    case "groq":      return createGroqLLM(apiKey);
    case "openai":    return createOpenAILLM(apiKey);
    case "anthropic": return createAnthropicLLM(apiKey);
    default:          return createGroqLLM(apiKey);
  }
}

export function getSTTProvider(apiKey: string): STTProvider {
  const provider = detectProvider(apiKey) ?? DEFAULT_STT_PROVIDER;
  switch (provider) {
    case "groq":   return createGroqSTT(apiKey);
    case "openai": return createOpenAISTT(apiKey);
    case "anthropic":
      // Anthropic has no STT, and an sk-ant- key can't authenticate against Groq.
      throw Object.assign(
        new Error("Anthropic keys can't transcribe audio. Add a Groq (gsk_) or OpenAI (sk-) key in Settings."),
        { status: 400 },
      );
    default:       return createGroqSTT(apiKey);
  }
}

/** Extract API key from request headers (set by frontend) */
export function getApiKeyFromHeaders(headers: Headers): string {
  const key = headers.get("x-api-key") ?? "";
  if (!key) throw Object.assign(new Error("No API key provided. Add your key in Settings."), { status: 401 });
  return key;
}
