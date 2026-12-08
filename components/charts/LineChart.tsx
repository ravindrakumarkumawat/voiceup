"use client";
/**
 * Single-series line chart (SVG, no dependencies).
 * Spec: 2px line, ≥8px end marker with 2px surface ring, ~10% area wash, hairline
 * recessive grid, crosshair + tooltip on hover/focus, label only the latest value.
 * Series colour #8B5CF6 validated against the dark card surface (#060e23).
 */
import { useId, useMemo, useRef, useState } from "react";

export interface Point { x: number; y: number | null; label: string; }  // label = tooltip context (date · scenario)

interface Props {
  title: string;
  subtitle?: string;
  unit?: string;
  points: Point[];
  yMin?: number;
  yMax?: number;
  /** Shaded target band, e.g. ideal pace 120–160 wpm */
  band?: { from: number; to: number; label: string };
  format?: (v: number) => string;
}

const SERIES = "#8B5CF6";
const SURFACE = "#060e23";
const W = 320, H = 150, PAD = { t: 12, r: 36, b: 18, l: 30 };

function niceTicks(min: number, max: number, count = 3): number[] {
  const span = max - min || 1;
  const step = Math.pow(10, Math.floor(Math.log10(span / count)));
  const err = span / count / step;
  const nice = step * (err >= 5 ? 10 : err >= 2 ? 5 : err >= 1 ? 2 : 1);
  const out: number[] = [];
  for (let v = Math.ceil(min / nice) * nice; v <= max + 1e-9; v += nice) out.push(+v.toFixed(6));
  return out;
}

export function LineChart({ title, subtitle, unit = "", points, yMin, yMax, band, format = v => `${Math.round(v)}` }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const gradId = useId();

  const valid = points.filter((p): p is Point & { y: number } => p.y !== null);

  const geo = useMemo(() => {
    const ys = valid.map(p => p.y);
    if (band) ys.push(band.from, band.to);
    let lo = yMin ?? Math.min(...ys), hi = yMax ?? Math.max(...ys);
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.08;
    if (yMin === undefined) lo -= pad;
    if (yMax === undefined) hi += pad;
    const n = points.length;
    const x = (i: number) => PAD.l + (n <= 1 ? (W - PAD.l - PAD.r) / 2 : (i / (n - 1)) * (W - PAD.l - PAD.r));
    const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
    return { lo, hi, x, y, ticks: niceTicks(lo, hi) };
  }, [valid, points.length, band, yMin, yMax]);

  if (valid.length === 0) {
    return (
      <figure className="glass p-4">
        <figcaption className="text-sm font-medium">{title}</figcaption>
        <p className="text-xs text-muted-foreground mt-6 mb-4 text-center">No data yet</p>
      </figure>
    );
  }

  const idx = points.map((p, i) => ({ ...p, i })).filter(p => p.y !== null) as Array<Point & { y: number; i: number }>;
  const path = idx.map((p, k) => `${k ? "L" : "M"}${geo.x(p.i).toFixed(1)},${geo.y(p.y).toFixed(1)}`).join(" ");
  const area = `${path} L${geo.x(idx[idx.length - 1].i).toFixed(1)},${H - PAD.b} L${geo.x(idx[0].i).toFixed(1)},${H - PAD.b} Z`;
  const last = idx[idx.length - 1];
  const hp = hover !== null ? idx.find(p => p.i === hover) ?? null : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    // Snap to the nearest point with data
    let best = idx[0];
    for (const p of idx) if (Math.abs(geo.x(p.i) - px) < Math.abs(geo.x(best.i) - px)) best = p;
    setHover(best.i);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const k = hp ? idx.indexOf(hp) : idx.length - 1;
    const next = idx[Math.max(0, Math.min(idx.length - 1, k + (e.key === "ArrowRight" ? 1 : -1)))];
    setHover(next.i);
  };

  return (
    <figure className="glass p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <figcaption className="text-sm font-medium">{title}</figcaption>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <button onClick={() => setShowTable(t => !t)} className="text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline">
          {showTable ? "Chart" : "Table"}
        </button>
      </div>

      {showTable ? (
        <div className="max-h-40 overflow-y-auto text-xs">
          <table className="w-full">
            <thead className="text-muted-foreground"><tr><th className="text-left font-normal py-1">Session</th><th className="text-right font-normal">{title}</th></tr></thead>
            <tbody>
              {[...idx].reverse().map(p => (
                <tr key={p.i} className="border-t border-border/50">
                  <td className="py-1 text-muted-foreground">{p.label}</td>
                  <td className="text-right font-mono">{format(p.y)}{unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto touch-none outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            role="img" aria-label={`${title}: latest ${format(last.y)}${unit}`} tabIndex={0}
            onPointerMove={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)}>
            <defs>
              <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={SERIES} stopOpacity="0.12" />
                <stop offset="1" stopColor={SERIES} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Target band */}
            {band && (
              <g>
                <rect x={PAD.l} width={W - PAD.l - PAD.r}
                  y={geo.y(Math.min(band.to, geo.hi))} height={Math.max(0, geo.y(Math.max(band.from, geo.lo)) - geo.y(Math.min(band.to, geo.hi)))}
                  fill="hsl(215 27% 16%)" opacity="0.6" />
                <text x={W - PAD.r - 2} y={geo.y(Math.min(band.to, geo.hi)) + 9} textAnchor="end" fontSize="8" fill="hsl(215 20% 65%)">{band.label}</text>
              </g>
            )}

            {/* Grid + y ticks */}
            {geo.ticks.map(t => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={geo.y(t)} y2={geo.y(t)} stroke="hsl(215 27% 16%)" strokeWidth="1" />
                <text x={PAD.l - 4} y={geo.y(t) + 3} textAnchor="end" fontSize="8" fill="hsl(215 20% 65%)">{format(t)}</text>
              </g>
            ))}

            {idx.length > 1 && <path d={area} fill={`url(#${gradId})`} />}
            {idx.length > 1 && <path d={path} fill="none" stroke={SERIES} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}

            {/* Latest value: end marker + direct label */}
            <circle cx={geo.x(last.i)} cy={geo.y(last.y)} r="4" fill={SERIES} stroke={SURFACE} strokeWidth="2" />
            <text x={geo.x(last.i) + 7} y={geo.y(last.y) + 3} fontSize="9" fontWeight="600" fill="hsl(213 31% 91%)">{format(last.y)}</text>

            {/* Crosshair */}
            {hp && (
              <g pointerEvents="none">
                <line x1={geo.x(hp.i)} x2={geo.x(hp.i)} y1={PAD.t} y2={H - PAD.b} stroke="hsl(215 20% 65%)" strokeWidth="1" opacity="0.5" />
                <circle cx={geo.x(hp.i)} cy={geo.y(hp.y)} r="4.5" fill={SERIES} stroke={SURFACE} strokeWidth="2" />
              </g>
            )}
          </svg>

          {hp && (
            <div className="pointer-events-none absolute top-0 glass px-2.5 py-1.5 text-xs whitespace-nowrap"
              style={{
                left: `${(geo.x(hp.i) / W) * 100}%`,
                transform: geo.x(hp.i) > W / 2 ? "translateX(calc(-100% - 8px))" : "translateX(8px)",
              }}>
              <p className="font-semibold font-mono">{format(hp.y)}{unit}</p>
              <p className="text-muted-foreground">{hp.label}</p>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
