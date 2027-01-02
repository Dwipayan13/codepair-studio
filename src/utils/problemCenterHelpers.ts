import { PROBLEM_BANK } from '../../shared/problems';
import type { Difficulty, Problem } from '../../shared/types';

export const SEARCH_ALIASES: Record<string, string[]> = {
  dp: ['dynamic programming'],
  bfs: ['breadth first search', 'bfs'],
  dfs: ['depth first search', 'dfs'],
  bst: ['binary search tree', 'bst'],
  ll: ['linked list'],
  dsu: ['disjoint set', 'union find'],
  mst: ['minimum spanning tree', 'kruskal', 'prim'],
  kmp: ['pattern matching', 'string'],
  sw: ['sliding window'],
  tp: ['two pointers'],
  oop: ['object oriented'],
  js: ['javascript'],
  ts: ['typescript'],
  dbms: ['database', 'sql'],
  dsa: ['arrays', 'strings', 'trees', 'graphs', 'dynamic programming'],
};

export type DurationBucket = 'all' | 'under15' | '15to30' | '31to45' | '46to60' | 'over60';

export function matchesDurationBucket(min: number, bucket: DurationBucket): boolean {
  if (bucket === 'all') return true;
  if (bucket === 'under15') return min < 15;
  if (bucket === '15to30') return min >= 15 && min <= 30;
  if (bucket === '31to45') return min >= 31 && min <= 45;
  if (bucket === '46to60') return min >= 46 && min <= 60;
  return min > 60;
}

export const PARENT_TOPIC_LIST = [
  'Arrays',
  'Strings',
  'Linked Lists',
  'Stacks & Queues',
  'Trees',
  'Graphs',
  'Dynamic Programming',
  'Binary Search',
  'Greedy',
  'Backtracking',
  'Heap & Trie',
  'Intervals & Matrix',
  'Math & Bits',
  'Design',
] as const;

export function getParentTopic(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('dynamic') || c.includes('dp') || c.includes('knapsack')) return 'Dynamic Programming';
  if (c.includes('graph') || c.includes('bfs') || c.includes('dfs') || c.includes('union') || c.includes('topo')) return 'Graphs';
  if (c.includes('tree') || c.includes('bst')) return 'Trees';
  if (c.includes('linked')) return 'Linked Lists';
  if (c.includes('stack') || c.includes('queue')) return 'Stacks & Queues';
  if (c.includes('binary search')) return 'Binary Search';
  if (c.includes('heap') || c.includes('priority') || c.includes('trie')) return 'Heap & Trie';
  if (c.includes('backtrack') || c.includes('recurs')) return 'Backtracking';
  if (c.includes('greedy')) return 'Greedy';
  if (c.includes('interval') || c.includes('matrix') || c.includes('grid')) return 'Intervals & Matrix';
  if (c.includes('math') || c.includes('bit') || c.includes('number')) return 'Math & Bits';
  if (c.includes('design') || c.includes('lru') || c.includes('cache')) return 'Design';
  if (c.includes('string') || c.includes('palindrome') || c.includes('anagram')) return 'Strings';
  return 'Arrays';
}

export function getProblemTags(problem: Problem): string[] {
  const parent = getParentTopic(problem.category);
  const raw = problem.category
    .split(/[&,/]/g)
    .map((x) => x.trim())
    .filter(Boolean);
  return Array.from(new Set([parent, ...raw])).slice(0, 3);
}

// ============================================================
// Guided Practice Sets (references existing IDs — zero duplication)
// ============================================================
export interface PracticeSetDef {
  id: string;
  name: string;
  desc: string;
  badge: string;
  problemIds: string[];
}

function pickBy(fn: (p: Problem) => boolean, limit: number): string[] {
  return PROBLEM_BANK.filter(fn).slice(0, limit).map((p) => p.id);
}

export const PRACTICE_SETS: PracticeSetDef[] = [
  {
    id: 'beginner',
    name: 'Absolute Beginner',
    desc: 'Warm up with foundational Easy problems covering arrays, strings & hashing.',
    badge: 'Starter',
    problemIds: pickBy((p) => p.difficulty === 'Easy', 12),
  },
  {
    id: 'dsa-core',
    name: 'DSA Fundamentals',
    desc: 'Balanced core patterns across Easy and Medium interview classics.',
    badge: 'Core',
    problemIds: [
      ...pickBy((p) => p.difficulty === 'Easy', 8),
      ...pickBy((p) => p.difficulty === 'Medium', 12),
    ],
  },
  {
    id: 'arrays-sw',
    name: 'Arrays & Sliding Window',
    desc: 'Master hashing, two pointers, prefix sums and sliding windows.',
    badge: 'Topic',
    problemIds: pickBy((p) => getParentTopic(p.category) === 'Arrays', 15),
  },
  {
    id: 'dp-mastery',
    name: 'Dynamic Programming Mastery',
    desc: 'Step through 1D/2D DP, subsequence & state transition problems.',
    badge: 'Topic',
    problemIds: pickBy((p) => getParentTopic(p.category) === 'Dynamic Programming', 15),
  },
  {
    id: 'graphs-trees',
    name: 'Graphs & Trees Mastery',
    desc: 'DFS, BFS, BST, traversals and shortest-path essentials.',
    badge: 'Topic',
    problemIds: pickBy(
      (p) => getParentTopic(p.category) === 'Graphs' || getParentTopic(p.category) === 'Trees',
      16
    ),
  },
  {
    id: 'service-style',
    name: 'Service-Based Placement Style',
    desc: 'Independently created TCS NQT / Infosys / Accenture-style prep set.',
    badge: 'Independent Prep',
    problemIds: [
      ...pickBy((p) => p.difficulty === 'Easy', 10),
      ...pickBy((p) => p.difficulty === 'Medium', 6),
    ],
  },
  {
    id: 'product-style',
    name: 'Product-Based Interview Style',
    desc: 'Independently created Medium & Hard algorithmic interview prep set.',
    badge: 'Independent Prep',
    problemIds: [
      ...pickBy((p) => p.difficulty === 'Medium', 12),
      ...pickBy((p) => p.difficulty === 'Hard', 10),
    ],
  },
];

// ============================================================
// Smart Practice Generator (zero fake repeats, honest shortages)
// ============================================================
export interface SmartPracticeConfig {
  count: number;
  topic: string; // 'All' or parent topic
  difficulty: 'All' | Difficulty;
  maxMinutes: number;
  unsolvedOnly: boolean;
  revisionOnly: boolean;
  incorrectOnly: boolean;
}

export interface SmartPracticeResult {
  selected: Array<{ problem: Problem; timeLimitMin: number }>;
  shortage: number;
  totalMinutes: number;
  message: string | null;
}

export function generateSmartPracticeSession(
  config: SmartPracticeConfig,
  solvedIds: string[],
  incorrectIds: string[],
  revisionIds: string[]
): SmartPracticeResult {
  let pool = PROBLEM_BANK.filter((p) => {
    if (config.difficulty !== 'All' && p.difficulty !== config.difficulty) return false;
    if (config.topic !== 'All' && getParentTopic(p.category) !== config.topic) return false;
    if (config.unsolvedOnly && solvedIds.includes(p.id)) return false;
    if (config.revisionOnly && !revisionIds.includes(p.id)) return false;
    if (config.incorrectOnly && !incorrectIds.includes(p.id)) return false;
    return true;
  });

  // Deterministic shuffle prioritizing shorter problems when maxMinutes is tight
  pool = [...pool].sort((a, b) => a.timeLimitMin - b.timeLimitMin);

  const selected: Array<{ problem: Problem; timeLimitMin: number }> = [];
  let sum = 0;
  for (const p of pool) {
    if (selected.length >= config.count) break;
    const est = p.timeLimitMin || 25;
    if (config.maxMinutes > 0 && sum + est > config.maxMinutes && selected.length > 0) continue;
    selected.push({ problem: p, timeLimitMin: est });
    sum += est;
  }

  const shortage = Math.max(0, config.count - selected.length);
  const message =
    shortage > 0
      ? `Only ${selected.length} of ${config.count} requested problems matched your filters/duration. Try relaxing topic, difficulty, or duration.`
      : null;

  return { selected, shortage, totalMinutes: sum, message };
}

// ============================================================
// Revision / Spaced Repetition & Personal Markdown Notes
// ============================================================
export type ConfidenceLevel = 'need_help' | 'difficult' | 'moderate' | 'comfortable' | 'mastered';

export const CONFIDENCE_INTERVAL_DAYS: Record<ConfidenceLevel, number> = {
  need_help: 1,
  difficult: 3,
  moderate: 7,
  comfortable: 15,
  mastered: 30,
};

export interface RevisionEntry {
  problemId: string;
  confidence: ConfidenceLevel;
  dueAt: string; // ISO
  updatedAt: string; // ISO
  completedCount: number;
}

export function loadRevisions(userId?: string | null): RevisionEntry[] {
  try {
    const raw = localStorage.getItem(`codepair:revision:${userId || 'guest'}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRevisions(userId: string | null | undefined, list: RevisionEntry[]): void {
  try {
    localStorage.setItem(`codepair:revision:${userId || 'guest'}`, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function upsertRevision(
  list: RevisionEntry[],
  problemId: string,
  confidence: ConfidenceLevel,
  intervalDays?: number
): RevisionEntry[] {
  const days = intervalDays ?? CONFIDENCE_INTERVAL_DAYS[confidence];
  const now = new Date();
  const due = new Date(now.getTime() + days * 86_400_000).toISOString();
  const existing = list.find((r) => r.problemId === problemId);
  if (existing) {
    return list.map((r) =>
      r.problemId === problemId
        ? { ...r, confidence, dueAt: due, updatedAt: now.toISOString(), completedCount: r.completedCount + 1 }
        : r
    );
  }
  return [
    { problemId, confidence, dueAt: due, updatedAt: now.toISOString(), completedCount: 0 },
    ...list,
  ];
}

export function loadPersonalNotes(userId?: string | null): Record<string, string> {
  try {
    const raw = localStorage.getItem(`codepair:prob-notes:${userId || 'guest'}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function savePersonalNotes(userId: string | null | undefined, notes: Record<string, string>): void {
  try {
    localStorage.setItem(`codepair:prob-notes:${userId || 'guest'}`, JSON.stringify(notes));
  } catch {
    // ignore
  }
}

// ============================================================
// Multi-Question Interview Builder Cart
// ============================================================
export interface BuilderQuestion {
  id: string;
  title: string;
  difficulty: Difficulty;
  category: string;
  timeLimitMin: number;
  source: 'bank' | 'custom';
}

const BUILDER_KEY = 'codepair:interview-builder-cart';

export function loadBuilderCart(): BuilderQuestion[] {
  try {
    const raw = localStorage.getItem(BUILDER_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBuilderCart(items: BuilderQuestion[]): void {
  try {
    localStorage.setItem(BUILDER_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}
