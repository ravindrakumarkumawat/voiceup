/**
 * Original anime-style persona avatars, drawn in-app with DiceBear's "lorelei" style (CC0 1.0).
 * Each persona has a hand-tuned look; the SVG is generated once and cached as a data URI.
 * No network, no API key.
 */
import { createAvatar } from "@dicebear/core";
import * as lorelei from "@dicebear/lorelei";

type Look = { hair: number; hairColor: string; skin: string; eyes: number; mouth: string; brows: number; glasses?: boolean };

const LOOKS: Record<string, Look> = {
  Sakura: { hair: 35, hairColor: "e58fb1", skin: "d9a066", eyes: 5,  mouth: "happy03", brows: 3 },
  Ren:    { hair: 20, hairColor: "1f2a44", skin: "f6dcc4", eyes: 11, mouth: "happy09", brows: 8, glasses: true },
  Aoi:    { hair: 40, hairColor: "4f7fe0", skin: "f6dcc4", eyes: 19, mouth: "happy13", brows: 2 },
  Yuki:   { hair: 16, hairColor: "d5dbe8", skin: "f9e4d4", eyes: 14, mouth: "happy06", brows: 5 },
  Haruto: { hair: 27, hairColor: "3b2418", skin: "f1cfae", eyes: 2,  mouth: "happy01", brows: 10 },
  Mei:    { hair: 21, hairColor: "6d3fa0", skin: "e8b68c", eyes: 9,  mouth: "happy11", brows: 4 },
  Daichi: { hair: 4,  hairColor: "c2410c", skin: "edc3a0", eyes: 8,  mouth: "happy15", brows: 12 },
  Kaede:  { hair: 45, hairColor: "b45309", skin: "a9693e", eyes: 17, mouth: "happy05", brows: 6 },
  Yua:    { hair: 13, hairColor: "23806e", skin: "f6dcc4", eyes: 20, mouth: "happy01", brows: 1 },
  Kaito:  { hair: 39, hairColor: "111111", skin: "6b3f22", eyes: 6,  mouth: "happy02", brows: 9 },
};

const v = (n: number) => `variant${String(n).padStart(2, "0")}` as const;
const cache = new Map<string, string | null>();

/** Data-URI SVG for a persona, or null if they have no illustrated look (falls back to the initial). */
export function avatarUri(name: string): string | null {
  if (cache.has(name)) return cache.get(name)!;
  const l = LOOKS[name];
  const uri = l
    ? createAvatar(lorelei, {
        seed: name,
        hair: [v(l.hair)] as never, hairColor: [l.hairColor], skinColor: [l.skin],
        eyes: [v(l.eyes)] as never, mouth: [l.mouth] as never, eyebrows: [v(l.brows)] as never,
        glassesProbability: l.glasses ? 100 : 0, earringsProbability: 0, beardProbability: 0,
        frecklesProbability: 0, hairAccessoriesProbability: 0,
      }).toDataUri()
    : null;
  cache.set(name, uri);
  return uri;
}

// ── The user's own avatar ─────────────────────────────────────────────────────
// The user picks hairstyle + colours; their LEVEL decides expression, accessories and frame,
// so the avatar visibly grows in confidence as they practise.

export interface UserLook { hair: number; hairColor: string; skin: string }

export const DEFAULT_LOOK: UserLook = { hair: 6, hairColor: "2b2140", skin: "f1cfae" };
export const USER_HAIRS   = [6, 1, 4, 11, 20, 39, 13, 16, 21, 35, 40, 45];
export const HAIR_COLORS  = ["2b2140", "111111", "6b3e26", "c2410c", "e5d7a3", "d5dbe8", "e58fb1", "4f7fe0", "23806e", "6d3fa0"];
export const SKIN_TONES   = ["f9e4d4", "f1cfae", "e8b68c", "c98e5f", "a9693e", "6b3f22"];

/** What each level unlocks — index matches xpToLevel().index */
export const LEVEL_STAGES = [
  { title: "Shy",        unlock: "Where everyone starts",        mouth: "happy17", eyes: 5,  brows: 2 },
  { title: "Warming up", unlock: "A real smile",                  mouth: "happy03", eyes: 9,  brows: 3 },
  { title: "Open",       unlock: "Gold earring + bright eyes",    mouth: "happy09", eyes: 12, brows: 4, earrings: true },
  { title: "Smooth",     unlock: "Shades + a wink",               mouth: "happy05", eyes: 19, brows: 7, earrings: true, shades: true },
  { title: "Legend",     unlock: "Big grin, crown + glow frame",  mouth: "happy11", eyes: 21, brows: 8, earrings: true, crown: true },
] as const;

/** Ring around the avatar, upgraded per level: slate → bronze → silver → gold → brand */
export const LEVEL_FRAMES = [
  "linear-gradient(135deg, #475569, #64748b)",
  "linear-gradient(135deg, #a0522d, #e0a96d)",
  "linear-gradient(135deg, #9ca3af, #f3f4f6)",
  "linear-gradient(135deg, #f59e0b, #fde68a)",
  "linear-gradient(135deg, #8b5cf6, #ec4899, #f59e0b)",
];

const userCache = new Map<string, string>();

export function userAvatarUri(look: UserLook, level: number): string {
  const lv = Math.max(0, Math.min(LEVEL_STAGES.length - 1, level));
  const key = `${look.hair}|${look.hairColor}|${look.skin}|${lv}`;
  const hit = userCache.get(key);
  if (hit) return hit;
  const st = LEVEL_STAGES[lv] as (typeof LEVEL_STAGES)[number] & { earrings?: boolean; shades?: boolean };
  const uri = createAvatar(lorelei, {
    seed: "you",
    hair: [v(look.hair)] as never, hairColor: [look.hairColor], skinColor: [look.skin],
    eyes: [v(st.eyes)] as never, mouth: [st.mouth] as never, eyebrows: [v(st.brows)] as never,
    earrings: ["variant01"], earringsColor: ["f5c542"], earringsProbability: st.earrings ? 100 : 0,
    glasses: ["variant02"], glassesProbability: st.shades ? 100 : 0,
    beardProbability: 0, frecklesProbability: 0, hairAccessoriesProbability: 0,
  }).toDataUri();
  userCache.set(key, uri);
  return uri;
}
