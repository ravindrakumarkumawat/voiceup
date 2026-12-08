import { NextRequest } from "next/server";
import { getApiKeyFromHeaders, getLLMProvider } from "@/lib/providers/factory";
import { buildSystemPrompt } from "@/lib/prompt";
import { getSession, getHistory, appendHistory, storeTurnMetric } from "@/lib/redis";
import { SCENARIOS } from "@/lib/scenarios";
import { traitsFromIds } from "@/lib/traits";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));

      try {
        const apiKey = getApiKeyFromHeaders(req.headers);
        const llm = getLLMProvider(apiKey);

        const body = await req.json();
        const { session_id, turn_number, user_transcript, filler_count, silence_before_ms, wpm } = body;

        // Load session context
        const meta = await getSession(session_id);
        if (!meta) {
          console.error(`[converse] session not found: "${session_id}"`);
          send({ error: "Session not found" });
          controller.close();
          return;
        }

        // Store user turn metric
        await storeTurnMetric(session_id, {
          role: "user",
          text: user_transcript,
          fillerCount: filler_count ?? 0,
          wpm: wpm ?? null,
          silenceBeforeMs: silence_before_ms ?? 0,
          timestamp: Date.now(),
        });

        // Build messages
        const scenario = SCENARIOS.find(s => s.id === meta.scenarioId);
        const systemPrompt = buildSystemPrompt(
          {
            name: meta.personaName,
            accent: meta.accent,
            scenario: scenario?.title ?? meta.scenarioId,
            situation: scenario?.description,
            openingLine: scenario?.activationPhrase,
          },
          traitsFromIds(meta.traitIds ?? []),   // alter-ego coaching layer (empty outside alter_ego mode)
          turn_number,
        );

        const history = await getHistory(session_id);
        const messages = [
          { role: "system" as const, content: systemPrompt },
          ...history.map(h => ({ role: h.role as "user" | "assistant", content: h.content })),
          { role: "user" as const, content: user_transcript },
        ];

        // Stream LLM response
        let fullResponse = "";
        await llm.streamChat(messages, (token) => {
          fullResponse += token;
          send({ token, done: false });
        });

        send({ token: "", done: true });

        // Store AI turn in history
        await appendHistory(session_id, "user", user_transcript);
        await appendHistory(session_id, "assistant", fullResponse);
        await storeTurnMetric(session_id, {
          role: "ai",
          text: fullResponse,
          fillerCount: 0,
          wpm: null,
          silenceBeforeMs: 0,
          timestamp: Date.now(),
        });

      } catch (err: unknown) {
        console.error("[converse] error:", err);
        const message = err instanceof Error ? err.message : "Conversation failed";
        send({ error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}
