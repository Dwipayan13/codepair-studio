import { PROBLEM_BANK } from '../../shared/problems.js';
import type { AssessmentQuestionConfig, AssessmentSettings } from '../../shared/assessmentTypes.js';

export interface BuiltinTemplate {
  id: string;
  name: string;
  category: string;
  desc: string;
  roundName: string;
  instructions: string;
  questions: AssessmentQuestionConfig[];
  settingsPatch?: Partial<AssessmentSettings>;
}

/**
 * Resolves a question strictly from PROBLEM_BANK so title, difficulty, and recommended duration
 * can NEVER drift out of sync (fixes the LRU Cache Hard vs Medium mismatch!).
 */
export function syncQuestionWithBank(
  problemId: string,
  overrides?: { id?: string; timeLimitMin?: number; marks?: number }
): AssessmentQuestionConfig | null {
  const p = PROBLEM_BANK.find((x) => x.id === problemId);
  if (!p) return null;
  return {
    id: overrides?.id ?? `q-${problemId}-${Math.random().toString(36).slice(2, 6)}`,
    problemId: p.id,
    title: p.title,
    difficulty: p.difficulty,
    timeLimitMin: overrides?.timeLimitMin ?? p.timeLimitMin ?? 30,
    marks: overrides?.marks ?? 25,
  };
}

function makeTemplateQuestions(
  specs: Array<{ id: string; timeLimitMin?: number; marks?: number }>
): AssessmentQuestionConfig[] {
  const resolved = specs
    .map((s, idx) => syncQuestionWithBank(s.id, { id: `tpl-q${idx + 1}-${s.id}`, timeLimitMin: s.timeLimitMin, marks: s.marks }))
    .filter((q): q is AssessmentQuestionConfig => Boolean(q));
  return resolved;
}

export const BUILTIN_ASSESSMENT_TEMPLATES: BuiltinTemplate[] = [
  {
    id: 'tpl-sample-3q',
    name: 'Sample 3-Question Round (90m)',
    category: 'Sample',
    desc: 'Two Sum (40m), Longest Substring (30m) & Design LRU Cache (20m) — Medium difficulty synced from library.',
    roundName: 'Coding Assessment',
    instructions: 'Each question has its own independent timer. Submitting or letting a timer expire immediately advances you to the next question.',
    questions: makeTemplateQuestions([
      { id: 'two-sum', timeLimitMin: 40, marks: 30 },
      { id: 'longest-unique-substring', timeLimitMin: 30, marks: 30 },
      { id: 'lru-cache', timeLimitMin: 20, marks: 40 },
    ]),
  },
  {
    id: 'tpl-campus',
    name: 'Campus Placement Round',
    category: 'Placement',
    desc: 'Balanced Easy → Medium screening round for university placement drives.',
    roundName: 'Campus Online Round',
    instructions: 'Attempt every question carefully. Partial test passes are graded automatically on submission or timeout.',
    questions: makeTemplateQuestions([
      { id: 'valid-parentheses', timeLimitMin: 20, marks: 25 },
      { id: 'best-time-stock', timeLimitMin: 25, marks: 35 },
      { id: 'merge-intervals', timeLimitMin: 35, marks: 40 },
    ]),
  },
  {
    id: 'tpl-fresher',
    name: 'Fresher Coding Assessment',
    category: 'Entry Level',
    desc: 'Core arrays, strings & hashing problems ideal for freshers and graduates.',
    roundName: 'Fresher Screening',
    instructions: 'Focus on clean edge-case handling and explaining your logic through working code.',
    questions: makeTemplateQuestions([
      { id: 'two-sum', timeLimitMin: 20, marks: 30 },
      { id: 'valid-anagram', timeLimitMin: 20, marks: 30 },
      { id: 'maximum-subarray', timeLimitMin: 30, marks: 40 },
    ]),
  },
  {
    id: 'tpl-frontend',
    name: 'Frontend Developer',
    category: 'Role-Based',
    desc: 'Strings, sliding windows & UI state-oriented algorithmic logic.',
    roundName: 'Frontend Coding Screen',
    instructions: 'Write clean, readable JavaScript/TypeScript logic handling empty and repeated inputs.',
    questions: makeTemplateQuestions([
      { id: 'valid-palindrome', timeLimitMin: 20, marks: 30 },
      { id: 'group-anagrams', timeLimitMin: 30, marks: 35 },
      { id: 'longest-unique-substring', timeLimitMin: 30, marks: 35 },
    ]),
  },
  {
    id: 'tpl-backend',
    name: 'Backend Developer',
    category: 'Role-Based',
    desc: 'Caching, intervals & rate/prefix problems common in backend interviews.',
    roundName: 'Backend Technical Screen',
    instructions: 'Aim for optimal time and space complexity. Test boundary cases before submitting.',
    questions: makeTemplateQuestions([
      { id: 'subarray-sum-k', timeLimitMin: 30, marks: 30 },
      { id: 'merge-intervals', timeLimitMin: 30, marks: 30 },
      { id: 'lru-cache', timeLimitMin: 40, marks: 40 },
    ]),
  },
  {
    id: 'tpl-fullstack',
    name: 'Full Stack Developer',
    category: 'Role-Based',
    desc: 'Balanced mix covering hashing, stack validation & O(1) cache design.',
    roundName: 'Full Stack Round 1',
    instructions: 'Solve all three challenges independently within their allocated question timers.',
    questions: makeTemplateQuestions([
      { id: 'valid-parentheses', timeLimitMin: 20, marks: 25 },
      { id: 'product-except-self', timeLimitMin: 30, marks: 35 },
      { id: 'lru-cache', timeLimitMin: 40, marks: 40 },
    ]),
  },
  {
    id: 'tpl-java',
    name: 'Java Developer',
    category: 'Language',
    desc: 'Collections, HashMap, PriorityQueue & interval sorting fundamentals.',
    roundName: 'Java Coding Assessment',
    instructions: 'Use clean Java Collections patterns where appropriate.',
    questions: makeTemplateQuestions([
      { id: 'two-sum', timeLimitMin: 20, marks: 25 },
      { id: 'top-k-frequent', timeLimitMin: 30, marks: 35 },
      { id: 'non-overlapping-intervals', timeLimitMin: 35, marks: 40 },
    ]),
    settingsPatch: { allowedLanguages: ['java', 'javascript', 'python'] },
  },
  {
    id: 'tpl-python',
    name: 'Python Developer',
    category: 'Language',
    desc: 'Pythonic dicts, deque BFS & sliding window problems with Pyodide grading.',
    roundName: 'Python Coding Round',
    instructions: 'Live Python 3 automated tests grade your submitted solution.',
    questions: makeTemplateQuestions([
      { id: 'group-anagrams', timeLimitMin: 25, marks: 30 },
      { id: 'level-order-traversal', timeLimitMin: 30, marks: 35 },
      { id: 'coin-change', timeLimitMin: 35, marks: 35 },
    ]),
    settingsPatch: { allowedLanguages: ['python', 'javascript'] },
  },
  {
    id: 'tpl-dsa',
    name: 'Data Structures & Algorithms',
    category: 'DSA',
    desc: 'Comprehensive DSA round covering two pointers, binary search & DP.',
    roundName: 'DSA Round',
    instructions: 'Focus on asymptotic complexity and edge cases.',
    questions: makeTemplateQuestions([
      { id: 'rotated-array-search', timeLimitMin: 30, marks: 30 },
      { id: 'three-sum', timeLimitMin: 35, marks: 35 },
      { id: 'trapping-rain-water', timeLimitMin: 40, marks: 35 },
    ]),
  },
  {
    id: 'tpl-experienced',
    name: 'Experienced Developer',
    category: 'Senior',
    desc: 'Higher-signal design & optimization round for 2+ years experience.',
    roundName: 'Senior Coding Round',
    instructions: 'Demonstrate edge-case rigor and optimal complexity.',
    questions: makeTemplateQuestions([
      { id: 'min-window-substring', timeLimitMin: 40, marks: 35 },
      { id: 'course-schedule', timeLimitMin: 35, marks: 30 },
      { id: 'lru-cache', timeLimitMin: 40, marks: 35 },
    ]),
  },
  {
    id: 'tpl-intern',
    name: 'Internship Screening',
    category: 'Entry Level',
    desc: 'Short, welcoming 45-minute screen for summer & semester interns.',
    roundName: 'Intern Coding Screen',
    instructions: 'Write working solutions cleanly — handle duplicates and empty inputs.',
    questions: makeTemplateQuestions([
      { id: 'contains-duplicate', timeLimitMin: 15, marks: 40 },
      { id: 'best-time-stock', timeLimitMin: 30, marks: 60 },
    ]),
  },
];

// ============================================================
// TIMELINE DISTRIBUTION & REORDERING HELPERS
// ============================================================

export function distributeTimeEqually(
  questions: AssessmentQuestionConfig[],
  totalMin?: number
): AssessmentQuestionConfig[] {
  if (questions.length === 0) return questions;
  const target = totalMin && totalMin > 0 ? totalMin : Math.max(questions.length * 15, questions.reduce((s, q) => s + q.timeLimitMin, 0));
  const base = Math.max(5, Math.floor(target / questions.length));
  let rem = Math.max(0, target - base * questions.length);
  return questions.map((q) => {
    const extra = rem > 0 ? 1 : 0;
    if (rem > 0) rem -= 1;
    return { ...q, timeLimitMin: base + extra };
  });
}

export function distributeMarksEqually(
  questions: AssessmentQuestionConfig[],
  totalMarks = 100
): AssessmentQuestionConfig[] {
  if (questions.length === 0) return questions;
  const base = Math.floor(totalMarks / questions.length);
  let rem = totalMarks - base * questions.length;
  return questions.map((q) => {
    const extra = rem > 0 ? 1 : 0;
    if (rem > 0) rem -= 1;
    return { ...q, marks: base + extra };
  });
}

export function suggestTimeByDifficulty(
  questions: AssessmentQuestionConfig[]
): AssessmentQuestionConfig[] {
  return questions.map((q) => ({
    ...q,
    timeLimitMin: q.difficulty === 'Easy' ? 20 : q.difficulty === 'Hard' ? 45 : 30,
  }));
}

export function computeDifficultyBreakdown(questions: AssessmentQuestionConfig[]) {
  const out = { Easy: 0, Medium: 0, Hard: 0 };
  for (const q of questions) {
    if (q.difficulty === 'Easy') out.Easy += 1;
    else if (q.difficulty === 'Hard') out.Hard += 1;
    else out.Medium += 1;
  }
  return out;
}

// ============================================================
// LIVE VALIDATION & SMART RECOMMENDATIONS
// ============================================================

export interface ValidationIssue {
  id: string;
  level: 'error' | 'warning';
  step: 1 | 2 | 3 | 4;
  text: string;
}

export function detectAssessmentIssues(opts: {
  title: string;
  questions: AssessmentQuestionConfig[];
  settings: AssessmentSettings;
  startMode: 'immediate' | 'scheduled';
  scheduledDateTime: string;
  nowMs?: number;
}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const now = opts.nowMs ?? Date.now();

  if (!opts.title.trim()) {
    issues.push({ id: 'title-empty', level: 'error', step: 1, text: 'Assessment title is required.' });
  }
  if (opts.settings.passingPct < 0 || opts.settings.passingPct > 100) {
    issues.push({ id: 'passing-invalid', level: 'error', step: 1, text: 'Passing percentage must be between 0% and 100%.' });
  }
  if (opts.questions.length === 0) {
    issues.push({ id: 'no-q', level: 'error', step: 2, text: 'No questions selected — add at least one question.' });
  }
  if (opts.questions.some((q) => q.timeLimitMin < 1 || q.marks < 1)) {
    issues.push({ id: 'neg-q', level: 'error', step: 2, text: 'Every question needs positive time (≥1m) and marks (≥1).' });
  }
  if ((opts.settings.allowedLanguages?.length ?? 0) === 0) {
    issues.push({ id: 'no-lang', level: 'error', step: 3, text: 'Select at least one allowed programming language.' });
  }
  if (opts.startMode === 'scheduled') {
    if (!opts.scheduledDateTime) {
      issues.push({ id: 'no-sched', level: 'error', step: 4, text: 'Pick a scheduled date and start time.' });
    } else if (Date.parse(opts.scheduledDateTime) < now - 60_000) {
      issues.push({ id: 'past-sched', level: 'error', step: 4, text: 'Scheduled start time cannot be in the past.' });
    }
    if (!opts.settings.autoStart) {
      issues.push({ id: 'auto-off', level: 'warning', step: 4, text: 'Automatic start is disabled — host must manually start this scheduled round.' });
    }
  }

  // Warnings (non-blocking recommendations)
  const seen = new Set<string>();
  let hasDup = false;
  for (const q of opts.questions) {
    if (seen.has(q.problemId)) hasDup = true;
    seen.add(q.problemId);
  }
  if (hasDup) {
    issues.push({ id: 'dup-q', level: 'warning', step: 2, text: 'This assessment contains duplicate questions.' });
  }

  const easyMax = Math.max(0, ...opts.questions.filter((q) => q.difficulty === 'Easy').map((q) => q.timeLimitMin));
  opts.questions.forEach((q, idx) => {
    if (q.difficulty === 'Hard' && q.timeLimitMin < 25) {
      issues.push({ id: `short-hard-${idx}`, level: 'warning', step: 2, text: `Q${idx + 1} (${q.title}, Hard) has only ${q.timeLimitMin}m — consider ≥ 35m.` });
    } else if (q.difficulty === 'Medium' && easyMax > 0 && q.timeLimitMin < easyMax) {
      issues.push({ id: `short-med-${idx}`, level: 'warning', step: 2, text: `Q${idx + 1} (${q.title}, Medium) has less time (${q.timeLimitMin}m) than an Easy question (${easyMax}m).` });
    }
  });

  return issues;
}

export function formatTimezoneLabel(tz: string): string {
  if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'Asia/Kolkata (IST, UTC+05:30)';
  return tz;
}

export function buildSchedulePreview(scheduledIso: string, durationMin: number, tz: string) {
  const startMs = Date.parse(scheduledIso);
  if (!Number.isFinite(startMs)) return null;
  const lobbyMs = startMs - 15 * 60_000;
  const endMs = startMs + Math.max(1, durationMin) * 60_000;
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return {
    lobbyOpens: fmt(lobbyMs),
    startsAt: fmt(startMs),
    expectedFinish: fmt(endMs),
    timezone: formatTimezoneLabel(tz),
  };
}

// ============================================================
// LOCAL DRAFT PERSISTENCE (ZERO PASSWORDS STORED!)
// ============================================================

export interface LocalAssessmentDraft {
  title: string;
  companyName: string;
  roundName: string;
  instructions: string;
  questions: AssessmentQuestionConfig[];
  settings: AssessmentSettings;
  startMode: 'immediate' | 'scheduled';
  scheduledDateTime: string;
  savedAt: string;
}

const WIZARD_DRAFT_KEY = 'codepair:asmt-wizard-draft-v1';

export function saveLocalWizardDraft(d: Omit<LocalAssessmentDraft, 'savedAt'>): void {
  try {
    localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify({ ...d, savedAt: new Date().toISOString() }));
  } catch { /* ignore */ }
}

export function loadLocalWizardDraft(): LocalAssessmentDraft | null {
  try {
    const raw = localStorage.getItem(WIZARD_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as LocalAssessmentDraft) : null;
  } catch {
    return null;
  }
}

export function clearLocalWizardDraft(): void {
  try {
    localStorage.removeItem(WIZARD_DRAFT_KEY);
  } catch { /* ignore */ }
}
