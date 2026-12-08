import { NextRequest, NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { parseScript } from "@/lib/script";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_PDF_BYTES = 5 * 1024 * 1024;   // 5 MB
const MAX_TEXT_CHARS = 200_000;

/**
 * POST /api/scripts — parse a script into speaker lines. Stateless: the parsed
 * script goes back to the browser, which sends it with POST /api/sessions.
 *   multipart/form-data  { file: PDF or .txt }
 *   application/json     { text: string, title?: string }
 */
export async function POST(req: NextRequest) {
  try {
    let text = "";
    let title = "Untitled script";

    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
      if (file.size > MAX_PDF_BYTES) return NextResponse.json({ error: "File is larger than 5 MB" }, { status: 413 });
      title = file.name.replace(/\.[^.]+$/, "") || title;

      const bytes = new Uint8Array(await file.arrayBuffer());
      const isPdf = String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
      if (isPdf) {
        const pdf = await getDocumentProxy(bytes);
        // Keep pages separate so line breaks survive (screenplay cues depend on them)
        const { text: pages } = await extractText(pdf, { mergePages: false });
        text = (pages as string[]).join("\n\n");
      } else {
        text = new TextDecoder().decode(bytes);
      }
    } else {
      const body = await req.json().catch(() => ({}));
      text = typeof body.text === "string" ? body.text : "";
      if (typeof body.title === "string" && body.title.trim()) title = body.title.trim();
    }

    text = text.slice(0, MAX_TEXT_CHARS);
    if (!text.trim()) {
      return NextResponse.json({ error: "No text found. If this is a scanned PDF, paste the script text instead." }, { status: 422 });
    }

    const script = parseScript(text, title.slice(0, 120));
    if (script.characters.length < 2) {
      return NextResponse.json({
        error: "Couldn't find at least two speaking characters. Use \"NAME: line\" on each line, or standard screenplay format.",
      }, { status: 422 });
    }
    return NextResponse.json(script);
  } catch (err: unknown) {
    console.error("[scripts] error:", err);
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Couldn't read that script: ${message}` }, { status: 500 });
  }
}
