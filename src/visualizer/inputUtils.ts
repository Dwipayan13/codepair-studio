/**
 * Universal Custom Input, Validation, Presets, Persistence & Share Utilities
 * for CodePair Studio Algorithm Visualizer.
 *
 * Pure TypeScript — zero DOM dependencies (fully testable in Node).
 */

import type { AlgoKey, GraphNodeDef } from './types';

export interface CustomGraphData {
  id: string;
  name: string;
  directed: boolean;
  nodes: GraphNodeDef[];
  edges: Array<[string, string]>;
}

export interface ArrayParseResult {
  ok: boolean;
  values: number[];
  error?: string;
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  warning?: string;
}

export interface RandomArrayOpts {
  length: number;
  min: number;
  max: number;
  allowDuplicates: boolean;
  allowDecimals?: boolean;
}

export interface SavedVizExample {
  id: string;
  name: string;
  algo: AlgoKey;
  savedAt: string;
  stepIdx?: number;
  values?: number[];
  target?: number;
  windowK?: number;
  graph?: CustomGraphData;
  startNode?: string;
}

export interface ShareVizPayload {
  v: 1;
  algo: AlgoKey;
  stepIdx?: number;
  values?: number[];
  target?: number;
  windowK?: number;
  graph?: CustomGraphData;
  startNode?: string;
}

export const DEFAULT_ARRAY = [38, 27, 43, 3, 9, 82, 10, 54];
export const MAX_ARRAY_LEN = 20;
export const SAVED_EXAMPLES_KEY = 'codepair:vz-saved-examples';

/**
 * Parses comma/whitespace-separated numbers, optionally wrapped in `[...]`.
 * Never silently replaces invalid tokens with fallback numbers.
 */
export function parseArrayInput(
  raw: string,
  opts: { maxLen?: number; allowDecimals?: boolean } = {}
): ArrayParseResult {
  const maxLen = opts.maxLen ?? MAX_ARRAY_LEN;
  const allowDecimals = opts.allowDecimals ?? true;
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      values: [],
      error: 'Input is empty. Enter at least 1 number (e.g. 45, 12, 78, 3).',
    };
  }

  // Strip optional surrounding square brackets: [45, 12, 78]
  const unwrapped =
    trimmed.startsWith('[') && trimmed.endsWith(']')
      ? trimmed.slice(1, -1).trim()
      : trimmed;

  if (!unwrapped) {
    return {
      ok: false,
      values: [],
      error: 'The array is empty ([]). Enter at least 1 number.',
    };
  }

  const tokens = unwrapped
    .split(/[,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return {
      ok: false,
      values: [],
      error: 'No valid numbers found. Try: 45, 12, 78, 3',
    };
  }

  const badTokens: string[] = [];
  const values: number[] = [];
  for (const tok of tokens) {
    const num = Number(tok);
    if (!Number.isFinite(num)) {
      badTokens.push(tok);
    } else if (!allowDecimals && !Number.isInteger(num)) {
      badTokens.push(`${tok} (integers only)`);
    } else {
      values.push(num);
    }
  }

  if (badTokens.length > 0) {
    return {
      ok: false,
      values: [],
      error: `Invalid value${badTokens.length > 1 ? 's' : ''}: ${badTokens.slice(0, 4).join(', ')}. Only finite numbers are allowed.`,
    };
  }

  if (values.length > maxLen) {
    return {
      ok: false,
      values: [],
      error: `Too many elements (${values.length}). Please enter at most ${maxLen} values for clear step-by-step visualization.`,
    };
  }

  return { ok: true, values };
}

export function isSortedAsc(values: number[]): boolean {
  for (let i = 1; i < values.length; i++) {
    if (values[i] < values[i - 1]) return false;
  }
  return true;
}

/**
 * Algorithm-specific validation with explicit, beginner-friendly messages.
 */
export function validateArrayForAlgo(
  algo: AlgoKey,
  values: number[],
  opts: { target?: number; windowK?: number } = {}
): ValidationResult {
  if (!Array.isArray(values) || values.length === 0) {
    return { ok: false, error: 'Array cannot be empty. Please provide at least 1 number.' };
  }
  if (values.length > MAX_ARRAY_LEN) {
    return {
      ok: false,
      error: `Your array has ${values.length} elements. The maximum for visual step tracing is ${MAX_ARRAY_LEN}.`,
    };
  }
  if (values.some((v) => !Number.isFinite(v))) {
    return { ok: false, error: 'Array contains an invalid number (NaN or Infinity).' };
  }

  if (algo === 'sliding') {
    const k = opts.windowK;
    if (k === undefined || !Number.isInteger(k) || k < 1 || k > values.length) {
      return {
        ok: false,
        error: `Your window size is ${k ?? 'empty'}, but the array contains only ${values.length} element${values.length === 1 ? '' : 's'}. Please enter a window size between 1 and ${values.length}.`,
      };
    }
  }

  const SORTED_SEARCH_ALGOS: AlgoKey[] = [
    'binary',
    'jump',
    'interpolation',
    'exponential',
    'ternary',
    'fibonacci',
    'firstlast',
    'bounds',
  ];

  if ((SORTED_SEARCH_ALGOS.includes(algo) || algo === 'linear' || algo === 'rotated' || algo === 'twopointer') && opts.target !== undefined) {
    if (!Number.isFinite(opts.target)) {
      return { ok: false, error: 'Target must be a valid finite number.' };
    }
  }

  if (SORTED_SEARCH_ALGOS.includes(algo) && !isSortedAsc(values)) {
    return {
      ok: true,
      warning:
        'This search algorithm requires a sorted ascending array to guarantee correct results. Click "Sort Array" to fix it, or inspect how unsorted data breaks the search.',
    };
  }

  if ((algo === 'counting' || algo === 'radix') && values.some((v) => !Number.isInteger(v))) {
    return {
      ok: true,
      warning:
        'Classic Counting / Radix Sort operates on integers. Decimal inputs will be displayed sorted without bucket/digit animation.',
    };
  }

  if (algo === 'twopointer' && !isSortedAsc(values)) {
    return {
      ok: true,
      warning:
        'Two-Pointer pair sum expects a sorted ascending array. Click "Sort Array" for guaranteed accuracy.',
    };
  }

  return { ok: true };
}

export function validateGraph(graph: CustomGraphData, startNode: string): ValidationResult {
  if (!graph.nodes.length) {
    return { ok: false, error: 'Graph has no vertices. Click the canvas or "+ Add Node" to create at least 1 vertex.' };
  }
  const ids = new Set(graph.nodes.map((n) => n.id));
  if (!ids.has(startNode)) {
    return { ok: false, error: `Start node "${startNode}" does not exist in the graph.` };
  }
  for (const [u, v] of graph.edges) {
    if (!ids.has(u) || !ids.has(v)) {
      return { ok: false, error: `Edge (${u} → ${v}) references a missing vertex.` };
    }
  }
  return { ok: true };
}

export function generateRandomArray(opts: RandomArrayOpts): number[] {
  const len = Math.max(1, Math.min(MAX_ARRAY_LEN, Math.round(opts.length)));
  const lo = Math.min(opts.min, opts.max);
  const hi = Math.max(opts.min, opts.max);
  const span = hi - lo;

  if (!opts.allowDuplicates && !opts.allowDecimals && span + 1 < len) {
    // Expand gently or clamp length to unique integer capacity
    const uniqueCount = Math.max(1, Math.floor(span) + 1);
    const pool = Array.from({ length: uniqueCount }, (_, i) => Math.floor(lo) + i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, len);
  }

  const out: number[] = [];
  const used = new Set<number>();
  let guard = 0;
  while (out.length < len && guard < 2000) {
    guard++;
    const raw = opts.allowDecimals
      ? Math.round((lo + Math.random() * span) * 10) / 10
      : Math.floor(lo + Math.random() * (span + 1));
    const val = Math.min(hi, Math.max(lo, raw));
    if (!opts.allowDuplicates && used.has(val)) continue;
    used.add(val);
    out.push(val);
  }
  return out;
}

export interface ArrayPresetDef {
  id: string;
  label: string;
  description: string;
  build: (algo: AlgoKey) => number[];
}

export const ARRAY_PRESETS: ArrayPresetDef[] = [
  {
    id: 'random',
    label: 'Random',
    description: 'Fresh randomized integer array',
    build: () => generateRandomArray({ length: 8, min: 1, max: 99, allowDuplicates: false }),
  },
  {
    id: 'sorted',
    label: 'Sorted',
    description: 'Strictly ascending order',
    build: () => [5, 12, 19, 28, 37, 46, 58, 72],
  },
  {
    id: 'reverse',
    label: 'Reverse Sorted',
    description: 'Descending order (classic worst case)',
    build: () => [90, 75, 62, 48, 34, 21, 13, 4],
  },
  {
    id: 'nearly',
    label: 'Nearly Sorted',
    description: 'Almost sorted with 2 swapped pairs',
    build: () => [4, 15, 11, 27, 36, 49, 42, 68],
  },
  {
    id: 'duplicates',
    label: 'Duplicates',
    description: 'Repeated values to test stability',
    build: () => [14, 7, 25, 7, 14, 3, 25, 7],
  },
  {
    id: 'negatives',
    label: 'Negative Values',
    description: 'Mix of negative, zero & positive numbers',
    build: () => [-12, 7, -3, 0, 15, -8, 22, -1],
  },
  {
    id: 'all-equal',
    label: 'All Equal',
    description: 'Every element is identical',
    build: () => [15, 15, 15, 15, 15, 15],
  },
  {
    id: 'single',
    label: 'Single Element',
    description: 'Boundary case: length 1',
    build: () => [42],
  },
  {
    id: 'best-case',
    label: 'Best Case',
    description: 'Optimal input for the selected algorithm',
    build: (algo) => {
      if (algo === 'kadane') return [4, 8, 2, 11, 5, 9];
      if (algo === 'binary' || algo === 'linear') return [10, 20, 30, 40, 50, 60, 70];
      return [3, 9, 18, 24, 31, 45, 52, 67];
    },
  },
  {
    id: 'worst-case',
    label: 'Worst Case',
    description: 'Stress input for the selected algorithm',
    build: (algo) => {
      if (algo === 'quick') return [1, 2, 3, 4, 5, 6, 7, 8];
      if (algo === 'kadane') return [-9, -4, -12, -2, -7, -15];
      return [88, 74, 61, 50, 39, 25, 14, 2];
    },
  },
];

export function arrangeGraphCircle(nodes: GraphNodeDef[]): GraphNodeDef[] {
  const n = nodes.length;
  if (n === 0) return [];
  if (n === 1) return [{ ...nodes[0], x: 260, y: 130 }];
  const cx = 260;
  const cy = 130;
  const rx = Math.min(185, 100 + n * 12);
  const ry = Math.min(96, 60 + n * 5);
  return nodes.map((node, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    return {
      ...node,
      x: Math.round(cx + rx * Math.cos(angle)),
      y: Math.round(cy + ry * Math.sin(angle)),
    };
  });
}

// ============================================================
// Saved Examples (private localStorage + JSON Export/Import)
// ============================================================

export function loadSavedExamples(): SavedVizExample[] {
  try {
    const raw = localStorage.getItem(SAVED_EXAMPLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedExamples(list: SavedVizExample[]): void {
  try {
    localStorage.setItem(SAVED_EXAMPLES_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

export function validateImportedExample(jsonText: string): { ok: boolean; example?: SavedVizExample; error?: string } {
  try {
    const data = JSON.parse(jsonText) as Partial<SavedVizExample>;
    if (!data || typeof data !== 'object') {
      return { ok: false, error: 'JSON must be an object.' };
    }
    if (typeof data.algo !== 'string' || !data.algo) {
      return { ok: false, error: 'Missing required "algo" identifier.' };
    }
    if (data.values !== undefined) {
      if (!Array.isArray(data.values) || data.values.length === 0 || data.values.some((x) => typeof x !== 'number' || !Number.isFinite(x))) {
        return { ok: false, error: '"values" must be a non-empty array of finite numbers.' };
      }
      if (data.values.length > MAX_ARRAY_LEN) {
        return { ok: false, error: `"values" exceeds maximum length of ${MAX_ARRAY_LEN}.` };
      }
    }
    if (data.graph !== undefined) {
      if (!data.graph || !Array.isArray(data.graph.nodes) || !Array.isArray(data.graph.edges)) {
        return { ok: false, error: '"graph" must include "nodes" and "edges" arrays.' };
      }
    }
    return {
      ok: true,
      example: {
        id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 60) : 'Imported Example',
        algo: data.algo as AlgoKey,
        savedAt: new Date().toISOString(),
        stepIdx: typeof data.stepIdx === 'number' && data.stepIdx >= 0 ? Math.floor(data.stepIdx) : 0,
        values: data.values,
        target: typeof data.target === 'number' && Number.isFinite(data.target) ? data.target : undefined,
        windowK: typeof data.windowK === 'number' && Number.isInteger(data.windowK) ? data.windowK : undefined,
        graph: data.graph,
        startNode: typeof data.startNode === 'string' ? data.startNode : undefined,
      },
    };
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}` };
  }
}

// ============================================================
// Shareable URL Payload (safe UTF-8 base64url)
// ============================================================

function toBase64Url(str: string): string {
  if (typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  return Buffer.from(str, 'utf8').toString('base64url');
}

function fromBase64Url(b64: string): string {
  if (typeof atob === 'function') {
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(b64, 'base64url').toString('utf8');
}

export function encodeShareState(payload: ShareVizPayload): string {
  return toBase64Url(JSON.stringify(payload));
}

export function decodeShareState(encoded: string): ShareVizPayload | null {
  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as Partial<ShareVizPayload>;
    if (!parsed || parsed.v !== 1 || typeof parsed.algo !== 'string') return null;
    if (parsed.values !== undefined) {
      if (!Array.isArray(parsed.values) || parsed.values.length === 0 || parsed.values.length > MAX_ARRAY_LEN) return null;
      if (parsed.values.some((x) => typeof x !== 'number' || !Number.isFinite(x))) return null;
    }
    return parsed as ShareVizPayload;
  } catch {
    return null;
  }
}
