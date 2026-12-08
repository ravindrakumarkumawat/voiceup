import { NextRequest, NextResponse } from "next/server";
import { getApiKeyFromHeaders, getSTTProvider } from "@/lib/providers/factory";
import { detectFillers, calcWpm } from "@/lib/prompt";
import { sniffAudio, hexHead } from "@/lib/audio";

export const runtime = "nodejs";
export const maxDuration = 30;

// Anything smaller than this is a mic tap with no real speech; Whisper rejects it.
const MIN_AUDIO_BYTES = 1000;

export async function POST(req: NextRequest) {
  try {
    const apiKey = getApiKeyFromHeaders(req.headers);
    const stt = getSTTProvider(apiKey);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "No audio file" }, { status: 400 });
    }
    if (file.size < MIN_AUDIO_BYTES) {
      // Too short to transcribe — treat as "said nothing" rather than an error
      return NextResponse.json({ text: "", duration_ms: 0, filler_words: [], filler_count: 0, wpm: null });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const format = sniffAudio(bytes);
    console.log(`[transcribe] received ${bytes.length} bytes, client type="${file.type}", detected=${format?.ext ?? "unknown"}, head=${hexHead(bytes)}`);
    if (!format) {
      return NextResponse.json(
        { error: `Unrecognised audio format (type "${file.type}", ${bytes.length} bytes, starts ${hexHead(bytes, 8)})` },
        { status: 400 },
      );
    }

    // Name the file by its real container so Whisper picks the right decoder
    const audio = new File([bytes], `audio.${format.ext}`, { type: format.mime });
    const { text, duration_ms } = await stt.transcribe(audio);

    const { fillers, count } = detectFillers(text);
    const wpm = calcWpm(text, duration_ms);

    return NextResponse.json({ text, duration_ms, filler_words: fillers, filler_count: count, wpm });
  } catch (err: unknown) {
    console.error("[transcribe] error:", err);
    const message = err instanceof Error ? err.message : String(err);
    // Pass through upstream status (401 bad key, 429 rate limit, 400 bad audio); default 500
    const upstream = (err as { status?: unknown })?.status;
    const status = typeof upstream === "number" && upstream >= 400 && upstream < 600 ? upstream : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
