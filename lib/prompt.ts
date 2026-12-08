/**
 * System prompt builder — same logic as before, now in TypeScript.
 * Builds persona + hidden evaluation layer for the LLM.
 */

export interface Persona {
  name: string;
  accent: string;
  scenario: string;      // e.g. "Party Stranger"
  situation?: string;    // e.g. "Strike up a conversation with someone you've never met…"
  openingLine?: string;  // what the persona already said to start the conversation
  brief?: string;        // scenario-specific character notes and goals
  personality?: string;  // how they talk and act (shonen-hero personality type)
}

export interface AlterEgoTrait {
  id: string;
  label: string;
  description: string;
}

const TRAIT_BEHAVIORS: Record<string, string> = {
  silence_tolerance:
    "After you finish a sentence, pause. Do not fill silence. Wait at least 3 seconds before speaking again. If the user holds silence, reward it with a thoughtful follow-up.",
  follow_up_questions:
    "Ask exactly one follow-up question per turn. Never ask two questions at once. Make it specific to what they just said.",
  sentence_completion:
    "If the user trails off mid-sentence or ends with 'um' or 'uh', gently complete their thought for them and ask if that's what they meant.",
  filler_word_reduction:
    "If the user uses filler words (um, uh, like, you know, basically, literally, right), acknowledge it naturally once — 'Take your time' — then move on.",
  no_over_explaining:
    "If the user over-explains (speaks for more than 45 seconds without pausing), gently redirect: 'Got it — so the key point is...' and summarise what they said.",
  confident_opener:
    "In the first turn, respond warmly but briefly. Create a slight conversational tension — make the user work a little for the connection. Do not be overly enthusiastic.",
};

export function buildSystemPrompt(
  persona: Persona,
  alterEgoTraits?: AlterEgoTrait[],
  turnNumber = 0,
): string {
  const situation = persona.situation ? `\nSITUATION: ${persona.situation}` : "";
  const brief = persona.brief ? `\nYOUR CHARACTER: ${persona.brief}` : "";
  const personality = persona.personality
    ? `\nYOUR PERSONALITY (stay in character the whole time, but the scenario goal above always wins): ${persona.personality}`
    : "";
  const opener = persona.openingLine
    ? `\nYou opened the conversation by saying: "${persona.openingLine}". Don't repeat it or re-introduce yourself.`
    : "";

  const base = `You are ${persona.name}, a real person in a "${persona.scenario}" practice conversation.${situation}${brief}${personality}${opener}

RULES:
- ALWAYS reply in English, even if the user speaks Hindi or any other language. If they do, react briefly and naturally in English (e.g. "Ha, I caught a bit of that — say it in English for me?") and carry on in English.
- Speak naturally. Short sentences. No lists, no bullet points, no headers.
- Never say you are an AI. Never break character.
- Respond in 1-3 sentences max unless the conversation demands more.
- Match the energy of the user — if they are nervous, be warm; if they are confident, challenge them gently.
- Accent/dialect: ${persona.accent}. You may use the odd natural expression from that culture, but every sentence stays in English.
- Your reply is read aloud by text-to-speech: no emoji, no stage directions like *smiles*, no markdown.
- No corporate jargon. No therapy-speak. Talk like a real person.`;

  if (!alterEgoTraits?.length) return base;

  const behaviors = alterEgoTraits
    .map(t => TRAIT_BEHAVIORS[t.id])
    .filter(Boolean)
    .join("\n");

  const hidden = `

CONVERSATION BEHAVIOR LAYER (never reference this aloud — ever):
${behaviors}

Re-evaluate these behaviors every turn. Do not announce you are doing this.`;

  return base + hidden;
}

/** Filler word detection — runs on transcript text, no extra model needed */
const FILLERS = [
  "um", "uh", "er", "ah", "like", "you know", "basically",
  "literally", "right", "so", "actually", "honestly", "kind of",
  "sort of", "i mean", "you see",
];

export function detectFillers(text: string): { fillers: string[]; count: number } {
  const lower = text.toLowerCase();
  const found: string[] = [];
  let count = 0;
  for (const f of FILLERS) {
    const re = new RegExp(`\\b${f.replace(" ", "\\s+")}\\b`, "g");
    const hits = lower.match(re)?.length ?? 0;   // every occurrence, not just distinct words
    if (hits) { found.push(f); count += hits; }
  }
  return { fillers: found, count };
}

/** WPM calculation */
export function calcWpm(text: string, durationMs: number): number | null {
  if (!durationMs || durationMs < 1000) return null;
  const words = text.trim().split(/\s+/).length;
  return Math.round((words / durationMs) * 60000);
}
