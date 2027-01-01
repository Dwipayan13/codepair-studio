import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Eraser, Play, Pause, RotateCcw, Shuffle, Trash2 } from 'lucide-react';
import {
  PATH_ALGO_KEYS,
  PATH_ALGO_META,
  comparePathfinders,
  createEmptyGrid,
  generateRandomMaze,
  generateRecursiveDivisionMaze,
  gridHasWeights,
  runPathfinding,
  type CellState,
  type GridPos,
  type PathAlgoKey,
  type PathResult,
} from '../visualizer/pathfindingEngine';

type GridTool = 'wall' | 'weight' | 'erase' | 'start' | 'end';

const DIMS: Array<{ label: string; rows: number; cols: number }> = [
  { label: '10 × 20', rows: 10, cols: 20 },
  { label: '14 × 26', rows: 14, cols: 26 },
  { label: '18 × 32', rows: 18, cols: 32 },
];

export const VisualizerPathfinding: React.FC = () => {
  const [dimIdx, setDimIdx] = useState(1);
  const { rows, cols } = DIMS[dimIdx];
  const [grid, setGrid] = useState<CellState[][]>(() => {
    const g = createEmptyGrid(14, 26);
    // Friendly starter wall barrier so clicking Run immediately demonstrates obstacle routing
    for (let r = 3; r <= 10; r++) g[r][13] = 'wall';
    g[6][10] = 'weight';
    g[7][10] = 'weight';
    g[8][10] = 'weight';
    return g;
  });
  const [start, setStart] = useState<GridPos>({ r: 6, c: 4 });
  const [end, setEnd] = useState<GridPos>({ r: 6, c: 21 });
  const [algo, setAlgo] = useState<PathAlgoKey>('astar');
  const [tool, setTool] = useState<GridTool>('wall');
  const [allowDiagonal, setAllowDiagonal] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [isPointerDown, setIsPointerDown] = useState(false);

  const [result, setResult] = useState<PathResult | null>(null);
  const [animIdx, setAnimIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [comparison, setComparison] = useState<PathResult[] | null>(null);
  const timerRef = useRef<number | null>(null);

  const hasWeights = useMemo(() => gridHasWeights(grid), [grid]);
  const optInfo = PATH_ALGO_META[algo].optimalNote(hasWeights);

  const clearPath = () => {
    setPlaying(false);
    setResult(null);
    setAnimIdx(0);
  };

  const applyCell = (r: number, c: number) => {
    if (tool === 'start') {
      if (r === end.r && c === end.c) return;
      setStart({ r, c });
      clearPath();
      return;
    }
    if (tool === 'end') {
      if (r === start.r && c === start.c) return;
      setEnd({ r, c });
      clearPath();
      return;
    }
    if ((r === start.r && c === start.c) || (r === end.r && c === end.c)) return;
    setGrid((prev) =>
      prev.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? (tool === 'erase' ? 'empty' : tool) : cell)) : row
      )
    );
    clearPath();
  };

  const handleRun = () => {
    const res = runPathfinding(algo, grid, start, end, allowDiagonal);
    setResult(res);
    setAnimIdx(0);
    setPlaying(true);
    setComparison(null);
  };

  const handleCompare = () => {
    setPlaying(false);
    const all = comparePathfinders(grid, start, end, allowDiagonal);
    setComparison(all);
    const chosen = all.find((x) => x.algo === algo) ?? all[0];
    setResult(chosen);
    setAnimIdx(chosen.visitedOrder.length + chosen.path.length);
  };

  const changeDimensions = (idx: number) => {
    const d = DIMS[idx];
    setDimIdx(idx);
    setGrid(createEmptyGrid(d.rows, d.cols));
    setStart({ r: Math.floor(d.rows / 2), c: Math.min(3, d.cols - 2) });
    setEnd({ r: Math.floor(d.rows / 2), c: Math.max(d.cols - 4, 1) });
    setComparison(null);
    clearPath();
  };

  const totalSteps = result ? result.visitedOrder.length + result.path.length : 0;

  useEffect(() => {
    if (!playing || !result) return;
    if (animIdx >= totalSteps) {
      setPlaying(false);
      return;
    }
    const batch = Math.max(1, speed);
    const delay = Math.max(14, Math.round(45 / speed));
    timerRef.current = window.setTimeout(() => {
      setAnimIdx((prev) => Math.min(totalSteps, prev + batch));
    }, delay);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [playing, animIdx, totalSteps, speed, result]);

  const { visitedSet, pathSet } = useMemo(() => {
    const vSet = new Set<string>();
    const pSet = new Set<string>();
    if (!result) return { visitedSet: vSet, pathSet: pSet };
    const vLimit = Math.min(animIdx, result.visitedOrder.length);
    for (let i = 0; i < vLimit; i++) {
      vSet.add(`${result.visitedOrder[i].r},${result.visitedOrder[i].c}`);
    }
    const pLimit = Math.max(0, animIdx - result.visitedOrder.length);
    for (let i = 0; i < Math.min(pLimit, result.path.length); i++) {
      pSet.add(`${result.path[i].r},${result.path[i].c}`);
    }
    return { visitedSet: vSet, pathSet: pSet };
  }, [result, animIdx]);

  return (
    <div
      className="vz2-pf-wrap"
      onPointerUp={() => setIsPointerDown(false)}
      onPointerLeave={() => setIsPointerDown(false)}
    >
      <div className="vz2-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="vz2-stage-head">
          <div>
            <h2 style={{ margin: 0, fontSize: 19 }}>Pathfinding Playground</h2>
            <p className="muted" style={{ margin: '3px 0 0', fontSize: 12.5 }}>
              Click or drag to draw walls, add weighted terrain (cost 5), move Start/End, generate mazes, and compare all 6 algorithms side by side.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn primary sm" onClick={handleRun}>
              <Play size={13} /> Visualize {PATH_ALGO_META[algo].label}
            </button>
            <button type="button" className="btn sm" onClick={handleCompare}>
              <BarChart3 size={13} /> Compare All 6
            </button>
          </div>
        </div>

        {/* Algorithm selector & optimality badge */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {PATH_ALGO_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              className={`filter-chip ${algo === k ? 'active' : ''}`}
              onClick={() => { setAlgo(k); clearPath(); }}
            >
              {PATH_ALGO_META[k].label}
            </button>
          ))}
        </div>

        <div className={`vz2-mycode-alert ${optInfo.ok ? 'ok-note' : 'warn'}`}>
          <span>
            <strong>{optInfo.ok ? 'Optimal ✓' : 'Not Guaranteed Optimal'}:</strong> {optInfo.text}
          </span>
        </div>

        {/* Toolbar: Tools, Mazes, Dimensions, Options */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            {(
              [
                ['wall', 'Draw Wall'],
                ['weight', 'Weight (5)'],
                ['erase', 'Erase'],
                ['start', 'Move Start'],
                ['end', 'Move End'],
              ] as Array<[GridTool, string]>
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                className={`btn sm ${tool === t ? 'primary' : ''}`}
                onClick={() => setTool(t)}
              >
                {t === 'erase' ? <Eraser size={12} /> : null} {label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                setGrid(generateRandomMaze(rows, cols, start, end, 0.28));
                setComparison(null);
                clearPath();
              }}
            >
              <Shuffle size={12} /> Random Walls
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                setGrid(generateRecursiveDivisionMaze(rows, cols, start, end));
                setComparison(null);
                clearPath();
              }}
            >
              Recursive Maze
            </button>
            <button type="button" className="btn sm" onClick={clearPath}>Clear Path</button>
            <button
              type="button"
              className="btn sm"
              onClick={() => { setGrid(createEmptyGrid(rows, cols)); setComparison(null); clearPath(); }}
            >
              <Trash2 size={12} /> Clear Grid
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Grid Size:
            <select className="input sm-select" value={dimIdx} onChange={(e) => changeDimensions(Number(e.target.value))}>
              {DIMS.map((d, i) => <option key={d.label} value={i}>{d.label}</option>)}
            </select>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={allowDiagonal} onChange={(e) => { setAllowDiagonal(e.target.checked); clearPath(); }} />
            Allow diagonal movement
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Speed:
            <select className="input sm-select" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              <option value={1}>Slow</option>
              <option value={2}>Medium</option>
              <option value={5}>Fast</option>
              <option value={12}>Turbo</option>
            </select>
          </label>
          {result && (
            <button type="button" className="btn sm" onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause size={12} /> : <Play size={12} />} {playing ? 'Pause' : 'Resume'}
            </button>
          )}
          {result && (
            <button type="button" className="btn sm" onClick={() => { setAnimIdx(0); setPlaying(true); }}>
              <RotateCcw size={12} /> Replay
            </button>
          )}
        </div>

        {/* Legend */}
        <div className="vz2-legend">
          <span><i className="vz2-legend-dot" style={{ background: '#22c55e' }} />Start</span>
          <span><i className="vz2-legend-dot" style={{ background: '#ef4444' }} />End</span>
          <span><i className="vz2-legend-dot" style={{ background: '#1e293b' }} />Wall</span>
          <span><i className="vz2-legend-dot" style={{ background: '#f59e0b' }} />Weight (5)</span>
          <span><i className="vz2-legend-dot" style={{ background: '#06b6d4' }} />Visited</span>
          <span><i className="vz2-legend-dot" style={{ background: '#a855f7' }} />Final Path</span>
        </div>

        {/* Interactive Grid */}
        <div className="vz2-pf-scroll">
          <div
            className="vz2-pf-grid"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(20px, 1fr))` }}
            role="grid"
            aria-label="Interactive pathfinding grid"
          >
            {grid.map((row, r) =>
              row.map((cell, c) => {
                const key = `${r},${c}`;
                const isStart = r === start.r && c === start.c;
                const isEnd = r === end.r && c === end.c;
                const isPath = pathSet.has(key);
                const isVis = visitedSet.has(key);
                const cls = isStart
                  ? 'pf-start'
                  : isEnd
                    ? 'pf-end'
                    : cell === 'wall'
                      ? 'pf-wall'
                      : isPath
                        ? 'pf-path'
                        : isVis
                          ? 'pf-vis'
                          : cell === 'weight'
                            ? 'pf-weight'
                            : '';
                return (
                  <div
                    key={key}
                    className={`vz2-pf-cell ${cls}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setIsPointerDown(true);
                      applyCell(r, c);
                    }}
                    onPointerEnter={() => {
                      if (isPointerDown) applyCell(r, c);
                    }}
                    title={`(${r}, ${c})${cell === 'weight' ? ' · cost 5' : cell === 'wall' ? ' · wall' : ''}`}
                  >
                    {isStart ? 'S' : isEnd ? 'E' : cell === 'weight' ? '5' : ''}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Live Metrics */}
        {result && (
          <div className="cls-kpi-strip">
            <div className="cls-kpi">
              <strong>{result.visitedOrder.length}</strong>
              <span>Cells Visited</span>
            </div>
            <div className={`cls-kpi ${result.found ? 'ok' : ''}`}>
              <strong>{result.found ? result.path.length : 'None'}</strong>
              <span>Path Length</span>
            </div>
            <div className="cls-kpi">
              <strong>{result.found ? result.totalCost : '∞'}</strong>
              <span>Total Path Cost</span>
            </div>
            <div className={`cls-kpi ${result.guaranteesOptimal ? 'ok' : ''}`}>
              <strong>{result.guaranteesOptimal ? 'Yes' : 'No'}</strong>
              <span>Optimal Guaranteed?</span>
            </div>
          </div>
        )}

        {/* Side-by-Side Comparison Table */}
        {comparison && (
          <div style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 14.5 }}>Side-by-Side Comparison (Identical Grid)</h3>
            <div className="history-table-wrap">
              <table className="history-table">
                <thead>
                  <tr>
                    <th>Algorithm</th>
                    <th>Found?</th>
                    <th>Visited Cells</th>
                    <th>Path Steps</th>
                    <th>Total Cost</th>
                    <th>Optimal?</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((res) => (
                    <tr
                      key={res.algo}
                      style={{ cursor: 'pointer', fontWeight: res.algo === algo ? 700 : undefined }}
                      onClick={() => {
                        setAlgo(res.algo);
                        setResult(res);
                        setAnimIdx(res.visitedOrder.length + res.path.length);
                      }}
                    >
                      <td>{res.label}</td>
                      <td>{res.found ? 'Yes' : 'No'}</td>
                      <td className="mono">{res.visitedOrder.length}</td>
                      <td className="mono">{res.found ? res.path.length : '-'}</td>
                      <td className="mono">{res.found ? res.totalCost : '∞'}</td>
                      <td style={{ color: res.guaranteesOptimal ? '#22c55e' : '#f59e0b' }}>
                        {res.guaranteesOptimal ? 'Guaranteed' : 'Not guaranteed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
