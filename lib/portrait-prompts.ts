/**
 * Prompts for AI-painted portraits. Original characters only, in a generic shōnen
 * anime style: no existing series, characters or artists are named.
 * Built server-side from a fixed set of inputs so the endpoint can't be used for arbitrary images.
 */
import type { UserLook } from "./avatars";

const STYLE =
  "Original character, head-and-shoulders portrait, Japanese shonen anime style: bold clean lineart, " +
  "crisp cel shading, vibrant saturated colours, expressive eyes, energetic adventurous feel. " +
  "Centered, facing the viewer, plain soft gradient background. No text, no logo, no watermark, no frame.";

export const PERSONA_PROMPTS: Record<string, string> = {
  Sakura: "Fiery, big-hearted young woman, warm brown skin, long wavy pink hair with a small flower clip, bold cheeky grin, fist raised in a cheer, casual party jacket. Purple background.",
  Ren:    "Cool, aloof rival-type young man, fair skin, messy spiky dark navy hair, rectangular glasses, sharp unimpressed half-smile, neat dark blazer. Blue background.",
  Aoi:    "Shy, gentle young woman, fair skin, blue hair with long side-swept bangs over one eye, blushing hesitant smile, light cardigan. Pink-to-violet background.",
  Yuki:   "Stoic, disciplined young woman, pale skin, straight silver hair tied back, calm piercing grey eyes, crisp tailored coat. Teal background.",
  Haruto: "Loud, energetic underdog young man, light skin, wild spiky brown hair, cloth headband, huge determined grin, thumbs up, sporty jacket. Orange background.",
  Mei:    "Proud, sharp strategist young woman, tan skin, purple hair in a high ponytail, smug raised eyebrow, elegant business suit. Violet-to-cyan background.",
  Daichi: "Hot-headed, stubborn young man, light tan skin, spiky red-orange hair, small scar across the cheek, fierce scowl, gritted teeth, hoodie. Red background.",
  Kaede:  "Energetic hype-mentor young woman, brown skin, auburn hair in a messy bun, beaming encouraging shout, holding a microphone high. Green background.",
  Yua:    "Earnest, loyal young woman, fair skin, teal bob haircut with a hairpin, sincere determined eyes, slightly hurt but kind expression, team jacket. Green-lime background.",
  Kaito:  "Carefree, fearless optimist young man, dark brown skin, short black curly hair, wide easy-going laugh, open shirt collar and loosened tie. Amber-to-pink background.",
};

const HAIR_STYLE: Record<number, string> = {
  1: "short neat", 4: "short spiky", 6: "short tousled", 11: "short swept", 20: "messy spiky", 39: "short curly",
  13: "chin-length bob", 16: "long straight", 21: "long with bangs", 35: "long wavy", 40: "side-swept with long bangs", 45: "messy bun",
};
const HAIR_COLOUR: Record<string, string> = {
  "2b2140": "very dark purple-black", "111111": "jet black", "6b3e26": "chestnut brown", "c2410c": "fiery orange-red",
  "e5d7a3": "blonde", "d5dbe8": "silver-white", "e58fb1": "pink", "4f7fe0": "bright blue", "23806e": "teal", "6d3fa0": "purple",
};
const SKIN: Record<string, string> = {
  f9e4d4: "very fair", f1cfae: "fair", e8b68c: "light tan", c98e5f: "tan", a9693e: "brown", "6b3f22": "deep brown",
};
const STAGE = [
  "shy and a little nervous, small hesitant smile, looking slightly away, plain hoodie, muted slate-grey background",
  "warming up, genuine friendly smile, casual jacket, bronze-toned background",
  "open and confident, bright eyes, wide smile, small gold earring, stylish jacket, silver-toned background",
  "smooth and charismatic, sunglasses pushed down, playful wink, sharp coat, golden background",
  "legendary confidence, huge fearless grin, flowing cape, small golden crown, glowing energy aura, violet-pink-gold background",
];

export function userPrompt(look: UserLook, level: number): string {
  const hair = `${HAIR_STYLE[look.hair] ?? "short"} ${HAIR_COLOUR[look.hairColor] ?? "dark"} hair`;
  const stage = STAGE[Math.max(0, Math.min(STAGE.length - 1, level))];
  return `${STYLE} Young adult hero, ${SKIN[look.skin] ?? "fair"} skin, ${hair}, ${stage}.`;
}

export function personaPrompt(name: string): string | null {
  const p = PERSONA_PROMPTS[name];
  return p ? `${STYLE} ${p}` : null;
}
