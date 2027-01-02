import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Code2,
  Flag,
  History,
  Play,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { MCQ_BANK, MCQ_TOPICS, type McqQuestion, type McqTopic } from '../../shared/mcqs';
import type { ThemeMode } from '../App';
import {
  QUIZ_BANK_VERSION,
  evaluateQuizAttempt,
  filterReviewQuestions,
  getDailyQuizIds,
  getRelatedResourceForTopic,
  selectQuizQuestions,
  type QuizAttemptRecord,
  type ReviewFilter,
} from '../utils/quizEngine';
import { ThemeToggle } from './ThemeToggle';
import { clearRoadmapReturn, loadRoadmapReturn } from '../utils/roadmapHelpers';

interface PlacementViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  initialTopic?: McqTopic | 'All';
  onReturnToRoadmap?: (trackId: string) => void;
}

type QuizTab = 'practice' | 'daily' | 'revision' | 'history';

interface ActiveQuizState {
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
  submitted: boolean;
  submittedAt: string | null;
}

interface LegacyAttemptLite {
  id: string;
  topic: string;
  questionIds?: string[];
  correct?: number;
  total?: number;
  pct?: number;
  completedAt?: string;
  submittedAt?: string;
  correctCount?: number;
  totalQuestions?: number;
  incorrectCount?: number;
  skippedCount?: number;
  accuracyPct?: number | null;
  score?: number;
  maxScore?: number;
  scorePct?: number;
}

const ACTIVE_KEY = 'codepair:quiz-active-v3';
const BM_KEY = 'codepair:quiz-bookmarks';
const HIST_KEY = 'codepair:quiz-history';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function formatTimer(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const PlacementView: React.FC<PlacementViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
  initialTopic,
  onReturnToRoadmap,
}) => {
  const [tab, setTab] = useState<QuizTab>('practice');
  const [active, setActive] = useState<ActiveQuizState | null>(() => readJson<ActiveQuizState | null>(ACTIVE_KEY, null));
  const [bookmarks, setBookmarks] = useState<string[]>(() => readJson<string[]>(BM_KEY, []));
  const [history, setHistory] = useState<LegacyAttemptLite[]>(() => readJson<LegacyAttemptLite[]>(HIST_KEY, []));
  const roadmapReturn = useMemo(() => loadRoadmapReturn(), []);

  // Setup configuration (preserves roadmap contextual topic without auto-starting!)
  const [setupTopic, setSetupTopic] = useState<McqTopic | 'All' | 'Bookmarked'>(() => initialTopic ?? 'All');

  useEffect(() => {
    if (initialTopic) {
      setSetupTopic(initialTopic);
      setTab('practice');
      // If user clicked a specific roadmap quiz, show setup screen rather than stale active quiz
      setActive((prev) => (prev && !prev.submitted ? prev : null));
    }
  }, [initialTopic]);
  const [setupDiff, setSetupDiff] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [setupCount, setSetupCount] = useState<number>(10);
  const [setupSelection, setSetupSelection] = useState<'balanced' | 'random' | 'sequential'>('balanced');
  const [setupTimerMin, setSetupTimerMin] = useState<number>(10);
  const [setupMarks, setSetupMarks] = useState<number>(1);
  const [setupNeg, setSetupNeg] = useState<number>(0);

  // Active quiz UI
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showNav, setShowNav] = useState(true);
  const [navFilter, setNavFilter] = useState<'all' | 'answered' | 'unanswered' | 'flagged'>('all');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const submittingRef = useRef(false);

  const byId = useMemo(() => new Map(MCQ_BANK.map((q) => [q.id, q])), []);

  // Hydrate server history & bookmarks safely (union merge!)
  useEffect(() => {
    fetch('/api/progress', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const remoteHist: unknown = d?.progress?.quiz?.history;
        if (Array.isArray(remoteHist) && remoteHist.length > 0) {
          setHistory((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            const merged = [...prev, ...(remoteHist as LegacyAttemptLite[]).filter((x) => x && x.id && !seen.has(x.id))]
              .slice(0, 30);
            try { localStorage.setItem(HIST_KEY, JSON.stringify(merged)); } catch { /* ignore */ }
            return merged;
          });
        }
        const remoteBm: unknown = d?.progress?.quiz?.bookmarks;
        if (Array.isArray(remoteBm) && remoteBm.length > 0) {
          setBookmarks((prev) => Array.from(new Set([...prev, ...remoteBm.map(String)])));
        }
      })
      .catch(() => {});
  }, []);

  // Persist active attempt snapshot
  useEffect(() => {
    try {
      if (active) localStorage.setItem(ACTIVE_KEY, JSON.stringify(active));
      else localStorage.removeItem(ACTIVE_KEY);
    } catch {
      // ignore
    }
  }, [active]);

  useEffect(() => {
    try { localStorage.setItem(BM_KEY, JSON.stringify(bookmarks)); } catch { /* ignore */ }
  }, [bookmarks]);

  const activeQuestions = useMemo<McqQuestion[]>(() => {
    if (!active) return [];
    return active.questionIds
      .map((id) => byId.get(id))
      .filter((q): q is McqQuestion => Boolean(q));
  }, [active, byId]);

  // Authoritative scoring computed STRICTLY from active.questionIds!
  const evalResult = useMemo(() => {
    if (!active) return null;
    return evaluateQuizAttempt({
      questionIds: active.questionIds,
      answers: active.answers,
      marksPerCorrect: active.marksPerCorrect,
      negativeMarks: active.negativeMarks,
    });
  }, [active]);

  const finishActiveQuiz = (state: ActiveQuizState) => {
    if (submittingRef.current || state.submitted) return;
    submittingRef.current = true;
    const ev = evaluateQuizAttempt({
      questionIds: state.questionIds,
      answers: state.answers,
      marksPerCorrect: state.marksPerCorrect,
      negativeMarks: state.negativeMarks,
    });
    const nowIso = new Date().toISOString();
    const done: ActiveQuizState = { ...state, submitted: true, submittedAt: nowIso };
    setActive(done);
    setConfirmSubmitOpen(false);
    setReviewFilter('all');

    const record: QuizAttemptRecord = {
      id: state.id,
      name: state.name,
      mode: state.mode,
      topic: state.topic,
      questionIds: state.questionIds,
      answers: state.answers,
      flaggedIds: state.flaggedIds,
      marksPerCorrect: state.marksPerCorrect,
      negativeMarks: state.negativeMarks,
      timerModeMin: state.timerModeMin,
      startedAt: state.startedAt,
      deadlineAt: state.deadlineAt,
      submittedAt: nowIso,
      correctCount: ev.correctCount,
      incorrectCount: ev.incorrectCount,
      skippedCount: ev.skippedCount,
      totalQuestions: ev.totalQuestions,
      answeredCount: ev.answeredCount,
      completionPct: ev.completionPct,
      accuracyPct: ev.accuracyPct,
      score: ev.score,
      maxScore: ev.maxScore,
      scorePct: ev.scorePct,
      bankVersion: QUIZ_BANK_VERSION,
    };

    const legacyCompat: LegacyAttemptLite = {
      ...record,
      correct: ev.correctCount,
      total: ev.totalQuestions,
      pct: ev.scorePct,
      completedAt: nowIso,
    };

    setHistory((prev) => {
      const next = [legacyCompat, ...prev.filter((x) => x.id !== record.id)].slice(0, 30);
      try { localStorage.setItem(HIST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      fetch('/api/progress/quiz', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ payload: { history: next, bookmarks } }),
      }).catch(() => {});
      return next;
    });
    window.setTimeout(() => { submittingRef.current = false; }, 300);
  };

  // Authoritative deadline-based timer tick (immune to refresh/background throttling!)
  useEffect(() => {
    if (!active || active.submitted || !active.deadlineAt) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= (active.deadlineAt ?? Infinity)) {
        finishActiveQuiz(active);
      }
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Keyboard shortcuts during active quiz (1-4, N, P, M, B)
  useEffect(() => {
    if (!active || active.submitted || viewMode !== 'single') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const q = activeQuestions[currentIdx];
      if (!q) return;
      if (e.key >= '1' && e.key <= '4') {
        const opt = Number(e.key) - 1;
        if (opt < q.options.length) {
          setActive((prev) => (prev ? { ...prev, answers: { ...prev.answers, [q.id]: opt } } : prev));
        }
      } else if (e.key.toLowerCase() === 'n') {
        setCurrentIdx((i) => Math.min(activeQuestions.length - 1, i + 1));
      } else if (e.key.toLowerCase() === 'p') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'm') {
        toggleFlag(q.id);
      } else if (e.key.toLowerCase() === 'b') {
        toggleBookmark(q.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, activeQuestions, currentIdx, viewMode]);

  const startQuiz = (opts: {
    name: string;
    mode: ActiveQuizState['mode'];
    topic: ActiveQuizState['topic'];
    questionIds: string[];
    timerMin: number;
    marksPerCorrect?: number;
    negativeMarks?: number;
  }) => {
    if (opts.questionIds.length === 0) return;
    const now = Date.now();
    setActive({
      id: `qa-${now.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: opts.name,
      mode: opts.mode,
      topic: opts.topic,
      questionIds: opts.questionIds,
      answers: {},
      flaggedIds: [],
      marksPerCorrect: opts.marksPerCorrect ?? 1,
      negativeMarks: Math.max(0, opts.negativeMarks ?? 0),
      timerModeMin: opts.timerMin,
      startedAt: new Date(now).toISOString(),
      deadlineAt: opts.timerMin > 0 ? now + opts.timerMin * 60_000 : null,
      submitted: false,
      submittedAt: null,
    });
    setCurrentIdx(0);
    setReviewFilter('all');
    setConfirmSubmitOpen(false);
    setNowMs(now);
  };

  const toggleFlag = (id: string) => {
    setActive((prev) =>
      prev
        ? {
            ...prev,
            flaggedIds: prev.flaggedIds.includes(id)
              ? prev.flaggedIds.filter((x) => x !== id)
              : [...prev.flaggedIds, id],
          }
        : prev
    );
  };

  const toggleBookmark = (id: string) => {
    setBookmarks((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const previewSelect = useMemo(
    () =>
      selectQuizQuestions({
        topic: setupTopic,
        bookmarks,
        count: setupCount,
        selectionMode: setupSelection,
        difficulty: setupDiff,
      }),
    [setupTopic, bookmarks, setupCount, setupSelection, setupDiff]
  );

  const dailyIds = useMemo(() => getDailyQuizIds(undefined, 5), []);
  const remainingSec = active?.deadlineAt ? Math.max(0, Math.ceil((active.deadlineAt - nowMs) / 1000)) : 0;

  // Overall real stats across history
  const totalCompleted = history.length;
  const totalQsAnswered = history.reduce((s, h) => s + (h.totalQuestions ?? h.total ?? 0), 0);
  const totalRight = history.reduce((s, h) => s + (h.correctCount ?? h.correct ?? 0), 0);
  const avgAccuracy = totalQsAnswered > 0 ? Math.round((totalRight / totalQsAnswered) * 100) : null;

  // Topic breakdown on submitted quiz
  const topicBreakdown = useMemo(() => {
    if (!active) return [];
    const map = new Map<string, { assigned: number; answered: number; correct: number; incorrect: number }>();
    for (const q of activeQuestions) {
      const cur = map.get(q.topic) ?? { assigned: 0, answered: 0, correct: 0, incorrect: 0 };
      cur.assigned += 1;
      const p = active.answers[q.id];
      if (p !== undefined) {
        cur.answered += 1;
        if (p === q.correctIndex) cur.correct += 1;
        else cur.incorrect += 1;
      }
      map.set(q.topic, cur);
    }
    return Array.from(map.entries()).map(([t, v]) => ({
      topic: t,
      ...v,
      acc: v.answered > 0 ? Math.round((v.correct / v.answered) * 100) : null,
    }));
  }, [active, activeQuestions]);

  // ============================================================
  // RENDER: ACTIVE QUIZ OR RESULTS SCREEN
  // ============================================================
  if (active && evalResult) {
    const displayedQuestions = active.submitted
      ? filterReviewQuestions(activeQuestions, active.answers, active.flaggedIds, bookmarks, reviewFilter)
      : activeQuestions;
    const safeIdx = Math.min(currentIdx, Math.max(0, displayedQuestions.length - 1));
    const singleList = viewMode === 'single' && displayedQuestions[safeIdx] ? [displayedQuestions[safeIdx]] : displayedQuestions;

    return (
      <div className="home-shell">
        <header className="home-nav">
          <div className="brand">
            <button type="button" className="btn sm" onClick={() => setActive(null)}>
              <ArrowLeft size={14} /> Quiz Home
            </button>
            <div className="brand-icon"><Code2 size={17} /></div>
            <span className="brand-name">{active.name}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {active.deadlineAt && !active.submitted && (
              <span className={`nav-pill ${remainingSec < 60 ? 'warn' : ''}`} role="timer" aria-live="polite">
                <Clock size={12} /> {formatTimer(remainingSec)}
              </span>
            )}
            <span className="nav-pill mono">
              {evalResult.answeredCount}/{evalResult.totalQuestions} Answered
            </span>
            <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
            {!active.submitted && (
              <button type="button" className="btn primary sm" onClick={() => setConfirmSubmitOpen(true)}>
                Submit Quiz
              </button>
            )}
          </div>
        </header>

        <main className="home-main" style={{ maxWidth: 1200 }}>
          {/* Submitted Complete Results Dashboard */}
          {active.submitted && (
            <section className="history-card" style={{ padding: 20, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <svg width="72" height="72" viewBox="0 0 40 40" aria-label={`Score ${evalResult.scorePct}%`}>
                    <circle cx="20" cy="20" r="15.9" fill="none" stroke="var(--surface-2)" strokeWidth="4" />
                    <circle
                      cx="20" cy="20" r="15.9" fill="none"
                      stroke={evalResult.scorePct >= 70 ? '#10b981' : evalResult.scorePct >= 40 ? '#f59e0b' : '#f43f5e'}
                      strokeWidth="4" strokeLinecap="round"
                      strokeDasharray="100" strokeDashoffset={100 - evalResult.scorePct}
                      transform="rotate(-90 20 20)"
                    />
                    <text x="20" y="24" textAnchor="middle" fill="var(--text)" fontSize="9.5" fontWeight="700" fontFamily="var(--mono)">
                      {evalResult.scorePct}%
                    </text>
                  </svg>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 22 }}>
                      Score: {evalResult.score} / {evalResult.maxScore} ({evalResult.scorePct}%)
                    </h2>
                    <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                      Completion: <strong>{evalResult.completionPct}%</strong> · Answer Accuracy:{' '}
                      <strong>{evalResult.accuracyPct !== null ? `${evalResult.accuracyPct}%` : '—'}</strong>
                      {evalResult.marksDeducted > 0 && ` · Deducted: -${evalResult.marksDeducted}`}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {evalResult.incorrectCount > 0 && (
                    <button
                      type="button"
                      className="btn sm primary"
                      onClick={() =>
                        startQuiz({
                          name: `Retry Incorrect (${evalResult.incorrectCount})`,
                          mode: 'revision',
                          topic: 'Custom',
                          questionIds: filterReviewQuestions(activeQuestions, active.answers, active.flaggedIds, bookmarks, 'incorrect').map((q) => q.id),
                          timerMin: 0,
                        })
                      }
                    >
                      Retry Incorrect ({evalResult.incorrectCount})
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() =>
                      startQuiz({
                        name: active.name,
                        mode: active.mode,
                        topic: active.topic,
                        questionIds: active.questionIds,
                        timerMin: active.timerModeMin,
                        marksPerCorrect: active.marksPerCorrect,
                        negativeMarks: active.negativeMarks,
                      })
                    }
                  >
                    <RotateCcw size={13} /> Retake Same Quiz
                  </button>
                  <button type="button" className="btn sm" onClick={() => setActive(null)}>
                    New Quiz
                  </button>
                </div>
              </div>

              <div className="cls-kpi-strip">
                <div className="cls-kpi ok"><strong>{evalResult.correctCount}</strong><span>Correct</span></div>
                <div className="cls-kpi danger"><strong>{evalResult.incorrectCount}</strong><span>Incorrect</span></div>
                <div className="cls-kpi warn"><strong>{evalResult.skippedCount}</strong><span>Skipped</span></div>
                <div className="cls-kpi"><strong>{evalResult.totalQuestions}</strong><span>Assigned Total</span></div>
              </div>

              {/* Topic-wise Breakdown */}
              <div className="cls-kpi-strip">
                {topicBreakdown.map((tb) => (
                  <div key={tb.topic} className="cls-kpi">
                    <strong>{tb.acc !== null ? `${tb.acc}%` : '—'}</strong>
                    <span>{tb.topic} ({tb.correct}/{tb.answered} ans)</span>
                  </div>
                ))}
              </div>

              {/* 6 Separate Accurate Review Filters */}
              <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
                {([
                  ['all', `All (${evalResult.totalQuestions})`],
                  ['correct', `Correct (${evalResult.correctCount})`],
                  ['incorrect', `Incorrect (${evalResult.incorrectCount})`],
                  ['skipped', `Skipped (${evalResult.skippedCount})`],
                  ['flagged', `Marked (${active.flaggedIds.length})`],
                  ['bookmarked', `Bookmarked (${activeQuestions.filter((q) => bookmarks.includes(q.id)).length})`],
                ] as Array<[ReviewFilter, string]>).map(([k, lbl]) => (
                  <button key={k} type="button" className={`filter-chip ${reviewFilter === k ? 'active' : ''}`} onClick={() => { setReviewFilter(k); setCurrentIdx(0); }}>
                    {lbl}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Layout toggle + Navigator */}
          <div style={{ display: 'grid', gridTemplateColumns: showNav ? 'minmax(0, 1fr) 260px' : '1fr', gap: 16, alignItems: 'start' }} className="asmt-create-grid">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <div className="vz2-mode-pills">
                  <button type="button" className={viewMode === 'single' ? 'active' : ''} onClick={() => setViewMode('single')}>One by One</button>
                  <button type="button" className={viewMode === 'all' ? 'active' : ''} onClick={() => setViewMode('all')}>Show All Questions</button>
                </div>
                <button type="button" className="btn sm" onClick={() => setShowNav((v) => !v)}>
                  {showNav ? 'Hide Navigator' : 'Show Navigator'}
                </button>
              </div>

              {displayedQuestions.length === 0 ? (
                <div className="history-card">
                  <div className="history-empty">
                    {reviewFilter === 'incorrect'
                      ? 'Excellent work! You answered every attempted question correctly.'
                      : 'No questions match this review filter.'}
                  </div>
                </div>
              ) : (
                <div className="mcq-list">
                  {singleList.map((q) => {
                    const origIdx = activeQuestions.findIndex((x) => x.id === q.id);
                    const picked = active.answers[q.id];
                    const isCorrect = picked === q.correctIndex;
                    const isBm = bookmarks.includes(q.id);
                    const isFlag = active.flaggedIds.includes(q.id);
                    const related = getRelatedResourceForTopic(q.topic);
                    return (
                      <div key={q.id} className="history-card mcq-card">
                        <div className="mcq-meta" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                            <span className="lang-pill">Q{origIdx + 1} · {q.topic}</span>
                            <span className={`diff-badge ${q.difficulty.toLowerCase()}`}>{q.difficulty}</span>
                            <span className="mono muted" style={{ fontSize: 11 }}>+{active.marksPerCorrect}{active.negativeMarks > 0 ? ` / -${active.negativeMarks}` : ''}</span>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {!active.submitted && picked !== undefined && (
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() =>
                                  setActive((prev) => {
                                    if (!prev) return prev;
                                    const copy = { ...prev.answers };
                                    delete copy[q.id];
                                    return { ...prev, answers: copy };
                                  })
                                }
                              >
                                Clear
                              </button>
                            )}
                            <button type="button" className={`bookmark-btn ${isFlag ? 'active' : ''}`} onClick={() => toggleFlag(q.id)} title="Mark for review (M)">
                              <Flag size={13} fill={isFlag ? 'currentColor' : 'none'} />
                            </button>
                            <button type="button" className={`bookmark-btn ${isBm ? 'active' : ''}`} onClick={() => toggleBookmark(q.id)} title="Bookmark (B)">
                              <Bookmark size={14} fill={isBm ? 'currentColor' : 'none'} />
                            </button>
                          </div>
                        </div>

                        <h3 className="mcq-q">{q.question}</h3>
                        <div className="mcq-options">
                          {q.options.map((opt, optIdx) => {
                            const selected = picked === optIdx;
                            let stateCls = selected ? 'selected' : '';
                            if (active.submitted) {
                              if (optIdx === q.correctIndex) stateCls = 'correct';
                              else if (selected) stateCls = 'wrong';
                            }
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                className={`mcq-opt ${stateCls}`}
                                disabled={active.submitted}
                                onClick={() =>
                                  setActive((prev) =>
                                    prev ? { ...prev, answers: { ...prev.answers, [q.id]: optIdx } } : prev
                                  )
                                }
                              >
                                <span className="mcq-letter">{String.fromCharCode(65 + optIdx)}</span>
                                <span>{opt}</span>
                                {active.submitted && optIdx === q.correctIndex && <CheckCircle2 size={14} />}
                                {active.submitted && selected && optIdx !== q.correctIndex && <XCircle size={14} />}
                              </button>
                            );
                          })}
                        </div>

                        {active.submitted && (
                          <div className={`mcq-exp ${picked === undefined ? '' : isCorrect ? 'ok' : 'bad'}`}>
                            <strong>
                              {picked === undefined ? 'Skipped · Explanation:' : isCorrect ? 'Correct!' : 'Explanation:'}
                            </strong>{' '}
                            {q.explanation}
                            {related && (
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                                <button type="button" className="btn sm" onClick={() => { window.location.hash = related.hash; }}>
                                  {related.label} <ArrowRight size={11} />
                                </button>
                                {related.secondary && (
                                  <button type="button" className="btn sm" onClick={() => { window.location.hash = related.secondary!.hash; }}>
                                    {related.secondary.label}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {viewMode === 'single' && displayedQuestions.length > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, gap: 10 }}>
                  <button type="button" className="btn" disabled={safeIdx <= 0} onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}>
                    ← Previous
                  </button>
                  <span className="mono muted" style={{ fontSize: 12.5 }}>
                    {safeIdx + 1} / {displayedQuestions.length}
                  </span>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={safeIdx >= displayedQuestions.length - 1}
                    onClick={() => setCurrentIdx((i) => Math.min(displayedQuestions.length - 1, i + 1))}
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>

            {/* Right Panel: Question Navigator */}
            {showNav && (
              <aside className="history-card" style={{ padding: 14, position: 'sticky', top: 72 }}>
                <strong style={{ fontSize: 14 }}>Question Navigator</strong>
                <div className="muted" style={{ fontSize: 11.5, margin: '4px 0 8px' }}>
                  {evalResult.answeredCount} answered · {evalResult.skippedCount} left · {active.flaggedIds.length} flagged
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
                  {(['all', 'answered', 'unanswered', 'flagged'] as const).map((f) => (
                    <button key={f} type="button" className={`filter-chip ${navFilter === f ? 'active' : ''}`} style={{ fontSize: 10.5, padding: '2px 6px' }} onClick={() => setNavFilter(f)}>
                      {f}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {activeQuestions.map((q, idx) => {
                    const isAns = active.answers[q.id] !== undefined;
                    const isFlag = active.flaggedIds.includes(q.id);
                    if (navFilter === 'answered' && !isAns) return null;
                    if (navFilter === 'unanswered' && isAns) return null;
                    if (navFilter === 'flagged' && !isFlag) return null;
                    const isCur = viewMode === 'single' && displayedQuestions[safeIdx]?.id === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          const targetPos = displayedQuestions.findIndex((x) => x.id === q.id);
                          if (targetPos >= 0) setCurrentIdx(targetPos);
                        }}
                        style={{
                          width: 34, height: 30, borderRadius: 6, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                          border: isCur ? '2px solid var(--accent)' : '1px solid var(--border)',
                          background: active.submitted
                            ? isAns
                              ? active.answers[q.id] === q.correctIndex
                                ? 'rgba(16,185,129,0.28)'
                                : 'rgba(244,63,94,0.26)'
                              : 'var(--surface-2)'
                            : isFlag
                              ? 'rgba(245,158,11,0.28)'
                              : isAns
                                ? 'rgba(16,185,129,0.24)'
                                : 'var(--surface-2)',
                          color: 'var(--text)',
                        }}
                        title={`Q${idx + 1}${isFlag ? ' (Flagged)' : isAns ? ' (Answered)' : ' (Unanswered)'}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
                {!active.submitted && (
                  <button type="button" className="btn primary sm" style={{ width: '100%', marginTop: 12 }} onClick={() => setConfirmSubmitOpen(true)}>
                    Submit Quiz
                  </button>
                )}
              </aside>
            )}
          </div>
        </main>

        {/* Submission Confirmation Modal */}
        {confirmSubmitOpen && (
          <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setConfirmSubmitOpen(false)}>
            <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
              <div className="vz2-modal-head">
                <h3 style={{ margin: 0, fontSize: 17 }}>Submit Final Answers?</h3>
                <button type="button" className="btn sm" onClick={() => setConfirmSubmitOpen(false)}><X size={14} /></button>
              </div>
              <div className="vz2-modal-body" style={{ fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div>Total Assigned: <strong className="mono">{evalResult.totalQuestions}</strong></div>
                <div>Answered: <strong className="mono" style={{ color: '#10b981' }}>{evalResult.answeredCount}</strong></div>
                <div>Unanswered / Skipped: <strong className="mono" style={{ color: '#f59e0b' }}>{evalResult.skippedCount}</strong></div>
                <div>Marked for Review: <strong className="mono">{active.flaggedIds.length}</strong></div>
                {active.deadlineAt && <div>Remaining Time: <strong className="mono">{formatTimer(remainingSec)}</strong></div>}
              </div>
              <div className="vz2-modal-foot">
                <button type="button" className="btn sm" onClick={() => setConfirmSubmitOpen(false)}>Continue Quiz</button>
                <button type="button" className="btn sm primary" onClick={() => finishActiveQuiz(active)}>Submit Final Answers</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // RENDER: QUIZ LANDING PAGE & SETUP
  // ============================================================
  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          {roadmapReturn && onReturnToRoadmap && (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                clearRoadmapReturn();
                onReturnToRoadmap(roadmapReturn.trackId);
              }}
              title={`Return to ${roadmapReturn.trackTitle}`}
            >
              <ArrowLeft size={13} /> {roadmapReturn.trackTitle}
            </button>
          )}
          <div className="brand-icon"><Code2 size={18} /></div>
          <span className="brand-name">Quiz &amp; Placement Prep</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          <span className="nav-pill">{MCQ_BANK.length} Verified Questions</span>
        </div>
      </header>

      <main className="home-main" style={{ maxWidth: 1120 }}>
        <div className="section-head">
          <h1 style={{ margin: 0, fontSize: 28 }}>Quiz &amp; Placement Prep</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            Test your knowledge, strengthen core CS concepts and prepare for placements — scores lock to your exact assigned question set.
          </p>
        </div>

        {/* Real Progress Strip */}
        <div className="kpi-grid" style={{ marginBottom: 16 }}>
          <div className="kpi-card"><div><div className="kpi-val">{totalCompleted}</div><div className="kpi-label">Quizzes Completed</div></div></div>
          <div className="kpi-card"><div><div className="kpi-val">{totalQsAnswered}</div><div className="kpi-label">Questions Answered</div></div></div>
          <div className="kpi-card"><div><div className="kpi-val">{avgAccuracy !== null ? `${avgAccuracy}%` : '—'}</div><div className="kpi-label">Answer Accuracy</div></div></div>
          <div className="kpi-card"><div><div className="kpi-val">{bookmarks.length}</div><div className="kpi-label">Bookmarked Questions</div></div></div>
        </div>

        <nav className="pc-tabs" role="tablist" aria-label="Quiz sections" style={{ marginBottom: 16 }}>
          {([
            ['practice', 'Custom & Quick Quiz'],
            ['daily', 'Daily Quiz'],
            ['revision', `Revision (${bookmarks.length})`],
            ['history', `History & Analytics (${history.length})`],
          ] as Array<[QuizTab, string]>).map(([id, lbl]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`pc-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
              {lbl}
            </button>
          ))}
        </nav>

        {tab === 'practice' && (
          <div className="p1-dual-grid" style={{ gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 0.7fr)' }}>
            <section className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 6 }}>Subject / Topic</strong>
                <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
                  {MCQ_TOPICS.map((t) => (
                    <button key={t} type="button" className={`filter-chip ${setupTopic === t ? 'active' : ''}`} onClick={() => setSetupTopic(t)}>
                      {t === 'All' ? 'All Topics' : t}
                    </button>
                  ))}
                  <button type="button" className={`filter-chip ${setupTopic === 'Bookmarked' ? 'active' : ''}`} onClick={() => setSetupTopic('Bookmarked')}>
                    Bookmarked ({bookmarks.length})
                  </button>
                </div>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>Quiz Length</span>
                  <select className="input" value={setupCount} onChange={(e) => setSetupCount(Number(e.target.value))}>
                    {[5, 10, 15, 20, 30, 40, 50].map((n) => <option key={n} value={n}>{n} Questions</option>)}
                    <option value={0}>All Available Questions</option>
                  </select>
                </label>
                <label className="field">
                  <span>Difficulty</span>
                  <select className="input" value={setupDiff} onChange={(e) => setSetupDiff(e.target.value as typeof setupDiff)}>
                    <option value="All">All Difficulties</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </label>
                <label className="field">
                  <span>Selection Mode</span>
                  <select className="input" value={setupSelection} onChange={(e) => setSetupSelection(e.target.value as typeof setupSelection)}>
                    <option value="balanced">Balanced Across Topics</option>
                    <option value="random">Random Mix</option>
                    <option value="sequential">Sequential</option>
                  </select>
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>Timer</span>
                  <select className="input" value={setupTimerMin} onChange={(e) => setSetupTimerMin(Number(e.target.value))}>
                    <option value={0}>Untimed Mode</option>
                    {[5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} Minutes</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Marks per Correct</span>
                  <input type="number" className="input mono" min={1} max={10} value={setupMarks} onChange={(e) => setSetupMarks(Math.max(1, Number(e.target.value) || 1))} />
                </label>
                <label className="field">
                  <span>Negative Marking</span>
                  <select className="input" value={setupNeg} onChange={(e) => setSetupNeg(Number(e.target.value))}>
                    <option value={0}>None (0)</option>
                    <option value={0.25}>-0.25 per wrong</option>
                    <option value={0.5}>-0.5 per wrong</option>
                    <option value={1}>-1 per wrong</option>
                  </select>
                </label>
              </div>

              {previewSelect.shortage > 0 && (
                <div className="vz2-mycode-alert warn">
                  <span>Only {previewSelect.questions.length} question(s) match your filters ({previewSelect.shortage} fewer than requested).</span>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn primary lg"
                  disabled={previewSelect.questions.length === 0}
                  onClick={() =>
                    startQuiz({
                      name: setupTopic === 'All' ? `Custom Quiz (${previewSelect.questions.length}Q)` : `${setupTopic} Quiz`,
                      mode: 'custom',
                      topic: setupTopic,
                      questionIds: previewSelect.questions.map((q) => q.id),
                      timerMin: setupTimerMin,
                      marksPerCorrect: setupMarks,
                      negativeMarks: setupNeg,
                    })
                  }
                >
                  <Play size={15} /> Start Quiz ({previewSelect.questions.length} Questions)
                </button>
                <button
                  type="button"
                  className="btn lg"
                  onClick={() => {
                    const pick = selectQuizQuestions({ topic: 'All', bookmarks, count: 5, selectionMode: 'random' }).questions;
                    startQuiz({ name: 'Quick 5-Question Quiz', mode: 'quick', topic: 'All', questionIds: pick.map((q) => q.id), timerMin: 5 });
                  }}
                >
                  <Sparkles size={14} /> Quick 5Q (5m)
                </button>
              </div>
            </section>

            <aside className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 15 }}>Live Setup Summary</strong>
              <div className="muted" style={{ fontSize: 13 }}>Topic: <strong style={{ color: 'var(--text)' }}>{setupTopic === 'All' ? 'All Topics' : setupTopic}</strong></div>
              <div className="muted" style={{ fontSize: 13 }}>Assigned Questions: <strong className="mono" style={{ color: 'var(--text)' }}>{previewSelect.questions.length}</strong></div>
              <div className="muted" style={{ fontSize: 13 }}>Max Marks: <strong className="mono" style={{ color: 'var(--text)' }}>{previewSelect.questions.length * setupMarks}</strong></div>
              <div className="muted" style={{ fontSize: 13 }}>Duration: <strong style={{ color: 'var(--text)' }}>{setupTimerMin > 0 ? `${setupTimerMin} minutes` : 'Untimed'}</strong></div>
              <div className="muted" style={{ fontSize: 13 }}>Negative Mark: <strong className="mono" style={{ color: 'var(--text)' }}>{setupNeg > 0 ? `-${setupNeg}` : 'None'}</strong></div>
              <p className="muted" style={{ fontSize: 11.5, margin: '6px 0 0', lineHeight: 1.45 }}>
                Your assigned question set is locked on start — refreshing or changing bank size will never alter your score.
              </p>
            </aside>
          </div>
        )}

        {tab === 'daily' && (
          <div className="history-card" style={{ padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <span className="chip-green">Daily Quiz</span>
              <h3 style={{ margin: '8px 0 4px' }}>Today&apos;s 5-Question Placement Mix</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Deterministic daily set across topics — stays identical on refresh until next UTC midnight.
              </p>
            </div>
            <button
              type="button"
              className="btn primary lg"
              onClick={() => startQuiz({ name: 'Daily Placement Quiz', mode: 'daily', topic: 'Custom', questionIds: dailyIds, timerMin: 5 })}
            >
              Start Daily Quiz <ArrowRight size={14} />
            </button>
          </div>
        )}

        {tab === 'revision' && (
          <div className="history-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <strong>Bookmarked Questions for Revision ({bookmarks.length})</strong>
              {bookmarks.length > 0 && (
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={() => startQuiz({ name: 'Revision Quiz', mode: 'revision', topic: 'Bookmarked', questionIds: bookmarks, timerMin: 0 })}
                >
                  Practice Bookmarked ({bookmarks.length})
                </button>
              )}
            </div>
            {bookmarks.length === 0 ? (
              <div className="history-empty">No bookmarked questions yet. Click the bookmark icon during any quiz to save it here.</div>
            ) : (
              <div className="dash-mini-list">
                {bookmarks.map((id) => {
                  const q = byId.get(id);
                  if (!q) return null;
                  return (
                    <div key={id} className="dash-mini-row">
                      <div>
                        <strong style={{ fontSize: 13 }}>{q.question.slice(0, 95)}{q.question.length > 95 ? '…' : ''}</strong>
                        <div className="muted" style={{ fontSize: 11.5 }}>{q.topic} · {q.difficulty}</div>
                      </div>
                      <button type="button" className="btn sm danger" onClick={() => toggleBookmark(id)}>Remove</button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className="history-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
              <History size={15} style={{ color: 'var(--accent)' }} />
              <strong>Previous Quiz Attempts ({history.length})</strong>
            </div>
            {history.length === 0 ? (
              <div className="history-empty">No completed quiz attempts yet.</div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr><th>Date</th><th>Quiz / Topic</th><th>Score</th><th>Accuracy</th><th>Correct / Wrong / Skipped</th></tr>
                  </thead>
                  <tbody>
                    {history.map((h) => {
                      const cor = h.correctCount ?? h.correct ?? 0;
                      const tot = h.totalQuestions ?? h.total ?? 0;
                      const sc = h.score ?? cor;
                      const mx = h.maxScore ?? tot;
                      const sp = h.scorePct ?? h.pct ?? 0;
                      const acc = h.accuracyPct !== undefined ? (h.accuracyPct === null ? '—' : `${h.accuracyPct}%`) : `${sp}%`;
                      return (
                        <tr key={h.id}>
                          <td className="mono">{new Date(h.submittedAt || h.completedAt || '').toLocaleString()}</td>
                          <td><span className="lang-pill">{h.topic}</span></td>
                          <td className="mono"><strong>{sc}/{mx}</strong> ({sp}%)</td>
                          <td className="mono">{acc}</td>
                          <td className="mono muted">{cor} / {h.incorrectCount ?? '—'} / {h.skippedCount ?? '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
