/**
 * Interactive Grid Pathfinding Engine — 6 Real Algorithms:
 * - A* Search (optimal w/ admissible heuristic)
 * - Dijkstra (optimal on non-negative weights)
 * - BFS (optimal on unweighted grids)
 * - DFS (NOT optimal)
 * - Greedy Best-First (NOT optimal)
 * - Bidirectional BFS (optimal on unweighted grids)
 *
 * Pure TypeScript — zero DOM dependencies, fully testable in Node.
 */

export type PathAlgoKey = 'astar' | 'dijkstra' | 'bfs' | 'dfs' | 'greedy' | 'bidir';
export type CellState = 'empty' | 'wall' | 'weight';

export interface GridPos {
  r: number;
  c: number;
}

export interface PathResult {
  algo: PathAlgoKey;
  label: string;
  visitedOrder: GridPos[];
  path: GridPos[];
  found: boolean;
  totalCost: number;
  guaranteesOptimal: boolean;
  optimalityNote: string;
}

export const PATH_ALGO_META: Record<
  PathAlgoKey,
  { label: string; optimalNote: (hasWeights: boolean) => { ok: boolean; text: string } }
> = {
  astar: {
    label: 'A* Search',
    optimalNote: () => ({
      ok: true,
      text: 'Guarantees the optimal (lowest-cost) path using an admissible heuristic + real cost g(n).',
    }),
  },
  dijkstra: {
    label: 'Dijkstra',
    optimalNote: () => ({
      ok: true,
      text: 'Guarantees the optimal (lowest-cost) path on all non-negative weighted and unweighted grids.',
    }),
  },
  bfs: {
    label: 'Breadth-First Search',
    optimalNote: (w) => ({
      ok: !w,
      text: w
        ? 'Does NOT guarantee lowest cost when weighted terrain is present — ignores cell weights (use Dijkstra or A*).'
        : 'Guarantees the shortest path in number of steps on unweighted grids.',
    }),
  },
  dfs: {
    label: 'Depth-First Search',
    optimalNote: () => ({
      ok: false,
      text: 'Does NOT guarantee the shortest path — plunges deep along one branch before backtracking.',
    }),
  },
  greedy: {
    label: 'Greedy Best-First',
    optimalNote: () => ({
      ok: false,
      text: 'Does NOT guarantee the optimal path — chases the heuristic h(n) and ignores accumulated cost g(n).',
    }),
  },
  bidir: {
    label: 'Bidirectional BFS',
    optimalNote: (w) => ({
      ok: !w,
      text: w
        ? 'Does NOT guarantee lowest cost on weighted terrain — expands equally by hop count from both ends.'
        : 'Guarantees the shortest path on unweighted grids by expanding from Start and End simultaneously.',
    }),
  },
};

export const PATH_ALGO_KEYS: PathAlgoKey[] = ['astar', 'dijkstra', 'bfs', 'dfs', 'greedy', 'bidir'];

const posKey = (r: number, c: number) => `${r},${c}`;
const parseKey = (k: string): GridPos => {
  const [r, c] = k.split(',').map(Number);
  return { r, c };
};

function getNeighbors(
  r: number,
  c: number,
  rows: number,
  cols: number,
  grid: CellState[][],
  allowDiagonal: boolean
): GridPos[] {
  const dirs: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  if (allowDiagonal) {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  const out: GridPos[] = [];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    if (grid[nr][nc] === 'wall') continue;
    // Prevent squeezing diagonally between two touching walls
    if (dr !== 0 && dc !== 0 && (grid[r + dr][c] === 'wall' && grid[r][c + dc] === 'wall')) continue;
    out.push({ r: nr, c: nc });
  }
  return out;
}

function stepCost(a: GridPos, b: GridPos, grid: CellState[][]): number {
  const base = grid[b.r][b.c] === 'weight' ? 5 : 1;
  const diag = a.r !== b.r && a.c !== b.c ? 1.41 : 1;
  return Math.round(base * diag * 100) / 100;
}

function heuristic(a: GridPos, b: GridPos, allowDiagonal: boolean): number {
  const dr = Math.abs(a.r - b.r);
  const dc = Math.abs(a.c - b.c);
  if (allowDiagonal) {
    const mn = Math.min(dr, dc);
    return mn * 1.41 + (Math.max(dr, dc) - mn);
  }
  return dr + dc;
}

function reconstructPath(parent: Map<string, string>, endKey: string): GridPos[] {
  const path: GridPos[] = [];
  let cur: string | undefined = endKey;
  while (cur !== undefined) {
    path.push(parseKey(cur));
    cur = parent.get(cur);
  }
  return path.reverse();
}

function calcPathCost(path: GridPos[], grid: CellState[][]): number {
  let sum = 0;
  for (let i = 1; i < path.length; i++) {
    sum += stepCost(path[i - 1], path[i], grid);
  }
  return Math.round(sum * 100) / 100;
}

export function gridHasWeights(grid: CellState[][]): boolean {
  return grid.some((row) => row.some((c) => c === 'weight'));
}

export function runPathfinding(
  algo: PathAlgoKey,
  grid: CellState[][],
  start: GridPos,
  end: GridPos,
  allowDiagonal = false
): PathResult {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const hasWeights = gridHasWeights(grid);
  const opt = PATH_ALGO_META[algo].optimalNote(hasWeights);
  const sKey = posKey(start.r, start.c);
  const eKey = posKey(end.r, end.c);

  const visitedOrder: GridPos[] = [];
  const parent = new Map<string, string>();

  if (algo === 'bfs' || algo === 'dfs') {
    const container: GridPos[] = [start];
    const seen = new Set<string>([sKey]);
    while (container.length > 0) {
      const cur = algo === 'bfs' ? container.shift()! : container.pop()!;
      const ck = posKey(cur.r, cur.c);
      visitedOrder.push(cur);
      if (ck === eKey) {
        const path = reconstructPath(parent, eKey);
        return {
          algo,
          label: PATH_ALGO_META[algo].label,
          visitedOrder,
          path,
          found: true,
          totalCost: calcPathCost(path, grid),
          guaranteesOptimal: opt.ok,
          optimalityNote: opt.text,
        };
      }
      for (const nb of getNeighbors(cur.r, cur.c, rows, cols, grid, allowDiagonal)) {
        const nk = posKey(nb.r, nb.c);
        if (!seen.has(nk)) {
          seen.add(nk);
          parent.set(nk, ck);
          container.push(nb);
        }
      }
    }
    return { algo, label: PATH_ALGO_META[algo].label, visitedOrder, path: [], found: false, totalCost: 0, guaranteesOptimal: opt.ok, optimalityNote: opt.text };
  }

  if (algo === 'bidir') {
    if (sKey === eKey) {
      return { algo, label: PATH_ALGO_META[algo].label, visitedOrder: [start], path: [start], found: true, totalCost: 0, guaranteesOptimal: opt.ok, optimalityNote: opt.text };
    }
    const qA: GridPos[] = [start];
    const qB: GridPos[] = [end];
    const pA = new Map<string, string>();
    const pB = new Map<string, string>();
    const visA = new Set<string>([sKey]);
    const visB = new Set<string>([eKey]);
    let meet: string | null = null;

    while (qA.length > 0 && qB.length > 0 && !meet) {
      const stepSide = (q: GridPos[], myVis: Set<string>, otherVis: Set<string>, myParent: Map<string, string>) => {
        const cur = q.shift()!;
        const ck = posKey(cur.r, cur.c);
        visitedOrder.push(cur);
        for (const nb of getNeighbors(cur.r, cur.c, rows, cols, grid, allowDiagonal)) {
          const nk = posKey(nb.r, nb.c);
          if (!myVis.has(nk)) {
            myVis.add(nk);
            myParent.set(nk, ck);
            if (otherVis.has(nk)) {
              meet = nk;
              return;
            }
            q.push(nb);
          }
        }
      };
      stepSide(qA, visA, visB, pA);
      if (!meet) stepSide(qB, visB, visA, pB);
    }

    if (!meet) {
      return { algo, label: PATH_ALGO_META[algo].label, visitedOrder, path: [], found: false, totalCost: 0, guaranteesOptimal: opt.ok, optimalityNote: opt.text };
    }
    const left = reconstructPath(pA, meet);
    const right = reconstructPath(pB, meet).reverse().slice(1);
    const path = left.concat(right);
    return {
      algo,
      label: PATH_ALGO_META[algo].label,
      visitedOrder,
      path,
      found: true,
      totalCost: calcPathCost(path, grid),
      guaranteesOptimal: opt.ok,
      optimalityNote: opt.text,
    };
  }

  // Priority-based searches: Dijkstra, A*, Greedy Best-First
  const gScore = new Map<string, number>([[sKey, 0]]);
  const closed = new Set<string>();
  const open: Array<{ pos: GridPos; key: string; priority: number }> = [
    { pos: start, key: sKey, priority: algo === 'dijkstra' ? 0 : heuristic(start, end, allowDiagonal) },
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.priority - b.priority);
    const cur = open.shift()!;
    if (closed.has(cur.key)) continue;
    closed.add(cur.key);
    visitedOrder.push(cur.pos);

    if (cur.key === eKey) {
      const path = reconstructPath(parent, eKey);
      return {
        algo,
        label: PATH_ALGO_META[algo].label,
        visitedOrder,
        path,
        found: true,
        totalCost: calcPathCost(path, grid),
        guaranteesOptimal: opt.ok,
        optimalityNote: opt.text,
      };
    }

    const curG = gScore.get(cur.key) ?? Infinity;
    for (const nb of getNeighbors(cur.pos.r, cur.pos.c, rows, cols, grid, allowDiagonal)) {
      const nk = posKey(nb.r, nb.c);
      if (closed.has(nk)) continue;
      const tentativeG = curG + stepCost(cur.pos, nb, grid);
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        parent.set(nk, cur.key);
        gScore.set(nk, tentativeG);
        const h = heuristic(nb, end, allowDiagonal);
        const priority = algo === 'dijkstra' ? tentativeG : algo === 'astar' ? tentativeG + h : h;
        open.push({ pos: nb, key: nk, priority });
      }
    }
  }

  return { algo, label: PATH_ALGO_META[algo].label, visitedOrder, path: [], found: false, totalCost: 0, guaranteesOptimal: opt.ok, optimalityNote: opt.text };
}

export function comparePathfinders(
  grid: CellState[][],
  start: GridPos,
  end: GridPos,
  allowDiagonal = false
): PathResult[] {
  return PATH_ALGO_KEYS.map((k) => runPathfinding(k, grid, start, end, allowDiagonal));
}

export function createEmptyGrid(rows: number, cols: number): CellState[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => 'empty' as CellState));
}

export function generateRandomMaze(
  rows: number,
  cols: number,
  start: GridPos,
  end: GridPos,
  density = 0.28
): CellState[][] {
  const g = createEmptyGrid(rows, cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r === start.r && c === start.c) || (r === end.r && c === end.c)) continue;
      if (Math.random() < density) g[r][c] = 'wall';
    }
  }
  return g;
}

export function generateRecursiveDivisionMaze(
  rows: number,
  cols: number,
  start: GridPos,
  end: GridPos
): CellState[][] {
  const g = createEmptyGrid(rows, cols);
  for (let r = 0; r < rows; r++) {
    g[r][0] = 'wall';
    g[r][cols - 1] = 'wall';
  }
  for (let c = 0; c < cols; c++) {
    g[0][c] = 'wall';
    g[rows - 1][c] = 'wall';
  }

  const divide = (rStart: number, rEnd: number, cStart: number, cEnd: number) => {
    const height = rEnd - rStart;
    const width = cEnd - cStart;
    if (height < 2 || width < 2) return;

    const horizontal = height > width ? true : width > height ? false : Math.random() < 0.5;
    if (horizontal) {
      const possibleRows: number[] = [];
      for (let r = rStart + 1; r < rEnd; r += 2) possibleRows.push(r);
      if (possibleRows.length === 0) return;
      const wallR = possibleRows[Math.floor(Math.random() * possibleRows.length)];
      const holeC = cStart + Math.floor(Math.random() * (width + 1));
      for (let c = cStart; c <= cEnd; c++) {
        if (c !== holeC) g[wallR][c] = 'wall';
      }
      divide(rStart, wallR - 1, cStart, cEnd);
      divide(wallR + 1, rEnd, cStart, cEnd);
    } else {
      const possibleCols: number[] = [];
      for (let c = cStart + 1; c < cEnd; c += 2) possibleCols.push(c);
      if (possibleCols.length === 0) return;
      const wallC = possibleCols[Math.floor(Math.random() * possibleCols.length)];
      const holeR = rStart + Math.floor(Math.random() * (height + 1));
      for (let r = rStart; r <= rEnd; r++) {
        if (r !== holeR) g[r][wallC] = 'wall';
      }
      divide(rStart, rEnd, cStart, wallC - 1);
      divide(rStart, rEnd, wallC + 1, cEnd);
    }
  };

  divide(1, rows - 2, 1, cols - 2);
  g[start.r][start.c] = 'empty';
  g[end.r][end.c] = 'empty';
  // Ensure immediate neighbors aren't completely sealed around start/end
  const openOne = (p: GridPos) => {
    const nbs = [
      [p.r, p.c + 1],
      [p.r + 1, p.c],
      [p.r, p.c - 1],
      [p.r - 1, p.c],
    ];
    for (const [nr, nc] of nbs) {
      if (nr > 0 && nr < rows - 1 && nc > 0 && nc < cols - 1) g[nr][nc] = 'empty';
    }
  };
  openOne(start);
  openOne(end);
  return g;
}
