import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import { getUtcDayKey } from './dailyChallenge';

export type OnboardingGoal =
  | 'practice_coding'
  | 'placements'
  | 'visualizer'
  | 'sql'
  | 'practice_interviews'
  | 'conduct_interviews'
  | 'examinations';

export const ONBOARDING_GOALS: Array<{ id: OnboardingGoal; label: string; workspace: 'candidate' | 'interviewer' }> = [
  { id: 'practice_coding', label: 'Practice Coding', workspace: 'candidate' },
  { id: 'placements', label: 'Prepare for Placements', workspace: 'candidate' },
  { id: 'visualizer', label: 'Visualize Algorithms', workspace: 'candidate' },
  { id: 'sql', label: 'Learn SQL', workspace: 'candidate' },
  { id: 'practice_interviews', label: 'Practice Interviews', workspace: 'candidate' },
  { id: 'conduct_interviews', label: 'Conduct Interviews', workspace: 'interviewer' },
  { id: 'examinations', label: 'Create Examinations', workspace: 'interviewer' },
];

export const ONBOARD_DONE_KEY = 'codepair:v3-onboard-done';
export const ONBOARD_GOAL_KEY = 'codepair:home-onboarding-goal';

export function loadOnboardingGoal(): OnboardingGoal | null {
  try {
    const v = localStorage.getItem(ONBOARD_GOAL_KEY);
    return v ? (v as OnboardingGoal) : null;
  } catch {
    return null;
  }
}

export function saveOnboardingGoal(goal: OnboardingGoal): void {
  try {
    localStorage.setItem(ONBOARD_GOAL_KEY, goal);
    localStorage.setItem(ONBOARD_DONE_KEY, '1');
  } catch {
    // ignore
  }
}

// ============================================================
// Continue Where You Left Off (MAX 3 real resumable items!)
// ============================================================
export type ContinueKind = 'problem' | 'visualizer' | 'sql' | 'quiz' | 'draft_room';

export interface ContinueActivityItem {
  id: string;
  kind: ContinueKind;
  title: string;
  subtitle: string;
  cta: string;
  updatedAtMs: number;
  problemId?: string;
}

export function formatRelativeTime(tsMs: number, nowMs: number = Date.now()): string {
  const diffMin = Math.max(0, Math.floor((nowMs - tsMs) / 60_000));
  if (diffMin < 2) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  return `${diffDay}d ago`;
}

export function getContinueActivities(isInterviewer: boolean): ContinueActivityItem[] {
  const items: ContinueActivityItem[] = [];
  const now = Date.now();
  try {
    // 1. Last solo practice problem & draft
    const lastId = localStorage.getItem('codepair:lastSoloProblem');
    if (lastId) {
      const prob = findProblem(lastId);
      if (prob) {
        let lang = 'JavaScript';
        let ts = now - 60 * 60_000;
        const raw = localStorage.getItem(`codepair:solo:${lastId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.language) {
            lang = parsed.language === 'python' ? 'Python' : parsed.language === 'java' ? 'Java' : 'JavaScript';
          }
          if (parsed?.updatedAt) ts = Date.parse(parsed.updatedAt) || ts;
        }
        items.push({
          id: `prob-${prob.id}`,
          kind: 'problem',
          title: prob.title,
          subtitle: `${prob.difficulty} · ${lang}`,
          cta: 'Resume Practice',
          updatedAtMs: ts,
          problemId: prob.id,
        });
      }
    }

    // 2. Unfinished quiz progress if present
    const rawQuiz = localStorage.getItem('codepair:placement-progress');
    if (rawQuiz) {
      const q = JSON.parse(rawQuiz);
      const answered = q?.answers ? Object.keys(q.answers).length : 0;
      const total = Array.isArray(q?.questionIds) ? q.questionIds.length : 0;
      if (total > 0 && answered < total) {
        items.push({
          id: 'quiz-resume',
          kind: 'quiz',
          title: 'Placement MCQ Quiz',
          subtitle: `${answered}/${total} answered`,
          cta: 'Resume Quiz',
          updatedAtMs: Number(q?.savedAt) || now - 2 * 3600_000,
        });
      }
    }

    // 3. Last visualizer algorithm
    const lastAlgo = localStorage.getItem('codepair:vz2-last-algo');
    if (lastAlgo) {
      const pretty = lastAlgo.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      items.push({
        id: `vz-${lastAlgo}`,
        kind: 'visualizer',
        title: `Visualizer: ${pretty}`,
        subtitle: 'Interactive DSA lab',
        cta: 'Open Visualizer',
        updatedAtMs: now - 3 * 3600_000,
      });
    }

    // 4. Draft room creation (interviewer only)
    if (isInterviewer) {
      const rawDraft = localStorage.getItem('codepair:room-creation-draft');
      if (rawDraft) {
        const d = JSON.parse(rawDraft);
        if (d?.roomType) {
          items.unshift({
            id: 'draft-room',
            kind: 'draft_room',
            title: d.title || 'Unfinished Room Draft',
            subtitle: `Draft · ${String(d.roomType).replace('-', ' ')}`,
            cta: 'Resume Draft',
            updatedAtMs: d.savedAt ? Date.parse(d.savedAt) || now : now,
          });
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, 3);
}

// ============================================================
// Practice by Available Time (5 / 15 / 30 / 45 / 60 min)
// ============================================================
export type TimeSlotMin = 5 | 15 | 30 | 45 | 60;
export const TIME_SLOTS: TimeSlotMin[] = [5, 15, 30, 45, 60];

export interface TimeRecommendation {
  id: string;
  title: string;
  desc: string;
  estimateLabel: string;
  actionLabel: string;
  target: 'quiz' | 'visualizer' | 'sql' | 'ai-interview' | 'problems' | 'problem' | 'roadmap';
  problemId?: string;
}

export function getTimeRecommendations(
  minutes: TimeSlotMin,
  solvedIds: string[] = []
): TimeRecommendation[] {
  const unsolvedEasy = PROBLEM_BANK.filter((p) => p.difficulty === 'Easy' && !solvedIds.includes(p.id));
  const unsolvedMed = PROBLEM_BANK.filter((p) => p.difficulty === 'Medium' && !solvedIds.includes(p.id));
  const unsolvedHard = PROBLEM_BANK.filter((p) => p.difficulty === 'Hard' && !solvedIds.includes(p.id));
  const easy = unsolvedEasy[0] ?? PROBLEM_BANK.find((p) => p.difficulty === 'Easy') ?? PROBLEM_BANK[0];
  const med = unsolvedMed[0] ?? PROBLEM_BANK.find((p) => p.difficulty === 'Medium') ?? PROBLEM_BANK[0];
  const hard = unsolvedHard[0] ?? PROBLEM_BANK.find((p) => p.difficulty === 'Hard') ?? PROBLEM_BANK[0];

  if (minutes === 5) {
    return [
      { id: 't5-quiz', title: 'Quick 5-Question Quiz', desc: 'Test CS fundamentals & aptitude in a focused sprint.', estimateLabel: 'Est. ~5 min', actionLabel: 'Start Now', target: 'quiz' },
      { id: 't5-viz', title: 'Quick Algorithm Visualization', desc: 'Step through Binary Search or Quick Sort visually.', estimateLabel: 'Est. ~5 min', actionLabel: 'Start Now', target: 'visualizer' },
      { id: 't5-mistake', title: 'Review Previous Attempts', desc: 'Revisit attempted problems inside Problem Center.', estimateLabel: 'Est. ~5 min', actionLabel: 'Start Now', target: 'problems' },
    ];
  }
  if (minutes === 15) {
    return [
      { id: 't15-easy', title: `Easy Challenge: ${easy.title}`, desc: `${easy.category} · Run automated tests privately.`, estimateLabel: 'Est. ~15 min', actionLabel: 'Start Now', target: 'problem', problemId: easy.id },
      { id: 't15-sql', title: 'One SQL Lab Exercise', desc: 'Practice SELECT, WHERE, or JOIN queries in SQLite.', estimateLabel: 'Est. ~15 min', actionLabel: 'Start Now', target: 'sql' },
      { id: 't15-road', title: 'Short Topic Revision', desc: 'Check your next milestone inside Learning Roadmaps.', estimateLabel: 'Est. ~15 min', actionLabel: 'Start Now', target: 'roadmap' },
    ];
  }
  if (minutes === 30) {
    return [
      { id: 't30-med', title: `Medium Challenge: ${med.title}`, desc: `${med.category} · Interview-grade practice problem.`, estimateLabel: 'Est. ~30 min', actionLabel: 'Start Now', target: 'problem', problemId: med.id },
      { id: 't30-sql', title: 'SQL Practice Session', desc: 'Solve 2–3 SQL challenges with live table previews.', estimateLabel: 'Est. ~30 min', actionLabel: 'Start Now', target: 'sql' },
      { id: 't30-viz', title: 'Guided DSA Visualization', desc: 'Explore Pathfinding or Tree algorithms interactively.', estimateLabel: 'Est. ~30 min', actionLabel: 'Start Now', target: 'visualizer' },
    ];
  }
  if (minutes === 45) {
    return [
      { id: 't45-ai', title: 'AI Mock Interview', desc: 'Run a full Technical DSA or Behavioral mock round.', estimateLabel: 'Est. ~45 min', actionLabel: 'Start Now', target: 'ai-interview' },
      { id: 't45-hard', title: `Advanced Challenge: ${hard.title}`, desc: `${hard.category} · Deep algorithmic thinking.`, estimateLabel: 'Est. ~45 min', actionLabel: 'Start Now', target: 'problem', problemId: hard.id },
      { id: 't45-med', title: `Deep Dive: ${med.title}`, desc: 'Solve, analyze complexity, and compare editorial.', estimateLabel: 'Est. ~45 min', actionLabel: 'Start Now', target: 'problem', problemId: med.id },
    ];
  }
  return [
    { id: 't60-combo', title: 'Combined Mock Prep Session', desc: 'Pick an unseen problem from Problem Center with a timer.', estimateLabel: 'Est. ~60 min', actionLabel: 'Start Now', target: 'problem', problemId: med.id },
    { id: 't60-ai', title: 'Full Interview Simulation', desc: 'Practice DSA + follow-ups with the AI Interviewer.', estimateLabel: 'Est. ~60 min', actionLabel: 'Start Now', target: 'ai-interview' },
    { id: 't60-road', title: 'Roadmap Study Block', desc: 'Complete a structured chapter across coding & SQL.', estimateLabel: 'Est. ~60 min', actionLabel: 'Start Now', target: 'roadmap' },
  ];
}

// ============================================================
// Today's Learning Plan (Deterministic, zero unnecessary AI calls)
// ============================================================
export interface DailyPlanItem {
  id: string;
  title: string;
  estimateMin: number;
  target: 'problem' | 'sql' | 'quiz' | 'visualizer' | 'ai-interview' | 'problems';
  problemId?: string;
  done: boolean;
  skipped: boolean;
}

export function buildDefaultDailyPlan(
  nowMs: number = Date.now(),
  solvedIds: string[] = []
): DailyPlanItem[] {
  const dayKey = getUtcDayKey(nowMs);
  const candidates = PROBLEM_BANK.filter((p) => !solvedIds.includes(p.id));
  const pool = candidates.length > 0 ? candidates : PROBLEM_BANK;
  const pick = pool[dayKey % pool.length];
  return [
    { id: 'plan-dsa', title: `Solve ${pick.title}`, estimateMin: Math.min(30, pick.timeLimitMin || 25), target: 'problem', problemId: pick.id, done: solvedIds.includes(pick.id), skipped: false },
    { id: 'plan-sql', title: 'Complete one SQL JOIN exercise', estimateMin: 12, target: 'sql', done: false, skipped: false },
    { id: 'plan-quiz', title: 'Answer 5 placement MCQ questions', estimateMin: 5, target: 'quiz', done: false, skipped: false },
    { id: 'plan-rev', title: 'Step through one Algorithm Visualizer lab', estimateMin: 10, target: 'visualizer', done: false, skipped: false },
  ];
}

export function loadDailyPlan(userId: string | null | undefined, solvedIds: string[] = []): DailyPlanItem[] {
  const dayKey = getUtcDayKey();
  const key = `codepair:daily-plan:${userId || 'guest'}:${dayKey}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return buildDefaultDailyPlan(Date.now(), solvedIds);
}

export function saveDailyPlan(userId: string | null | undefined, items: DailyPlanItem[]): void {
  const dayKey = getUtcDayKey();
  const key = `codepair:daily-plan:${userId || 'guest'}:${dayKey}`;
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore
  }
}

// ============================================================
// Customizable Quick Access & Home Section Preferences
// ============================================================
export type QuickToolId =
  | 'practice'
  | 'problems'
  | 'visualizer'
  | 'ai-interview'
  | 'sql'
  | 'quiz'
  | 'roadmap'
  | 'create-interview'
  | 'create-assessment'
  | 'schedule'
  | 'question-bank'
  | 'reports';

export const DEFAULT_QUICK_TOOLS: Record<'candidate' | 'interviewer', QuickToolId[]> = {
  candidate: ['practice', 'visualizer', 'ai-interview', 'sql', 'quiz', 'roadmap'],
  interviewer: ['create-interview', 'create-assessment', 'schedule', 'question-bank', 'reports', 'practice'],
};

export interface HomeSectionPrefs {
  showContinue: boolean;
  showTimePicker: boolean;
  showDailyPlan: boolean;
  showQuickAccess: boolean;
  showDailyChallenge: boolean;
  showCompactStats: boolean;
}

export const DEFAULT_HOME_PREFS: HomeSectionPrefs = {
  showContinue: true,
  showTimePicker: true,
  showDailyPlan: true,
  showQuickAccess: true,
  showDailyChallenge: true,
  showCompactStats: true,
};

export function loadQuickTools(userId: string | null | undefined, mode: 'candidate' | 'interviewer'): QuickToolId[] {
  try {
    const raw = localStorage.getItem(`codepair:quick-tools:${userId || 'guest'}:${mode}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_QUICK_TOOLS[mode];
}

export function saveQuickTools(userId: string | null | undefined, mode: 'candidate' | 'interviewer', list: QuickToolId[]): void {
  try {
    localStorage.setItem(`codepair:quick-tools:${userId || 'guest'}:${mode}`, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function loadHomePrefs(userId: string | null | undefined, mode: 'candidate' | 'interviewer'): HomeSectionPrefs {
  try {
    const raw = localStorage.getItem(`codepair:home-prefs:${userId || 'guest'}:${mode}`);
    if (raw) return { ...DEFAULT_HOME_PREFS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_HOME_PREFS };
}

export function saveHomePrefs(userId: string | null | undefined, mode: 'candidate' | 'interviewer', prefs: HomeSectionPrefs): void {
  try {
    localStorage.setItem(`codepair:home-prefs:${userId || 'guest'}:${mode}`, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
