import { ALGO_CATALOG, GRAPH_PRESETS } from './catalog';
import { buildTrace } from './engine';
import type { AlgoKey, GraphPreset } from './types';

export type ComparisonGroupId =
  | 'sorting'
  | 'searching'
  | 'searching_special'
  | 'array_sliding'
  | 'array_kadane'
  | 'array_twopointer'
  | 'graphs';

export type ComparisonMetric = 'comparisons' | 'swaps' | 'writes' | 'steps';

export interface ComparisonRow {
  id: string;
  key?: AlgoKey;
  name: string;
  isCurrent: boolean;
  comparisons: number;
  swaps: number;
  writes: number;
  steps: number;
  resultText: string;
  avg: string;
  worst: string;
  space: string;
  stable: string;
  warning?: string;
}

export interface DynamicComparisonOutput {
  groupId: ComparisonGroupId;
  heading: string;
  description: string;
  note?: string;
  availableMetrics: Array<{ key: ComparisonMetric; label: string }>;
  rows: ComparisonRow[];
  disclaimer: string;
}

const ALL_SORTS: AlgoKey[] = [
  'bubble',
  'cocktail',
  'selection',
  'insertion',
  'merge',
  'quick',
  'heap',
  'shell',
  'comb',
  'gnome',
  'cycle',
  'counting',
  'radix',
  'bucket',
  'timsort',
];

const GENERAL_SEARCHES: AlgoKey[] = [
  'linear',
  'binary',
  'jump',
  'interpolation',
  'exponential',
  'ternary',
  'fibonacci',
];

const SPECIAL_SEARCHES: AlgoKey[] = ['firstlast', 'bounds', 'rotated'];
const GRAPH_ALGOS: AlgoKey[] = ['bfs', 'dfs'];

export function getComparisonGroupForAlgo(algo: AlgoKey): ComparisonGroupId {
  if (ALL_SORTS.includes(algo)) return 'sorting';
  if (GENERAL_SEARCHES.includes(algo)) return 'searching';
  if (SPECIAL_SEARCHES.includes(algo)) return 'searching_special';
  if (algo === 'sliding') return 'array_sliding';
  if (algo === 'kadane') return 'array_kadane';
  if (algo === 'twopointer') return 'array_twopointer';
  return 'graphs';
}

export function isArraySorted(nums: number[]): boolean {
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] < nums[i - 1]) return false;
  }
  return true;
}

export function buildDynamicComparison(
  algo: AlgoKey,
  numbers: number[],
  opts: {
    target?: number;
    windowK?: number;
    graphPreset?: GraphPreset;
    startNode?: string;
  }
): DynamicComparisonOutput {
  const groupId = getComparisonGroupForAlgo(algo);
  const safeNums = numbers.slice();

  // 1. SORTING — ALL 15/15 sorting algorithms!
  if (groupId === 'sorting') {
    const hasNeg = safeNums.some((n) => n < 0);
    const hasFloat = safeNums.some((n) => !Number.isInteger(n));
    const rows: ComparisonRow[] = ALL_SORTS.map((k) => {
      const m = ALGO_CATALOG[k];
      let warning: string | undefined;
      if ((k === 'counting' || k === 'radix') && hasFloat) {
        warning = 'Requires integers; decimals truncated during demo.';
      } else if (k === 'radix' && hasNeg) {
        warning = 'Offset applied for negative integers in comparison copy.';
      } else if (k === 'bucket' && safeNums.length === 0) {
        warning = 'Empty input.';
      }
      const tr = buildTrace(k, safeNums.slice(), {});
      const last = tr[tr.length - 1];
      return {
        id: k,
        key: k,
        name: m.name,
        isCurrent: k === algo,
        comparisons: last?.comparisons ?? 0,
        swaps: last?.swaps ?? 0,
        writes: last?.writes ?? 0,
        steps: tr.length,
        resultText: last?.items ? `[${last.items.slice(0, 6).map((x) => x.value).join(', ')}${last.items.length > 6 ? '…' : ''}]` : 'Done',
        avg: m.timeAvg,
        worst: m.timeWorst,
        space: m.space,
        stable: m.stable,
        warning,
      };
    });
    return {
      groupId,
      heading: 'Side-by-Side Sorting Comparison (All 15 Algorithms)',
      description: `Independent copies of [${safeNums.join(', ')}] sorted by every sorting algorithm in the library.`,
      availableMetrics: [
        { key: 'comparisons', label: 'Comparisons' },
        { key: 'swaps', label: 'Swaps' },
        { key: 'writes', label: 'Writes' },
        { key: 'steps', label: 'Animation Steps' },
      ],
      rows,
      disclaimer: 'Operation counts are measured directly on the input. Fewer animation steps does not necessarily mean faster real-world CPU runtime.',
    };
  }

  // 2. SEARCHING — General (7 algorithms on identical dataset & target)
  if (groupId === 'searching') {
    const target = opts.target ?? safeNums[0] ?? 0;
    const sortedInput = isArraySorted(safeNums);
    const compareCopy = sortedInput ? safeNums.slice() : [...safeNums].sort((a, b) => a - b);
    const rows: ComparisonRow[] = GENERAL_SEARCHES.map((k) => {
      const m = ALGO_CATALOG[k];
      const useArr = k === 'linear' ? safeNums.slice() : compareCopy.slice();
      const tr = buildTrace(k, useArr, { target });
      const last = tr[tr.length - 1];
      const foundIdx = last?.found;
      return {
        id: k,
        key: k,
        name: m.name,
        isCurrent: k === algo,
        comparisons: last?.comparisons ?? 0,
        swaps: 0,
        writes: 0,
        steps: tr.length,
        resultText: foundIdx !== undefined && foundIdx >= 0 ? `Found @ ${foundIdx}` : 'Not Found',
        avg: m.timeAvg,
        worst: m.timeWorst,
        space: m.space,
        stable: 'N/A',
        warning: !sortedInput && k !== 'linear' ? 'Sorted comparison copy used (original input is unsorted).' : undefined,
      };
    });
    return {
      groupId,
      heading: `Side-by-Side Searching Comparison (Target: ${target})`,
      description: `Comparing 7 searching algorithms on the same dataset${sortedInput ? '' : ' (sorted copy used for sub-linear searches)'}.`,
      note: !sortedInput
        ? 'Your input is unsorted. Linear Search runs on the original array; Binary/Jump/Interpolation/Exponential/Ternary/Fibonacci run on a sorted comparison copy.'
        : undefined,
      availableMetrics: [
        { key: 'comparisons', label: 'Key Comparisons' },
        { key: 'steps', label: 'Animation Steps' },
      ],
      rows,
      disclaimer: 'Duplicate values may return different valid matching indices depending on the search strategy.',
    };
  }

  // 3. SPECIALIZED SEARCHES (First/Last, Lower/Upper Bound, Rotated)
  if (groupId === 'searching_special') {
    const target = opts.target ?? safeNums[0] ?? 0;
    const rows: ComparisonRow[] = SPECIAL_SEARCHES.map((k) => {
      const m = ALGO_CATALOG[k];
      const tr = buildTrace(k, safeNums.slice(), { target });
      const last = tr[tr.length - 1];
      return {
        id: k,
        key: k,
        name: m.name,
        isCurrent: k === algo,
        comparisons: last?.comparisons ?? 0,
        swaps: 0,
        writes: 0,
        steps: tr.length,
        resultText: last?.found !== undefined && last.found >= 0 ? `Index ${last.found}` : 'Done',
        avg: m.timeAvg,
        worst: m.timeWorst,
        space: m.space,
        stable: 'N/A',
      };
    });
    return {
      groupId,
      heading: `Specialized Binary Search Comparison (Target: ${target})`,
      description: 'Comparing boundary, occurrence, and rotated-array search variants on the same input.',
      availableMetrics: [
        { key: 'comparisons', label: 'Key Comparisons' },
        { key: 'steps', label: 'Animation Steps' },
      ],
      rows,
      disclaimer: 'Each variant solves a distinct boundary/rotation goal — compare comparisons & step counts, not return index equality.',
    };
  }

  // 4. ARRAY TECHNIQUE — SLIDING WINDOW vs BRUTE FORCE
  if (groupId === 'array_sliding') {
    const k = Math.max(1, Math.min(opts.windowK ?? 3, Math.max(1, safeNums.length)));
    const swTrace = buildTrace('sliding', safeNums.slice(), { windowK: k });
    const swLast = swTrace[swTrace.length - 1];
    // Real brute-force fixed window sum count
    let bfOps = 0;
    let bfBest = safeNums.length >= k ? -Infinity : 0;
    for (let i = 0; i <= safeNums.length - k; i++) {
      let s = 0;
      for (let j = i; j < i + k; j++) {
        s += safeNums[j];
        bfOps++;
      }
      if (s > bfBest) bfBest = s;
    }
    const rows: ComparisonRow[] = [
      {
        id: 'sliding',
        key: 'sliding',
        name: 'Sliding Window',
        isCurrent: true,
        comparisons: swLast?.comparisons ?? 0,
        swaps: 0,
        writes: swLast?.writes ?? 0,
        steps: swTrace.length,
        resultText: safeNums.length >= k ? `Max Sum = ${bfBest}` : 'N/A (k > n)',
        avg: 'O(n)',
        worst: 'O(n)',
        space: 'O(1)',
        stable: 'N/A',
      },
      {
        id: 'sliding_brute',
        name: 'Brute Force Nested Loop',
        isCurrent: false,
        comparisons: bfOps,
        swaps: 0,
        writes: 0,
        steps: bfOps + 1,
        resultText: safeNums.length >= k ? `Max Sum = ${bfBest}` : 'N/A (k > n)',
        avg: 'O(n·k)',
        worst: 'O(n·k)',
        space: 'O(1)',
        stable: 'N/A',
      },
    ];
    return {
      groupId,
      heading: `Sliding Window Comparison (k = ${k})`,
      description: `Max-sum window of size ${k} solved on [${safeNums.join(', ')}].`,
      availableMetrics: [
        { key: 'comparisons', label: 'Element Accesses / Checks' },
        { key: 'steps', label: 'Steps' },
      ],
      rows,
      disclaimer: 'Sliding Window reuses the previous sum in O(1) per slide instead of re-summing k elements every time.',
    };
  }

  // 5. ARRAY TECHNIQUE — KADANE vs BRUTE FORCE
  if (groupId === 'array_kadane') {
    const tr = buildTrace('kadane', safeNums.slice(), {});
    const last = tr[tr.length - 1];
    let bfOps = 0;
    let best = safeNums.length > 0 ? -Infinity : 0;
    for (let i = 0; i < safeNums.length; i++) {
      let cur = 0;
      for (let j = i; j < safeNums.length; j++) {
        cur += safeNums[j];
        bfOps++;
        if (cur > best) best = cur;
      }
    }
    const rows: ComparisonRow[] = [
      {
        id: 'kadane',
        key: 'kadane',
        name: "Kadane's Algorithm",
        isCurrent: true,
        comparisons: last?.comparisons ?? 0,
        swaps: 0,
        writes: last?.writes ?? 0,
        steps: tr.length,
        resultText: `Max = ${best}`,
        avg: 'O(n)',
        worst: 'O(n)',
        space: 'O(1)',
        stable: 'N/A',
      },
      {
        id: 'kadane_brute',
        name: 'Brute Force Subarrays',
        isCurrent: false,
        comparisons: bfOps,
        swaps: 0,
        writes: 0,
        steps: bfOps + 1,
        resultText: `Max = ${best}`,
        avg: 'O(n²)',
        worst: 'O(n²)',
        space: 'O(1)',
        stable: 'N/A',
      },
    ];
    return {
      groupId,
      heading: "Maximum Subarray Comparison (Kadane's vs Brute Force)",
      description: `Comparing exact subarray sum operations on [${safeNums.join(', ')}].`,
      availableMetrics: [
        { key: 'comparisons', label: 'Operations' },
        { key: 'steps', label: 'Steps' },
      ],
      rows,
      disclaimer: "Kadane's DP recurrence avoids recomputing overlapping subarrays in O(n) single pass.",
    };
  }

  // 6. ARRAY TECHNIQUE — TWO POINTERS vs HASH MAP vs BRUTE FORCE
  if (groupId === 'array_twopointer') {
    const target = opts.target ?? 0;
    const tr = buildTrace('twopointer', safeNums.slice(), { target });
    const last = tr[tr.length - 1];
    // Real Hash Map pair check
    const seen = new Set<number>();
    let hmOps = 0;
    let hmFound = false;
    for (const v of safeNums) {
      hmOps++;
      if (seen.has(target - v)) { hmFound = true; break; }
      seen.add(v);
    }
    // Real Brute Force pair check
    let bfOps = 0;
    let bfFound = false;
    for (let i = 0; i < safeNums.length && !bfFound; i++) {
      for (let j = i + 1; j < safeNums.length; j++) {
        bfOps++;
        if (safeNums[i] + safeNums[j] === target) { bfFound = true; break; }
      }
    }
    const rows: ComparisonRow[] = [
      {
        id: 'twopointer',
        key: 'twopointer',
        name: 'Two Pointers (Sorted)',
        isCurrent: true,
        comparisons: last?.comparisons ?? 0,
        swaps: 0,
        writes: 0,
        steps: tr.length,
        resultText: last?.found !== undefined && last.found >= 0 ? 'Pair Found' : hmFound ? 'Sorted Check' : 'No Pair',
        avg: 'O(n)',
        worst: 'O(n)',
        space: 'O(1)',
        stable: 'N/A',
      },
      {
        id: 'twosum_hash',
        name: 'Hash Map (Unsorted OK)',
        isCurrent: false,
        comparisons: hmOps,
        swaps: 0,
        writes: seen.size,
        steps: hmOps + 1,
        resultText: hmFound ? 'Pair Found' : 'No Pair',
        avg: 'O(n)',
        worst: 'O(n)',
        space: 'O(n)',
        stable: 'N/A',
      },
      {
        id: 'twosum_brute',
        name: 'Brute Force Pairs',
        isCurrent: false,
        comparisons: bfOps,
        swaps: 0,
        writes: 0,
        steps: bfOps + 1,
        resultText: bfFound ? 'Pair Found' : 'No Pair',
        avg: 'O(n²)',
        worst: 'O(n²)',
        space: 'O(1)',
        stable: 'N/A',
      },
    ];
    return {
      groupId,
      heading: `Two-Sum Pair Comparison (Target: ${target})`,
      description: `Comparing Two Pointers, Hash Map, and Brute Force on [${safeNums.join(', ')}].`,
      availableMetrics: [
        { key: 'comparisons', label: 'Checks' },
        { key: 'steps', label: 'Steps' },
      ],
      rows,
      disclaimer: 'Two Pointers uses O(1) extra space on sorted input; Hash Map handles unsorted input with O(n) memory.',
    };
  }

  // 7. GRAPHS — BFS vs DFS on identical graph preset & startNode
  const safeGraph = opts.graphPreset ?? GRAPH_PRESETS[0];
  const safeStart = opts.startNode ?? safeGraph.nodes[0]?.id ?? 'A';
  const rows: ComparisonRow[] = GRAPH_ALGOS.map((k) => {
    const m = ALGO_CATALOG[k];
    const tr = buildTrace(k, safeNums, { graphPreset: safeGraph, startNode: safeStart });
    const last = tr[tr.length - 1];
    return {
      id: k,
      key: k,
      name: m.name,
      isCurrent: k === algo,
      comparisons: last?.visitedNodes?.length ?? 0,
      swaps: 0,
      writes: last?.frontierNodes?.length ?? 0,
      steps: tr.length,
      resultText: last?.visitedNodes ? last.visitedNodes.join(' → ') : 'Done',
      avg: m.timeAvg,
      worst: m.timeWorst,
      space: m.space,
      stable: 'N/A',
    };
  });
  return {
    groupId: 'graphs',
    heading: `Graph Traversal Comparison (Start: ${opts.startNode || 'A'})`,
    description: `Comparing Breadth-First Search (FIFO Queue) vs Depth-First Search (LIFO Stack) on "${opts.graphPreset?.name || 'Graph'}".`,
    availableMetrics: [
      { key: 'comparisons', label: 'Nodes Visited' },
      { key: 'steps', label: 'Animation Steps' },
    ],
    rows,
    disclaimer: 'BFS guarantees shortest path in unweighted graphs; DFS explores deeply and does NOT guarantee shortest paths.',
  };
}
