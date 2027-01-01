import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

export type Phase3LabKey = 'dp-knapsack' | 'dp-edit' | 'bt-nqueens' | 'str-kmp';

// Pure helper: build KMP LPS array
function buildLps(pattern: string): number[] {
  const lps = new Array<number>(pattern.length).fill(0);
  let len = 0;
  for (let i = 1; i < pattern.length; ) {
    if (pattern[i] === pattern[len]) {
      lps[i++] = ++len;
    } else if (len > 0) {
      len = lps[len - 1];
    } else {
      lps[i++] = 0;
    }
  }
  return lps;
}

export const VisualizerPhase3Labs: React.FC<{ lab: Phase3LabKey }> = ({ lab }) => {
  // ---------------- 0/1 Knapsack ----------------
  const [ksWeightsRaw, setKsWeightsRaw] = useState('1, 3, 4, 5');
  const [ksValuesRaw, setKsValuesRaw] = useState('1, 4, 5, 7');
  const [ksCap, setKsCap] = useState(7);
  const [ksSelCell, setKsSelCell] = useState<[number, number] | null>(null);

  const ksData = useMemo(() => {
    const wt = ksWeightsRaw.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x) && x > 0).map(Math.round).slice(0, 8);
    const val = ksValuesRaw.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x) && x >= 0).map(Math.round).slice(0, 8);
    const n = Math.min(wt.length, val.length);
    const W = Math.max(1, Math.min(12, Math.round(ksCap)));
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(W + 1).fill(0));
    for (let i = 1; i <= n; i++) {
      for (let w = 0; w <= W; w++) {
        dp[i][w] = dp[i - 1][w];
        if (wt[i - 1] <= w) {
          dp[i][w] = Math.max(dp[i][w], val[i - 1] + dp[i - 1][w - wt[i - 1]]);
        }
      }
    }
    const chosen: number[] = [];
    let rem = W;
    for (let i = n; i >= 1; i--) {
      if (dp[i][rem] !== dp[i - 1][rem]) {
        chosen.push(i - 1);
        rem -= wt[i - 1];
      }
    }
    chosen.reverse();
    return { wt: wt.slice(0, n), val: val.slice(0, n), n, W, dp, maxVal: dp[n][W], chosen };
  }, [ksWeightsRaw, ksValuesRaw, ksCap]);

  // ---------------- Edit Distance ----------------
  const [edA, setEdA] = useState('KITTEN');
  const [edB, setEdB] = useState('SITTING');
  const edData = useMemo(() => {
    const a = edA.slice(0, 10);
    const b = edB.slice(0, 10);
    const m = a.length, n = b.length;
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] =
          a[i - 1] === b[j - 1]
            ? dp[i - 1][j - 1]
            : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return { a, b, dp, dist: dp[m][n] };
  }, [edA, edB]);

  // ---------------- N-Queens Backtracking ----------------
  const [nqSize, setNqSize] = useState(4);
  const [nqSolIdx, setNqSolIdx] = useState(0);
  const nqData = useMemo(() => {
    const N = Math.max(4, Math.min(8, nqSize));
    const solutions: number[][] = [];
    const cols = new Set<number>();
    const d1 = new Set<number>();
    const d2 = new Set<number>();
    const board: number[] = new Array(N).fill(-1);
    let backtracks = 0;
    const solve = (r: number) => {
      if (r === N) {
        solutions.push(board.slice());
        return;
      }
      for (let c = 0; c < N; c++) {
        if (cols.has(c) || d1.has(r - c) || d2.has(r + c)) continue;
        board[r] = c;
        cols.add(c); d1.add(r - c); d2.add(r + c);
        solve(r + 1);
        board[r] = -1;
        cols.delete(c); d1.delete(r - c); d2.delete(r + c);
        backtracks++;
      }
    };
    solve(0);
    return { N, solutions, backtracks };
  }, [nqSize]);

  // ---------------- KMP vs Naive Pattern Matching ----------------
  const [kmpText, setKmpText] = useState('ABABDABACDABABCABAB');
  const [kmpPat, setKmpPat] = useState('ABABCABAB');
  const [kmpStep, setKmpStep] = useState(0);

  const kmpData = useMemo(() => {
    const text = kmpText;
    const pat = kmpPat;
    if (!pat || !text) return { lps: [], matches: [], kmpComps: 0, naiveComps: 0, frames: [] as Array<{ i: number; j: number; ok: boolean; msg: string }> };
    const lps = buildLps(pat);
    const frames: Array<{ i: number; j: number; ok: boolean; msg: string }> = [];
    const matches: number[] = [];
    let i = 0, j = 0, kmpComps = 0;
    while (i < text.length) {
      kmpComps++;
      const ok = text[i] === pat[j];
      frames.push({
        i,
        j,
        ok,
        msg: ok ? `Match text[${i}]='${text[i]}' == pat[${j}]` : `Mismatch text[${i}]='${text[i]}' != pat[${j}]='${pat[j]}'`,
      });
      if (ok) {
        i++; j++;
        if (j === pat.length) {
          matches.push(i - j);
          j = lps[j - 1];
        }
      } else if (j > 0) {
        j = lps[j - 1];
      } else {
        i++;
      }
      if (frames.length >= 250) break;
    }
    let naiveComps = 0;
    for (let s = 0; s <= text.length - pat.length; s++) {
      for (let k = 0; k < pat.length; k++) {
        naiveComps++;
        if (text[s + k] !== pat[k]) break;
      }
    }
    return { lps, matches, kmpComps, naiveComps, frames };
  }, [kmpText, kmpPat]);

  // ---------------- 0/1 KNAPSACK ----------------
  if (lab === 'dp-knapsack') {
    const sel = ksSelCell;
    const depA = sel && sel[0] > 0 ? `${sel[0] - 1},${sel[1]}` : null;
    const depB = sel && sel[0] > 0 && ksData.wt[sel[0] - 1] <= sel[1] ? `${sel[0] - 1},${sel[1] - ksData.wt[sel[0] - 1]}` : null;
    return (
      <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0 }}>0/1 Knapsack (2D DP Table + Reconstruction)</h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
              Click any table cell to highlight its dependency cells and recurrence formula.
            </p>
          </div>
          <span className="lang-pill">Max Value: {ksData.maxVal}</span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Weights: <input className="input mono" style={{ width: 130 }} value={ksWeightsRaw} onChange={(e) => { setKsWeightsRaw(e.target.value); setKsSelCell(null); }} />
          </label>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Values: <input className="input mono" style={{ width: 130 }} value={ksValuesRaw} onChange={(e) => { setKsValuesRaw(e.target.value); setKsSelCell(null); }} />
          </label>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Capacity: <input type="number" min={1} max={12} className="input mono" style={{ width: 64 }} value={ksCap} onChange={(e) => { setKsCap(Number(e.target.value) || 7); setKsSelCell(null); }} />
          </label>
        </div>

        <div className="vz2-dp-wrap">
          <table className="vz2-dp-table">
            <thead>
              <tr>
                <th>Item \ Cap</th>
                {Array.from({ length: ksData.W + 1 }, (_, w) => <th key={w}>w={w}</th>)}
              </tr>
            </thead>
            <tbody>
              {ksData.dp.map((row, i) => (
                <tr key={i}>
                  <th>{i === 0 ? 'None' : `#${i} (w=${ksData.wt[i - 1]}, v=${ksData.val[i - 1]})`}</th>
                  {row.map((val, w) => {
                    const key = `${i},${w}`;
                    const isSel = sel && sel[0] === i && sel[1] === w;
                    const isDep = key === depA || key === depB;
                    return (
                      <td
                        key={w}
                        className={`${isSel ? 'dp-active' : isDep ? 'dp-dep' : ''} ${i === ksData.n && w === ksData.W ? 'dp-ans' : ''}`}
                        onClick={() => setKsSelCell([i, w])}
                        style={{ cursor: 'pointer' }}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {sel && sel[0] > 0 && (
          <div style={{ fontSize: 12.5, fontFamily: 'var(--mono)', color: 'var(--muted)' }}>
            dp[{sel[0]}][{sel[1]}] = max(skip={ksData.dp[sel[0] - 1][sel[1]]}
            {ksData.wt[sel[0] - 1] <= sel[1]
              ? `, take=${ksData.val[sel[0] - 1]} + ${ksData.dp[sel[0] - 1][sel[1] - ksData.wt[sel[0] - 1]]}`
              : ', item too heavy'}
            ) = <strong>{ksData.dp[sel[0]][sel[1]]}</strong>
          </div>
        )}
        <div style={{ fontSize: 12.5 }}>
          <strong>Reconstructed optimal items:</strong>{' '}
          {ksData.chosen.length === 0
            ? 'None fit'
            : ksData.chosen.map((idx) => `Item #${idx + 1} (w=${ksData.wt[idx]}, v=${ksData.val[idx]})`).join(' + ')}
        </div>
      </div>
    );
  }

  // ---------------- EDIT DISTANCE ----------------
  if (lab === 'dp-edit') {
    return (
      <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0 }}>Edit Distance (Levenshtein 2D DP)</h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
              Minimum insert, delete, or replace operations to transform String 1 into String 2.
            </p>
          </div>
          <span className="lang-pill">Min Edits: {edData.dist}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: 12 }}>String 1: <input className="input mono" style={{ width: 140 }} value={edA} onChange={(e) => setEdA(e.target.value)} maxLength={10} /></label>
          <label style={{ fontSize: 12 }}>String 2: <input className="input mono" style={{ width: 140 }} value={edB} onChange={(e) => setEdB(e.target.value)} maxLength={10} /></label>
        </div>
        <div className="vz2-dp-wrap">
          <table className="vz2-dp-table">
            <thead>
              <tr>
                <th></th>
                <th>∅</th>
                {edData.b.split('').map((ch, j) => <th key={j}>{ch}</th>)}
              </tr>
            </thead>
            <tbody>
              {edData.dp.map((row, i) => (
                <tr key={i}>
                  <th>{i === 0 ? '∅' : edData.a[i - 1]}</th>
                  {row.map((v, j) => (
                    <td key={j} className={i === edData.a.length && j === edData.b.length ? 'dp-ans' : ''}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ---------------- N-QUEENS ----------------
  if (lab === 'bt-nqueens') {
    const safeSolIdx = Math.min(nqSolIdx, Math.max(0, nqData.solutions.length - 1));
    const board = nqData.solutions[safeSolIdx] ?? [];
    return (
      <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0 }}>N-Queens Backtracking Solver</h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
              Real backtracking search finding every valid placement for N = 4..8 queens.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <span className="lang-pill">{nqData.solutions.length} Solutions</span>
            <span className="lang-pill">{nqData.backtracks.toLocaleString()} Backtracks</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Board N:
            <select className="input sm-select" value={nqSize} onChange={(e) => { setNqSize(Number(e.target.value)); setNqSolIdx(0); }}>
              {[4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} × {n}</option>)}
            </select>
          </label>
          <button type="button" className="btn sm" disabled={safeSolIdx === 0} onClick={() => setNqSolIdx((i) => Math.max(0, i - 1))}>
            <ChevronLeft size={13} /> Prev
          </button>
          <span className="mono" style={{ fontSize: 12 }}>Solution {safeSolIdx + 1} / {nqData.solutions.length}</span>
          <button type="button" className="btn sm" disabled={safeSolIdx >= nqData.solutions.length - 1} onClick={() => setNqSolIdx((i) => Math.min(nqData.solutions.length - 1, i + 1))}>
            Next <ChevronRight size={13} />
          </button>
        </div>

        <div className="vz2-nq-board" style={{ gridTemplateColumns: `repeat(${nqData.N}, 40px)` }}>
          {Array.from({ length: nqData.N }, (_, r) =>
            Array.from({ length: nqData.N }, (_, c) => {
              const hasQ = board[r] === c;
              const dark = (r + c) % 2 === 1;
              return (
                <div key={`${r}-${c}`} className={`vz2-nq-cell ${dark ? 'dark' : 'light'} ${hasQ ? 'has-q' : ''}`}>
                  {hasQ ? '♛' : ''}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ---------------- KMP STRING MATCHING ----------------
  const curF = kmpData.frames[Math.min(kmpStep, Math.max(0, kmpData.frames.length - 1))];
  return (
    <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>KMP vs Naive String Pattern Matching</h3>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
            Computes the Longest Prefix Suffix (LPS) table and steps through every character comparison.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <span className="lang-pill">KMP Comps: {kmpData.kmpComps}</span>
          <span className="lang-pill">Naive Comps: {kmpData.naiveComps}</span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontSize: 12 }}>Text: <input className="input mono" style={{ width: 220 }} value={kmpText} onChange={(e) => { setKmpText(e.target.value); setKmpStep(0); }} /></label>
        <label style={{ fontSize: 12 }}>Pattern: <input className="input mono" style={{ width: 150 }} value={kmpPat} onChange={(e) => { setKmpPat(e.target.value); setKmpStep(0); }} /></label>
        <button type="button" className="btn sm" disabled={kmpStep === 0} onClick={() => setKmpStep((s) => Math.max(0, s - 1))}><ChevronLeft size={13} /></button>
        <span className="mono" style={{ fontSize: 12 }}>Step {kmpData.frames.length ? kmpStep + 1 : 0}/{kmpData.frames.length}</span>
        <button type="button" className="btn sm" disabled={kmpStep >= kmpData.frames.length - 1} onClick={() => setKmpStep((s) => Math.min(kmpData.frames.length - 1, s + 1))}><ChevronRight size={13} /></button>
        <button type="button" className="btn sm" onClick={() => setKmpStep(0)}><RotateCcw size={13} /></button>
      </div>

      <div style={{ fontSize: 12.5 }}>
        <strong>Matches found at indices:</strong> [{kmpData.matches.join(', ') || 'none'}] ·{' '}
        <span className="muted">LPS table: [{kmpData.lps.join(', ')}]</span>
      </div>

      <div style={{ overflowX: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="vz2-str-row">
          {kmpText.split('').map((ch, idx) => {
            const isActive = curF?.i === idx;
            const inMatch = kmpData.matches.some((m) => idx >= m && idx < m + kmpPat.length);
            return (
              <div key={idx} className={`vz2-str-tile ${isActive ? (curF?.ok ? 'ok' : 'bad') : inMatch ? 'match' : ''}`}>
                <strong>{ch}</strong>
                <span>{idx}</span>
              </div>
            );
          })}
        </div>
        {curF && (
          <div style={{ fontSize: 12.5, color: curF.ok ? '#22c55e' : '#f87171' }}>
            {curF.msg}
          </div>
        )}
      </div>
    </div>
  );
};
