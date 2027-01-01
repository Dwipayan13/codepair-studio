/**
 * Phase 5 — Advanced DSA & CS Pure Algorithms Engine:
 * - Graphs: Bellman-Ford, Floyd-Warshall, Kruskal MST + Union-Find, Prim MST, Kahn Topological Sort, Tarjan SCC
 * - Trees: Segment Tree (range sum + point update), Fenwick Tree / BIT
 * - Array/Greedy: Trapping Rain Water, Huffman Coding
 * - Strings: Rabin-Karp, Z Algorithm, Manacher's Algorithm
 * - Backtracking: Tower of Hanoi, Rat in a Maze, Sudoku Solver (9x9)
 * - CS: Banker's Algorithm, IPv4 Subnetting Calculator
 *
 * Pure TypeScript — zero DOM dependencies, fully unit-testable in Node.
 */

// ============================================================
// 1. BELLMAN-FORD (Negative weights + negative cycle detection)
// ============================================================
export interface WeightedEdge {
  u: string;
  v: string;
  w: number;
}

export interface BellmanFordResult {
  dist: Record<string, number>;
  hasNegativeCycle: boolean;
  steps: string[];
}

export function runBellmanFord(nodes: string[], edges: WeightedEdge[], start: string): BellmanFordResult {
  const dist: Record<string, number> = {};
  nodes.forEach((n) => (dist[n] = Infinity));
  dist[start] = 0;
  const steps: string[] = [`Initialize dist[${start}] = 0, all others = ∞`];

  for (let i = 1; i < nodes.length; i++) {
    let changed = false;
    for (const { u, v, w } of edges) {
      if (dist[u] !== Infinity && dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        changed = true;
        steps.push(`Pass ${i}: relax ${u}→${v} (w=${w}) ⇒ dist[${v}] = ${dist[v]}`);
      }
    }
    if (!changed) {
      steps.push(`Pass ${i}: no updates — converged early!`);
      break;
    }
  }

  let hasNegativeCycle = false;
  for (const { u, v, w } of edges) {
    if (dist[u] !== Infinity && dist[u] + w < dist[v]) {
      hasNegativeCycle = true;
      steps.push(`⚠ Negative-weight cycle detected via edge ${u}→${v} (w=${w})!`);
      break;
    }
  }
  return { dist, hasNegativeCycle, steps };
}

// ============================================================
// 2. FLOYD-WARSHALL (All-Pairs Shortest Paths)
// ============================================================
export function runFloydWarshall(nodes: string[], edges: WeightedEdge[]): { matrix: number[][]; snapshots: number[][][] } {
  const n = nodes.length;
  const idx = new Map(nodes.map((id, i) => [id, i]));
  const d: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity))
  );
  for (const { u, v, w } of edges) {
    const ui = idx.get(u);
    const vi = idx.get(v);
    if (ui !== undefined && vi !== undefined && w < d[ui][vi]) d[ui][vi] = w;
  }
  const snapshots: number[][][] = [];
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (d[i][k] !== Infinity && d[k][j] !== Infinity && d[i][k] + d[k][j] < d[i][j]) {
          d[i][j] = d[i][k] + d[k][j];
        }
      }
    }
    snapshots.push(d.map((r) => r.slice()));
  }
  return { matrix: d, snapshots };
}

// ============================================================
// 3. KRUSKAL MST + UNION-FIND (DSU)
// ============================================================
export function runKruskalMst(nodes: string[], edges: WeightedEdge[]): { mst: WeightedEdge[]; totalWeight: number; log: string[] } {
  const parent = new Map<string, string>(nodes.map((n) => [n, n]));
  const rank = new Map<string, number>(nodes.map((n) => [n, 0]));
  const find = (x: string): string => {
    if (parent.get(x) !== x) parent.set(x, find(parent.get(x)!));
    return parent.get(x)!;
  };
  const union = (a: string, b: string): boolean => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    const rka = rank.get(ra) ?? 0;
    const rkb = rank.get(rb) ?? 0;
    if (rka < rkb) parent.set(ra, rb);
    else if (rka > rkb) parent.set(rb, ra);
    else { parent.set(rb, ra); rank.set(ra, rka + 1); }
    return true;
  };

  const sorted = edges.slice().sort((a, b) => a.w - b.w);
  const mst: WeightedEdge[] = [];
  const log: string[] = [];
  let totalWeight = 0;

  for (const e of sorted) {
    if (union(e.u, e.v)) {
      mst.push(e);
      totalWeight += e.w;
      log.push(`✓ Accept ${e.u}—${e.v} (w=${e.w}) · Union(${e.u}, ${e.v})`);
    } else {
      log.push(`✖ Skip ${e.u}—${e.v} (w=${e.w}) · would create a cycle`);
    }
  }
  return { mst, totalWeight, log };
}

// ============================================================
// 4. PRIM MST
// ============================================================
export function runPrimMst(nodes: string[], edges: WeightedEdge[], start: string): { mst: WeightedEdge[]; totalWeight: number; log: string[] } {
  const visited = new Set<string>([start]);
  const mst: WeightedEdge[] = [];
  const log: string[] = [`Start MST at vertex ${start}`];
  let totalWeight = 0;

  while (visited.size < nodes.length) {
    let best: WeightedEdge | null = null;
    for (const e of edges) {
      const aIn = visited.has(e.u);
      const bIn = visited.has(e.v);
      if (aIn === bIn) continue;
      if (!best || e.w < best.w) best = e;
    }
    if (!best) break;
    mst.push(best);
    totalWeight += best.w;
    const added = visited.has(best.u) ? best.v : best.u;
    visited.add(added);
    log.push(`Pick min crossing edge ${best.u}—${best.v} (w=${best.w}) → add ${added}`);
  }
  return { mst, totalWeight, log };
}

// ============================================================
// 5. KAHN'S TOPOLOGICAL SORT (DAG + Cycle Detection)
// ============================================================
export function runKahnTopoSort(nodes: string[], edges: Array<[string, string]>): { order: string[]; hasCycle: boolean; log: string[] } {
  const indeg = new Map<string, number>(nodes.map((n) => [n, 0]));
  const adj = new Map<string, string[]>(nodes.map((n) => [n, []]));
  for (const [u, v] of edges) {
    adj.get(u)?.push(v);
    indeg.set(v, (indeg.get(v) ?? 0) + 1);
  }
  const q: string[] = nodes.filter((n) => (indeg.get(n) ?? 0) === 0);
  const order: string[] = [];
  const log: string[] = [`Initial in-degree 0 queue: [${q.join(', ')}]`];

  while (q.length > 0) {
    const u = q.shift()!;
    order.push(u);
    for (const v of adj.get(u) ?? []) {
      const nextDeg = (indeg.get(v) ?? 0) - 1;
      indeg.set(v, nextDeg);
      if (nextDeg === 0) q.push(v);
    }
    log.push(`Emit ${u} → remaining queue: [${q.join(', ')}]`);
  }
  const hasCycle = order.length !== nodes.length;
  if (hasCycle) log.push('⚠ Cycle detected! Graph is not a DAG.');
  return { order, hasCycle, log };
}

// ============================================================
// 6. TARJAN'S STRONGLY CONNECTED COMPONENTS
// ============================================================
export function runTarjanScc(nodes: string[], edges: Array<[string, string]>): string[][] {
  const adj = new Map<string, string[]>(nodes.map((n) => [n, []]));
  for (const [u, v] of edges) adj.get(u)?.push(v);

  let timer = 0;
  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const st: string[] = [];
  const sccs: string[][] = [];

  const dfs = (u: string) => {
    disc.set(u, timer);
    low.set(u, timer);
    timer++;
    st.push(u);
    onStack.add(u);
    for (const v of adj.get(u) ?? []) {
      if (!disc.has(v)) {
        dfs(v);
        low.set(u, Math.min(low.get(u)!, low.get(v)!));
      } else if (onStack.has(v)) {
        low.set(u, Math.min(low.get(u)!, disc.get(v)!));
      }
    }
    if (low.get(u) === disc.get(u)) {
      const comp: string[] = [];
      while (true) {
        const w = st.pop()!;
        onStack.delete(w);
        comp.push(w);
        if (w === u) break;
      }
      sccs.push(comp);
    }
  };

  for (const n of nodes) if (!disc.has(n)) dfs(n);
  return sccs;
}

// ============================================================
// 7. SEGMENT TREE (Range Sum + Point Update)
// ============================================================
export class SegmentTreeSum {
  n: number;
  tree: number[];
  constructor(arr: number[]) {
    this.n = arr.length;
    this.tree = new Array(Math.max(1, 4 * this.n)).fill(0);
    if (this.n > 0) this.build(arr, 1, 0, this.n - 1);
  }
  private build(arr: number[], node: number, l: number, r: number) {
    if (l === r) { this.tree[node] = arr[l]; return; }
    const m = (l + r) >> 1;
    this.build(arr, node * 2, l, m);
    this.build(arr, node * 2 + 1, m + 1, r);
    this.tree[node] = this.tree[node * 2] + this.tree[node * 2 + 1];
  }
  query(ql: number, qr: number): number {
    if (this.n === 0 || ql > qr) return 0;
    const rec = (node: number, l: number, r: number): number => {
      if (qr < l || ql > r) return 0;
      if (ql <= l && r <= qr) return this.tree[node];
      const m = (l + r) >> 1;
      return rec(node * 2, l, m) + rec(node * 2 + 1, m + 1, r);
    };
    return rec(1, 0, this.n - 1);
  }
  update(idx: number, val: number): void {
    const rec = (node: number, l: number, r: number) => {
      if (l === r) { this.tree[node] = val; return; }
      const m = (l + r) >> 1;
      if (idx <= m) rec(node * 2, l, m);
      else rec(node * 2 + 1, m + 1, r);
      this.tree[node] = this.tree[node * 2] + this.tree[node * 2 + 1];
    };
    if (idx >= 0 && idx < this.n) rec(1, 0, this.n - 1);
  }
}

// ============================================================
// 8. FENWICK TREE / BINARY INDEXED TREE (1-indexed)
// ============================================================
export class FenwickTree {
  n: number;
  bit: number[];
  constructor(arr: number[]) {
    this.n = arr.length;
    this.bit = new Array(this.n + 1).fill(0);
    arr.forEach((v, i) => this.add(i + 1, v));
  }
  add(i: number, delta: number) {
    for (; i <= this.n; i += i & -i) this.bit[i] += delta;
  }
  prefixSum(i: number): number {
    let s = 0;
    for (; i > 0; i -= i & -i) s += this.bit[i];
    return s;
  }
  rangeSum(l: number, r: number): number {
    return this.prefixSum(r) - this.prefixSum(l - 1);
  }
}

// ============================================================
// 9. TRAPPING RAIN WATER
// ============================================================
export function computeTrappingRainWater(heights: number[]): { water: number[]; total: number; leftMax: number[]; rightMax: number[] } {
  const n = heights.length;
  if (n === 0) return { water: [], total: 0, leftMax: [], rightMax: [] };
  const leftMax = new Array<number>(n).fill(0);
  const rightMax = new Array<number>(n).fill(0);
  leftMax[0] = heights[0];
  for (let i = 1; i < n; i++) leftMax[i] = Math.max(leftMax[i - 1], heights[i]);
  rightMax[n - 1] = heights[n - 1];
  for (let i = n - 2; i >= 0; i--) rightMax[i] = Math.max(rightMax[i + 1], heights[i]);
  const water = heights.map((h, i) => Math.max(0, Math.min(leftMax[i], rightMax[i]) - h));
  return { water, total: water.reduce((a, b) => a + b, 0), leftMax, rightMax };
}

// ============================================================
// 10. HUFFMAN CODING
// ============================================================
interface HNode {
  ch?: string;
  freq: number;
  left?: HNode;
  right?: HNode;
}

export function computeHuffman(text: string): { codes: Record<string, string>; encoded: string; origBits: number; compBits: number } {
  const freqMap = new Map<string, number>();
  for (const ch of text) freqMap.set(ch, (freqMap.get(ch) ?? 0) + 1);
  if (freqMap.size === 0) return { codes: {}, encoded: '', origBits: 0, compBits: 0 };
  if (freqMap.size === 1) {
    const only = Array.from(freqMap.keys())[0];
    return { codes: { [only]: '0' }, encoded: '0'.repeat(text.length), origBits: text.length * 8, compBits: text.length };
  }
  const pq: HNode[] = Array.from(freqMap.entries()).map(([ch, freq]) => ({ ch, freq }));
  while (pq.length > 1) {
    pq.sort((a, b) => a.freq - b.freq);
    const a = pq.shift()!;
    const b = pq.shift()!;
    pq.push({ freq: a.freq + b.freq, left: a, right: b });
  }
  const codes: Record<string, string> = {};
  const walk = (node: HNode, path: string) => {
    if (node.ch !== undefined) { codes[node.ch] = path; return; }
    if (node.left) walk(node.left, path + '0');
    if (node.right) walk(node.right, path + '1');
  };
  walk(pq[0], '');
  const encoded = text.split('').map((c) => codes[c]).join('');
  return { codes, encoded, origBits: text.length * 8, compBits: encoded.length };
}

// ============================================================
// 11. STRINGS: RABIN-KARP, Z ALGORITHM, MANACHER'S ALGORITHM
// ============================================================
export function runRabinKarp(text: string, pat: string): { matches: number[]; spuriousHits: number } {
  if (!pat || pat.length > text.length) return { matches: [], spuriousHits: 0 };
  const base = 256;
  const mod = 101;
  const m = pat.length;
  let h = 1;
  for (let i = 0; i < m - 1; i++) h = (h * base) % mod;
  let pHash = 0;
  let tHash = 0;
  for (let i = 0; i < m; i++) {
    pHash = (base * pHash + pat.charCodeAt(i)) % mod;
    tHash = (base * tHash + text.charCodeAt(i)) % mod;
  }
  const matches: number[] = [];
  let spuriousHits = 0;
  for (let i = 0; i <= text.length - m; i++) {
    if (pHash === tHash) {
      if (text.slice(i, i + m) === pat) matches.push(i);
      else spuriousHits++;
    }
    if (i < text.length - m) {
      tHash = (base * (tHash - text.charCodeAt(i) * h) + text.charCodeAt(i + m)) % mod;
      if (tHash < 0) tHash += mod;
    }
  }
  return { matches, spuriousHits };
}

export function runZAlgorithm(s: string): number[] {
  const n = s.length;
  const z = new Array<number>(n).fill(0);
  let l = 0, r = 0;
  for (let i = 1; i < n; i++) {
    if (i <= r) z[i] = Math.min(r - i + 1, z[i - l]);
    while (i + z[i] < n && s[z[i]] === s[i + z[i]]) z[i]++;
    if (i + z[i] - 1 > r) { l = i; r = i + z[i] - 1; }
  }
  return z;
}

export function runManacher(s: string): { longest: string; start: number; length: number; p: number[] } {
  if (!s) return { longest: '', start: 0, length: 0, p: [] };
  const t = `^#${s.split('').join('#')}#$`;
  const p = new Array<number>(t.length).fill(0);
  let center = 0, right = 0;
  let maxLen = 0, maxCenter = 0;
  for (let i = 1; i < t.length - 1; i++) {
    if (i < right) p[i] = Math.min(right - i, p[2 * center - i]);
    while (t[i + 1 + p[i]] === t[i - 1 - p[i]]) p[i]++;
    if (i + p[i] > right) { center = i; right = i + p[i]; }
    if (p[i] > maxLen) { maxLen = p[i]; maxCenter = i; }
  }
  const start = Math.floor((maxCenter - maxLen) / 2);
  return { longest: s.slice(start, start + maxLen), start, length: maxLen, p };
}

// ============================================================
// 12. BACKTRACKING: TOWER OF HANOI, RAT IN A MAZE, SUDOKU
// ============================================================
export function solveHanoi(n: number): Array<{ disk: number; from: number; to: number }> {
  const disks = Math.max(1, Math.min(6, Math.round(n)));
  const moves: Array<{ disk: number; from: number; to: number }> = [];
  const go = (k: number, from: number, to: number, aux: number) => {
    if (k === 0) return;
    go(k - 1, from, aux, to);
    moves.push({ disk: k, from, to });
    go(k - 1, aux, to, from);
  };
  go(disks, 0, 2, 1);
  return moves;
}

export function solveRatInMaze(maze: number[][]): { found: boolean; path: Array<[number, number]> } {
  const n = maze.length;
  if (!n || maze[0][0] === 0 || maze[n - 1][n - 1] === 0) return { found: false, path: [] };
  const vis = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const path: Array<[number, number]> = [];
  const dfs = (r: number, c: number): boolean => {
    if (r < 0 || c < 0 || r >= n || c >= n || maze[r][c] === 0 || vis[r][c]) return false;
    vis[r][c] = true;
    path.push([r, c]);
    if (r === n - 1 && c === n - 1) return true;
    if (dfs(r + 1, c) || dfs(r, c + 1) || dfs(r - 1, c) || dfs(r, c - 1)) return true;
    path.pop();
    return false;
  };
  return { found: dfs(0, 0), path };
}

export function solveSudoku(grid: number[][]): { solved: boolean; board: number[][] } {
  const b = grid.map((r) => r.slice());
  const ok = (r: number, c: number, num: number): boolean => {
    for (let i = 0; i < 9; i++) {
      if (b[r][i] === num || b[i][c] === num) return false;
    }
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        if (b[br + dr][bc + dc] === num) return false;
      }
    }
    return true;
  };
  const go = (): boolean => {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (b[r][c] === 0) {
          for (let num = 1; num <= 9; num++) {
            if (ok(r, c, num)) {
              b[r][c] = num;
              if (go()) return true;
              b[r][c] = 0;
            }
          }
          return false;
        }
      }
    }
    return true;
  };
  return { solved: go(), board: b };
}

// ============================================================
// 13. OS BANKER'S ALGORITHM & IPv4 SUBNETTING
// ============================================================
export function runBankersAlgorithm(
  alloc: number[][],
  maxNeed: number[][],
  available: number[]
): { safe: boolean; sequence: number[]; need: number[][] } {
  const p = alloc.length;
  const r = available.length;
  const need = alloc.map((row, i) => row.map((v, j) => maxNeed[i][j] - v));
  const work = available.slice();
  const finish = new Array<boolean>(p).fill(false);
  const sequence: number[] = [];

  while (sequence.length < p) {
    let progressed = false;
    for (let i = 0; i < p; i++) {
      if (finish[i]) continue;
      if (need[i].every((val, j) => val <= work[j])) {
        for (let j = 0; j < r; j++) work[j] += alloc[i][j];
        finish[i] = true;
        sequence.push(i);
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return { safe: sequence.length === p, sequence, need };
}

export interface SubnetInfo {
  ok: boolean;
  error?: string;
  network?: string;
  broadcast?: string;
  mask?: string;
  firstHost?: string;
  lastHost?: string;
  usableHosts?: number;
  binaryIp?: string;
}

export function calcSubnet(ip: string, cidr: number): SubnetInfo {
  const parts = ip.trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) {
    return { ok: false, error: 'Enter a valid IPv4 address (e.g. 192.168.10.42).' };
  }
  if (!Number.isInteger(cidr) || cidr < 1 || cidr > 30) {
    return { ok: false, error: 'CIDR prefix must be between /1 and /30.' };
  }
  const ipNum = (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
  const maskNum = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const netNum = (ipNum & maskNum) >>> 0;
  const bcastNum = (netNum | (~maskNum >>> 0)) >>> 0;
  const fmt = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const totalHosts = 2 ** (32 - cidr);
  return {
    ok: true,
    network: fmt(netNum),
    broadcast: fmt(bcastNum),
    mask: fmt(maskNum),
    firstHost: fmt((netNum + 1) >>> 0),
    lastHost: fmt((bcastNum - 1) >>> 0),
    usableHosts: Math.max(0, totalHosts - 2),
    binaryIp: parts.map((x) => x.toString(2).padStart(8, '0')).join('.'),
  };
}
