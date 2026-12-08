#!/usr/bin/env node
/**
 * Regenerate the README screenshots in docs/screenshots/.
 *
 *   npm run screenshots
 *
 * - Builds a production copy of the app in a temp folder (your .next and dev server are untouched)
 *   with NEXT_PUBLIC_SCREENSHOTS=1, which exposes the store for staging demo data.
 * - Drives every screen with Playwright using a fake microphone.
 * - Mocks /api/sessions, /api/transcribe and /api/converse, so no API keys or Redis are needed.
 *
 * Env: SCREENSHOT_PORT (default 3456), SKIP_BUILD=1 to reuse the last temp build.
 */
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "docs", "screenshots");
const WORK = path.join(os.tmpdir(), "voiceup-screenshots");
const PORT = Number(process.env.SCREENSHOT_PORT || 3456);
const URL_ = `http://localhost:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const env = {
  ...process.env,
  NEXT_PUBLIC_SCREENSHOTS: "1",
  NEXT_TELEMETRY_DISABLED: "1",
  // Requests are mocked in the browser, but the Redis client still needs values to construct
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL || "https://example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN || "screenshots",
};

// ── 1. Build an isolated copy ────────────────────────────────────────────────
function build() {
  console.log(`▸ Copying project to ${WORK}`);
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(WORK, { recursive: true });
  const skip = new Set([".next", "node_modules", ".git", "docs", ".env.local", ".env"]);
  for (const entry of fs.readdirSync(ROOT)) {
    if (skip.has(entry)) continue;
    fs.cpSync(path.join(ROOT, entry), path.join(WORK, entry), { recursive: true });
  }
  fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(WORK, "node_modules"), "dir");
  console.log("▸ Building (production)…");
  execSync("npx next build", { cwd: WORK, env, stdio: ["ignore", "ignore", "inherit"] });
}

// ── 2. Start the server ──────────────────────────────────────────────────────
async function start() {
  // Own process group, so stopServer() can end npx *and* the next-server it spawns
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], { cwd: WORK, env, stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(URL_)).ok) return server; } catch {}
    await sleep(500);
  }
  stopServer(server);
  throw new Error("Server did not start");
}

function stopServer(server) {
  if (!server?.pid) return;
  try { process.kill(-server.pid, "SIGTERM"); } catch { try { server.kill(); } catch {} }
}

// ── Demo data ────────────────────────────────────────────────────────────────
const TITLES = {
  social_party_stranger: "Party Stranger", work_job_interview: "Job Interview", dating_first_date: "First Date",
  work_sales_pitch: "Sales Pitch", work_difficult_customer: "Difficult Customer", social_networking_event: "Networking Event",
  work_salary_negotiation: "Salary Negotiation", work_conflict_resolution: "Conflict Resolution",
};
const IDS = Object.keys(TITLES);
const J = [0.3, -0.8, 0.6, -0.2, 0.9, -0.6, 0.1, 0.7, -0.9, 0.4, -0.3, 0.8, -0.5, 0.2];   // fixed jitter → stable charts
const HISTORY = Array.from({ length: 14 }, (_, i) => {
  const id = IDS[i % IDS.length];
  const score = Math.round(Math.min(95, 55 + i * 2.6 + J[i] * 7));
  return {
    id: `demo${i}`, endedAt: Date.now() - (14 - i) * 86400000 * 0.8, scenarioId: id, scenarioTitle: TITLES[id],
    mode: i % 5 === 3 ? "script" : "improv", score, xpEarned: 60 + score, durationMs: 120000 + i * 15000 + Math.round(J[i] * 30000),
    stats: {
      userTurns: 5 + (i % 4), avgWpm: Math.round(170 - i * 2.5 + J[(i + 3) % 14] * 9), totalFillers: Math.max(0, 9 - i),
      fillersPerTurn: +Math.max(0.15, 1.5 - i * 0.08 + J[(i + 5) % 14] * 0.25).toFixed(2),
      avgSilenceMs: Math.round(800 + i * 85 + J[(i + 7) % 14] * 260), scriptAccuracy: null,
    },
  };
});
const STATE = {
  state: { apiKey: "gsk_demo_key", totalXp: 1840, streakDays: 4, history: HISTORY, avatarLook: { hair: 20, hairColor: "4f7fe0", skin: "f1cfae" } },
  version: 0,
};
const DEBRIEF = {
  alignmentScore: 86, xpEarned: 96, turnCount: 7, durationMs: 192000,
  stats: { userTurns: 7, avgWpm: 138, totalFillers: 3, fillersPerTurn: 0.43, avgSilenceMs: 1900, scriptAccuracy: null },
  traitScores: { filler_word_reduction: 88, pace: 100, silence_tolerance: 92 },
  moments: [
    { type: "best", reason: "Held 3.1s silence", turnIndex: 2, snippet: "Honestly I came for the food" },
    { type: "worst", reason: "2 filler words", turnIndex: 4, snippet: "So, um, like, I work in design" },
  ],
};

// ── 3. Capture ───────────────────────────────────────────────────────────────
let browser;
async function capture() {
  const scenarios = (await (await fetch(`${URL_}/api/scenarios`)).json()).scenarios ?? [];
  const args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"];
  browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome", args })
    .catch(() => chromium.launch({ args }));
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, colorScheme: "dark" });
  await context.grantPermissions(["microphone"], { origin: URL_ });

  // Network mocks: sessions, speech-to-text and chat never leave the browser
  await context.route("**/api/sessions", async route => {
    const req = route.request();
    if (req.method() === "POST") {
      const { scenario_id } = req.postDataJSON() ?? {};
      const s = scenarios.find(x => x.id === scenario_id);
      return route.fulfill({ json: { session_id: "screenshots", activation_phrase: s?.activationPhrase ?? "Hi!" } });
    }
    return route.fulfill({ json: {} });
  });
  await context.route("**/api/transcribe", r => r.fulfill({ json: { text: "", duration_ms: 0 } }));
  await context.route("**/api/converse", r => r.fulfill({ status: 200, contentType: "text/event-stream", body: "data: [DONE]\n\n" }));

  // Seed demo data before any app script runs, so the app can't overwrite it on first load.
  // (Only one real page load happens; everything after is in-app navigation.)
  await context.addInitScript(s => localStorage.setItem("voiceup-store", JSON.stringify(s)), STATE);

  const page = await context.newPage();
  await page.goto(URL_);
  await page.waitForSelector("text=Start talking");
  await sleep(800);

  fs.mkdirSync(OUT, { recursive: true });
  const shot = async (name, { width = 1280, height = 860 } = {}) => {
    await page.setViewportSize({ width, height });
    await sleep(900);
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log(`  ✓ ${name}.png`);
  };
  const store = (fn, arg) => page.evaluate(fn, arg);

  console.log("▸ Capturing");
  await shot("01-home");

  await page.getByRole("heading", { name: "Practice style" }).evaluate(h => { h.scrollIntoView({ block: "start" }); window.scrollBy(0, -80); });
  await shot("02-personas");
  await page.evaluate(() => window.scrollTo(0, 0));

  await store(() => window.__store.getState().setScreen("dashboard"));
  await page.waitForSelector("text=Your progress");
  await shot("05-progress", { height: 1180 });

  await page.getByRole("button", { name: "Customise avatar" }).click();
  await page.getByText("Your avatar grows with you").evaluate(el => el.scrollIntoView({ block: "center" }));
  await shot("06-avatar-studio");

  await store(() => { window.__store.getState().setScreen("settings"); window.scrollTo(0, 0); });
  await page.waitForSelector("text=Anime portraits");
  await shot("08-settings", { height: 1000 });

  await store(() => window.__store.getState().setScreen("script"));
  await page.getByRole("button", { name: "Try a sample" }).click();
  await page.getByRole("heading", { name: "Pick your part" }).evaluate(h => window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 150));
  await shot("07-script", { height: 760 });

  // Session: start, wait for the opener, tap Space to start listening (fake mic drives the waveform)
  await store(() => { window.__store.getState().setScreen("home"); window.scrollTo(0, 0); });
  await page.getByRole("button", { name: /Start talking/ }).first().click();
  await page.waitForSelector("text=Tap or hold to talk", { timeout: 20000 });
  await sleep(1500);
  await page.keyboard.press("Space");
  await page.waitForSelector("text=Tap to send");
  await sleep(2200);
  await shot("03-session-listening");
  await shot("09-mobile-session", { width: 390, height: 844 });
  await page.setViewportSize({ width: 1280, height: 860 });

  // Results: end the session, then stage a realistic debrief
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.waitForSelector("[aria-label='Session results']");
  await store(d => window.__store.setState({ debrief: d }), DEBRIEF);
  await shot("04-results", { height: 900 });

}

// ── Run ──────────────────────────────────────────────────────────────────────
let server;
try {
  if (process.env.SKIP_BUILD !== "1" || !fs.existsSync(path.join(WORK, ".next"))) build();
  server = await start();
  await capture();
  console.log(`▸ Done → ${path.relative(ROOT, OUT)}/`);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  stopServer(server);
}
