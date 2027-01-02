import { PROBLEM_BANK } from '../../shared/problems';
import type { Problem } from '../../shared/types';

export const DAY_MS = 86_400_000;
export const LAST_HOUR_MS = 3_600_000;

export const DAILY_OPENED_KEY = 'codepair:daily-opened-day';
export const DAILY_COMPLETED_KEY = 'codepair:daily-completed-day';
export const DAILY_EVENT_NAME = 'codepair:daily-challenge-updated';

export type DailyChallengeState = 'new' | 'waiting' | 'countdown' | 'completed';

export interface DailyChallengeInfo {
  dayKey: number;
  problem: Problem;
  remainingMs: number;
  isLastHour: boolean;
  opened: boolean;
  completed: boolean;
  state: DailyChallengeState;
  label: string;
  tooltip: string;
}

export function getUtcDayKey(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / DAY_MS);
}

export function getDailyProblem(nowMs: number = Date.now()): Problem {
  const dayKey = getUtcDayKey(nowMs);
  return PROBLEM_BANK[dayKey % PROBLEM_BANK.length];
}

export function getMsUntilNextDaily(nowMs: number = Date.now()): number {
  const nextMidnight = (getUtcDayKey(nowMs) + 1) * DAY_MS;
  return Math.max(0, nextMidnight - nowMs);
}

export function formatCountdownMmSs(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatCountdownHuman(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isDailyOpened(dayKey: number): boolean {
  try {
    return localStorage.getItem(DAILY_OPENED_KEY) === String(dayKey);
  } catch {
    return false;
  }
}

export function markDailyOpened(dayKey: number = getUtcDayKey()): void {
  try {
    localStorage.setItem(DAILY_OPENED_KEY, String(dayKey));
  } catch {
    // ignore storage quota errors
  }
  try {
    window.dispatchEvent(new Event(DAILY_EVENT_NAME));
  } catch {
    // ignore in non-browser tests
  }
}

export function isDailyCompletedLocally(problemId: string, dayKey: number): boolean {
  try {
    if (localStorage.getItem(DAILY_COMPLETED_KEY) === `${dayKey}:${problemId}`) return true;
    const rawSubs = localStorage.getItem(`codepair:solo-subs:${problemId}`);
    if (!rawSubs) return false;
    const subs = JSON.parse(rawSubs) as Array<{ accepted?: boolean; createdAt?: string }>;
    if (!Array.isArray(subs)) return false;
    return subs.some((s) => {
      if (!s?.accepted || !s.createdAt) return false;
      const t = Date.parse(s.createdAt);
      return Number.isFinite(t) && getUtcDayKey(t) === dayKey;
    });
  } catch {
    return false;
  }
}

export function markDailyCompleted(problemId: string, dayKey: number = getUtcDayKey()): void {
  try {
    localStorage.setItem(DAILY_OPENED_KEY, String(dayKey));
    localStorage.setItem(DAILY_COMPLETED_KEY, `${dayKey}:${problemId}`);
  } catch {
    // ignore storage quota errors
  }
  try {
    window.dispatchEvent(new Event(DAILY_EVENT_NAME));
  } catch {
    // ignore in non-browser tests
  }
}

export function computeDailyChallengeStatus(input: {
  nowMs?: number;
  opened: boolean;
  completed: boolean;
}): DailyChallengeInfo {
  const nowMs = input.nowMs ?? Date.now();
  const dayKey = getUtcDayKey(nowMs);
  const problem = getDailyProblem(nowMs);
  const remainingMs = getMsUntilNextDaily(nowMs);
  const isLastHour = remainingMs <= LAST_HOUR_MS;
  const nextHuman = formatCountdownHuman(remainingMs);
  const nextClock = formatCountdownMmSs(remainingMs);

  let state: DailyChallengeState;
  let label: string;
  if (input.completed) {
    state = 'completed';
    label = 'Challenge completed';
  } else if (!input.opened) {
    state = 'new';
    label = isLastHour ? `New daily challenge · ${nextClock}` : 'New daily challenge';
  } else if (isLastHour) {
    state = 'countdown';
    label = `New challenge in ${nextClock}`;
  } else {
    state = 'waiting';
    label = 'Daily challenge is waiting';
  }

  const tooltip = input.completed
    ? `Daily Challenge completed (${problem.title}) · Next challenge in ${nextHuman}`
    : isLastHour
      ? `Daily Challenge: ${problem.title} (${problem.difficulty}) · New challenge in ${nextClock}`
      : `Daily Challenge: ${problem.title} (${problem.difficulty}) · Resets in ${nextHuman}`;

  return {
    dayKey,
    problem,
    remainingMs,
    isLastHour,
    opened: input.opened,
    completed: input.completed,
    state,
    label,
    tooltip,
  };
}
