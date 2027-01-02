import React, { useState } from 'react';
import { TrendingUp } from 'lucide-react';

interface CurveDef {
  id: string;
  label: string;
  color: string;
  desc: string;
  fn: (n: number) => number;
}

const CURVES: CurveDef[] = [
  { id: 'o1', label: 'O(1)', color: '#10b981', desc: 'Constant time — hash map lookup or array index.', fn: () => 1 },
  { id: 'ologn', label: 'O(log n)', color: '#22d3ee', desc: 'Logarithmic — binary search halves the range each step.', fn: (n) => Math.log2(Math.max(1, n)) },
  { id: 'on', label: 'O(n)', color: '#818cf8', desc: 'Linear — single loop, linear search, Kadane, sliding window.', fn: (n) => n },
  { id: 'onlogn', label: 'O(n log n)', color: '#a855f7', desc: 'Linearithmic — Merge Sort, Heap Sort, TimSort.', fn: (n) => n * Math.log2(Math.max(1, n)) },
  { id: 'on2', label: 'O(n²)', color: '#f59e0b', desc: 'Quadratic — nested loops, Bubble/Selection/Insertion Sort.', fn: (n) => n * n },
  { id: 'o2n', label: 'O(2ⁿ)', color: '#f43f5e', desc: 'Exponential — naive recursive Fibonacci / subsets (capped safely).', fn: (n) => Math.min(1e6, Math.pow(2, Math.min(n, 20))) },
];

export const ComplexityPlayground: React.FC = () => {
  const [n, setN] = useState(16);
  const [enabled, setEnabled] = useState<string[]>(['o1', 'ologn', 'on', 'onlogn', 'on2']);

  const toggle = (id: string) => {
    setEnabled((prev) =>
      prev.includes(id) ? (prev.length === 1 ? prev : prev.filter((x) => x !== id)) : [...prev, id]
    );
  };

  const width = 460;
  const height = 190;
  const pad = 26;
  const activeCurves = CURVES.filter((c) => enabled.includes(c.id));
  const samples = Array.from({ length: 24 }, (_, i) => Math.max(1, Math.round((n * (i + 1)) / 24)));
  const maxY = Math.max(10, ...activeCurves.map((c) => Math.max(...samples.map(c.fn))));

  const toPath = (fn: (x: number) => number) =>
    samples
      .map((xv, i) => {
        const px = pad + (i / (samples.length - 1)) * (width - pad * 2);
        const py = height - pad - (Math.min(maxY, fn(xv)) / maxY) * (height - pad * 2);
        return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ');

  return (
    <section className="vz2-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 15 }}>
          <TrendingUp size={16} style={{ color: 'var(--accent)' }} /> Complexity Playground
        </strong>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
          <span>Input size <strong>n = {n}</strong></span>
          <input type="range" min={2} max={40} value={n} onChange={(e) => setN(Number(e.target.value))} />
        </label>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0' }}>
        {CURVES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`filter-chip ${enabled.includes(c.id) ? 'active' : ''}`}
            onClick={() => toggle(c.id)}
            style={enabled.includes(c.id) ? { borderColor: c.color, color: c.color } : undefined}
          >
            {c.label}
          </button>
        ))}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxHeight: 220, background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border)' }} role="img" aria-label="Big-O growth curve comparison">
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="var(--border)" />
        <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="var(--border)" />
        {activeCurves.map((c) => (
          <path key={c.id} d={toPath(c.fn)} fill="none" stroke={c.color} strokeWidth="2.4" strokeLinecap="round" />
        ))}
        <text x={width - pad} y={height - 8} textAnchor="end" fill="var(--dim)" fontSize="10" fontFamily="monospace">n = {n}</text>
        <text x={pad + 4} y={pad + 8} fill="var(--dim)" fontSize="10" fontFamily="monospace">ops</text>
      </svg>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 6, marginTop: 10, fontSize: 12 }}>
        {activeCurves.map((c) => (
          <div key={c.id} style={{ padding: '7px 9px', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong style={{ color: c.color }}>{c.label}</strong>
              <span className="mono muted">~{Math.round(c.fn(n)).toLocaleString()}</span>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{c.desc}</div>
          </div>
        ))}
      </div>
      <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
        Mathematical Big-O growth estimates only — actual CPU runtime depends on hardware, cache locality, and constant factors.
      </div>
    </section>
  );
};
