"use client";
import { Lock, Check } from "lucide-react";
import { useStore } from "@/store";
import { cn, xpToLevel, LEVEL_MIN_XP } from "@/lib/utils";
import { USER_HAIRS, HAIR_COLORS, SKIN_TONES, LEVEL_STAGES } from "@/lib/avatars";
import { UserAvatar } from "@/components/ui/UserAvatar";

const LEVEL_NAMES = ["Wallflower", "Small Talker", "Conversationalist", "Smooth Talker", "Silver Tongue"];

/** Customise your look + see how your avatar evolves with each level. */
export function AvatarStudio() {
  const { avatarLook: look, setAvatarLook, totalXp } = useStore();
  const lv = xpToLevel(totalXp).index;

  return (
    <div className="flex flex-col gap-5">
      {/* Evolution path */}
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Your avatar grows with you</p>
        <ol className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {LEVEL_STAGES.map((st, i) => {
            const unlocked = i <= lv;
            return (
              <li key={i} className={cn("flex flex-col items-center text-center gap-1.5 rounded-2xl px-1 pt-4 pb-3 border",
                i === lv ? "border-primary/50 bg-primary/10" : "border-white/5 bg-white/[0.02]")}>
                <span className={cn("relative", !unlocked && "grayscale opacity-40")}>
                  <UserAvatar size={44} level={i} />
                  {!unlocked && <Lock className="absolute inset-0 m-auto w-4 h-4 text-white" />}
                </span>
                <p className="text-[11px] font-semibold leading-tight hidden sm:block">{LEVEL_NAMES[i]}</p>
                <p className="text-[11px] font-semibold leading-tight sm:hidden" title={LEVEL_NAMES[i]}>Lv {i + 1}</p>
                <p className="text-[10px] text-muted-foreground leading-tight hidden sm:block">
                  {unlocked ? st.unlock : `${LEVEL_MIN_XP[i]} XP`}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Hairstyle */}
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Hairstyle</p>
        <div className="flex flex-wrap gap-2">
          {USER_HAIRS.map(h => (
            <button key={h} onClick={() => setAvatarLook({ ...look, hair: h })} aria-label={`Hairstyle ${h}`} aria-pressed={look.hair === h}
              className={cn("rounded-full p-0.5 transition-all", look.hair === h ? "ring-2 ring-pink-400 scale-105" : "opacity-70 hover:opacity-100")}>
              <UserAvatar size={44} level={0} look={{ ...look, hair: h }} />
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <Swatches label="Hair colour" values={HAIR_COLORS} value={look.hairColor} onPick={c => setAvatarLook({ ...look, hairColor: c })} />
        <Swatches label="Skin tone" values={SKIN_TONES} value={look.skin} onPick={c => setAvatarLook({ ...look, skin: c })} />
      </div>
    </div>
  );
}

function Swatches({ label, values, value, onPick }: { label: string; values: readonly string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">{label}</p>
      <div className="flex flex-wrap gap-2">
        {values.map(c => (
          <button key={c} onClick={() => onPick(c)} aria-label={`${label} #${c}`} aria-pressed={value === c}
            className={cn("w-8 h-8 rounded-full border border-white/15 flex items-center justify-center transition-transform",
              value === c ? "ring-2 ring-pink-400 ring-offset-2 ring-offset-background scale-110" : "hover:scale-110")}
            style={{ background: `#${c}` }}>
            {value === c && <Check className="w-4 h-4 mix-blend-difference text-white" />}
          </button>
        ))}
      </div>
    </div>
  );
}
