import { MCQ_BANK, type McqQuestion, type McqTopic } from '../../shared/mcqs';

export interface QuizAttemptRecord {
  id: string;
  name: string;
  mode: 'quick' | 'topic' | 'custom' | 'daily' | 'revision' | 'mock';
  topic: McqTopic | 'All' | 'Bookmarked' | 'Custom';
  questionIds: string[];
  answers: Record<string, number>;
  flaggedIds: string[];
  marksPerCorrect: number;
  negativeMarks: number;
  timerModeMin: number;
  startedAt: string;
  deadlineAt: number | null;
  submittedAt: string;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  totalQuestions: number;
  answeredCount: number;
  completionPct: number;
  accuracyPct: number | null; // null when 0 answered!
  score: number;
  maxScore: number;
  scorePct: number;
  bankVersion: number;
}

export const QUIZ_BANK_VERSION = 3;

export function selectQuizQuestions(input: {
  topic: McqTopic | 'All' | 'Bookmarked';
  bookmarks: string[];
  count: number; // 0 = all available
  selectionMode: 'sequential' | 'random' | 'balanced';
  difficulty?: 'All' | 'Easy' | 'Medium' | 'Hard';
}): { questions: McqQuestion[]; shortage: number } {
  let pool =
    input.topic === 'Bookmarked'
      ? MCQ_BANK.filter((q) => input.bookmarks.includes(q.id))
      : input.topic === 'All'
        ? [...MCQ_BANK]
        : MCQ_BANK.filter((q) => q.topic === input.topic);

  if (input.difficulty && input.difficulty !== 'All') {
    pool = pool.filter((q) => q.difficulty === input.difficulty);
  }

  if (input.selectionMode === 'random') {
    pool = [...pool];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  } else if (input.selectionMode === 'balanced') {
    const byTopic = new Map<string, McqQuestion[]>();
    for (const q of pool) {
      const list = byTopic.get(q.topic) ?? [];
      list.push(q);
      byTopic.set(q.topic, list);
    }
    const mixed: McqQuestion[] = [];
    const queues = Array.from(byTopic.values());
    let added = true;
    while (added) {
      added = false;
      for (const qList of queues) {
        const next = qList.shift();
        if (next) {
          mixed.push(next);
          added = true;
        }
      }
    }
    pool = mixed;
  }

  if (input.count <= 0) return { questions: pool, shortage: 0 };
  const selected = pool.slice(0, input.count);
  return { questions: selected, shortage: Math.max(0, input.count - selected.length) };
}

/**
 * Authoritative scoring engine — computes EVERYTHING strictly from the
 * assigned questionIds snapshot (never global bank size!).
 */
export function evaluateQuizAttempt(input: {
  questionIds: string[];
  answers: Record<string, number>;
  marksPerCorrect?: number;
  negativeMarks?: number;
}): {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  completionPct: number;
  accuracyPct: number | null;
  score: number;
  maxScore: number;
  scorePct: number;
  marksGained: number;
  marksDeducted: number;
} {
  const marks = input.marksPerCorrect ?? 1;
  const neg = Math.max(0, input.negativeMarks ?? 0);
  const byId = new Map(MCQ_BANK.map((q) => [q.id, q]));
  const assigned = input.questionIds
    .map((id) => byId.get(id))
    .filter((q): q is McqQuestion => Boolean(q));

  let answeredCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let skippedCount = 0;

  for (const q of assigned) {
    const picked = input.answers[q.id];
    if (picked === undefined || picked === null) {
      skippedCount += 1;
    } else {
      answeredCount += 1;
      if (picked === q.correctIndex) correctCount += 1;
      else incorrectCount += 1;
    }
  }

  const totalQuestions = assigned.length;
  const completionPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const accuracyPct = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : null;
  const marksGained = correctCount * marks;
  const marksDeducted = Math.round(incorrectCount * neg * 100) / 100;
  const score = Math.round((marksGained - marksDeducted) * 100) / 100;
  const maxScore = totalQuestions * marks;
  const scorePct = maxScore > 0 ? Math.max(0, Math.round((score / maxScore) * 100)) : 0;

  return {
    totalQuestions,
    answeredCount,
    correctCount,
    incorrectCount,
    skippedCount,
    completionPct,
    accuracyPct,
    score,
    maxScore,
    scorePct,
    marksGained,
    marksDeducted,
  };
}

export type ReviewFilter = 'all' | 'correct' | 'incorrect' | 'skipped' | 'flagged' | 'bookmarked';

export function filterReviewQuestions(
  questions: McqQuestion[],
  answers: Record<string, number>,
  flaggedIds: string[],
  bookmarks: string[],
  filter: ReviewFilter
): McqQuestion[] {
  if (filter === 'all') return questions;
  if (filter === 'correct') return questions.filter((q) => answers[q.id] === q.correctIndex);
  // CRITICAL FIX: Incorrect contains ONLY answered questions that were WRONG — NEVER skipped!
  if (filter === 'incorrect') {
    return questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== q.correctIndex);
  }
  if (filter === 'skipped') return questions.filter((q) => answers[q.id] === undefined);
  if (filter === 'flagged') return questions.filter((q) => flaggedIds.includes(q.id));
  return questions.filter((q) => bookmarks.includes(q.id));
}

export function getRelatedResourceForTopic(topic: McqTopic): {
  label: string;
  hash: string;
  secondary?: { label: string; hash: string };
} | null {
  if (topic === 'DBMS & SQL') {
    return { label: 'Open SQL Lab', hash: '#/sql', secondary: { label: 'DBMS Roadmap', hash: '#/roadmap' } };
  }
  if (topic === 'DSA') {
    return { label: 'Visualize DSA', hash: '#/visualizer', secondary: { label: 'Problem Center', hash: '#/problems' } };
  }
  if (topic === 'Operating Systems') {
    return { label: 'CPU Scheduling Visualizer', hash: '#/visualizer', secondary: { label: 'Learning Roadmaps', hash: '#/roadmap' } };
  }
  if (topic === 'Computer Networks') {
    return { label: 'TCP / DNS Visualizer', hash: '#/visualizer' };
  }
  return { label: 'Practice Coding', hash: '#/problems' };
}

export function getDailyQuizIds(dayKey: number = Math.floor(Date.now() / 86_400_000), count = 5): string[] {
  const n = MCQ_BANK.length;
  if (n === 0) return [];
  const ids: string[] = [];
  const start = (dayKey * 7) % n;
  for (let i = 0; i < Math.min(count, n); i++) {
    ids.push(MCQ_BANK[(start + i * 3) % n].id);
  }
  return ids;
}
