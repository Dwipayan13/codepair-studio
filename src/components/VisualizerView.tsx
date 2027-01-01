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
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

type AlgoKey =
  | 'bubble'
  | 'cocktail'
  | 'selection'
  | 'insertion'
  | 'merge'
  | 'quick'
  | 'heap'
  | 'linear'
  | 'binary'
  | 'kadane'
  | 'sliding'
  | 'twopointer'
  | 'bfs'
  | 'dfs';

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

interface GraphStep {
  current: string | null;
  visited: string[];
  frontier: string[]; // Queue for BFS, Stack for DFS
  activeEdge: [string, string] | null;
  message: string;
}

const GRAPH_NODES: Array<{ id: string; x: number; y: number }> = [
  { id: 'A', x: 260, y: 40 },
  { id: 'B', x: 130, y: 120 },
  { id: 'C', x: 390, y: 120 },
  { id: 'D', x: 65, y: 215 },
  { id: 'E', x: 195, y: 215 },
  { id: 'F', x: 325, y: 215 },
  { id: 'G', x: 455, y: 215 },
];

const GRAPH_EDGES: Array<[string, string]> = [
  ['A', 'B'],
  ['A', 'C'],
  ['B', 'D'],
  ['B', 'E'],
  ['C', 'F'],
  ['C', 'G'],
  ['E', 'F'],
];

const GRAPH_ADJ: Record<string, string[]> = {
  A: ['B', 'C'],
  B: ['D', 'E'],
  C: ['F', 'G'],
  D: [],
  E: ['F'],
  F: [],
  G: [],
};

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
  sliding: {
    name: 'Sliding Window',
    time: 'O(n)',
    space: 'O(1)',
    desc: 'Finds the maximum sum of any contiguous subarray of size k by sliding a fixed-width window across the array.',
  },
  twopointer: {
    name: 'Two Pointers',
    time: 'O(n)',
    space: 'O(1)',
    desc: 'Moves Left and Right pointers inward on a sorted array to find two elements summing to the target.',
  },
  bfs: {
    name: 'Graph BFS',
    time: 'O(V + E)',
    space: 'O(V)',
    desc: 'Explores vertices level-by-level from A using a FIFO Queue.',
  },
  dfs: {
    name: 'Graph DFS',
    time: 'O(V + E)',
    space: 'O(V)',
    desc: 'Explores deeply along each branch from A before backtracking using a Stack.',
  },
  heap: {
    name: 'Heap Sort',
    time: 'O(n log n)',
    space: 'O(1)',
    desc: 'Builds a max-heap in place and repeatedly extracts the largest root to the sorted suffix.',
  },
  cocktail: {
    name: 'Cocktail Sort',
    time: 'O(n²)',
    space: 'O(1)',
    desc: 'Bidirectional Bubble Sort that sweeps left-to-right then right-to-left each pass.',
  },
  kadane: {
    name: 'Kadane Max Subarray',
    time: 'O(n)',
    space: 'O(1)',
    desc: 'Scans once to track the contiguous subarray achieving the maximum running sum.',
  },
  linear: {
    name: 'Linear Search',
    time: 'O(n)',
    space: 'O(1)',
    desc: 'Checks each element sequentially until the target value is found or the array ends.',
  },
};

function buildHeapSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const n = arr.length;
  const steps: AlgoStep[] = [];
  const sorted: number[] = [];
  let comparisons = 0, swaps = 0;
  steps.push({ array: arr.slice(), active: [], sorted: [], comparisons, swaps, message: 'Starting Heap Sort (build max-heap).' });
  const heapify = (size: number, i: number) => {
    let largest = i;
    const l = 2 * i + 1, r = 2 * i + 2;
    if (l < size) { comparisons++; if (arr[l] > arr[largest]) largest = l; }
    if (r < size) { comparisons++; if (arr[r] > arr[largest]) largest = r; }
    if (largest !== i) {
      [arr[i], arr[largest]] = [arr[largest], arr[i]]; swaps++;
      steps.push({ array: arr.slice(), active: [i, largest], sorted: sorted.slice(), comparisons, swaps, message: `Sifted down: swapped index ${i} and ${largest}.` });
      heapify(size, largest);
    }
  };
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) heapify(n, i);
  for (let end = n - 1; end > 0; end--) {
    [arr[0], arr[end]] = [arr[end], arr[0]]; swaps++;
    sorted.push(end);
    steps.push({ array: arr.slice(), active: [0, end], sorted: sorted.slice(), comparisons, swaps, message: `Extracted max ${arr[end]} to index ${end}.` });
    heapify(end, 0);
  }
  sorted.push(0);
  steps.push({ array: arr.slice(), active: [], sorted, comparisons, swaps, message: `Heap Sort complete: [${arr.join(', ')}].` });
  return steps;
}

function buildCocktailSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  const sorted: number[] = [];
  let comparisons = 0, swaps = 0, start = 0, end = arr.length - 1, swapped = true;
  steps.push({ array: arr.slice(), active: [], sorted: [], comparisons, swaps, message: 'Starting Cocktail Shaker Sort.' });
  while (swapped && start < end) {
    swapped = false;
    for (let i = start; i < end; i++) {
      comparisons++;
      if (arr[i] > arr[i + 1]) {
        [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]; swaps++; swapped = true;
        steps.push({ array: arr.slice(), active: [i, i + 1], sorted: sorted.slice(), comparisons, swaps, message: `Forward swap at ${i} & ${i + 1}.` });
      }
    }
    sorted.push(end--);
    if (!swapped) break;
    swapped = false;
    for (let i = end; i > start; i--) {
      comparisons++;
      if (arr[i - 1] > arr[i]) {
        [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; swaps++; swapped = true;
        steps.push({ array: arr.slice(), active: [i - 1, i], sorted: sorted.slice(), comparisons, swaps, message: `Backward swap at ${i - 1} & ${i}.` });
      }
    }
    sorted.push(start++);
  }
  steps.push({ array: arr.slice(), active: [], sorted: arr.map((_, i) => i), comparisons, swaps, message: `Cocktail Sort complete: [${arr.join(', ')}].` });
  return steps;
}

function buildKadaneSteps(input: number[]): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  let cur = arr[0], best = arr[0], curStart = 0, bestL = 0, bestR = 0;
  steps.push({ array: arr.slice(), active: [0], sorted: [0], comparisons: 0, swaps: 0, message: `Init cur=${cur}, best=${best} at index 0.` });
  for (let i = 1; i < arr.length; i++) {
    if (cur + arr[i] < arr[i]) { cur = arr[i]; curStart = i; } else { cur += arr[i]; }
    if (cur > best) { best = cur; bestL = curStart; bestR = i; }
    const active = Array.from({ length: i - curStart + 1 }, (_, k) => curStart + k);
    const sorted = Array.from({ length: bestR - bestL + 1 }, (_, k) => bestL + k);
    steps.push({ array: arr.slice(), active, sorted, comparisons: i, swaps: 0, message: `i=${i} (val=${arr[i]}): cur=${cur}, best=${best} ([${bestL}..${bestR}]).` });
  }
  return steps;
}

function buildLinearSteps(input: number[], target: number): AlgoStep[] {
  const arr = input.slice();
  const steps: AlgoStep[] = [];
  steps.push({ array: arr.slice(), active: [], sorted: [], comparisons: 0, swaps: 0, message: `Searching for ${target} linearly.` });
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === target) {
      steps.push({ array: arr.slice(), active: [i], sorted: [i], found: i, comparisons: i + 1, swaps: 0, message: `Found ${target} at index ${i}!` });
      return steps;
    }
    steps.push({ array: arr.slice(), active: [i], sorted: [], comparisons: i + 1, swaps: 0, message: `arr[${i}] = ${arr[i]} != ${target}.` });
  }
  steps.push({ array: arr.slice(), active: [], sorted: [], comparisons: arr.length, swaps: 0, message: `${target} not found in array.` });
  return steps;
}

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
      if (left[i] <= right[j]) arr[k] = left[i++];
      else arr[k] = right[j++];
      writes++;
      steps.push({
        array: arr.slice(),
        active: [k],
        pivot: m,
        sorted: l === 0 && r === arr.length - 1 ? Array.from({ length: k + 1 }, (_, x) => x) : [],
        comparisons,
        swaps: writes,
        message: `Merge [${l}..${m}] & [${m + 1}..${r}] -> wrote ${arr[k]} at index ${k}.`,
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
      message: `mid=${mid} (${arr[mid]}) != ${target} -> search ${dir}.`,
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

function buildSlidingWindowSteps(input: number[], kRaw: number): AlgoStep[] {
  const arr = input.slice();
  const k = Math.max(1, Math.min(arr.length, Math.floor(kRaw) || 3));
  const steps: AlgoStep[] = [];
  let sum = 0;
  let best = -Infinity;
  let bestRange: number[] = [];

  for (let r = 0; r < arr.length; r++) {
    sum += arr[r];
    const l = Math.max(0, r - k + 1);
    const windowIdx = Array.from({ length: r - l + 1 }, (_, x) => l + x);
    if (r >= k - 1) {
      if (sum > best) {
        best = sum;
        bestRange = windowIdx.slice();
      }
      steps.push({
        array: arr.slice(),
        active: windowIdx,
        sorted: bestRange.slice(),
        comparisons: r - k + 2,
        swaps: 0,
        message: `Window [${l}..${r}] sum = ${sum} | Best max = ${best}.`,
      });
      sum -= arr[l];
    } else {
      steps.push({
        array: arr.slice(),
        active: windowIdx,
        sorted: [],
        comparisons: 0,
        swaps: 0,
        message: `Expanding initial window [${l}..${r}], sum = ${sum}.`,
      });
    }
  }
  return steps;
}

function buildTwoPointerSteps(input: number[], target: number): AlgoStep[] {
  const arr = input.slice().sort((a, b) => a - b);
  const steps: AlgoStep[] = [];
  let l = 0;
  let r = arr.length - 1;
  let cmp = 0;

  while (l < r) {
    const s = arr[l] + arr[r];
    cmp++;
    if (s === target) {
      steps.push({
        array: arr.slice(),
        active: [l, r],
        found: l,
        sorted: [l, r],
        comparisons: cmp,
        swaps: 0,
        message: `Found pair! arr[${l}] (${arr[l]}) + arr[${r}] (${arr[r]}) = ${target}.`,
      });
      return steps;
    }
    steps.push({
      array: arr.slice(),
      active: [l, r],
      pivot: s < target ? l : r,
      sorted: [],
      comparisons: cmp,
      swaps: 0,
      message: `${arr[l]} + ${arr[r]} = ${s} ${s < target ? '<' : '>'} ${target} -> move ${s < target ? 'L right' : 'R left'}.`,
    });
    if (s < target) l++;
    else r--;
  }
  steps.push({
    array: arr.slice(),
    active: [],
    sorted: [],
    comparisons: cmp,
    swaps: 0,
    message: `No pair sums to ${target} in [${arr.join(', ')}].`,
  });
  return steps;
}

function buildBfsSteps(): GraphStep[] {
  const visited = new Set<string>(['A']);
  const queue: string[] = ['A'];
  const steps: GraphStep[] = [
    {
      current: null,
      visited: [],
      frontier: queue.slice(),
      activeEdge: null,
      message: 'Enqueue start vertex A.',
    },
  ];
  const order: string[] = [];

  while (queue.length > 0) {
    const u = queue.shift()!;
    order.push(u);
    steps.push({
      current: u,
      visited: order.slice(),
      frontier: queue.slice(),
      activeEdge: null,
      message: `Pop ${u} from queue and visit it.`,
    });
    for (const v of GRAPH_ADJ[u] ?? []) {
      if (!visited.has(v)) {
        visited.add(v);
        queue.push(v);
        steps.push({
          current: u,
          visited: order.slice(),
          frontier: queue.slice(),
          activeEdge: [u, v],
          message: `Discover edge ${u} -> ${v}, enqueue ${v}.`,
        });
      }
    }
  }
  steps.push({
    current: null,
    visited: order.slice(),
    frontier: [],
    activeEdge: null,
    message: `BFS complete! Order: ${order.join(' -> ')}.`,
  });
  return steps;
}

function buildDfsSteps(): GraphStep[] {
  const visited = new Set<string>();
  const stack: string[] = ['A'];
  const order: string[] = [];
  const steps: GraphStep[] = [
    {
      current: null,
      visited: [],
      frontier: stack.slice(),
      activeEdge: null,
      message: 'Push start vertex A onto stack.',
    },
  ];

  while (stack.length > 0) {
    const u = stack.pop()!;
    if (visited.has(u)) continue;
    visited.add(u);
    order.push(u);
    steps.push({
      current: u,
      visited: order.slice(),
      frontier: stack.slice(),
      activeEdge: null,
      message: `Pop ${u} from stack and visit it.`,
    });
    const neighbors = (GRAPH_ADJ[u] ?? []).slice().reverse();
    for (const v of neighbors) {
      if (!visited.has(v)) {
        stack.push(v);
        steps.push({
          current: u,
          visited: order.slice(),
          frontier: stack.slice(),
          activeEdge: [u, v],
          message: `Push neighbor ${v} (from ${u}) onto stack.`,
        });
      }
    }
  }
  steps.push({
    current: null,
    visited: order.slice(),
    frontier: [],
    activeEdge: null,
    message: `DFS complete! Order: ${order.join(' -> ')}.`,
  });
  return steps;
}

interface VisualizerViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
}

export const VisualizerView: React.FC<VisualizerViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
}) => {
  const [algo, setAlgo] = useState<AlgoKey>('quick');
  const [rawInput, setRawInput] = useState('38, 27, 43, 3, 9, 82, 10, 54');
  const [target, setTarget] = useState(43);
  const [windowK, setWindowK] = useState(3);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(420);

  const isGraph = algo === 'bfs' || algo === 'dfs';

  const numbers = useMemo(() => {
    const parsed = rawInput
      .split(/[,\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n))
      .slice(0, 16);
    return parsed.length >= 2 ? parsed : [38, 27, 43, 3, 9, 82, 10];
  }, [rawInput]);

  const arraySteps = useMemo(() => {
    if (algo === 'bubble') return buildBubbleSteps(numbers);
    if (algo === 'cocktail') return buildCocktailSteps(numbers);
    if (algo === 'selection') return buildSelectionSteps(numbers);
    if (algo === 'insertion') return buildInsertionSteps(numbers);
    if (algo === 'merge') return buildMergeSteps(numbers);
    if (algo === 'quick') return buildQuickSteps(numbers);
    if (algo === 'heap') return buildHeapSteps(numbers);
    if (algo === 'linear') return buildLinearSteps(numbers, target);
    if (algo === 'binary') return buildBinarySteps(numbers, target);
    if (algo === 'kadane') return buildKadaneSteps(numbers);
    if (algo === 'sliding') return buildSlidingWindowSteps(numbers, windowK);
    if (algo === 'twopointer') return buildTwoPointerSteps(numbers, target);
    return [];
  }, [algo, numbers, target, windowK]);

  const graphSteps = useMemo(() => {
    if (algo === 'bfs') return buildBfsSteps();
    if (algo === 'dfs') return buildDfsSteps();
    return [];
  }, [algo]);

  const totalSteps = isGraph ? graphSteps.length : arraySteps.length;
  const safeIdx = Math.min(stepIdx, Math.max(0, totalSteps - 1));
  const curArr = isGraph ? null : arraySteps[safeIdx];
  const curGraph = isGraph ? graphSteps[safeIdx] : null;
  const maxVal = curArr ? Math.max(1, ...curArr.array.map((v) => Math.abs(v))) : 1;

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [algo, rawInput, target, windowK]);

  useEffect(() => {
    if (!playing) return;
    if (safeIdx >= totalSteps - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStepIdx((i) => i + 1), speedMs);
    return () => window.clearTimeout(id);
  }, [playing, safeIdx, totalSteps, speedMs]);

  const meta = ALGO_META[algo];
  const nodeMap = new Map(GRAPH_NODES.map((n) => [n.id, n]));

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
        <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
      </header>

      <main className="home-main">
        <div className="filter-chips" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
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

          {isGraph && curGraph ? (
            <div className="viz-graph-wrap">
              <svg viewBox="0 0 520 260" className="viz-graph-svg" role="img" aria-label="Graph traversal visualization">
                {GRAPH_EDGES.map(([u, v]) => {
                  const a = nodeMap.get(u)!;
                  const b = nodeMap.get(v)!;
                  const isActive =
                    curGraph.activeEdge &&
                    curGraph.activeEdge[0] === u &&
                    curGraph.activeEdge[1] === v;
                  return (
                    <line
                      key={`${u}-${v}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isActive ? '#38bdf8' : 'rgba(148,163,184,0.35)'}
                      strokeWidth={isActive ? 4 : 2}
                    />
                  );
                })}
                {GRAPH_NODES.map((node) => {
                  const isCur = curGraph.current === node.id;
                  const isVis = curGraph.visited.includes(node.id);
                  const isFront = curGraph.frontier.includes(node.id);
                  const stateCls = isCur
                    ? 'current'
                    : isVis
                      ? 'visited'
                      : isFront
                        ? 'frontier'
                        : 'idle';
                  return (
                    <g key={node.id} className={`viz-node ${stateCls}`}>
                      <circle cx={node.x} cy={node.y} r={22} strokeWidth={2} />
                      <text
                        x={node.x}
                        y={node.y + 5}
                        textAnchor="middle"
                        fontWeight={700}
                        fontSize={14}
                      >
                        {node.id}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="viz-graph-meta">
                <div className="example-box" style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>
                  <strong>{algo === 'bfs' ? 'Queue' : 'Stack'}:</strong> [
                  {curGraph.frontier.join(', ')}]
                </div>
                <div className="example-box" style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>
                  <strong>Visited Order:</strong> {curGraph.visited.join(' -> ') || '—'}
                </div>
              </div>
            </div>
          ) : (
            curArr && (
              <div className="viz-stage" aria-live="polite">
                {curArr.array.map((val, idx) => {
                  const heightPct = Math.max(12, Math.round((Math.abs(val) / maxVal) * 100));
                  const cls =
                    curArr.found === idx
                      ? 'found'
                      : curArr.pivot === idx
                        ? 'pivot'
                        : curArr.sorted.includes(idx)
                          ? 'sorted'
                          : curArr.active.includes(idx)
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
            )
          )}

          {/* Step Narration */}
          <div className="viz-status">
            <span>{isGraph ? curGraph?.message : curArr?.message}</span>
            <span className="mono" style={{ color: 'var(--dim)', whiteSpace: 'nowrap' }}>
              Step {safeIdx + 1}/{totalSteps}
              {!isGraph && curArr ? ` · Cmp: ${curArr.comparisons} · Swaps: ${curArr.swaps}` : ''}
            </span>
          </div>

          {/* Controls */}
          <div className="viz-controls">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn primary sm"
                onClick={() => {
                  if (safeIdx >= totalSteps - 1) setStepIdx(0);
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
                disabled={safeIdx >= totalSteps - 1}
                onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(totalSteps - 1, i + 1)); }}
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
              {!isGraph && (
                <input
                  type="text"
                  className="input mono"
                  style={{ width: 220 }}
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  aria-label="Custom array input"
                  title="Comma-separated numbers"
                />
              )}
              {(algo === 'binary' || algo === 'twopointer' || algo === 'linear') && (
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
              {algo === 'sliding' && (
                <input
                  type="number"
                  min={1}
                  max={8}
                  className="input mono"
                  style={{ width: 72 }}
                  value={windowK}
                  onChange={(e) => setWindowK(Number(e.target.value))}
                  aria-label="Window size k"
                  title="Window size k"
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

        {/* Algorithm Comparison Mode (runs all 7 sorting algorithms on the exact same input!) */}
        {!isGraph && (() => {
          const cmpRows = [
            { name: 'Bubble Sort', key: 'bubble' as AlgoKey, steps: buildBubbleSteps(numbers) },
            { name: 'Cocktail Sort', key: 'cocktail' as AlgoKey, steps: buildCocktailSteps(numbers) },
            { name: 'Selection Sort', key: 'selection' as AlgoKey, steps: buildSelectionSteps(numbers) },
            { name: 'Insertion Sort', key: 'insertion' as AlgoKey, steps: buildInsertionSteps(numbers) },
            { name: 'Merge Sort', key: 'merge' as AlgoKey, steps: buildMergeSteps(numbers) },
            { name: 'Quick Sort', key: 'quick' as AlgoKey, steps: buildQuickSteps(numbers) },
            { name: 'Heap Sort', key: 'heap' as AlgoKey, steps: buildHeapSteps(numbers) },
          ];
          return (
            <div className="history-card" style={{ padding: 18, marginTop: 16 }}>
              <div style={{ marginBottom: 10 }}>
                <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>Side-by-Side Sort Comparison (Same Input)</h3>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                  Actual operation counts measured on <code>[{numbers.join(', ')}]</code> — independent of animation speed.
                </p>
              </div>
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr><th>Algorithm</th><th>Comparisons</th><th>Swaps / Writes</th><th>Steps</th><th>Time</th><th>Space</th></tr>
                  </thead>
                  <tbody>
                    {cmpRows.map((row) => {
                      const last = row.steps[row.steps.length - 1];
                      return (
                        <tr key={row.key} onClick={() => setAlgo(row.key)} style={{ cursor: 'pointer' }}>
                          <td><strong>{row.name}</strong></td>
                          <td className="mono">{last?.comparisons ?? 0}</td>
                          <td className="mono">{last?.swaps ?? 0}</td>
                          <td className="mono">{row.steps.length}</td>
                          <td className="mono">{ALGO_META[row.key].time}</td>
                          <td className="mono">{ALGO_META[row.key].space}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
      </main>
    </div>
  );
};
