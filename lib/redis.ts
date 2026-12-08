/**
 * Upstash Redis client — session storage during active conversations.
 * Sessions expire after 2 hours automatically.
 */
import { Redis } from "@upstash/redis";
import type { ActiveScript } from "./script";

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

const SESSION_TTL = 60 * 60 * 2; // 2 hours

export interface SessionMeta {
  scenarioId: string;
  alterEgoId?: string;
  traitIds?: string[];   // alter-ego traits the persona should coach toward (alter_ego mode)
  mode: string;
  personaName: string;
  accent: string;
  startedAt: number;
  turnCount: number;
}

export interface TurnMetric {
  role: "user" | "ai";
  text: string;
  fillerCount: number;
  wpm: number | null;
  silenceBeforeMs: number;
  timestamp: number;
  /** Script mode only: 0–100 similarity to the expected line */
  accuracy?: number;
  expected?: string;
}

export async function createSession(
  sessionId: string,
  meta: SessionMeta,
): Promise<void> {
  await redis.setex(`session:${sessionId}:meta`, SESSION_TTL, JSON.stringify(meta));
}

export async function getSession(sessionId: string): Promise<SessionMeta | null> {
  const raw = await redis.get<string>(`session:${sessionId}:meta`);
  if (!raw) return null;
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

export async function storeTurnMetric(
  sessionId: string,
  metric: TurnMetric,
): Promise<void> {
  await redis.lpush(`session:${sessionId}:turns`, JSON.stringify(metric));
  await redis.expire(`session:${sessionId}:turns`, SESSION_TTL);
}

export async function getAllTurns(sessionId: string): Promise<TurnMetric[]> {
  const raw = await redis.lrange<string>(`session:${sessionId}:turns`, 0, -1);
  return raw
    .map(r => (typeof r === "string" ? JSON.parse(r) : r))
    .reverse(); // lpush = newest first, we want chronological
}

export async function appendHistory(
  sessionId: string,
  role: "user" | "assistant",
  content: string,
): Promise<void> {
  const key = `session:${sessionId}:history`;
  await redis.rpush(key, JSON.stringify({ role, content }));
  // Keep last 40 messages to avoid context overflow
  await redis.ltrim(key, -40, -1);
  await redis.expire(key, SESSION_TTL);
}

export async function getHistory(
  sessionId: string,
): Promise<Array<{ role: string; content: string }>> {
  const raw = await redis.lrange<string>(`session:${sessionId}:history`, 0, -1);
  return raw.map(r => (typeof r === "string" ? JSON.parse(r) : r));
}

export async function cleanupSession(sessionId: string): Promise<void> {
  await redis.del(
    `session:${sessionId}:meta`,
    `session:${sessionId}:turns`,
    `session:${sessionId}:history`,
    `session:${sessionId}:script`,
    `session:${sessionId}:cursor`,
  );
}

// ── Script mode ───────────────────────────────────────────────────────────────
// The script lives server-side for the session so scoring can't be tampered with;
// `cursor` is the index of the user's next expected line.

export async function setSessionScript(sessionId: string, script: ActiveScript, cursor: number): Promise<void> {
  await Promise.all([
    redis.setex(`session:${sessionId}:script`, SESSION_TTL, JSON.stringify(script)),
    redis.setex(`session:${sessionId}:cursor`, SESSION_TTL, cursor),
  ]);
}

export async function getSessionScript(sessionId: string): Promise<{ script: ActiveScript; cursor: number } | null> {
  const [raw, cursor] = await Promise.all([
    redis.get<string | ActiveScript>(`session:${sessionId}:script`),
    redis.get<number | string>(`session:${sessionId}:cursor`),
  ]);
  if (!raw) return null;
  const script = typeof raw === "string" ? (JSON.parse(raw) as ActiveScript) : raw;
  return { script, cursor: Number(cursor ?? 0) };
}

export async function setScriptCursor(sessionId: string, cursor: number): Promise<void> {
  await redis.setex(`session:${sessionId}:cursor`, SESSION_TTL, cursor);
}
