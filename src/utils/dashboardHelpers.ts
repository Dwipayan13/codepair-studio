export type DateRangeKey = '7d' | '30d' | '90d' | 'all';

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  unlocked: boolean;
  current: number;
  target: number;
}

export function getGreetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getRangeStartMs(range: DateRangeKey, nowMs: number = Date.now()): number | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  return nowMs - days * 86_400_000;
}

export function filterByDateRange<T extends { createdAt?: string; date?: string }>(
  items: T[],
  range: DateRangeKey,
  nowMs: number = Date.now()
): T[] {
  const start = getRangeStartMs(range, nowMs);
  if (start === null) return items;
  return items.filter((it) => {
    const raw = it.createdAt || it.date;
    if (!raw) return false;
    const t = Date.parse(raw);
    return Number.isFinite(t) && t >= start;
  });
}

export function computeAccuracyPct(passedRuns: number, totalEligibleRuns: number): number {
  if (totalEligibleRuns <= 0) return 0;
  return Math.round((passedRuns / totalEligibleRuns) * 100);
}

export function computeAchievements(input: {
  totalSolved: number;
  longestStreakDays: number;
  hardSolved: number;
  sqlSolved: number;
  quizAttempts: number;
  roadmapDone: number;
  assessmentsCount: number;
  interviewsConducted: number;
}): AchievementDef[] {
  const mk = (
    id: string,
    title: string,
    desc: string,
    current: number,
    target: number
  ): AchievementDef => ({
    id,
    title,
    desc,
    current: Math.min(current, target),
    target,
    unlocked: current >= target,
  });

  return [
    mk('first-solve', 'First Problem Solved', 'Pass all tests on your first coding challenge.', input.totalSolved, 1),
    mk('streak-7', '7-Day Streak', 'Maintain a 7-day coding practice streak.', input.longestStreakDays, 7),
    mk('streak-30', '30-Day Streak', 'Stay consistent for 30 consecutive days.', input.longestStreakDays, 30),
    mk('solve-50', '50 Problems Solved', 'Solve 50 unique coding challenges.', input.totalSolved, 50),
    mk('solve-100', '100 Problems Solved', 'Complete 100 unique coding challenges.', input.totalSolved, 100),
    mk('first-hard', 'First Hard Solved', 'Conquer your first Hard difficulty problem.', input.hardSolved, 1),
    mk('sql-beginner', 'SQL Beginner', 'Solve 3 challenges inside SQL Lab.', input.sqlSolved, 3),
    mk('sql-expert', 'SQL Expert', 'Solve 15 challenges inside SQL Lab.', input.sqlSolved, 15),
    mk('quiz-champ', 'Quiz Champion', 'Complete 5 placement quiz attempts.', input.quizAttempts, 5),
    mk('roadmap-step', 'Roadmap Explorer', 'Complete 5 learning roadmap steps.', input.roadmapDone, 5),
    mk('assessment-done', 'Assessment Participant', 'Participate in a timed coding assessment.', input.assessmentsCount, 1),
    mk('first-interview', 'First Interview Conducted', 'Complete your first live technical interview.', input.interviewsConducted, 1),
  ];
}

export function loadDashboardTab(
  userId: string | null | undefined,
  mode: 'candidate' | 'interviewer',
  fallback: string
): string {
  try {
    return localStorage.getItem(`codepair:dash-tab:${userId || 'guest'}:${mode}`) || fallback;
  } catch {
    return fallback;
  }
}

export function saveDashboardTab(
  userId: string | null | undefined,
  mode: 'candidate' | 'interviewer',
  tab: string
): void {
  try {
    localStorage.setItem(`codepair:dash-tab:${userId || 'guest'}:${mode}`, tab);
  } catch {
    // ignore
  }
}
