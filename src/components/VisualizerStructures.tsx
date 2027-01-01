import React, { useMemo, useState } from 'react';
import { ArrowRight, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { VisualizerPhase2Labs, type Phase2LabKey } from './VisualizerPhase2Labs';
import { VisualizerPhase3Labs, type Phase3LabKey } from './VisualizerPhase3Labs';

type LabKey = 'stack' | 'queue' | 'linked-list' | 'bst' | 'dp-coin' | 'dp-lcs' | 'recursion-fib' | 'dijkstra' | Phase2LabKey | Phase3LabKey;

interface BstNode {
  val: number;
  left: BstNode | null;
  right: BstNode | null;
}

function insertBst(root: BstNode | null, val: number): BstNode {
  if (!root) return { val, left: null, right: null };
  if (val < root.val) return { ...root, left: insertBst(root.left, val) };
  if (val > root.val) return { ...root, right: insertBst(root.right, val) };
  return root;
}

function layoutBst(
  node: BstNode | null,
  x: number,
  y: number,
  dx: number,
  nodes: Array<{ val: number; x: number; y: number }>,
  edges: Array<{ x1: number; y1: number; x2: number; y2: number }>
) {
  if (!node) return;
  nodes.push({ val: node.val, x, y });
  if (node.left) {
    edges.push({ x1: x, y1: y, x2: x - dx, y2: y + 58 });
    layoutBst(node.left, x - dx, y + 58, Math.max(28, dx * 0.55), nodes, edges);
  }
  if (node.right) {
    edges.push({ x1: x, y1: y, x2: x + dx, y2: y + 58 });
    layoutBst(node.right, x + dx, y + 58, Math.max(28, dx * 0.55), nodes, edges);
  }
}

export const VisualizerStructures: React.FC = () => {
  const [lab, setLab] = useState<LabKey>('stack');

  // Stack / Queue / Linked List state
  const [valInput, setValInput] = useState('42');
  const [stack, setStack] = useState<number[]>([12, 27, 38]);
  const [queue, setQueue] = useState<number[]>([10, 20, 30]);
  const [list, setList] = useState<number[]>([5, 14, 29, 41]);
  const [dsNote, setDsNote] = useState('Ready — try pushing, popping, or inserting nodes.');

  // BST state
  const [bstValues, setBstValues] = useState<number[]>([50, 30, 70, 20, 40, 60, 80]);
  const [bstPath, setBstPath] = useState<number[]>([]);
  const [bstMsg, setBstMsg] = useState('Insert or search any integer.');

  // DP Coin Change state
  const [coinTarget, setCoinTarget] = useState(11);
  const [coinsRaw, setCoinsRaw] = useState('1, 2, 5');

  // DP LCS state
  const [lcsA, setLcsA] = useState('ABCDE');
  const [lcsB, setLcsB] = useState('ACE');

  // Recursion Fibonacci state
  const [fibN, setFibN] = useState(5);
  const [fibMemo, setFibMemo] = useState(true);

  // Dijkstra weighted graph state
  const djNodes = useMemo(
    () => [
      { id: 'A', x: 75, y: 120 },
      { id: 'B', x: 205, y: 48 },
      { id: 'C', x: 205, y: 192 },
      { id: 'D', x: 350, y: 48 },
      { id: 'E', x: 350, y: 192 },
      { id: 'F', x: 465, y: 120 },
    ],
    []
  );
  const djEdges = useMemo(
    () =>
      [
        ['A', 'B', 4],
        ['A', 'C', 2],
        ['C', 'B', 1],
        ['B', 'D', 5],
        ['C', 'D', 8],
        ['C', 'E', 10],
        ['D', 'E', 2],
        ['D', 'F', 6],
        ['E', 'F', 3],
      ] as Array<[string, string, number]>,
    []
  );
  const [djStep, setDjStep] = useState(0);

  const djTrace = useMemo(() => {
    const dist: Record<string, number> = { A: 0, B: Infinity, C: Infinity, D: Infinity, E: Infinity, F: Infinity };
    const vis = new Set<string>();
    const frames: Array<{ cur: string | null; dist: Record<string, number>; visited: string[]; msg: string }> = [
      { cur: null, dist: { ...dist }, visited: [], msg: 'Init: dist[A] = 0, all other vertices = ∞.' },
    ];
    for (let iter = 0; iter < djNodes.length; iter++) {
      let best: string | null = null;
      for (const n of djNodes) {
        if (!vis.has(n.id) && (best === null || dist[n.id] < dist[best])) best = n.id;
      }
      if (!best || dist[best] === Infinity) break;
      vis.add(best);
      const updates: string[] = [];
      for (const [u, v, w] of djEdges) {
        if (u === best && !vis.has(v) && dist[u] + w < dist[v]) {
          dist[v] = dist[u] + w;
          updates.push(`${v}=${dist[v]}`);
        } else if (v === best && !vis.has(u) && dist[v] + w < dist[u]) {
          dist[u] = dist[v] + w;
          updates.push(`${u}=${dist[u]}`);
        }
      }
      frames.push({
        cur: best,
        dist: { ...dist },
        visited: [...vis],
        msg: `Settled ${best} (dist=${dist[best]})${updates.length ? ` → relaxed ${updates.join(', ')}` : ' → no shorter neighbors'}.`,
      });
    }
    return frames;
  }, [djEdges, djNodes]);

  const bstLayout = useMemo(() => {
    let root: BstNode | null = null;
    for (const v of bstValues) root = insertBst(root, v);
    const nodes: Array<{ val: number; x: number; y: number }> = [];
    const edges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    layoutBst(root, 260, 36, 125, nodes, edges);
    return { nodes, edges };
  }, [bstValues]);

  const coinDp = useMemo(() => {
    const coins = coinsRaw.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x) && x > 0);
    const amt = Math.max(0, Math.min(20, coinTarget));
    const dp = new Array(amt + 1).fill(Infinity);
    dp[0] = 0;
    for (let a = 1; a <= amt; a++) {
      for (const c of coins) {
        if (a >= c && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
      }
    }
    return { coins, amt, dp };
  }, [coinTarget, coinsRaw]);

  const lcsDp = useMemo(() => {
    const a = lcsA.slice(0, 8).toUpperCase();
    const b = lcsB.slice(0, 8).toUpperCase();
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
    return { a, b, dp, ans: dp[m][n] };
  }, [lcsA, lcsB]);

  const fibTrace = useMemo(() => {
    const clamped = Math.max(0, Math.min(7, fibN));
    let calls = 0;
    let hits = 0;
    const memo = new Map<number, number>();
    const nodes: Array<{ id: number; n: number; x: number; y: number; val: number; cached: boolean; parentX?: number; parentY?: number }> = [];
    let nextId = 0;
    const run = (n: number, depth: number, x: number, spread: number, px?: number, py?: number): number => {
      calls++;
      const id = nextId++;
      const y = 30 + depth * 44;
      if (fibMemo && memo.has(n)) {
        hits++;
        const v = memo.get(n)!;
        nodes.push({ id, n, x, y, val: v, cached: true, parentX: px, parentY: py });
        return v;
      }
      const v = n <= 1 ? n : run(n - 1, depth + 1, x - spread, spread * 0.52, x, y) + run(n - 2, depth + 1, x + spread, spread * 0.52, x, y);
      if (fibMemo) memo.set(n, v);
      nodes.push({ id, n, x, y, val: v, cached: false, parentX: px, parentY: py });
      return v;
    };
    const result = run(clamped, 0, 260, 120);
    return { clamped, result, calls, hits, nodes };
  }, [fibN, fibMemo]);

  const numVal = Number(valInput);
  const validNum = Number.isFinite(numVal);

  const labs: Array<{ id: LabKey; label: string; group: string }> = [
    { id: 'stack', label: 'Stack (LIFO)', group: 'DS' },
    { id: 'queue', label: 'Queue (FIFO)', group: 'DS' },
    { id: 'linked-list', label: 'Linked List', group: 'DS' },
    { id: 'bst', label: 'BST Tree', group: 'Tree' },
    { id: 'avl-tree', label: 'AVL Tree (Rotations)', group: 'Tree' },
    { id: 'trie', label: 'Trie (Prefix Tree)', group: 'Tree' },
    { id: 'hash-table', label: 'Hash Table (4 Modes)', group: 'Hash' },
    { id: 'lru-cache', label: 'LRU Cache', group: 'Hash' },
    { id: 'dp-coin', label: 'Coin Change (1D DP)', group: 'DP' },
    { id: 'dp-lcs', label: 'LCS (2D DP Table)', group: 'DP' },
    { id: 'dp-knapsack', label: '0/1 Knapsack (2D DP)', group: 'DP' },
    { id: 'dp-edit', label: 'Edit Distance (DP)', group: 'DP' },
    { id: 'recursion-fib', label: 'Recursion Tree (Fib)', group: 'Rec' },
    { id: 'bt-nqueens', label: 'N-Queens (Backtracking)', group: 'BT' },
    { id: 'str-kmp', label: 'KMP Pattern Match', group: 'Str' },
    { id: 'dijkstra', label: 'Dijkstra Shortest Path', group: 'Graph' },
  ];

  const djFrame = djTrace[Math.min(djStep, djTrace.length - 1)];
  const djNodeMap = new Map(djNodes.map((n) => [n.id, n]));

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '16px 16px 32px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="vz2-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {labs.map((l) => (
            <button key={l.id} type="button" className={`filter-chip ${lab === l.id ? 'active' : ''}`} onClick={() => setLab(l.id)}>
              {l.group} · {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stack */}
      {lab === 'stack' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Interactive Stack (LIFO — Last In, First Out)</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="number" className="input mono" style={{ width: 110 }} value={valInput} onChange={(e) => setValInput(e.target.value)} />
            <button type="button" className="btn primary sm" onClick={() => { if (!validNum) return; setStack((s) => [...s, numVal]); setDsNote(`Pushed ${numVal} onto top of stack (O(1)).`); }}><Plus size={13} /> Push</button>
            <button type="button" className="btn sm" onClick={() => { if (!stack.length) { setDsNote('Stack underflow — empty!'); return; } const top = stack[stack.length - 1]; setStack((s) => s.slice(0, -1)); setDsNote(`Popped ${top} from top (O(1)).`); }}><Trash2 size={13} /> Pop</button>
            <button type="button" className="btn sm" onClick={() => setDsNote(stack.length ? `Peek top = ${stack[stack.length - 1]}` : 'Stack is empty.')}>Peek</button>
            <button type="button" className="btn sm" onClick={() => { setStack([12, 27, 38]); setDsNote('Reset stack.'); }}><RotateCcw size={13} /></button>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{dsNote}</div>
          <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: 6, maxWidth: 240, minHeight: 160, padding: 12, borderRadius: 12, border: '1px dashed var(--border)', background: 'var(--surface-2)' }}>
            {stack.length === 0 ? <span style={{ color: 'var(--muted)', fontSize: 12 }}>Stack empty</span> : stack.map((v, i) => (
              <div key={i} style={{ padding: '10px 14px', borderRadius: 8, background: i === stack.length - 1 ? '#6366f1' : '#334155', color: '#fff', display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--mono)', fontWeight: 700 }}>
                <span>{v}</span>
                {i === stack.length - 1 && <span style={{ fontSize: 10 }}>← TOP</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Queue */}
      {lab === 'queue' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Interactive Queue (FIFO — First In, First Out)</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="number" className="input mono" style={{ width: 110 }} value={valInput} onChange={(e) => setValInput(e.target.value)} />
            <button type="button" className="btn primary sm" onClick={() => { if (!validNum) return; setQueue((q) => [...q, numVal]); setDsNote(`Enqueued ${numVal} at rear (O(1)).`); }}><Plus size={13} /> Enqueue</button>
            <button type="button" className="btn sm" onClick={() => { if (!queue.length) { setDsNote('Queue empty!'); return; } const f = queue[0]; setQueue((q) => q.slice(1)); setDsNote(`Dequeued ${f} from front (O(1)).`); }}><Trash2 size={13} /> Dequeue</button>
            <button type="button" className="btn sm" onClick={() => { setQueue([10, 20, 30]); setDsNote('Reset queue.'); }}><RotateCcw size={13} /></button>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{dsNote}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: 14, borderRadius: 12, border: '1px dashed var(--border)', background: 'var(--surface-2)', alignItems: 'center' }}>
            {queue.length === 0 ? <span style={{ color: 'var(--muted)' }}>Queue empty</span> : queue.map((v, i) => (
              <div key={i} style={{ padding: '10px 16px', borderRadius: 8, background: i === 0 ? '#22c55e' : i === queue.length - 1 ? '#06b6d4' : '#334155', color: '#fff', fontFamily: 'var(--mono)', fontWeight: 700, textAlign: 'center' }}>
                <div>{v}</div>
                <div style={{ fontSize: 9.5 }}>{i === 0 ? 'FRONT' : i === queue.length - 1 ? 'REAR' : `#${i}`}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Linked List */}
      {lab === 'linked-list' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Singly Linked List</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="number" className="input mono" style={{ width: 110 }} value={valInput} onChange={(e) => setValInput(e.target.value)} />
            <button type="button" className="btn primary sm" onClick={() => { if (!validNum) return; setList((l) => [numVal, ...l]); setDsNote(`Inserted ${numVal} at head (O(1)).`); }}>Insert Head</button>
            <button type="button" className="btn sm" onClick={() => { if (!validNum) return; setList((l) => [...l, numVal]); setDsNote(`Appended ${numVal} at tail.`); }}>Insert Tail</button>
            <button type="button" className="btn sm" onClick={() => { setList((l) => l.slice(1)); setDsNote('Deleted head node (O(1)).'); }}>Delete Head</button>
            <button type="button" className="btn sm" onClick={() => { setList((l) => [...l].reverse()); setDsNote('Reversed all next pointers in O(n).'); }}>Reverse List</button>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{dsNote}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', padding: 14, borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <span className="lang-pill">HEAD</span>
            <ArrowRight size={14} />
            {list.map((v, i) => (
              <React.Fragment key={i}>
                <div style={{ padding: '8px 14px', borderRadius: 8, border: '2px solid #6366f1', background: 'var(--surface)', fontFamily: 'var(--mono)', fontWeight: 700 }}>{v}</div>
                <ArrowRight size={14} style={{ color: 'var(--muted)' }} />
              </React.Fragment>
            ))}
            <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>NULL</span>
          </div>
        </div>
      )}

      {/* BST */}
      {lab === 'bst' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Binary Search Tree (BST)</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="number" className="input mono" style={{ width: 110 }} value={valInput} onChange={(e) => setValInput(e.target.value)} />
            <button type="button" className="btn primary sm" onClick={() => { if (!validNum) return; setBstValues((prev) => (prev.includes(numVal) ? prev : [...prev, numVal])); setBstMsg(`Inserted ${numVal} maintaining Left < Node < Right.`); }}>Insert Node</button>
            <button type="button" className="btn sm" onClick={() => {
              if (!validNum) return;
              const path: number[] = [];
              let root: BstNode | null = null;
              for (const v of bstValues) root = insertBst(root, v);
              let cur: BstNode | null = root;
              let found = false;
              while (cur) {
                path.push(cur.val);
                if (cur.val === numVal) { found = true; break; }
                cur = numVal < cur.val ? cur.left : cur.right;
              }
              setBstPath(path);
              setBstMsg(found ? `Found ${numVal}! Path: ${path.join(' → ')}` : `${numVal} not found. Checked: ${path.join(' → ')}`);
            }}>Search Path</button>
            <button type="button" className="btn sm" onClick={() => { setBstValues([50, 30, 70, 20, 40, 60, 80]); setBstPath([]); setBstMsg('Reset BST.'); }}><RotateCcw size={13} /></button>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{bstMsg}</div>
          <svg viewBox="0 0 520 240" style={{ width: '100%', maxWidth: 680, background: 'var(--surface-2)', borderRadius: 12, border: '1px solid var(--border)' }}>
            {bstLayout.edges.map((e, i) => <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="rgba(148,163,184,0.5)" strokeWidth={2} />)}
            {bstLayout.nodes.map((n) => (
              <g key={n.val}>
                <circle cx={n.x} cy={n.y} r={19} fill={bstPath.includes(n.val) ? '#22c55e' : '#6366f1'} />
                <text x={n.x} y={n.y + 5} textAnchor="middle" fill="#fff" fontSize={12} fontWeight={700}>{n.val}</text>
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* 1D DP Coin Change */}
      {lab === 'dp-coin' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Coin Change — 1D DP Table</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: 12 }}>Coins: <input className="input mono" style={{ width: 120 }} value={coinsRaw} onChange={(e) => setCoinsRaw(e.target.value)} /></label>
            <label style={{ fontSize: 12 }}>Amount (0–20): <input type="number" min={0} max={20} className="input mono" style={{ width: 70 }} value={coinTarget} onChange={(e) => setCoinTarget(Number(e.target.value))} /></label>
            <span className="chip-green">Min Coins: {coinDp.dp[coinDp.amt] === Infinity ? 'Impossible' : coinDp.dp[coinDp.amt]}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {coinDp.dp.map((val, idx) => (
              <div key={idx} style={{ minWidth: 46, padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: idx === coinDp.amt ? 'rgba(34,197,94,0.22)' : 'var(--surface-2)', textAlign: 'center', fontFamily: 'var(--mono)' }}>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>dp[{idx}]</div>
                <strong>{val === Infinity ? '∞' : val}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2D DP LCS */}
      {lab === 'dp-lcs' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Longest Common Subsequence — 2D DP Table</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="input mono" style={{ width: 140 }} value={lcsA} onChange={(e) => setLcsA(e.target.value)} maxLength={8} />
            <input className="input mono" style={{ width: 140 }} value={lcsB} onChange={(e) => setLcsB(e.target.value)} maxLength={8} />
            <span className="chip-green">LCS Length: {lcsDp.ans}</span>
          </div>
          <div className="history-table-wrap">
            <table className="history-table mono" style={{ width: 'auto' }}>
              <thead>
                <tr><th></th><th>∅</th>{lcsDp.b.split('').map((c, j) => <th key={j}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {lcsDp.dp.map((row, i) => (
                  <tr key={i}>
                    <th>{i === 0 ? '∅' : lcsDp.a[i - 1]}</th>
                    {row.map((val, j) => (
                      <td key={j} style={{ textAlign: 'center', background: i === lcsDp.a.length && j === lcsDp.b.length ? 'rgba(34,197,94,0.24)' : i > 0 && j > 0 && lcsDp.a[i - 1] === lcsDp.b[j - 1] ? 'rgba(99,102,241,0.2)' : undefined }}>
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recursion Tree */}
      {lab === 'recursion-fib' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Fibonacci Recursion Tree (Plain vs Memoized)</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: 12 }}>n (0–7): <input type="number" min={0} max={7} className="input mono" style={{ width: 64 }} value={fibN} onChange={(e) => setFibN(Number(e.target.value))} /></label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <input type="checkbox" checked={fibMemo} onChange={(e) => setFibMemo(e.target.checked)} />
              Enable Memoization
            </label>
            <span className="lang-pill">fib({fibTrace.clamped}) = {fibTrace.result}</span>
            <span className="lang-pill">Calls: {fibTrace.calls}</span>
            <span className="chip-green">Cache hits: {fibTrace.hits}</span>
          </div>
          <svg viewBox="0 0 520 340" style={{ width: '100%', background: 'var(--surface-2)', borderRadius: 12, border: '1px solid var(--border)' }}>
            {fibTrace.nodes.map((n) => n.parentX !== undefined && (
              <line key={`e-${n.id}`} x1={n.parentX} y1={n.parentY} x2={n.x} y2={n.y} stroke="rgba(148,163,184,0.45)" strokeWidth={1.5} />
            ))}
            {fibTrace.nodes.map((n) => (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r={14} fill={n.cached ? '#22c55e' : '#6366f1'} />
                <text x={n.x} y={n.y + 4} textAnchor="middle" fill="#fff" fontSize={10} fontWeight={700}>{n.n}</text>
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* Weighted Dijkstra */}
      {lab === 'dijkstra' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Dijkstra&apos;s Weighted Shortest Path (from A)</h2>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn sm" onClick={() => setDjStep(0)}><RotateCcw size={13} /> Reset</button>
              <button type="button" className="btn primary sm" onClick={() => setDjStep((s) => (s + 1) % djTrace.length)}><Play size={13} /> Next Step ({djStep + 1}/{djTrace.length})</button>
            </div>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{djFrame.msg}</div>
          <svg viewBox="0 0 540 240" style={{ width: '100%', maxWidth: 720, background: 'var(--surface-2)', borderRadius: 12, border: '1px solid var(--border)' }}>
            {djEdges.map(([u, v, w], i) => {
              const a = djNodeMap.get(u)!, b = djNodeMap.get(v)!;
              return (
                <g key={i}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(148,163,184,0.45)" strokeWidth={2} />
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 5} textAnchor="middle" fill="#facc15" fontSize={11} fontWeight={700}>{w}</text>
                </g>
              );
            })}
            {djNodes.map((n) => (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r={21} fill={djFrame.cur === n.id ? '#a855f7' : djFrame.visited.includes(n.id) ? '#22c55e' : '#334155'} />
                <text x={n.x} y={n.y + 4} textAnchor="middle" fill="#fff" fontSize={13} fontWeight={700}>{n.id}</text>
              </g>
            ))}
          </svg>
          <div className="cls-kpi-strip">
            {djNodes.map((n) => (
              <div key={n.id} className={`cls-kpi ${djFrame.visited.includes(n.id) ? 'ok' : ''}`}>
                <strong>{djFrame.dist[n.id] === Infinity ? '∞' : djFrame.dist[n.id]}</strong>
                <span>dist[{n.id}]</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(lab === 'hash-table' || lab === 'lru-cache' || lab === 'avl-tree' || lab === 'trie') && (
        <VisualizerPhase2Labs lab={lab} />
      )}
      {(lab === 'dp-knapsack' || lab === 'dp-edit' || lab === 'bt-nqueens' || lab === 'str-kmp') && (
        <VisualizerPhase3Labs lab={lab} />
      )}
    </div>
  );
};
