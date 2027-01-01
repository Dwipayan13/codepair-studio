import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, RotateCcw } from 'lucide-react';
import {
  FenwickTree,
  SegmentTreeSum,
  computeHuffman,
  computeTrappingRainWater,
  runBellmanFord,
  runFloydWarshall,
  runKahnTopoSort,
  runKruskalMst,
  runManacher,
  runPrimMst,
  runRabinKarp,
  runTarjanScc,
  runZAlgorithm,
  solveHanoi,
  solveRatInMaze,
  solveSudoku,
  type WeightedEdge,
} from '../visualizer/advancedEngine';

type AdvTab =
  | 'bellman'
  | 'floyd'
  | 'kruskal'
  | 'prim'
  | 'kahn'
  | 'tarjan'
  | 'segtree'
  | 'fenwick'
  | 'rainwater'
  | 'huffman'
  | 'strings-adv'
  | 'hanoi'
  | 'ratmaze'
  | 'sudoku';

const DEFAULT_WEIGHTED_EDGES: WeightedEdge[] = [
  { u: 'A', v: 'B', w: 4 },
  { u: 'A', v: 'C', w: 2 },
  { u: 'B', v: 'C', w: -1 },
  { u: 'B', v: 'D', w: 3 },
  { u: 'C', v: 'D', w: 5 },
  { u: 'C', v: 'E', w: 4 },
  { u: 'D', v: 'E', w: -2 },
];

const DEFAULT_MST_EDGES: WeightedEdge[] = [
  { u: 'A', v: 'B', w: 2 },
  { u: 'A', v: 'C', w: 3 },
  { u: 'B', v: 'C', w: 1 },
  { u: 'B', v: 'D', w: 4 },
  { u: 'C', v: 'E', w: 5 },
  { u: 'D', v: 'E', w: 2 },
];

const DEFAULT_SUDOKU = [
  [5, 3, 0, 0, 7, 0, 0, 0, 0],
  [6, 0, 0, 1, 9, 5, 0, 0, 0],
  [0, 9, 8, 0, 0, 0, 0, 6, 0],
  [8, 0, 0, 0, 6, 0, 0, 0, 3],
  [4, 0, 0, 8, 0, 3, 0, 0, 1],
  [7, 0, 0, 0, 2, 0, 0, 0, 6],
  [0, 6, 0, 0, 0, 0, 2, 8, 0],
  [0, 0, 0, 4, 1, 9, 0, 0, 5],
  [0, 0, 0, 0, 8, 0, 0, 7, 9],
];

export const VisualizerAdvancedLabs: React.FC = () => {
  const [tab, setTab] = useState<AdvTab>('bellman');

  // Shared editable weighted graph string: "A-B:4, A-C:2, ..."
  const [edgeRaw, setEdgeRaw] = useState('A-B:4, A-C:2, B-C:-1, B-D:3, C-D:5, C-E:4, D-E:-2');
  const [mstEdgeRaw, setMstEdgeRaw] = useState('A-B:2, A-C:3, B-C:1, B-D:4, C-E:5, D-E:2');
  const [fwStep, setFwStep] = useState(4);

  const parsedEdges = useMemo(() => {
    const out: WeightedEdge[] = [];
    const nodeSet = new Set<string>();
    for (const tok of edgeRaw.split(',')) {
      const m = tok.trim().match(/^([A-Za-z0-9]+)\s*[-→>]+\s*([A-Za-z0-9]+)\s*:\s*(-?\d+)$/);
      if (m) {
        nodeSet.add(m[1]); nodeSet.add(m[2]);
        out.push({ u: m[1], v: m[2], w: Number(m[3]) });
      }
    }
    return out.length ? { nodes: Array.from(nodeSet).sort(), edges: out } : { nodes: ['A', 'B', 'C', 'D', 'E'], edges: DEFAULT_WEIGHTED_EDGES };
  }, [edgeRaw]);

  const parsedMst = useMemo(() => {
    const out: WeightedEdge[] = [];
    const nodeSet = new Set<string>();
    for (const tok of mstEdgeRaw.split(',')) {
      const m = tok.trim().match(/^([A-Za-z0-9]+)\s*[-—]+\s*([A-Za-z0-9]+)\s*:\s*(\d+)$/);
      if (m) {
        nodeSet.add(m[1]); nodeSet.add(m[2]);
        out.push({ u: m[1], v: m[2], w: Number(m[3]) });
      }
    }
    return out.length ? { nodes: Array.from(nodeSet).sort(), edges: out } : { nodes: ['A', 'B', 'C', 'D', 'E'], edges: DEFAULT_MST_EDGES };
  }, [mstEdgeRaw]);

  // Kahn / Tarjan edges
  const [dagRaw, setDagRaw] = useState('A>B, A>C, B>D, C>D, D>E');
  const [sccRaw, setSccRaw] = useState('A>B, B>C, C>A, B>D, D>E, E>D');

  const parseUnweighted = (raw: string) => {
    const nodes = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const tok of raw.split(',')) {
      const m = tok.trim().match(/^([A-Za-z0-9]+)\s*[>→-]+\s*([A-Za-z0-9]+)$/);
      if (m) { nodes.add(m[1]); nodes.add(m[2]); edges.push([m[1], m[2]]); }
    }
    return { nodes: Array.from(nodes).sort(), edges };
  };

  // Segment Tree / Fenwick
  const [treeArrRaw, setTreeArrRaw] = useState('2, 5, 1, 4, 9, 3, 7, 6');
  const [qL, setQL] = useState(1);
  const [qR, setQR] = useState(5);
  const [updIdx, setUpdIdx] = useState(2);
  const [updVal, setUpdVal] = useState(10);
  const treeArr = useMemo(() => treeArrRaw.split(/[,\s]+/).map(Number).filter(Number.isFinite).slice(0, 12), [treeArrRaw]);
  const segTree = useMemo(() => new SegmentTreeSum(treeArr), [treeArr]);
  const bitTree = useMemo(() => new FenwickTree(treeArr), [treeArr]);

  // Trapping Rain Water
  const [rainRaw, setRainRaw] = useState('0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1');
  const rainNums = useMemo(() => rainRaw.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x) && x >= 0).slice(0, 16), [rainRaw]);
  const rainData = useMemo(() => computeTrappingRainWater(rainNums), [rainNums]);

  // Huffman
  const [huffText, setHuffText] = useState('codepair studio');
  const huffData = useMemo(() => computeHuffman(huffText), [huffText]);

  // Strings (Rabin-Karp, Z, Manacher)
  const [strText, setStrText] = useState('abacabadabacaba');
  const [strPat, setStrPat] = useState('aba');
  const rkData = useMemo(() => runRabinKarp(strText, strPat), [strText, strPat]);
  const zArr = useMemo(() => runZAlgorithm(strPat ? `${strPat}$${strText}` : strText), [strText, strPat]);
  const manData = useMemo(() => runManacher(strText), [strText]);

  // Hanoi
  const [hanoiN, setHanoiN] = useState(3);
  const [hanoiStep, setHanoiStep] = useState(0);
  const hanoiMoves = useMemo(() => solveHanoi(hanoiN), [hanoiN]);
  const hanoiPegs = useMemo(() => {
    const pegs: number[][] = [Array.from({ length: hanoiN }, (_, i) => hanoiN - i), [], []];
    for (let i = 0; i < Math.min(hanoiStep, hanoiMoves.length); i++) {
      const m = hanoiMoves[i];
      const disk = pegs[m.from].pop();
      if (disk !== undefined) pegs[m.to].push(disk);
    }
    return pegs;
  }, [hanoiN, hanoiStep, hanoiMoves]);

  // Rat in a Maze
  const [ratMaze, setRatMaze] = useState<number[][]>([
    [1, 0, 1, 1, 1],
    [1, 1, 1, 0, 1],
    [0, 0, 1, 1, 1],
    [1, 1, 0, 1, 0],
    [0, 1, 1, 1, 1],
  ]);
  const ratRes = useMemo(() => solveRatInMaze(ratMaze), [ratMaze]);
  const ratPathSet = new Set(ratRes.path.map(([r, c]) => `${r},${c}`));

  // Sudoku
  const [sudokuGrid, setSudokuGrid] = useState<number[][]>(() => DEFAULT_SUDOKU.map((r) => r.slice()));
  const [sudokuSolved, setSudokuSolved] = useState(false);

  const tabs: Array<{ id: AdvTab; group: string; label: string }> = [
    { id: 'bellman', group: 'Graph', label: 'Bellman-Ford' },
    { id: 'floyd', group: 'Graph', label: 'Floyd-Warshall' },
    { id: 'kruskal', group: 'Graph', label: 'Kruskal + Union-Find' },
    { id: 'prim', group: 'Graph', label: 'Prim MST' },
    { id: 'kahn', group: 'Graph', label: 'Topological Sort (Kahn)' },
    { id: 'tarjan', group: 'Graph', label: 'Tarjan SCC' },
    { id: 'segtree', group: 'Tree', label: 'Segment Tree' },
    { id: 'fenwick', group: 'Tree', label: 'Fenwick Tree (BIT)' },
    { id: 'rainwater', group: 'Array', label: 'Trapping Rain Water' },
    { id: 'huffman', group: 'Greedy', label: 'Huffman Coding' },
    { id: 'strings-adv', group: 'String', label: 'Rabin-Karp / Z / Manacher' },
    { id: 'hanoi', group: 'Rec', label: 'Tower of Hanoi' },
    { id: 'ratmaze', group: 'BT', label: 'Rat in a Maze' },
    { id: 'sudoku', group: 'BT', label: 'Sudoku Solver (9×9)' },
  ];

  return (
    <div style={{ maxWidth: 1280, width: '100%', margin: '0 auto', padding: '16px 16px 32px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="vz2-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {tabs.map((t) => (
            <button key={t.id} type="button" className={`filter-chip ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.group} · {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* BELLMAN-FORD */}
      {tab === 'bellman' && (() => {
        const res = runBellmanFord(parsedEdges.nodes, parsedEdges.edges, parsedEdges.nodes[0]);
        return (
          <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Bellman-Ford (Handles Negative Weights &amp; Cycles)</h3>
              <span className="lang-pill" style={{ color: res.hasNegativeCycle ? '#ef4444' : '#22c55e' }}>
                {res.hasNegativeCycle ? 'Negative Cycle Detected!' : 'No Negative Cycle'}
              </span>
            </div>
            <input className="input mono" value={edgeRaw} onChange={(e) => setEdgeRaw(e.target.value)} placeholder="A-B:4, B-C:-1" />
            <div className="cls-kpi-strip">
              {parsedEdges.nodes.map((n) => (
                <div key={n} className="cls-kpi"><strong>{res.dist[n] === Infinity ? '∞' : res.dist[n]}</strong><span>dist[{n}]</span></div>
              ))}
            </div>
            <div className="mono muted" style={{ fontSize: 12, maxHeight: 190, overflowY: 'auto' }}>
              {res.steps.map((s, i) => <div key={i}>{i + 1}. {s}</div>)}
            </div>
          </div>
        );
      })()}

      {/* FLOYD-WARSHALL */}
      {tab === 'floyd' && (() => {
        const { snapshots } = runFloydWarshall(parsedEdges.nodes, parsedEdges.edges);
        const kIdx = Math.min(fwStep, Math.max(0, snapshots.length - 1));
        const mat = snapshots[kIdx] ?? [];
        return (
          <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Floyd-Warshall (All-Pairs Shortest Paths)</h3>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button type="button" className="btn sm" disabled={kIdx === 0} onClick={() => setFwStep((s) => Math.max(0, s - 1))}><ChevronLeft size={13} /></button>
                <span className="mono" style={{ fontSize: 12 }}>k = {parsedEdges.nodes[kIdx]} ({kIdx + 1}/{snapshots.length})</span>
                <button type="button" className="btn sm" disabled={kIdx >= snapshots.length - 1} onClick={() => setFwStep((s) => Math.min(snapshots.length - 1, s + 1))}><ChevronRight size={13} /></button>
              </div>
            </div>
            <input className="input mono" value={edgeRaw} onChange={(e) => setEdgeRaw(e.target.value)} />
            <div className="vz2-dp-wrap">
              <table className="vz2-dp-table">
                <thead><tr><th>From \ To</th>{parsedEdges.nodes.map((n) => <th key={n}>{n}</th>)}</tr></thead>
                <tbody>
                  {mat.map((row, i) => (
                    <tr key={i}>
                      <th>{parsedEdges.nodes[i]}</th>
                      {row.map((v, j) => <td key={j}>{v === Infinity ? '∞' : v}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* KRUSKAL MST + UNION-FIND */}
      {tab === 'kruskal' && (() => {
        const res = runKruskalMst(parsedMst.nodes, parsedMst.edges);
        return (
          <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Kruskal&apos;s MST + Union-Find (DSU)</h3>
              <span className="lang-pill">Total MST Weight: {res.totalWeight}</span>
            </div>
            <input className="input mono" value={mstEdgeRaw} onChange={(e) => setMstEdgeRaw(e.target.value)} />
            <div className="mono" style={{ fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {res.log.map((l, i) => <div key={i} style={{ color: l.startsWith('✓') ? '#22c55e' : '#f59e0b' }}>{l}</div>)}
            </div>
          </div>
        );
      })()}

      {/* PRIM MST */}
      {tab === 'prim' && (() => {
        const res = runPrimMst(parsedMst.nodes, parsedMst.edges, parsedMst.nodes[0]);
        return (
          <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Prim&apos;s Minimum Spanning Tree</h3>
              <span className="lang-pill">Total MST Weight: {res.totalWeight}</span>
            </div>
            <input className="input mono" value={mstEdgeRaw} onChange={(e) => setMstEdgeRaw(e.target.value)} />
            <div className="mono muted" style={{ fontSize: 12.5 }}>{res.log.map((l, i) => <div key={i}>{i + 1}. {l}</div>)}</div>
          </div>
        );
      })()}

      {/* KAHN TOPO SORT */}
      {tab === 'kahn' && (() => {
        const g = parseUnweighted(dagRaw);
        const res = runKahnTopoSort(g.nodes, g.edges);
        return (
          <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Topological Sort (Kahn&apos;s BFS)</h3>
              <span className="lang-pill" style={{ color: res.hasCycle ? '#ef4444' : '#22c55e' }}>
                {res.hasCycle ? 'Cycle Detected!' : `Order: ${res.order.join(' → ')}`}
              </span>
            </div>
            <input className="input mono" value={dagRaw} onChange={(e) => setDagRaw(e.target.value)} placeholder="A>B, B>C" />
            <div className="mono muted" style={{ fontSize: 12.5 }}>{res.log.map((l, i) => <div key={i}>{i + 1}. {l}</div>)}</div>
          </div>
        );
      })()}

      {/* TARJAN SCC */}
      {tab === 'tarjan' && (() => {
        const g = parseUnweighted(sccRaw);
        const sccs = runTarjanScc(g.nodes, g.edges);
        return (
          <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ margin: 0 }}>Tarjan&apos;s Strongly Connected Components (SCC)</h3>
            <input className="input mono" value={sccRaw} onChange={(e) => setSccRaw(e.target.value)} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {sccs.map((comp, i) => (
                <div key={i} className="lang-pill mono" style={{ padding: '6px 12px', fontSize: 13 }}>
                  SCC #{i + 1}: {'{'}{comp.join(', ')}{'}'}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* SEGMENT TREE */}
      {tab === 'segtree' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Segment Tree (Range Sum &amp; Point Update)</h3>
            <span className="lang-pill">sum[{qL}..{qR}] = {segTree.query(Math.max(0, qL), Math.min(treeArr.length - 1, qR))}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="input mono" style={{ flex: 1, minWidth: 180 }} value={treeArrRaw} onChange={(e) => setTreeArrRaw(e.target.value)} />
            <label style={{ fontSize: 12 }}>L: <input type="number" min={0} max={Math.max(0, treeArr.length - 1)} className="input mono" style={{ width: 52 }} value={qL} onChange={(e) => setQL(Number(e.target.value))} /></label>
            <label style={{ fontSize: 12 }}>R: <input type="number" min={0} max={Math.max(0, treeArr.length - 1)} className="input mono" style={{ width: 52 }} value={qR} onChange={(e) => setQR(Number(e.target.value))} /></label>
            <label style={{ fontSize: 12 }}>idx: <input type="number" min={0} max={Math.max(0, treeArr.length - 1)} className="input mono" style={{ width: 50 }} value={updIdx} onChange={(e) => setUpdIdx(Number(e.target.value))} /></label>
            <label style={{ fontSize: 12 }}>val: <input type="number" className="input mono" style={{ width: 56 }} value={updVal} onChange={(e) => setUpdVal(Number(e.target.value))} /></label>
            <button type="button" className="btn primary sm" onClick={() => {
              const copy = [...treeArr];
              if (updIdx >= 0 && updIdx < copy.length) { copy[updIdx] = updVal; setTreeArrRaw(copy.join(', ')); }
            }}>Update</button>
          </div>
          <div className="vz2-dp-wrap">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {segTree.tree.slice(1, Math.max(2, treeArr.length * 2)).map((v, i) => (
                <div key={i} className="lang-pill mono" style={{ fontSize: 11.5 }}>node[{i + 1}] = {v}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FENWICK TREE / BIT */}
      {tab === 'fenwick' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Fenwick Tree / Binary Indexed Tree (1-indexed)</h3>
            <span className="lang-pill">prefix({Math.min(treeArr.length, qR + 1)}) = {bitTree.prefixSum(Math.min(treeArr.length, Math.max(1, qR + 1)))}</span>
          </div>
          <input className="input mono" value={treeArrRaw} onChange={(e) => setTreeArrRaw(e.target.value)} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {bitTree.bit.slice(1).map((v, i) => (
              <div key={i} className="cls-kpi" style={{ minWidth: 68 }}>
                <strong>{v}</strong>
                <span>BIT[{i + 1}] (lb={(i + 1) & -(i + 1)})</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TRAPPING RAIN WATER */}
      {tab === 'rainwater' && (() => {
        const maxH = Math.max(1, ...rainNums.map((h, i) => h + (rainData.water[i] ?? 0)));
        return (
          <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Trapping Rain Water</h3>
              <span className="lang-pill">Total Trapped: {rainData.total} units</span>
            </div>
            <input className="input mono" value={rainRaw} onChange={(e) => setRainRaw(e.target.value)} />
            <div className="vz2-bars-wrap" style={{ minHeight: 190 }}>
              {rainNums.map((h, i) => (
                <div key={i} className="vz2-bar-col">
                  <span className="vz2-bar-val" style={{ fontSize: 10 }}>{rainData.water[i] > 0 ? `+${rainData.water[i]}` : h}</span>
                  <div style={{ width: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                    {rainData.water[i] > 0 && (
                      <div style={{ height: `${Math.round((rainData.water[i] / maxH) * 140)}px`, background: '#06b6d4', opacity: 0.72, borderRadius: '4px 4px 0 0' }} />
                    )}
                    <div style={{ height: `${Math.max(4, Math.round((h / maxH) * 140))}px`, background: '#334155', borderRadius: rainData.water[i] > 0 ? 0 : '4px 4px 0 0' }} />
                  </div>
                  <span className="vz2-bar-idx">[{i}]</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* HUFFMAN CODING */}
      {tab === 'huffman' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Huffman Prefix-Free Coding</h3>
            <span className="lang-pill">
              {huffData.compBits} / {huffData.origBits} bits ({huffData.origBits ? Math.round((1 - huffData.compBits / huffData.origBits) * 100) : 0}% saved)
            </span>
          </div>
          <input className="input" value={huffText} onChange={(e) => setHuffText(e.target.value)} placeholder="Type text to compress..." />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {Object.entries(huffData.codes).map(([ch, code]) => (
              <span key={ch} className="lang-pill mono">&apos;{ch === ' ' ? '␣' : ch}&apos; → {code}</span>
            ))}
          </div>
          <div className="vz2-mycode-stdout" style={{ minHeight: 36 }}>{huffData.encoded || '(empty)'}</div>
        </div>
      )}

      {/* RABIN-KARP / Z / MANACHER */}
      {tab === 'strings-adv' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Advanced Strings: Rabin-Karp, Z Algorithm &amp; Manacher</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 12 }}>Text: <input className="input mono" style={{ width: 220 }} value={strText} onChange={(e) => setStrText(e.target.value)} /></label>
            <label style={{ fontSize: 12 }}>Pattern: <input className="input mono" style={{ width: 140 }} value={strPat} onChange={(e) => setStrPat(e.target.value)} /></label>
          </div>
          <div className="cls-kpi-strip">
            <div className="cls-kpi ok"><strong>[{rkData.matches.join(', ') || 'none'}]</strong><span>Rabin-Karp Matches ({rkData.spuriousHits} collisions)</span></div>
            <div className="cls-kpi"><strong>&quot;{manData.longest}&quot; (len {manData.length})</strong><span>Manacher Longest Palindrome</span></div>
          </div>
          <div className="mono muted" style={{ fontSize: 12, wordBreak: 'break-all' }}>
            <strong>Z-Array</strong> ({strPat ? `${strPat}$${strText}` : strText}): [{zArr.join(', ')}]
          </div>
        </div>
      )}

      {/* TOWER OF HANOI */}
      {tab === 'hanoi' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Tower of Hanoi (2ⁿ - 1 = {hanoiMoves.length} Moves)</h3>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <select className="input sm-select" value={hanoiN} onChange={(e) => { setHanoiN(Number(e.target.value)); setHanoiStep(0); }}>
                {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} Disks</option>)}
              </select>
              <button type="button" className="btn sm" disabled={hanoiStep === 0} onClick={() => setHanoiStep((s) => Math.max(0, s - 1))}><ChevronLeft size={13} /></button>
              <span className="mono" style={{ fontSize: 12 }}>Move {hanoiStep}/{hanoiMoves.length}</span>
              <button type="button" className="btn sm" disabled={hanoiStep >= hanoiMoves.length} onClick={() => setHanoiStep((s) => Math.min(hanoiMoves.length, s + 1))}><ChevronRight size={13} /></button>
              <button type="button" className="btn sm" onClick={() => setHanoiStep(0)}><RotateCcw size={13} /></button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
            {hanoiPegs.map((peg, idx) => (
              <div key={idx} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)', minHeight: 150, display: 'flex', flexDirection: 'column-reverse', alignItems: 'center', gap: 4 }}>
                <span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>Peg {['A', 'B', 'C'][idx]}</span>
                {peg.map((d) => (
                  <div key={d} style={{ width: `${Math.min(95, 22 + d * 13)}%`, height: 18, borderRadius: 5, background: '#6366f1', color: '#fff', fontSize: 10.5, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{d}</div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RAT IN A MAZE */}
      {tab === 'ratmaze' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Rat in a Maze (Click Cells to Toggle Walls)</h3>
            <span className="lang-pill" style={{ color: ratRes.found ? '#22c55e' : '#ef4444' }}>
              {ratRes.found ? `Path Found (${ratRes.path.length} cells)` : 'No Path'}
            </span>
          </div>
          <div className="vz2-nq-board" style={{ gridTemplateColumns: `repeat(${ratMaze.length}, 42px)` }}>
            {ratMaze.map((row, r) => row.map((cell, c) => {
              const onPath = ratPathSet.has(`${r},${c}`);
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => {
                    if ((r === 0 && c === 0) || (r === ratMaze.length - 1 && c === ratMaze.length - 1)) return;
                    setRatMaze((m) => m.map((rw, ri) => ri === r ? rw.map((v, ci) => ci === c ? (v ? 0 : 1) : v) : rw));
                  }}
                  style={{
                    width: 42, height: 42, border: '1px solid var(--border)', cursor: 'pointer', fontSize: 14, fontWeight: 700,
                    background: cell === 0 ? '#1e293b' : onPath ? '#22c55e' : 'var(--surface-2)',
                    color: onPath ? '#fff' : 'var(--text)',
                  }}
                >
                  {r === 0 && c === 0 ? 'R' : r === ratMaze.length - 1 && c === ratMaze.length - 1 ? '★' : cell === 0 ? '▪' : ''}
                </button>
              );
            }))}
          </div>
        </div>
      )}

      {/* SUDOKU 9x9 */}
      {tab === 'sudoku' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Sudoku Backtracking Solver (9×9)</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn primary sm" onClick={() => {
                const res = solveSudoku(sudokuGrid);
                if (res.solved) { setSudokuGrid(res.board); setSudokuSolved(true); }
              }}><Play size={13} /> Solve</button>
              <button type="button" className="btn sm" onClick={() => { setSudokuGrid(DEFAULT_SUDOKU.map((r) => r.slice())); setSudokuSolved(false); }}>
                <RotateCcw size={13} /> Reset
              </button>
            </div>
          </div>
          {sudokuSolved && <span style={{ fontSize: 12.5, color: '#22c55e' }}>Solved with valid row, column &amp; 3×3 sub-grid backtracking!</span>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 34px)', width: 'fit-content', border: '2px solid var(--border)' }}>
            {sudokuGrid.map((row, r) => row.map((v, c) => (
              <div key={`${r}-${c}`} className="mono" style={{
                width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700,
                borderRight: c % 3 === 2 ? '2px solid var(--border)' : '1px solid rgba(148,163,184,0.25)',
                borderBottom: r % 3 === 2 ? '2px solid var(--border)' : '1px solid rgba(148,163,184,0.25)',
                background: DEFAULT_SUDOKU[r][c] ? 'var(--surface-2)' : 'var(--surface)',
                color: DEFAULT_SUDOKU[r][c] ? 'var(--text)' : '#22c55e',
              }}>{v || ''}</div>
            )))}
          </div>
        </div>
      )}
    </div>
  );
};
