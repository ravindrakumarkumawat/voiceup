"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import { useStore } from "@/store";
import type { PersonaVoice } from "@/lib/scenarios";

export interface Turn { role: "user" | "ai"; text: string; fillerCount?: number; timestamp: number; }

interface Options {
  sessionId: string;
  voice?: PersonaVoice;
  /** The persona's first line — spoken once when `active` becomes true */
  openingLine?: string | null;
  /** True once the live session is on screen (after the countdown) */
  active?: boolean;
  onError?: (e: string) => void;
}

const MIN_HOLD_MS = 400;

/** Best available browser voice for a persona: named match → same lang → same language → none (default). */
function pickVoice(voices: SpeechSynthesisVoice[], cfg?: PersonaVoice): SpeechSynthesisVoice | undefined {
  if (!cfg || voices.length === 0) return undefined;
  const lang = cfg.lang.toLowerCase();
  const sameLang = voices.filter(v => v.lang.toLowerCase().replace("_", "-") === lang);
  for (const name of cfg.preferred) {
    const hit = voices.find(v => v.name.includes(name) && v.lang.toLowerCase().startsWith("en"));
    if (hit) return hit;
  }
  return sameLang.find(v => v.localService) ?? sameLang[0]
      ?? voices.find(v => v.lang.toLowerCase().startsWith(lang.slice(0, 2)) && v.default)
      ?? voices.find(v => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
}

export function useVoicePipeline({ sessionId, voice, openingLine, active = true, onError }: Options) {
  const apiKey = useStore(s => s.apiKey);
  const [isListening, setIsListening]   = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [silenceMs, setSilenceMs]       = useState(0);
  const [turns, setTurns]               = useState<Turn[]>([]);
  const [fillerTotal, setFillerTotal]   = useState(0);

  const recorderRef    = useRef<MediaRecorder | null>(null);
  const startingRef    = useRef(false);  // getUserMedia in flight
  const releasedRef    = useRef(false);  // mic button released since last press
  const silenceRef     = useRef<ReturnType<typeof setInterval> | null>(null);
  const silenceMsRef   = useRef(0);
  const turnNumberRef  = useRef(0);
  const pressStartRef  = useRef(0);
  // Always points at the latest processTurn so recorder.onstop never uses a stale apiKey/sessionId
  const processTurnRef = useRef<(blob: Blob) => Promise<void>>(async () => {});
  const voicesRef      = useRef<SpeechSynthesisVoice[]>([]);
  const voiceCfgRef    = useRef(voice);
  voiceCfgRef.current  = voice;
  const openerSpokenRef = useRef(false);

  // Voices load asynchronously in Chrome — cache them when ready
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const load = () => { voicesRef.current = window.speechSynthesis.getVoices(); };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const startSilenceTimer = useCallback(() => {
    silenceMsRef.current = 0;
    setSilenceMs(0);
    silenceRef.current = setInterval(() => {
      silenceMsRef.current += 100;
      setSilenceMs(silenceMsRef.current);
    }, 100);
  }, []);

  const stopSilenceTimer = useCallback(() => {
    if (silenceRef.current) { clearInterval(silenceRef.current); silenceRef.current = null; }
  }, []);

  const startListening = useCallback(async () => {
    // Ignore a second press while a recorder is starting or running
    if (startingRef.current || recorderRef.current?.state === "recording") return;
    startingRef.current = true;
    releasedRef.current = false;
    pressStartRef.current = Date.now();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });

      // Released while the mic permission / device was opening — don't start a recorder at all
      if (releasedRef.current) {
        stream.getTracks().forEach(t => t.stop());
        onError?.("Hold the mic a little longer while you speak.");
        return;
      }

      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
        .find(t => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined);

      // Chunks belong to THIS recorder only. A shared array let a leftover recorder's
      // mid-stream chunks land first, producing a blob with no container header.
      const chunks: Blob[] = [];
      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        if (recorderRef.current === recorder) recorderRef.current = null;
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const heldMs = Date.now() - pressStartRef.current;
        // A quick tap yields a container with no decodable audio — Whisper rejects it
        if (blob.size === 0 || heldMs < MIN_HOLD_MS) {
          onError?.("Hold the mic a little longer while you speak.");
          return;
        }
        await processTurnRef.current(blob);
      };
      recorderRef.current = recorder;
      recorder.start(100);
      stopSilenceTimer();
      setIsListening(true);
    } catch (e) {
      onError?.(`Mic error: ${e}`);
    } finally {
      startingRef.current = false;
    }
  }, [stopSilenceTimer, onError]);

  // Safe to call any time: on release, pointer cancel, or before the recorder finished starting
  const stopListening = useCallback(() => {
    releasedRef.current = true;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setIsListening(false);
  }, []);

  /** Speak as the persona; the silence timer starts when speech ends */
  const speak = useCallback((text: string) => {
    if (!window.speechSynthesis) { startSilenceTimer(); return; }
    const cfg = voiceCfgRef.current;
    const utterance = new SpeechSynthesisUtterance(text);
    const v = pickVoice(voicesRef.current, cfg);
    if (v) utterance.voice = v;
    utterance.lang  = v?.lang ?? cfg?.lang ?? "en-US";
    utterance.pitch = cfg?.pitch ?? 1;
    utterance.rate  = cfg?.rate ?? 0.95;
    utterance.onend   = () => { setIsAISpeaking(false); startSilenceTimer(); };
    utterance.onerror = () => { setIsAISpeaking(false); startSilenceTimer(); };
    window.speechSynthesis.cancel(); // never queue behind a stale utterance
    setIsAISpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, [startSilenceTimer]);

  // The persona opens the conversation (its line is already in the server-side history)
  useEffect(() => {
    if (!active || !openingLine || openerSpokenRef.current) return;
    // Mark as spoken inside the timer: StrictMode's mount→cleanup→mount would otherwise skip it
    const id = setTimeout(() => {
      if (openerSpokenRef.current) return;
      openerSpokenRef.current = true;
      setTurns(t => [{ role: "ai", text: openingLine, timestamp: Date.now() }, ...t]);
      speak(openingLine);
    }, voicesRef.current.length ? 0 : 300); // give Chrome a moment to load voices on first visit
    return () => clearTimeout(id);
  }, [active, openingLine, speak]);

  const processTurn = useCallback(async (blob: Blob) => {
    setIsProcessing(true);
    const silenceBefore = silenceMsRef.current;

    try {
      // 1. Transcribe
      const form = new FormData();
      form.append("file", blob, "audio.webm");
      const tr = await fetch("/api/transcribe", {
        method: "POST", body: form,
        headers: { "x-api-key": apiKey },
      });
      if (!tr.ok) {
        const body = await tr.json().catch(() => ({}));
        throw new Error(body.error ?? `Transcription failed (${tr.status})`);
      }
      const { text, filler_count, wpm } = await tr.json();
      if (!text?.trim()) return; // said nothing — finally{} clears isProcessing
      turnNumberRef.current += 1;

      setFillerTotal(f => f + (filler_count ?? 0));
      setTurns(t => [...t, { role: "user", text, fillerCount: filler_count, timestamp: Date.now() }]);

      // 2. Converse (streaming)
      const cr = await fetch("/api/converse", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({ session_id: sessionId, turn_number: turnNumberRef.current, user_transcript: text, filler_count, silence_before_ms: silenceBefore, wpm }),
      });
      if (!cr.ok) {
        const body = await cr.json().catch(() => ({}));
        throw new Error(body.error ?? `Conversation failed (${cr.status})`);
      }

      const reader = cr.body!.getReader();
      const decoder = new TextDecoder();
      let aiText = "";
      let buffer = ""; // SSE lines can be split across network chunks
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const d = JSON.parse(line.slice(6));
            if (d.error) throw new Error(d.error); // server reports failures inside the stream
            if (d.token) aiText += d.token;
          } catch (err) {
            if (err instanceof SyntaxError) continue; // partial/garbled line — skip
            throw err;
          }
        }
      }
      if (!aiText.trim()) throw new Error("The AI returned an empty reply.");
      setTurns(t => [...t, { role: "ai", text: aiText, timestamp: Date.now() }]);

      // 3. TTS — Web Speech API (zero friction, no key needed), in the persona's voice
      speak(aiText);

    } catch (e) {
      onError?.(e instanceof Error ? e.message : String(e));
    } finally {
      setIsProcessing(false);
    }
  }, [apiKey, sessionId, speak, onError]);
  processTurnRef.current = processTurn;

  useEffect(() => () => {
    stopSilenceTimer();
    window.speechSynthesis.cancel();
    const rec = recorderRef.current;
    if (rec?.state === "recording") {
      // Leaving the session: release the mic without sending the audio anywhere
      rec.onstop = () => rec.stream.getTracks().forEach(t => t.stop());
      rec.stop();
    }
  }, [stopSilenceTimer]);

  return { isListening, isProcessing, isAISpeaking, silenceMs, turns, fillerTotal, turnNumber: turnNumberRef.current, startListening, stopListening };
}
