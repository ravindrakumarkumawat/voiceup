/**
 * Detect the real audio container from its magic bytes.
 * Whisper (Groq/OpenAI) picks a decoder from the filename extension, so a Safari
 * MP4 or Firefox Ogg recording uploaded as "audio.webm" fails with invalid_media_file.
 */
export interface SniffedAudio {
  ext: "webm" | "mp4" | "ogg" | "wav" | "mp3" | "flac";
  mime: string;
}

export function sniffAudio(bytes: Uint8Array): SniffedAudio | null {
  const ascii = (start: number, len: number) =>
    String.fromCharCode(...bytes.subarray(start, start + len));

  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
    return { ext: "webm", mime: "audio/webm" };
  if (ascii(4, 4) === "ftyp") return { ext: "mp4", mime: "audio/mp4" };
  if (ascii(0, 4) === "OggS") return { ext: "ogg", mime: "audio/ogg" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE") return { ext: "wav", mime: "audio/wav" };
  if (ascii(0, 4) === "fLaC") return { ext: "flac", mime: "audio/flac" };
  if (ascii(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))
    return { ext: "mp3", mime: "audio/mpeg" };
  return null;
}

export function hexHead(bytes: Uint8Array, n = 16): string {
  return Array.from(bytes.subarray(0, n), b => b.toString(16).padStart(2, "0")).join(" ");
}
