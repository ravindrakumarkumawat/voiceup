/** ElevenLabs voice selection — pure, so it can be unit-tested and shared. */
export interface Voice { voice_id: string; name: string; labels?: Record<string, string>; }

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** gender+accent match → gender match → any; persona name picks a stable voice within the matches */
export function chooseVoice(voices: Voice[], gender?: string, accent?: string, persona = ""): Voice | undefined {
  const g = (v: Voice) => (v.labels?.gender ?? "").toLowerCase();
  const a = (v: Voice) => (v.labels?.accent ?? "").toLowerCase();
  const tiers = [
    voices.filter(v => (!gender || g(v) === gender) && accent && a(v).includes(accent)),
    voices.filter(v => gender && g(v) === gender),
    voices,
  ];
  const pool = tiers.find(t => t.length) ?? [];
  return pool.length ? pool[hash(persona) % pool.length] : undefined;
}
