import React, { useEffect, useState } from 'react';
import {
  DAILY_EVENT_NAME,
  computeDailyChallengeStatus,
  getDailyProblem,
  getUtcDayKey,
  isDailyCompletedLocally,
  isDailyOpened,
  markDailyOpened,
} from '../utils/dailyChallenge';

interface DailyChallengeNavButtonProps {
  solvedIds?: string[];
  onClick: (dailyProblemId: string) => void;
}

export const DailyChallengeNavButton: React.FC<DailyChallengeNavButtonProps> = ({
  solvedIds = [],
  onClick,
}) => {
  const [tick, setTick] = useState<number>(() => Date.now());
  const [, setSyncRev] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    const onUpdate = () => setSyncRev((r) => r + 1);
    const onStorage = () => setSyncRev((r) => r + 1);
    window.addEventListener(DAILY_EVENT_NAME, onUpdate);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(DAILY_EVENT_NAME, onUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const dayKey = getUtcDayKey(tick);
  const problem = getDailyProblem(tick);
  const completed =
    solvedIds.includes(problem.id) || isDailyCompletedLocally(problem.id, dayKey);
  const opened = completed || isDailyOpened(dayKey);

  const info = computeDailyChallengeStatus({
    nowMs: tick,
    opened,
    completed,
  });

  const handleClick = () => {
    markDailyOpened(dayKey);
    onClick(problem.id);
  };

  return (
    <button
      type="button"
      className={`v3-daily-btn state-${info.state}${info.state === 'new' && info.isLastHour ? ' is-urgent' : ''}`}
      onClick={handleClick}
      title={info.tooltip}
      aria-label={info.tooltip}
    >
      <span className="v3-daily-dot" aria-hidden="true" />
      <span className="v3-daily-label">{info.label}</span>
    </button>
  );
};
