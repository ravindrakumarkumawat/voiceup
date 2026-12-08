"use client";
import { cn } from "@/lib/utils";
import { personaStyle } from "@/lib/persona-style";
import { avatarUri } from "@/lib/avatars";
import { usePortraits, personaPortraitKey } from "@/lib/portraits";

export function PersonaAvatar({ name, size = 40, className, speaking = false }: {
  name: string; size?: number; className?: string; speaking?: boolean;
}) {
  const { from, to } = personaStyle(name);
  const painted = usePortraits(s => s.images[personaPortraitKey(name)]);
  const src = painted ?? avatarUri(name);
  return (
    <div className={cn("relative rounded-full flex items-center justify-center font-bold text-white flex-shrink-0 overflow-hidden", className)}
      style={{
        width: size, height: size, fontSize: size * 0.42,
        background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.4), transparent 50%), linear-gradient(145deg, ${from}, ${to})`,
        boxShadow: speaking ? `0 0 0 3px hsl(var(--background)), 0 0 0 5px ${from}` : undefined,
      }}
      aria-hidden>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" width={size} height={size} className="w-full h-full object-cover" draggable={false} />
        : name[0]}
    </div>
  );
}
