"use client";
/**
 * AI-painted anime portraits (optional).
 *
 * When the saved AI key is an OpenAI key, portraits for the 10 personas and the user's current
 * look + level are generated in the background, straight from the browser (OpenAI allows CORS; the key
 * already lives in this browser), shrunk to 320px WebP and kept in IndexedDB.
 * With no key or a Groq/Anthropic key nothing happens: the built-in DiceBear avatars are used.
 */
import { create } from "zustand";
import { PERSONA_PROMPTS, personaPrompt, userPrompt } from "./portrait-prompts";
import type { UserLook } from "./avatars";

export const isOpenAIKey = (k: string) => k.startsWith("sk-") && !k.startsWith("sk-ant-");
export const userPortraitKey = (look: UserLook, level: number) => `user:${look.hair}-${look.hairColor}-${look.skin}-${level}`;
export const personaPortraitKey = (name: string) => `persona:${name}`;

type Status = "off" | "idle" | "working" | "ready" | "error";
interface PortraitState {
  images: Record<string, string>;     // key → data URI
  loaded: boolean;
  status: Status;
  done: number;
  total: number;
  error: string | null;
  model: string | null;
}
export const usePortraits = create<PortraitState>(() => ({
  images: {}, loaded: false, status: "idle", done: 0, total: 0, error: null, model: null,
}));

// ── IndexedDB (tiny, dependency-free) ────────────────────────────────────────
const DB = "voiceup", STORE = "portraits";
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req ? (req.result as T) : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadPortraits(): Promise<void> {
  if (usePortraits.getState().loaded || typeof indexedDB === "undefined") return;
  try {
    const d = await db();
    const images: Record<string, string> = {};
    await new Promise<void>((resolve, reject) => {
      const tx = d.transaction(STORE, "readonly");
      const cur = tx.objectStore(STORE).openCursor();
      cur.onsuccess = () => { const c = cur.result; if (c) { images[String(c.key)] = c.value as string; c.continue(); } };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    usePortraits.setState(s => ({ images: { ...images, ...s.images }, loaded: true }));
  } catch {
    usePortraits.setState({ loaded: true });
  }
}

export async function clearPortraits(): Promise<void> {
  try { await idb("readwrite", s => { s.clear(); }); } catch { /* ignore */ }
  usePortraits.setState({ images: {}, status: "idle", done: 0, total: 0, error: null });
}

// ── Generation ──────────────────────────────────────────────────────────────
const MODELS = ["gpt-image-1", "dall-e-3"] as const;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

class FatalError extends Error {}

let workingModel: string | null = null;   // remember a fallback that worked, so we don't retry the failing model every image

async function paint(prompt: string, key: string): Promise<{ b64: string; model: string }> {
  let lastErr = "";
  const order = workingModel ? [workingModel, ...MODELS.filter(m => m !== workingModel)] : [...MODELS];
  for (const model of order) {
    const body = model === "dall-e-3"
      ? { model, prompt, n: 1, size: "1024x1024", quality: "standard", response_format: "b64_json" }
      : { model, prompt, n: 1, size: "1024x1024", quality: "low", output_format: "webp" };
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const j = await res.json();
        const b64 = j?.data?.[0]?.b64_json;
        if (b64) { workingModel = model; return { b64, model }; }
        lastErr = "No image returned";
        break;
      }
      const err = await res.json().catch(() => ({}));
      lastErr = err?.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 429 && !/quota|billing/i.test(lastErr)) {      // rate limit → wait and retry
        await sleep(Math.min(30, Number(res.headers.get("retry-after")) || 12) * 1000);
        continue;
      }
      if (res.status === 401) throw new FatalError("OpenAI rejected the key.");
      if (/quota|billing|insufficient/i.test(lastErr)) throw new FatalError("Your OpenAI account has no image credit.");
      break;    // 400/403/404 (e.g. org not verified for this model, model unavailable) → try the next model
    }
  }
  throw new FatalError(lastErr || "Image generation failed.");
}

/** Shrink to a 320px WebP data URI (~20 KB) so storage stays small */
function shrink(b64: string, model: string): Promise<string> {
  const src = `data:image/${model === "dall-e-3" ? "png" : "webp"};base64,${b64}`;
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 320;
      c.getContext("2d")!.drawImage(img, 0, 0, 320, 320);
      resolve(c.toDataURL("image/webp", 0.86));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

let running = false;
let again: (() => void) | null = null;

/**
 * Make sure every portrait we need exists. Safe to call often: runs one job at a time,
 * and a call made while a job runs is replayed once it finishes.
 */
const OFF_FLAG = "voiceup-portraits-off";
export const portraitsDisabled = () => typeof localStorage !== "undefined" && localStorage.getItem(OFF_FLAG) === "1";

/** Opt out (sticks across reloads) — removes painted portraits and goes back to the built-in avatars */
export async function disablePortraits(): Promise<void> {
  localStorage.setItem(OFF_FLAG, "1");
  await clearPortraits();
  usePortraits.setState({ status: "off" });
}

export async function syncPortraits(apiKey: string, look: UserLook, level: number): Promise<void> {
  if (!isOpenAIKey(apiKey) || portraitsDisabled()) { usePortraits.setState({ status: "off" }); return; }
  if (running) { again = () => syncPortraits(apiKey, look, level); return; }
  if (usePortraits.getState().status === "error") return;   // don't hammer a failing key; Retry resets it

  await loadPortraits();
  const have = usePortraits.getState().images;
  const jobs: Array<{ key: string; prompt: string }> = [
    { key: userPortraitKey(look, level), prompt: userPrompt(look, level) },
    ...Object.keys(PERSONA_PROMPTS).map(n => ({ key: personaPortraitKey(n), prompt: personaPrompt(n)! })),
  ].filter(j => !have[j.key]);

  if (jobs.length === 0) { usePortraits.setState({ status: "ready" }); return; }

  running = true;
  usePortraits.setState({ status: "working", done: 0, total: jobs.length, error: null });
  try {
    for (const job of jobs) {
      const { b64, model } = await paint(job.prompt, apiKey);
      const uri = await shrink(b64, model);
      await idb("readwrite", s => { s.put(uri, job.key); }).catch(() => {});
      usePortraits.setState(s => ({ images: { ...s.images, [job.key]: uri }, done: s.done + 1, model }));
    }
    usePortraits.setState({ status: "ready" });
  } catch (e) {
    usePortraits.setState({ status: "error", error: e instanceof Error ? e.message : String(e) });
  } finally {
    running = false;
    const next = again; again = null;
    next?.();
  }
}

/** Clear the error state and try again (enable = also undo an opt-out) */
export function retryPortraits(apiKey: string, look: UserLook, level: number, enable = false) {
  if (enable) localStorage.removeItem(OFF_FLAG);
  usePortraits.setState({ status: "idle", error: null });
  return syncPortraits(apiKey, look, level);
}
