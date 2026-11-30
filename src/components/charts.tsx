// Lightweight SVG charts (no chart library): line chart with crosshair
// tooltip + legend, and a sparkline for tiles. Drawn at real pixel width.
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

export const SERIES = ['#257de0', '#f47230', '#00b894'];

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const out: number[] = [];
  for (let v = start; out.length < 12; v += step) {
    out.push(Math.round(v * 1e6) / 1e6);
    if (v >= max - 1e-9) break;
  }
  return out;
}

export interface Series { name: string; color: string; values: (number | null)[]; dashed?: boolean }

export function LineChart({
  series, x, height = 220, format, xFormat = (d) => `D${d}`, refLines = [], title, note,
}: {
  series: Series[];
  x: number[];
  height?: number;
  format: (n: number) => string;
  xFormat?: (d: number) => string;
  refLines?: { value: number; label: string; color?: string }[];
  title?: ReactNode;
  note?: ReactNode;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const narrow = width < 520;
  const padL = narrow ? 52 : 64;
  const padR = series.length <= 2 ? (narrow ? 12 : 64) : 12;
  const padT = 10;
  const padB = 24;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null && Number.isFinite(v)));
  for (const r of refLines) all.push(r.value);
  const n = x.length;
  if (!all.length || n < 2)
    return (
      <div ref={ref} className="grid place-items-center rounded-md border border-dashed border-line text-sm text-muted" style={{ height }}>
        Data appears once the clock is running
      </div>
    );
  const ticks = niceTicks(Math.min(...all), Math.max(...all), narrow ? 3 : 4);
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const W = width - padL - padR;
  const H = height - padT - padB;
  const sx = (i: number) => padL + (i / (n - 1)) * W;
  const sy = (v: number) => padT + H - ((v - y0) / (y1 - y0 || 1)) * H;
  const xTickEvery = Math.max(1, Math.ceil(n / (narrow ? 4 : 7)));
  const path = (vals: (number | null)[]) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const px = e.clientX - r.left;
    setHover(Math.max(0, Math.min(n - 1, Math.round((px / r.width) * (n - 1)))));
  };
  const lastIdx = (vals: (number | null)[]) => {
    for (let i = vals.length - 1; i >= 0; i--) if (vals[i] !== null) return i;
    return -1;
  };

  return (
    <div>
      {(title || series.length > 1) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          {title ? <div className="text-[13px] font-semibold text-ink">{title}</div> : <span />}
          {series.length > 1 && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              {series.map((s) => (
                <span key={s.name} className="inline-flex items-center gap-1.5">
                  <svg width="16" height="6" aria-hidden="true">
                    <line x1="0" y1="3" x2="16" y2="3" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? '4 3' : undefined} strokeLinecap="round" />
                  </svg>
                  {s.name}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      <div ref={ref} className="relative" style={{ height }}>
        <svg width={width} height={height} role="img" aria-label={typeof title === 'string' ? title : 'line chart'}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={sy(t)} y2={sy(t)} stroke={t === 0 && y0 < 0 ? '#9aa0a6' : '#eef0f2'} />
              <text x={padL - 8} y={sy(t) + 4} textAnchor="end" fontSize="11" fill="#6a6d70" className="tabular">
                {format(t)}
              </text>
            </g>
          ))}
          {x.map((d, i) =>
            i % xTickEvery === 0 || i === n - 1 ? (
              <text key={i} x={sx(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize="11" fill="#6a6d70">
                {i === n - 1 || (n - 1 - i) >= xTickEvery * 0.6 ? xFormat(d).replace(/ \(.*\)$/, '').replace(/ \d{4}$/, '') : ''}
              </text>
            ) : null,
          )}
          {refLines.map((r) => (
            <g key={r.label}>
              <line x1={padL} x2={width - padR} y1={sy(r.value)} y2={sy(r.value)} stroke={r.color ?? '#bb0000'} strokeDasharray="5 4" strokeWidth="1.5" />
              <text x={padL + 6} y={sy(r.value) - 5} fontSize="11" fill={r.color ?? '#bb0000'}>
                {r.label}
              </text>
            </g>
          ))}
          {series.map((s) => (
            <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 4' : undefined} />
          ))}
          {series.length <= 2 &&
            series.map((s) => {
              const i = lastIdx(s.values);
              if (i < 0) return null;
              const v = s.values[i] as number;
              return (
                <g key={s.name + 'end'}>
                  <circle cx={sx(i)} cy={sy(v)} r="4" fill={s.color} stroke="#fff" strokeWidth="2" />
                  {!narrow && (
                    <text x={sx(i) + 8} y={sy(v) + 4} fontSize="11" fontWeight="600" fill="#32363a" className="tabular">
                      {format(v)}
                    </text>
                  )}
                </g>
              );
            })}
          {hover !== null && (
            <g pointerEvents="none">
              <line x1={sx(hover)} x2={sx(hover)} y1={padT} y2={padT + H} stroke="#6a6d70" strokeWidth="1" />
              {series.map((s) =>
                s.values[hover] !== null && s.values[hover] !== undefined ? (
                  <circle key={s.name} cx={sx(hover)} cy={sy(s.values[hover] as number)} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />
                ) : null,
              )}
            </g>
          )}
          <rect x={padL} y={padT} width={W} height={H} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-1 z-10 rounded-md border border-line bg-white px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(sx(hover) + 10, 0), width - 170), minWidth: 150 }}
          >
            <div className="mb-0.5 font-medium text-muted">{xFormat(x[hover])}</div>
            {series.map((s) => (
              <div key={s.name} className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <svg width="12" height="4" aria-hidden="true">
                    <line x1="0" y1="2" x2="12" y2="2" stroke={s.color} strokeWidth="2.5" />
                  </svg>
                  {s.name}
                </span>
                <strong className="tabular text-ink">{s.values[hover] === null || s.values[hover] === undefined ? '—' : format(s.values[hover] as number)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
      {note && <div className="mt-1 text-[11px] text-muted">{note}</div>}
    </div>
  );
}

export function Sparkline({ values, color = SERIES[0], height = 34, width = 120 }: { values: number[]; color?: string; height?: number; width?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const sx = (i: number) => 2 + (i / (values.length - 1)) * (width - 6);
  const sy = (v: number) => 3 + (height - 6) * (1 - (v - min) / (max - min || 1));
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join('');
  const last = values[values.length - 1];
  return (
    <svg width={width} height={height} aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={sx(values.length - 1)} cy={sy(last)} r="3" fill={color} stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

/** Horizontal bar row (HTML) – used for aging buckets and score parts */
export function BarRow({ label, value, max, display, color = SERIES[0] }: { label: string; value: number; max: number; display: string; color?: string }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)_6.5rem] items-center gap-3 py-1 text-xs">
      <span className="text-muted">{label}</span>
      <div className="h-3 rounded-r bg-[#f2f3f4]">
        <div className="h-3 rounded-r" style={{ width: `${max > 0 ? Math.max(value > 0 ? 1.5 : 0, (value / max) * 100) : 0}%`, background: color }} />
      </div>
      <span className="tabular text-right font-semibold text-ink">{display}</span>
    </div>
  );
}
