import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Code2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';

type AlgoKey = 'bubble' | 'selection' | 'insertion' | 'merge' | 'quick' | 'binary';

interface AlgoStep {
  array: number[];
  active: number[];
  sorted: number[];
  found?: number;
  pivot?: number;
  comparisons: number;
  swaps: number;
  message: string;
}

const ALGO_META: Record<
  AlgoKey,
  { name: string; time: string; space: string; desc: string }
> = {
  bubble: {
    name: 'Bubble Sort',
    time: 'O(n²)',
    space: 'O(1)',
    desc: 'Repeatedly compares adjacent elements and swaps them if out of order, bubbling the largest value to the end each pass.',
  },
  selection: {
    name: 'Selection Sort',
    time: 'O(n²)',
    space: 'O(1)',
    desc: 'Finds the minimum element from the unsorted region and swaps it into the front of that region on each pass.',
  },
  insertion: {
    name: 'Insertion Sort',
    time: 'O(n²)',
    space: 'O(1)',
    desc: 'Builds a sorted prefix one element at a time by shifting larger elements rightward until the current key fits.',
  },
  merge: {
    name: 'Merge Sort',
    time: 'O(n log n)',
    space: 'O(n)',
    desc: 'Divides the array recursively into halves and merges sorted halves stably back together.',
  },
  quick: {
    name: 'Quick Sort',
    time: 'O(n log n) avg',
    space: 'O(log n)',
    desc: 'Partitions the array around a pivot element so smaller values go left and larger values go right, then recurses.',
  },
  binary: {
    name: 'Binary Search',
    time: 'O(log n)',
    space: 'O(1)',
    desc: 'Halves a sorted search interval every step by comparing the target with the middle element.',
  },
};

function buildBubbleSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  const sorted: number[] = [];
  let comparisons = 0;
  let swaps = 0;

  steps.push({
    array: arr.slice(),
    active: [],
    sorted: [],
    comparisons,
    swaps,
    message: `Starting Bubble Sort on [${arr.join(', ')}].`,
  });

  for (let i = 0; i < arr.length; i++) {
    let swapped = false;
    for (let j = 0; j < arr.length - i - 1; j++) {
      comparisons++;
      steps.push({
        array: arr.slice(),
        active: [j, j + 1],
        sorted: sorted.slice(),
        comparisons,
        swaps,
        message: `Compare index ${j} (${arr[j]}) and index ${j + 1} (${arr[j + 1]}).`,
      });
      if (arr[j] > arr[j + 1]) {
        [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
        swaps++;
        swapped = true;
        steps.push({
          array: arr.slice(),
          active: [j, j + 1],
          sorted: sorted.slice(),
          comparisons,
          swaps,
          message: `Swap ${arr[j + 1]} and ${arr[j]} so the larger value moves right.`,
        });
      }
    }
    sorted.push(arr.length - i - 1);
    if (!swapped) {
      for (let k = 0; k < arr.length - i - 1; k++) sorted.push(k);
      steps.push({
        array: arr.slice(),
        active: [],
        sorted: Array.from({ length: arr.length }, (_, k) => k),
        comparisons,
        swaps,
        message: 'No swaps in this pass — array is already fully sorted!',
      });
      break;
    }
  }
  return steps;
}

function buildInsertionSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  let comparisons = 0;
  let swaps = 0;
  steps.push({
    array: arr.slice(),
    active: [0],
    sorted: [0],
    comparisons,
    swaps,
    message: `Index 0 (${arr[0]}) forms the initial sorted prefix.`,
  });

  for (let i = 1; i < arr.length; i++) {
    const key = arr[i];
    let j = i - 1;
    steps.push({
      array: arr.slice(),
      active: [i],
      sorted: Array.from({ length: i }, (_, k) => k),
      comparisons,
      swaps,
      message: `Pick key ${key} at index ${i} to insert into sorted prefix [0..${i - 1}].`,
    });
    while (j >= 0) {
      comparisons++;
      if (arr[j] > key) {
        arr[j + 1] = arr[j];
        swaps++;
        steps.push({
          array: arr.slice(),
          active: [j, j + 1],
          sorted: Array.from({ length: i }, (_, k) => k),
          comparisons,
          swaps,
          message: `Shift ${arr[j]} right to index ${j + 1}.`,
        });
        j--;
      } else {
        break;
      }
    }
    arr[j + 1] = key;
    steps.push({
      array: arr.slice(),
      active: [j + 1],
      sorted: Array.from({ length: i + 1 }, (_, k) => k),
      comparisons,
      swaps,
      message: `Place key ${key} at index ${j + 1}.`,
    });
  }
  return steps;
}

function buildSelectionSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  const sorted: number[] = [];
  let comparisons = 0;
  let swaps = 0;
  for (let i = 0; i < arr.length; i++) {
    let minIdx = i;
    for (let j = i + 1; j < arr.length; j++) {
      comparisons++;
      steps.push({
        array: arr.slice(),
        active: [j, minIdx],
        pivot: minIdx,
        sorted: sorted.slice(),
        comparisons,
        swaps,
        message: `Compare ${arr[j]} (idx ${j}) with current min ${arr[minIdx]} (idx ${minIdx}).`,
      });
      if (arr[j] < arr[minIdx]) minIdx = j;
    }
    if (minIdx !== i) {
      [arr[i], arr[minIdx]] = [arr[minIdx], arr[i]];
      swaps++;
    }
    sorted.push(i);
    steps.push({
      array: arr.slice(),
      active: [i],
      sorted: sorted.slice(),
      comparisons,
      swaps,
      message: `Placed minimum ${arr[i]} at sorted index ${i}.`,
    });
  }
  return steps;
}

function buildMergeSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  let comparisons = 0;
  let writes = 0;

  function mergeSort(l: number, r: number) {
    if (l >= r) return;
    const m = Math.floor((l + r) / 2);
    mergeSort(l, m);
    mergeSort(m + 1, r);

    const left = arr.slice(l, m + 1);
    const right = arr.slice(m + 1, r + 1);
    let i = 0, j = 0, k = l;
    while (i < left.length && j < right.length) {
      comparisons++;
      if (left[i] <= right[j]) {
        arr[k] = left[i++];
      } else {
        arr[k] = right[j++];
      }
      writes++;
      steps.push({
        array: arr.slice(),
        active: [k],
        pivot: m,
        sorted: l === 0 && r === arr.length - 1 ? Array.from({ length: k + 1 }, (_, x) => x) : [],
        comparisons,
        swaps: writes,
        message: `Merge [${l}..${m}] & [${m + 1}..${r}] → wrote ${arr[k]} at index ${k}.`,
      });
      k++;
    }
    while (i < left.length) { arr[k++] = left[i++]; writes++; }
    while (j < right.length) { arr[k++] = right[j++]; writes++; }
    steps.push({
      array: arr.slice(),
      active: Array.from({ length: r - l + 1 }, (_, x) => l + x),
      sorted: l === 0 && r === arr.length - 1 ? Array.from({ length: arr.length }, (_, x) => x) : [],
      comparisons,
      swaps: writes,
      message: `Merged sorted segment [${l}..${r}].`,
    });
  }

  steps.push({
    array: arr.slice(),
    active: [],
    sorted: [],
    comparisons: 0,
    swaps: 0,
    message: `Starting Merge Sort on [${arr.join(', ')}].`,
  });
  mergeSort(0, arr.length - 1);
  return steps;
}

function buildQuickSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  const sortedSet = new Set<number>();
  let comparisons = 0;
  let swaps = 0;

  steps.push({
    array: arr.slice(),
    active: [],
    sorted: [],
    comparisons,
    swaps,
    message: `Starting Quick Sort on [${arr.join(', ')}].`,
  });

  function partition(lo: number, hi: number): number {
    const pivotVal = arr[hi];
    let i = lo;
    steps.push({
      array: arr.slice(),
      active: [],
      pivot: hi,
      sorted: Array.from(sortedSet),
      comparisons,
      swaps,
      message: `Partition [${lo}..${hi}] using pivot ${pivotVal} at index ${hi}.`,
    });
    for (let j = lo; j < hi; j++) {
      comparisons++;
      steps.push({
        array: arr.slice(),
        active: [j, i],
        pivot: hi,
        sorted: Array.from(sortedSet),
        comparisons,
        swaps,
        message: `Compare ${arr[j]} with pivot ${pivotVal}.`,
      });
      if (arr[j] < pivotVal) {
        if (i !== j) {
          [arr[i], arr[j]] = [arr[j], arr[i]];
          swaps++;
          steps.push({
            array: arr.slice(),
            active: [i, j],
            pivot: hi,
            sorted: Array.from(sortedSet),
            comparisons,
            swaps,
            message: `${arr[i]} < ${pivotVal}, swap into left partition at index ${i}.`,
          });
        }
        i++;
      }
    }
    [arr[i], arr[hi]] = [arr[hi], arr[i]];
    swaps++;
    sortedSet.add(i);
    steps.push({
      array: arr.slice(),
      active: [i],
      sorted: Array.from(sortedSet),
      comparisons,
      swaps,
      message: `Pivot ${pivotVal} placed in final sorted position ${i}.`,
    });
    return i;
  }

  function qs(lo: number, hi: number) {
    if (lo > hi) return;
    if (lo === hi) {
      sortedSet.add(lo);
      return;
    }
    const p = partition(lo, hi);
    qs(lo, p - 1);
    qs(p + 1, hi);
  }

  qs(0, arr.length - 1);
  steps.push({
    array: arr.slice(),
    active: [],
    sorted: Array.from({ length: arr.length }, (_, k) => k),
    comparisons,
    swaps,
    message: 'Quick Sort complete!',
  });
  return steps;
}

function buildBinarySteps(input: number[], target: number): AlgoStep[] {
  const arr = input.slice().sort((a, b) => a - b);
  const steps: AlgoStep[] = [];
  let lo = 0;
  let hi = arr.length - 1;
  let comparisons = 0;

  steps.push({
    array: arr.slice(),
    active: [lo, hi],
    sorted: [],
    comparisons,
    swaps: 0,
    message: `Searching for ${target} in sorted array [${arr.join(', ')}].`,
  });

  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    comparisons++;
    if (arr[mid] === target) {
      steps.push({
        array: arr.slice(),
        active: [mid],
        found: mid,
        sorted: [],
        comparisons,
        swaps: 0,
        message: `Found target ${target} at index ${mid}!`,
      });
      return steps;
    }
    const dir = arr[mid] < target ? 'right half' : 'left half';
    steps.push({
      array: arr.slice(),
      active: [lo, hi],
      pivot: mid,
      sorted: [],
      comparisons,
      swaps: 0,
      message: `mid=${mid} (${arr[mid]}) ≠ ${target} → search ${dir}.`,
    });
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }

  steps.push({
    array: arr.slice(),
    active: [],
    sorted: [],
    comparisons,
    swaps: 0,
    message: `Target ${target} is not present in the array (returned -1).`,
  });
  return steps;
}

interface VisualizerViewProps {
  onBack: () => void;
}

export const VisualizerView: React.FC<VisualizerViewProps> = ({ onBack }) => {
  const [algo, setAlgo] = useState<AlgoKey>('quick');
  const [rawInput, setRawInput] = useState('38, 27, 43, 3, 9, 82, 10, 54');
  const [target, setTarget] = useState(43);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(420);

  const numbers = useMemo(() => {
    const parsed = rawInput
      .split(/[,\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n))
      .slice(0, 16);
    return parsed.length >= 2 ? parsed : [38, 27, 43, 3, 9, 82, 10];
  }, [rawInput]);

  const steps = useMemo(() => {
    if (algo === 'bubble') return buildBubbleSteps(numbers);
    if (algo === 'selection') return buildSelectionSteps(numbers);
    if (algo === 'insertion') return buildInsertionSteps(numbers);
    if (algo === 'merge') return buildMergeSteps(numbers);
    if (algo === 'quick') return buildQuickSteps(numbers);
    return buildBinarySteps(numbers, target);
  }, [algo, numbers, target]);

  const safeIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));
  const cur = steps[safeIdx];
  const maxVal = Math.max(1, ...cur.array.map((v) => Math.abs(v)));

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [algo, rawInput, target]);

  useEffect(() => {
    if (!playing) return;
    if (safeIdx >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStepIdx((i) => i + 1), speedMs);
    return () => window.clearTimeout(id);
  }, [playing, safeIdx, steps.length, speedMs]);

  const meta = ALGO_META[algo];

  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          <div className="brand-icon">
            <Code2 size={18} />
          </div>
          <div>
            <span className="brand-name">Algorithm Visualizer</span>
          </div>
        </div>
        <div className="filter-chips">
          {(Object.keys(ALGO_META) as AlgoKey[]).map((k) => (
            <button
              key={k}
              type="button"
              className={`filter-chip ${algo === k ? 'active' : ''}`}
              onClick={() => setAlgo(k)}
            >
              {ALGO_META[k].name}
            </button>
          ))}
        </div>
      </header>

      <main className="home-main">
        <div className="history-card" style={{ padding: 20 }}>
          <div className="viz-head">
            <div>
              <h2 style={{ margin: '0 0 4px' }}>{meta.name}</h2>
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>{meta.desc}</p>
            </div>
            <div className="viz-badges">
              <span className="lang-pill">Time: {meta.time}</span>
              <span className="lang-pill">Space: {meta.space}</span>
            </div>
          </div>

          {/* Bars Canvas */}
          <div className="viz-stage" aria-live="polite">
            {cur.array.map((val, idx) => {
              const heightPct = Math.max(12, Math.round((Math.abs(val) / maxVal) * 100));
              const cls =
                cur.found === idx
                  ? 'found'
                  : cur.pivot === idx
                    ? 'pivot'
                    : cur.sorted.includes(idx)
                      ? 'sorted'
                      : cur.active.includes(idx)
                        ? 'active'
                        : '';
              return (
                <div key={idx} className="viz-col">
                  <div className={`viz-bar ${cls}`} style={{ height: `${heightPct}%` }}>
                    <span>{val}</span>
                  </div>
                  <div className="viz-idx">{idx}</div>
                </div>
              );
            })}
          </div>

          {/* Step Narration */}
          <div className="viz-status">
            <span>{cur.message}</span>
            <span className="mono" style={{ color: 'var(--dim)', whiteSpace: 'nowrap' }}>
              Step {safeIdx + 1}/{steps.length} · Cmp: {cur.comparisons} · Swaps: {cur.swaps}
            </span>
          </div>

          {/* Controls */}
          <div className="viz-controls">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn primary sm"
                onClick={() => {
                  if (safeIdx >= steps.length - 1) setStepIdx(0);
                  setPlaying((p) => !p);
                }}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={safeIdx <= 0}
                onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }}
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={safeIdx >= steps.length - 1}
                onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(steps.length - 1, i + 1)); }}
              >
                Next <ChevronRight size={14} />
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => { setPlaying(false); setStepIdx(0); }}
              >
                <RotateCcw size={13} /> Reset
              </button>
            </div>

            <div className="viz-inputs">
              <input
                type="text"
                className="input mono"
                style={{ width: 220 }}
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                aria-label="Custom array input"
                title="Comma-separated numbers"
              />
              {algo === 'binary' && (
                <input
                  type="number"
                  className="input mono"
                  style={{ width: 84 }}
                  value={target}
                  onChange={(e) => setTarget(Number(e.target.value))}
                  aria-label="Search target"
                  title="Target value"
                />
              )}
              <label className="viz-speed">
                <span>Speed</span>
                <input
                  type="range"
                  min={120}
                  max={950}
                  step={50}
                  value={1070 - speedMs}
                  onChange={(e) => setSpeedMs(1070 - Number(e.target.value))}
                />
              </label>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
