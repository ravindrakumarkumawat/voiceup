/**
 * Groq provider — LLM + STT
 * Models: openai/gpt-oss-120b (LLM), whisper-large-v3 (STT)
 * Groq retires models periodically — override without a code change via GROQ_LLM_MODEL.
 * See current models: curl https://api.groq.com/openai/v1/models -H "Authorization: Bearer $KEY"
 * Docs: https://console.groq.com/docs
 */
import Groq from "groq-sdk";
import type { LLMProvider, STTProvider, Message } from "./types";

// llama-3.3-70b-versatile was retired by Groq (model_not_found)
export const LLM_MODEL = process.env.GROQ_LLM_MODEL || "openai/gpt-oss-120b";
// gpt-oss is a reasoning model: hidden reasoning counts toward the token limit
const IS_REASONING_MODEL = LLM_MODEL.startsWith("openai/gpt-oss");

export function createGroqLLM(apiKey: string): LLMProvider {
  const client = new Groq({ apiKey, dangerouslyAllowBrowser: false });

  return {
    name: "groq",
    async streamChat(messages: Message[], onToken: (t: string) => void): Promise<string> {
      const stream = await client.chat.completions.create({
        model: LLM_MODEL,
        messages,
        stream: true,
        // Room for brief reasoning + a short spoken reply; brevity itself comes from the prompt
        max_tokens: IS_REASONING_MODEL ? 1024 : 300,
        temperature: 0.85,
        // Not in groq-sdk 0.8 types; low effort keeps voice latency down (~0.1–0.3s)
        ...(IS_REASONING_MODEL ? { reasoning_effort: "low" } : {}),
      } as Parameters<typeof client.chat.completions.create>[0] & { stream: true });

      let full = "";
      for await (const chunk of stream) {
        const token = chunk.choices[0]?.delta?.content ?? "";
        if (token) {
          full += token;
          onToken(token);
        }
      }
      return full;
    },
  };
}

export function createGroqSTT(apiKey: string): STTProvider {
  const client = new Groq({ apiKey, dangerouslyAllowBrowser: false });

  return {
    name: "groq",
    async transcribe(audioBlob: Blob) {
      // Groq picks the decoder from the filename extension — the route passes a File
      // already named for its real container (audio.webm / audio.mp4 / audio.ogg …)
      const file = audioBlob instanceof File
        ? audioBlob
        : new File([audioBlob], "audio.webm", { type: audioBlob.type.split(";")[0] || "audio/webm" });

      const result = await client.audio.transcriptions.create({
        file,
        model: "whisper-large-v3",
        response_format: "verbose_json",
        language: "en",
      });

      // verbose_json includes the audio length in seconds (not in the SDK's base type)
      const seconds = (result as unknown as { duration?: number }).duration ?? 0;
      return {
        text: result.text ?? "",
        duration_ms: Math.round(seconds * 1000),
      };
    },
  };
}
