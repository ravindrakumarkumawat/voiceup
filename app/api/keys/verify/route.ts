import { NextRequest, NextResponse } from "next/server";
import { detectProvider } from "@/lib/providers/types";
import { LLM_MODEL } from "@/lib/providers/groq";

export const runtime = "nodejs";

const EL_BASE = process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io";

/**
 * POST /api/keys/verify  { kind: "llm" | "elevenlabs" }
 *   header x-api-key (llm) or x-elevenlabs-key
 * Makes one cheap read-only call to the provider so Settings can say "works" before a session.
 */
export async function POST(req: NextRequest) {
  try {
    const { kind } = await req.json().catch(() => ({ kind: "llm" }));

    if (kind === "elevenlabs") {
      const key = req.headers.get("x-elevenlabs-key") ?? "";
      if (!key) return NextResponse.json({ ok: false, detail: "No key" }, { status: 400 });
      const res = await fetch(`${EL_BASE}/v1/voices`, { headers: { "xi-api-key": key } });
      if (!res.ok) return NextResponse.json({ ok: false, detail: await failure(res) });
      const n = ((await res.json()).voices ?? []).length;
      return NextResponse.json({ ok: true, provider: "ElevenLabs", detail: `${n} voice${n === 1 ? "" : "s"} available` });
    }

    const key = req.headers.get("x-api-key") ?? "";
    if (!key) return NextResponse.json({ ok: false, detail: "No key" }, { status: 400 });
    const provider = detectProvider(key);

    if (provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/models", {
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
      });
      if (!res.ok) return NextResponse.json({ ok: false, provider: "Anthropic", detail: await failure(res) });
      return NextResponse.json({
        ok: true, provider: "Anthropic",
        detail: "Key works for conversation. Speech-to-text needs a Groq or OpenAI key.", warn: true,
      });
    }

    const url = provider === "openai" ? "https://api.openai.com/v1/models" : "https://api.groq.com/openai/v1/models";
    const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
    const name = provider === "openai" ? "OpenAI" : "Groq";
    if (!res.ok) return NextResponse.json({ ok: false, provider: name, detail: await failure(res) });

    if (provider === "groq") {
      // Catch retired models before the user hits them mid-session
      const ids: string[] = ((await res.json()).data ?? []).map((m: { id: string }) => m.id);
      if (!ids.includes(LLM_MODEL)) {
        return NextResponse.json({ ok: false, provider: name, detail: `Key works, but the chat model "${LLM_MODEL}" isn't available to it.` });
      }
      if (!ids.some(id => id.startsWith("whisper"))) {
        return NextResponse.json({ ok: false, provider: name, detail: "Key works, but no Whisper speech-to-text model is available to it." });
      }
    }
    return NextResponse.json({ ok: true, provider: name, detail: "Ready for voice and conversation" });
  } catch (err: unknown) {
    console.error("[keys/verify] error:", err);
    return NextResponse.json({ ok: false, detail: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

async function failure(res: Response): Promise<string> {
  if (res.status === 401 || res.status === 403) return "Key was rejected — check it's copied correctly and still active.";
  if (res.status === 429) return "Rate limited right now — the key is probably fine; try again shortly.";
  return `Provider returned ${res.status}.`;
}
