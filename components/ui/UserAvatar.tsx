"use client";
import { useEffect, useState } from "react";
import { Crown } from "lucide-react";
import { useStore } from "@/store";
import { cn, xpToLevel } from "@/lib/utils";
import { userAvatarUri, LEVEL_FRAMES, DEFAULT_LOOK, type UserLook } from "@/lib/avatars";
import { usePortraits, userPortraitKey } from "@/lib/portraits";

/**
 * The user's avatar. Expression, accessories and frame come from their level,
 * so it evolves as they practise. Pass `level` / `look` to preview other stages.
 */
export function UserAvatar({ size = 32, level, look, badge = false, className }: {
  size?: number; level?: number; look?: UserLook; badge?: boolean; className?: string;
}) {
  const totalXp = useStore(s => s.totalXp);
  const stored  = useStore(s => s.avatarLook);
  // Saved look/XP live in localStorage: render the default on the server and first paint, then the real one
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const lv = level ?? (mounted ? xpToLevel(totalXp).index : 0);
  const useLook = look ?? (mounted ? stored : DEFAULT_LOOK);
  const painted = usePortraits(s => (mounted ? s.images[userPortraitKey(useLook, lv)] : undefined));
  const ring = Math.max(2, Math.round(size / 18));
  const showCrown = lv >= 4 && size >= 28;

  return (
    <span className={cn("relative inline-flex flex-shrink-0", className)} style={{ width: size, height: size }} aria-hidden>
      <span className={cn("absolute inset-0 rounded-full", lv >= 4 && "shadow-[0_0_18px_-2px_rgba(236,72,153,0.7)]")}
        style={{ background: LEVEL_FRAMES[lv] }} />
      <span className="absolute rounded-full overflow-hidden bg-gradient-to-br from-slate-700 to-slate-900" style={{ inset: ring }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={painted ?? userAvatarUri(useLook, lv)} alt="" className="w-full h-full object-cover" draggable={false} />
      </span>
      {showCrown && (
        <Crown className="absolute left-1/2 -translate-x-1/2 text-amber-300 drop-shadow"
          style={{ top: -size * 0.28, width: size * 0.42, height: size * 0.42 }} fill="currentColor" />
      )}
      {badge && (
        <span className="absolute -bottom-1 -right-1 rounded-full text-[10px] font-black text-white flex items-center justify-center border-2 border-background"
          style={{ width: Math.max(18, size * 0.32), height: Math.max(18, size * 0.32), background: LEVEL_FRAMES[lv] }}>
          {lv + 1}
        </span>
      )}
    </span>
  );
}
