/**
 * Script mode — parse a script into speaker lines and score delivered lines.
 *
 * Supported layouts (auto-detected):
 *   1. Colon format         JAMES: So, tell me about yourself.
 *   2. Screenplay format    JAMES            ← character cue alone on a line (ALL CAPS)
 *                           So, tell me…     ← dialogue until a blank line / next cue
 * Parentheticals "(beat)", bracketed directions "[laughs]" and scene headings
 * (INT./EXT.) are dropped. Consecutive lines by the same character are merged.
 */

export interface ScriptLine {
  character: string;
  text: string;
}

export interface ParsedScript {
  title: string;
  characters: string[];      // ordered by number of lines, most first
  lines: ScriptLine[];
}

/** What the client keeps for a session: the script plus which character the user plays */
export interface ActiveScript extends ParsedScript {
  userCharacter: string;
}

export const SCRIPT_LIMITS = { maxLines: 400, maxLineChars: 1000, maxCharacters: 12 };

const SCENE_HEADING = /^(INT\.|EXT\.|INT\/EXT|I\/E\.|FADE (IN|OUT)|CUT TO|DISSOLVE TO|SCENE\b|ACT\b)/i;
const COLON_LINE = /^\s*([A-Z][A-Za-z0-9 .'\-]{0,30}?)\s*(\([^)]*\))?\s*:\s*(.+)$/;
const CUE_LINE = /^\s*([A-Z][A-Z0-9 .'\-]{0,30}?)\s*(\((V\.O\.|O\.S\.|O\.C\.|CONT'D|CONT’D)\))?\s*$/;

function cleanDialogue(text: string): string {
  return text
    .replace(/\([^)]*\)/g, " ")   // (beat), (smiling)
    .replace(/\[[^\]]*\]/g, " ")  // [laughs]
    .replace(/\s+/g, " ")
    .trim();
}

function normaliseName(name: string): string {
  return name.replace(/\s+/g, " ").trim().toUpperCase();
}

function parseColonFormat(rows: string[]): ScriptLine[] {
  const out: ScriptLine[] = [];
  for (const row of rows) {
    const m = row.match(COLON_LINE);
    if (m) {
      const text = cleanDialogue(m[3]);
      if (text) out.push({ character: normaliseName(m[1]), text });
    } else if (out.length && row.trim() && !SCENE_HEADING.test(row.trim())) {
      // Wrapped continuation of the previous speech
      const extra = cleanDialogue(row);
      if (extra) out[out.length - 1].text += " " + extra;
    }
  }
  return out;
}

function parseScreenplayFormat(rows: string[]): ScriptLine[] {
  const out: ScriptLine[] = [];
  let current: string | null = null;
  for (const raw of rows) {
    const row = raw.trim();
    if (!row) { current = null; continue; }
    if (SCENE_HEADING.test(row)) { current = null; continue; }
    const cue = row.match(CUE_LINE);
    // A cue is short, all caps and contains a letter
    if (cue && /[A-Z]/.test(row) && row === row.toUpperCase() && row.length <= 40) {
      current = normaliseName(cue[1]);
      continue;
    }
    if (!current) continue; // action / description text
    const text = cleanDialogue(row);
    if (!text) continue;
    const last = out[out.length - 1];
    if (last && last.character === current) last.text += " " + text;
    else out.push({ character: current, text });
  }
  return out;
}

function mergeConsecutive(lines: ScriptLine[]): ScriptLine[] {
  const out: ScriptLine[] = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if (last && last.character === l.character) last.text += " " + l.text;
    else out.push({ ...l });
  }
  return out;
}

export function parseScript(rawText: string, title = "Untitled script"): ParsedScript {
  const rows = rawText.replace(/\r\n?/g, "\n").split("\n");
  const colon = parseColonFormat(rows);
  const screenplay = parseScreenplayFormat(rows);
  // Use whichever layout explains more of the text
  const lines = mergeConsecutive(colon.length >= screenplay.length ? colon : screenplay)
    .slice(0, SCRIPT_LIMITS.maxLines)
    .map(l => ({ ...l, text: l.text.slice(0, SCRIPT_LIMITS.maxLineChars) }));

  const counts = new Map<string, number>();
  for (const l of lines) counts.set(l.character, (counts.get(l.character) ?? 0) + 1);
  const characters = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => c)
    .slice(0, SCRIPT_LIMITS.maxCharacters);

  return { title, characters, lines };
}

/** Validate a script coming back from the client before trusting it server-side. */
export function sanitizeScript(input: unknown): ActiveScript | null {
  if (!input || typeof input !== "object") return null;
  const s = input as Partial<ActiveScript>;
  if (!Array.isArray(s.lines) || typeof s.userCharacter !== "string") return null;
  const lines = s.lines
    .filter((l): l is ScriptLine => !!l && typeof l.character === "string" && typeof l.text === "string" && !!l.text.trim())
    .slice(0, SCRIPT_LIMITS.maxLines)
    .map(l => ({ character: normaliseName(l.character).slice(0, 40), text: l.text.slice(0, SCRIPT_LIMITS.maxLineChars) }));
  const userCharacter = normaliseName(s.userCharacter);
  if (!lines.some(l => l.character === userCharacter)) return null;
  if (!lines.some(l => l.character !== userCharacter)) return null; // need a partner
  const characters = [...new Set(lines.map(l => l.character))];
  return { title: String(s.title ?? "Untitled script").slice(0, 120), characters, lines: mergeConsecutive(lines), userCharacter };
}

/** Partner lines from `from` up to the user's next line. */
export function partnerLinesFrom(script: ActiveScript, from: number): { text: string; next: number } {
  const parts: string[] = [];
  let i = from;
  while (i < script.lines.length && script.lines[i].character !== script.userCharacter) {
    parts.push(script.lines[i].text);
    i++;
  }
  return { text: parts.join(" "), next: i };
}

// Whisper and scripts often disagree on contractions ("I'm" vs "I am") — compare expanded forms
const CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bcan't\b/g, "can not"], [/\bcannot\b/g, "can not"], [/\bwon't\b/g, "will not"], [/\bshan't\b/g, "shall not"],
  [/\b(\w+)n't\b/g, "$1 not"], [/\bi'm\b/g, "i am"], [/\b(\w+)'re\b/g, "$1 are"],
  [/\b(\w+)'ve\b/g, "$1 have"], [/\b(\w+)'ll\b/g, "$1 will"], [/\b(\w+)'d\b/g, "$1 would"],
  [/\b(it|that|there|here|what|who|where|how|he|she)'s\b/g, "$1 is"], [/\blet's\b/g, "let us"],
];

function words(s: string): string[] {
  let t = s.toLowerCase().replace(/[’‘]/g, "'");
  for (const [re, rep] of CONTRACTIONS) t = t.replace(re, rep);
  return t
    .replace(/'/g, "")               // remaining possessives: tom's → toms
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** 0–100 word-level similarity (LCS-based F1) between what was said and the scripted line. */
export function lineAccuracy(said: string, expected: string): number {
  const a = words(said), b = words(expected);
  if (!a.length || !b.length) return 0;
  const dp: number[] = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  const lcs = dp[b.length];
  return Math.round(((2 * lcs) / (a.length + b.length)) * 100);
}
