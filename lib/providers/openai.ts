/**
 * OpenAI provider — LLM + STT
 * Models: gpt-4o-mini (LLM), whisper-1 (STT)
 */
import type { LLMProvider, STTProvider, Message } from "./types";

export function createOpenAILLM(apiKey: string): LLMProvider {
  return {
    name: "openai",
    async streamChat(messages: Message[], onToken: (t: string) => void): Promise<string> {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages,
          stream: true,
          max_tokens: 300,
          temperature: 0.85,
        }),
      });

      if (!res.ok) throw new Error(`OpenAI error: ${res.status}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let full = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of decoder.decode(value).split("\n")) {
          if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
          try {
            const token = JSON.parse(line.slice(6)).choices[0]?.delta?.content ?? "";
            if (token) { full += token; onToken(token); }
          } catch {}
        }
      }
      return full;
    },
  };
}

export function createOpenAISTT(apiKey: string): STTProvider {
  return {
    name: "openai",
    async transcribe(audioBlob: Blob) {
      const form = new FormData();
      form.append("file", audioBlob, audioBlob instanceof File ? audioBlob.name : "audio.webm");
      form.append("model", "whisper-1");
      form.append("language", "en");
      form.append("response_format", "verbose_json");

      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw Object.assign(new Error(`OpenAI STT error ${res.status}: ${body.slice(0, 300)}`), { status: res.status });
      }
      const data = await res.json();
      return { text: data.text ?? "", duration_ms: Math.round((data.duration ?? 0) * 1000) };
    },
  };
}
