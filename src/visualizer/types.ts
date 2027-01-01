export type AlgoKey =
  | 'bubble'
  | 'cocktail'
  | 'selection'
  | 'insertion'
  | 'merge'
  | 'quick'
  | 'heap'
  | 'counting'
  | 'radix'
  | 'bucket'
  | 'shell'
  | 'comb'
  | 'gnome'
  | 'cycle'
  | 'timsort'
  | 'linear'
  | 'binary'
  | 'jump'
  | 'interpolation'
  | 'exponential'
  | 'ternary'
  | 'fibonacci'
  | 'rotated'
  | 'firstlast'
  | 'bounds'
  | 'kadane'
  | 'sliding'
  | 'twopointer'
  | 'bfs'
  | 'dfs';

export type AlgoCategory = 'Sorting' | 'Searching' | 'Array Techniques' | 'Graphs';
export type AlgoDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type CodeLang = 'javascript' | 'python' | 'java' | 'cpp' | 'c' | 'pseudocode';
export type LearningMode = 'beginner' | 'standard' | 'advanced';
export type MarkerKind =
  | 'start'
  | 'compare'
  | 'swap'
  | 'pivot'
  | 'partition'
  | 'merge'
  | 'visit'
  | 'found'
  | 'done';

export interface ArrayItem {
  id: number;
  value: number;
}

export interface VariableChange {
  name: string;
  value: string;
  prev?: string;
}

export interface VizStep {
  stepIndex: number;
  marker: MarkerKind;
  // Array visualization state (present for array algorithms)
  items?: ArrayItem[];
  active?: number[];
  swapped?: number[];
  sorted?: number[];
  pivot?: number;
  range?: [number, number];
  found?: number;
  // Graph visualization state (present for BFS/DFS)
  currentNode?: string | null;
  visitedNodes?: string[];
  frontierNodes?: string[];
  completedNodes?: string[];
  activeEdge?: [string, string] | null;
  // Universal debugger metadata
  comparisons: number;
  swaps: number;
  writes: number;
  activeLine: number; // 1-indexed line mapped to the active pseudocode/code block
  lineReason: string;
  explanation: string;
  why: string;
  vars: Array<VariableChange>;
}

export interface AlgoMeta {
  key: AlgoKey;
  name: string;
  shortName: string;
  category: AlgoCategory;
  difficulty: AlgoDifficulty;
  aliases: string[];
  timeBest: string;
  timeAvg: string;
  timeWorst: string;
  space: string;
  stable: string;
  desc: string;
  analogy: string;
  useCases: string[];
  relatedProblemIds: Array<{ id: string; note: string }>;
  isGraph?: boolean;
  needsTarget?: boolean;
  needsWindow?: boolean;
  needsSortedNote?: boolean;
  code: Record<CodeLang, string>;
}

export interface GraphNodeDef {
  id: string;
  x: number;
  y: number;
}

export interface GraphPreset {
  id: string;
  name: string;
  directed: boolean;
  nodes: GraphNodeDef[];
  edges: Array<[string, string]>;
}
