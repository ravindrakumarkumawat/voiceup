/** Visual identity per persona: avatar + orb gradient (from → to). */
const STYLES: Record<string, { from: string; to: string }> = {
  Kaito:   { from: "#f59e0b", to: "#ec4899" },
  Ren:     { from: "#3b82f6", to: "#6366f1" },
  Aoi:     { from: "#ec4899", to: "#8b5cf6" },
  Yuki:    { from: "#14b8a6", to: "#3b82f6" },
  Haruto:  { from: "#ef4444", to: "#f59e0b" },
  Mei:     { from: "#8b5cf6", to: "#06b6d4" },
  Daichi:  { from: "#f97316", to: "#ef4444" },
  Kaede:   { from: "#22c55e", to: "#14b8a6" },
  Yua:     { from: "#10b981", to: "#84cc16" },
  Sakura:  { from: "#6366f1", to: "#a855f7" },
};
const DEFAULT = { from: "#8b5cf6", to: "#ec4899" };

export function personaStyle(name?: string | null) {
  return (name && STYLES[name]) || DEFAULT;
}
