export type Language = 'java' | 'python' | 'javascript';
export type Role = 'interviewer' | 'candidate';
export type AuthRole = 'candidate' | 'interviewer' | 'both';
export type WorkspaceMode = 'candidate' | 'interviewer';
export type Verdict = 'strong_hire' | 'hire' | 'lean_hire' | 'no_hire' | 'pending';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type RoomStatus = 'active' | 'completed';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: AuthRole;
  createdAt: string;
}

export interface PracticeSessionState {
  problemId: string;
  language: Language;
  drafts: Record<string, string>;
  notes: string;
  timerMode: 'none' | 'stopwatch' | 'countdown';
  timerDurationSec: number;
  elapsedSec: number;
  hintsUsed: number;
  aiAssisted: boolean;
  updatedAt: string;
}

export interface PracticeSubmissionRecord {
  id: string;
  problemId: string;
  language: Language;
  code: string;
  passedCount: number;
  totalCount: number;
  accepted: boolean;
  statusLabel: string;
  durationMs: number;
  activeSec: number;
  hintsUsed: number;
  aiAssisted: boolean;
  createdAt: string;
}

export interface PracticeSubmission {
  id: string;
  problemId: string;
  problemTitle: string;
  difficulty: Difficulty;
  category: string;
  language: Language;
  passedCount: number;
  totalCount: number;
  accepted: boolean;
  durationMs: number;
  createdAt: string;
}

export interface DashboardStats {
  totalSolved: number;
  totalProblems: number;
  totalAttempts: number;
  accuracyPct: number;
  streakDays: number;
  longestStreakDays: number;
  weeklySolved: number;
  todaySolved: number;
  avgDurationMs: number;
  solvedIds: string[];
  bookmarkedIds: string[];
  difficulty: Record<Difficulty, { solved: number; total: number }>;
  topics: Array<{ topic: string; solved: number; total: number }>;
  weakTopics: Array<{
    topic: string;
    solved: number;
    total: number;
    attempted: number;
    masteryStatus: 'unattempted' | 'insufficient_data' | 'needs_improvement' | 'developing' | 'proficient' | 'mastered';
    recommendedProblemId: string | null;
  }>;
  frequentMistakes: Array<{
    problemId: string;
    problemTitle: string;
    difficulty: Difficulty;
    failCount: number;
    lastAttemptAt: string;
  }>;
  activityHeatmap: Array<{ date: string; count: number; accepted: number }>;
  recentSubmissions: PracticeSubmission[];
}

export interface ProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface TestCase {
  label: string;
  args: unknown[];
  expected: unknown;
  compareMode?: 'exact' | 'unordered_array';
}

export interface TestCaseResult {
  label: string;
  passed: boolean;
  argsText: string;
  expectedText: string;
  actualText: string;
  durationMs: number;
  error?: string;
}

export interface ChatMessage {
  id: string;
  author: string;
  role: Role;
  text: string;
  createdAt: string;
}

export interface Problem {
  id: string;
  title: string;
  difficulty: Difficulty;
  category: string;
  timeLimitMin: number;
  prompt: string;
  examples: ProblemExample[];
  constraints: string[];
  hints: string[];
  entryFunction: string;
  testCases: TestCase[];
  starterCode: Record<Language, string>;
  referenceSolution: Record<Language, string>;
}

export interface Participant {
  socketId: string;
  name: string;
  role: Role;
  candidateId?: string;
  joinedAt: string;
  color: string;
}

export interface CandidateSummary {
  candidateId: string;
  name: string;
  language: Language;
  online: boolean;
  passedCount: number | null;
  totalCount: number | null;
  verdict: Verdict;
  averageScore: number | null;
  updatedAt: string;
}

export interface CandidateWorkspace {
  candidateId: string;
  name: string;
  language: Language;
  code: string;
  strokes: WhiteboardStroke[];
  lastOutput: RunOutput | null;
  updatedAt: string;
}

export interface TimerState {
  durationSec: number;
  remainingSec: number;
  running: boolean;
  updatedAt: number; // epoch ms when running state last changed
}

export interface WhiteboardStroke {
  id: string;
  tool: 'pen' | 'highlighter' | 'line' | 'rect' | 'circle' | 'arrow' | 'eraser';
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
  author: string;
}

export interface ScheduledInterview {
  id: string;
  ownerUserId: string;
  title: string;
  candidateName: string;
  candidateEmail: string;
  problemId: string;
  problemTitle: string;
  language: Language;
  scheduledAt: string; // ISO string
  durationMin: number;
  roomId: string | null;
  createdAt: string;
}

export interface InterviewEvent {
  id: string;
  roomId: string;
  candidateId: string | null;
  eventType:
    | 'code_snapshot'
    | 'language_change'
    | 'problem_change'
    | 'test_run'
    | 'chat'
    | 'final_submission';
  language: Language | null;
  code: string | null;
  summary: string;
  createdAt: string;
}

export interface RubricScores {
  problemSolving: number; // 0-5 (0 = unrated)
  codeQuality: number;
  complexity: number;
  communication: number;
  testing: number;
}

export interface RubricNote {
  id: string;
  timestampSec: number; // elapsed interview time
  category: keyof RubricScores | 'general';
  text: string;
  createdAt: string;
}

export interface EvaluationState {
  scores: RubricScores;
  verdict: Verdict;
  summary: string;
  notes: RubricNote[];
  updatedAt: string;
}

export interface RunOutput {
  language: Language;
  stdout: string;
  stderr: string;
  durationMs: number;
  ranBy: string;
  ranAt: string;
  status: 'ok' | 'error' | 'info';
  tests?: TestCaseResult[];
  passedCount?: number;
  totalCount?: number;
}

export interface RoomPublicState {
  id: string;
  title: string;
  candidateName: string;
  interviewerName: string;
  problemId: string;
  customPrompt: string | null;
  language: Language;
  code: string;
  status: RoomStatus;
  timer: TimerState;
  strokes: WhiteboardStroke[];
  messages: ChatMessage[];
  lastOutput: RunOutput | null;
  participants: Participant[];
  createdAt: string;
  updatedAt: string;
}

export interface RoomSummary {
  id: string;
  title: string;
  candidateName: string;
  interviewerName: string;
  problemId: string;
  problemTitle: string;
  language: Language;
  status: RoomStatus;
  verdict: Verdict;
  averageScore: number | null;
  isSample: boolean;
  isOwner?: boolean;
  actualDurationSec: number | null;
  createdAt: string;
  updatedAt: string;
}

export const RUBRIC_META: Array<{
  key: keyof RubricScores;
  label: string;
  hint: string;
}> = [
  {
    key: 'problemSolving',
    label: 'Problem Solving',
    hint: 'Clarifies requirements, explores approaches, decomposes cleanly',
  },
  {
    key: 'codeQuality',
    label: 'Code Quality',
    hint: 'Readable, modular, idiomatic syntax with sensible naming',
  },
  {
    key: 'complexity',
    label: 'Time & Space',
    hint: 'Accurately analyzes Big-O and justifies trade-offs',
  },
  {
    key: 'communication',
    label: 'Communication',
    hint: 'Thinks aloud clearly and responds well to hints',
  },
  {
    key: 'testing',
    label: 'Edge Cases & Testing',
    hint: 'Dry-runs examples and catches empty, single, or boundary cases',
  },
];

export const VERDICT_META: Record<
  Verdict,
  { label: string; color: string; bg: string }
> = {
  strong_hire: {
    label: 'Strong Hire',
    color: '#6ee7b7',
    bg: 'rgba(16,185,129,0.18)',
  },
  hire: {
    label: 'Hire',
    color: '#7dd3fc',
    bg: 'rgba(56,189,248,0.18)',
  },
  lean_hire: {
    label: 'Lean Hire',
    color: '#fde68a',
    bg: 'rgba(245,158,11,0.18)',
  },
  no_hire: {
    label: 'No Hire',
    color: '#fda4af',
    bg: 'rgba(244,63,94,0.18)',
  },
  pending: {
    label: 'Pending',
    color: '#cbd5e1',
    bg: 'rgba(148,163,184,0.16)',
  },
};

export function computeAverageScore(scores: RubricScores): number | null {
  const vals = Object.values(scores).filter((v) => v > 0);
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
