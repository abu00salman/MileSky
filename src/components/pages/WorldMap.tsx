"use client";
import world from "@/data/world-land.json";
import { useI18n } from "@/components/providers";
import type { DestinationSummary } from "@/lib/engine/explore";
import { formatNumber } from "@/lib/i18n/format";

/** Equirectangular world map (viewBox 0 0 360 180) with origin → destination arcs. */
export function WorldMap({ origins, destinations, onPick, selected }: { origins: { code: string; lat: number; lon: number }[]; destinations: DestinationSummary[]; onPick: (code: string) => void; selected: string | null }) {
  const { locale, t } = useI18n();
  const x = (lon: number) => lon + 180;
  const y = (lat: number) => 90 - lat;
  const o = origins[0];
  return (
    <figure className="card overflow-hidden p-2">
      <svg viewBox="0 0 360 180" className="h-auto w-full" role="group" aria-label={t.explore.map}>
        <rect width="360" height="180" className="fill-[var(--surface-2)]" />
        <path d={(world as { d: string }).d} className="fill-[var(--surface)] stroke-[var(--border)]" strokeWidth={0.3} />
        {o &&
          destinations.map((d) => {
            const x1 = x(o.lon), y1 = y(o.lat), x2 = x(d.lon), y2 = y(d.lat);
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - Math.min(30, Math.hypot(x2 - x1, y2 - y1) / 4);
            return <path key={`a-${d.code}`} d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} fill="none" stroke="#48B9FF" strokeOpacity={selected && selected !== d.code ? 0.2 : 0.7} strokeWidth={0.5} />;
          })}
        {origins.map((p) => (
          <circle key={p.code} cx={x(p.lon)} cy={y(p.lat)} r={1.8} className="fill-[var(--color-navy)] dark:fill-[var(--color-sky)]" />
        ))}
        {destinations.map((d) => (
          <g key={d.code} role="button" tabIndex={0} aria-label={`${locale === "ar" ? (d.cityAr ?? d.city) : d.city} (${d.code}) ${d.minMiles != null ? formatNumber(d.minMiles, locale) : t.common.unknown} ${t.common.miles}`}
            onClick={() => onPick(d.code)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onPick(d.code)} className="cursor-pointer focus:outline-none">
            <circle cx={x(d.lon)} cy={y(d.lat)} r={selected === d.code ? 3 : 2} fill={d.isDemo ? "#8f4f00" : "#1b7048"} stroke="#fff" strokeWidth={0.5} />
          </g>
        ))}
      </svg>
      <figcaption className="px-2 pb-1 pt-2 text-xs text-muted">Natural Earth · {t.explore.map}</figcaption>
    </figure>
  );
}
