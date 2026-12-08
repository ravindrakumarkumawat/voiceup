/**
 * Anthropic / Claude provider — LLM only
 * STT falls back to Groq Whisper (Anthropic has no STT API)
 * Model: claude-haiku-5-5 (fast + cheap)
 */
import type { LLMProvider, Message } from "./types";

export function createAnthropicLLM(apiKey: string): LLMProvider {
  return {
    name: "anthropic",
    async streamChat(messages: Message[], onToken: (t: string) => void): Promise<string> {
      // Separate system message (Anthropic API requires it top-level)
      const system = messages.find(m => m.role === "system")?.content ?? "";
      const convo  = messages.filter(m => m.role !== "system");

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-haiku-5-5",
          system,
          messages: convo,
          max_tokens: 300,
          stream: true,
        }),
      });

      if (!res.ok) throw new Error(`Anthropic error: ${res.status}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let full = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of decoder.decode(value).split("\n")) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "content_block_delta") {
              const token = data.delta?.text ?? "";
              if (token) { full += token; onToken(token); }
            }
          } catch {}
        }
      }
      return full;
    },
  };
}
