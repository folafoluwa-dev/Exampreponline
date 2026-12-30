'use client';
import { useState } from 'react';
import { fmtDate } from '@/lib/format';

/** Score trend as an SVG area chart, with a data table for screen readers. Plots only the points given. */
export function TrendChart({ points, unit = '%' }: { points: { date: string; averageScore: number }[]; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 240, L = 38, B = 28, T = 16, R = 12;
  const max = unit === '%' ? 100 : Math.max(1, ...points.map((p) => Number(p.averageScore)));
  const x = (i: number) => (points.length === 1 ? (W + L - R) / 2 : L + (i * (W - L - R)) / (points.length - 1));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(Number(p.averageScore))}`).join(' ');
  const every = Math.ceil(points.length / 7);
  const active = hover === null ? null : points[hover];
  return (
    <figure className="chart">
      <div className="chart-tip" aria-live="polite">{active ? `${fmtDate(active.date)}: ${Math.round(active.averageScore)}${unit}` : 'Hover or focus a point for detail'}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Average score over time">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}><line x1={L} x2={W - R} y1={y(max * t)} y2={y(max * t)} className="grid-line" /><text x={L - 8} y={y(max * t) + 4} textAnchor="end">{Math.round(max * t)}</text></g>
        ))}
        {points.length > 1 ? <path d={`${line} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} className="area" /> : null}
        <path d={line} className="line" />
        {points.map((p, i) => (
          <g key={p.date + i}>
            <circle cx={x(i)} cy={y(Number(p.averageScore))} r={hover === i ? 6 : 4} className="dot" tabIndex={0} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} />
            {i % every === 0 ? <text x={x(i)} y={H - 8} textAnchor="middle">{Number.isNaN(Date.parse(p.date)) ? '—' : new Date(p.date).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}</text> : null}
          </g>
        ))}
      </svg>
      <table className="sr-only"><caption>Score trend</caption><tbody>{points.map((p, i) => <tr key={i}><th>{fmtDate(p.date)}</th><td>{Math.round(p.averageScore)}{unit}</td></tr>)}</tbody></table>
    </figure>
  );
}

export function Ring({ value, caption }: { value: number | null | undefined; caption?: string }) {
  const has = value !== null && value !== undefined && Number.isFinite(Number(value));
  const v = has ? Math.max(0, Math.min(100, Number(value))) : 0;
  return (
    <div className="ring" style={{ ['--v' as any]: v }} role="img" aria-label={has ? `${Math.round(v)} percent ${caption || ''}` : 'No score yet'}>
      <div><strong>{has ? `${Math.round(v)}%` : '—'}</strong>{caption ? <small>{caption}</small> : null}</div>
    </div>
  );
}

export function Bars({ items, unit = '%' }: { items: { name: string; value: number; note?: string }[]; unit?: string }) {
  const max = unit === '%' ? 100 : Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="bars">
      {items.map((i) => (
        <li key={i.name}>
          <div><span>{i.name}</span><strong>{Math.round(i.value * 100) / 100}{unit}</strong></div>
          <div className="bar"><span style={{ width: `${Math.max(0, Math.min(100, (i.value / max) * 100))}%` }} data-low={unit === '%' && i.value < 50 ? '' : undefined} /></div>
          {i.note ? <small>{i.note}</small> : null}
        </li>
      ))}
    </ul>
  );
}
