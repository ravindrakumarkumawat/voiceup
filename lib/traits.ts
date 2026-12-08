/**
 * Alter-ego traits — the single list shared by the wizard (/api/alter-egos),
 * session start (/api/sessions), the system prompt and scoring.
 */
import type { AlterEgoTrait } from "./prompt";

export const TRAIT_OPTIONS: AlterEgoTrait[] = [
  { id: "silence_tolerance",     label: "Comfort with silence", description: "Hold silence without filling it" },
  { id: "follow_up_questions",   label: "Follow-up questions",  description: "Ask one specific follow-up per turn" },
  { id: "sentence_completion",   label: "Decisive endings",     description: "Finish sentences without trailing off" },
  { id: "filler_word_reduction", label: "Filler-free speech",   description: "Eliminate um, uh, like, you know" },
  { id: "no_over_explaining",    label: "Conciseness",          description: "Say it once, clearly" },
  { id: "confident_opener",      label: "Opening confidence",   description: "Start strong, no warm-up filler" },
];

/** Keep only known trait ids (max 4), in order, without duplicates. */
export function sanitizeTraitIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const known = new Set(TRAIT_OPTIONS.map(t => t.id));
  return [...new Set(ids.filter((id): id is string => typeof id === "string" && known.has(id)))].slice(0, 4);
}

export function traitsFromIds(ids: string[]): AlterEgoTrait[] {
  return ids.map(id => TRAIT_OPTIONS.find(t => t.id === id)).filter((t): t is AlterEgoTrait => !!t);
}
