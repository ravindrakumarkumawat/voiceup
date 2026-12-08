import { NextRequest, NextResponse } from "next/server";
import { chooseVoice, type Voice } from "@/lib/elevenlabs";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/tts — ElevenLabs text-to-speech proxy (user brings their own key).
 *   header x-elevenlabs-key
 *   body   { text, gender?, accent?, persona? }
 *   →      audio/mpeg
 *
 * Voices are picked from the user's own ElevenLabs account by label (gender + accent),
 * so we never depend on hard-coded voice IDs that may not exist for that account.
 */
const BASE = process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io";
// Flash: lowest latency, good enough for conversation; override if you prefer quality
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5";
const MAX_CHARS = 1200;


// Per-key voice list cache (lives as long as the serverless instance)
const voiceCache = new Map<string, { at: number; voices: Voice[] }>();
const CACHE_MS = 10 * 60 * 1000;

async function listVoices(key: string): Promise<Voice[]> {
  const hit = voiceCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.voices;
  const res = await fetch(`${BASE}/v1/voices`, { headers: { "xi-api-key": key } });
  if (!res.ok) throw Object.assign(new Error(await upstreamMessage(res)), { status: res.status });
  const data = (await res.json()) as { voices?: Voice[] };
  const voices = data.voices ?? [];
  voiceCache.set(key, { at: Date.now(), voices });
  return voices;
}

async function upstreamMessage(res: Response): Promise<string> {
  const body = await res.text().catch(() => "");
  try {
    const j = JSON.parse(body);
    const d = j.detail;
    return `ElevenLabs ${res.status}: ${typeof d === "string" ? d : d?.message ?? body.slice(0, 200)}`;
  } catch { return `ElevenLabs ${res.status}: ${body.slice(0, 200)}`; }
}

export async function POST(req: NextRequest) {
  try {
    const key = req.headers.get("x-elevenlabs-key") ?? "";
    if (!key) return NextResponse.json({ error: "No ElevenLabs key provided" }, { status: 401 });

    const { text, gender, accent, persona } = await req.json();
    if (typeof text !== "string" || !text.trim()) return NextResponse.json({ error: "No text" }, { status: 400 });

    const voice = chooseVoice(await listVoices(key), gender, accent, persona ?? "");
    if (!voice) return NextResponse.json({ error: "Your ElevenLabs account has no voices" }, { status: 400 });

    const res = await fetch(`${BASE}/v1/text-to-speech/${voice.voice_id}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text: text.slice(0, MAX_CHARS), model_id: MODEL }),
    });
    if (!res.ok || !res.body) {
      return NextResponse.json({ error: await upstreamMessage(res) }, { status: res.status || 502 });
    }

    return new Response(res.body, {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-Voice-Name": voice.name },
    });
  } catch (err: unknown) {
    console.error("[tts] error:", err);
    const message = err instanceof Error ? err.message : String(err);
    const upstream = (err as { status?: unknown })?.status;
    const status = typeof upstream === "number" && upstream >= 400 && upstream < 600 ? upstream : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
