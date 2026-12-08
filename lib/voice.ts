"use client";
import type { PersonaVoice } from "./scenarios";

// Browsers don't expose a voice's gender, so infer it from well-known voice names
// (macOS / iOS, Windows / Edge, Chrome "Google …", Android).
const MALE = new Set(["rishi","daniel","arthur","oliver","george","ryan","fred","alex","aaron","gordon","lee","reed","ralph","albert",
  "bruce","junior","eddy","grandpa","rocko","david","mark","guy","prabhat","ravi","hemant","thomas","james","william","liam","connor",
  "christopher","eric","roger","steffan","brian","andrew","davis","tony","jason","ryan","william","ken","abeo","mitchell","darren","duncan"]);
const FEMALE = new Set(["isha","veena","lekha","heera","neerja","kalpana","swara","samantha","ava","allison","jenny","aria","zira","susan",
  "hazel","serena","kate","stephanie","martha","libby","sonia","maisie","karen","catherine","natasha","moira","emily","tessa","fiona",
  "victoria","kathy","nicky","shelley","sandy","flo","grandma","linda","michelle","emma","ana","sara","nanami","kyoko","o-ren","ezinne",
  "leah","clara","molly","sonia","annette","elsie","joanna","salli","kimberly","ivy","nicole","olivia","amy","aditi","raveena","zoe"]);

export function voiceGender(v: SpeechSynthesisVoice): "male" | "female" | undefined {
  const n = v.name.toLowerCase();
  if (/\bfemale\b/.test(n)) return "female";
  if (/\bmale\b/.test(n)) return "male";
  if (n === "google us english") return "female";   // Chrome's default US voice is female but unnamed
  for (const word of n.split(/[^a-z-]+/)) {
    if (FEMALE.has(word)) return "female";
    if (MALE.has(word)) return "male";
  }
  return undefined;
}

/**
 * Best available browser voice for a persona, never the wrong gender when avoidable:
 * named match → same locale (right gender, then unknown) → any English voice of the right gender
 * → same locale of unknown gender → nothing (browser default).
 */
export function pickVoice(voices: SpeechSynthesisVoice[], cfg?: PersonaVoice): SpeechSynthesisVoice | undefined {
  if (!cfg || voices.length === 0) return undefined;
  const lang = cfg.lang.toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const english = voices.filter(v => norm(v).startsWith("en"));
  const fits = (v: SpeechSynthesisVoice) => voiceGender(v) !== (cfg.gender === "female" ? "male" : "female");
  const exact = (v: SpeechSynthesisVoice) => voiceGender(v) === cfg.gender;

  for (const name of cfg.preferred) {
    const hit = english.find(v => v.name.includes(name) && fits(v));
    if (hit) return hit;
  }
  const local = <T extends SpeechSynthesisVoice>(list: T[]) => list.find(v => v.localService) ?? list[0];
  const sameLang = english.filter(v => norm(v) === lang);
  return local(sameLang.filter(exact))
      ?? local(english.filter(exact))          // e.g. a female US voice beats a male Indian one for Priya
      ?? local(sameLang.filter(fits))
      ?? local(english.filter(fits));
}

/** Speak a short sample in the persona's browser voice (free — used for previews on Home). */
export function previewVoice(text: string, cfg: PersonaVoice, onEnd?: () => void): void {
  const synth = window.speechSynthesis;
  if (!synth) { onEnd?.(); return; }
  let started = false;
  const go = () => {
    if (started) return;
    started = true;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(synth.getVoices(), cfg);
    if (v) u.voice = v;
    u.lang = v?.lang ?? cfg.lang;
    u.pitch = cfg.pitch;
    u.rate = cfg.rate;
    u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    synth.speak(u);
  };
  // Chrome loads voices lazily on first use
  if (synth.getVoices().length) go();
  else { synth.addEventListener("voiceschanged", go, { once: true }); setTimeout(go, 400); }
}
