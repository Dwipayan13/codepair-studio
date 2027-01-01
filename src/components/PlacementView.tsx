import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  Code2,
  Flag,
  History,
  RotateCcw,
  Shuffle,
  XCircle,
} from 'lucide-react';
import { MCQ_BANK, MCQ_TOPICS, type McqTopic } from '../../shared/mcqs';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface PlacementViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
}

interface QuizSnapshot {
  questionIds: string[];
  correct: number;
  total: number;
  pct: number;
  bankVersion: number;
}

interface QuizAttempt {
  id: string;
  topic: string;
  questionIds?: string[];
  bankVersion?: number;
  correct: number;
  total: number;
  pct: number;
  completedAt: string;
}

const STATE_KEY = 'codepair:quiz-state';
const BM_KEY = 'codepair:quiz-bookmarks';
const HIST_KEY = 'codepair:quiz-history';
const QUIZ_BANK_VERSION = 2;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const PlacementView: React.FC<PlacementViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
}) => {
  const initialState = useMemo(
    () =>
      readJson<{
        topic?: McqTopic | 'All' | 'Bookmarked';
        answers?: Record<string, number>;
        submitted?: boolean;
        timerModeMin?: number;
        secondsLeft?: number;
        snapshot?: QuizSnapshot | null;
      }>(STATE_KEY, {}),
    []
  );

  const [topic, setTopic] = useState<McqTopic | 'All' | 'Bookmarked'>(initialState.topic ?? 'All');
  const [answers, setAnswers] = useState<Record<string, number>>(initialState.answers ?? {});
  const [submitted, setSubmitted] = useState(Boolean(initialState.submitted));
  const [snapshot, setSnapshot] = useState<QuizSnapshot | null>(initialState.snapshot ?? null);
  const [timerModeMin, setTimerModeMin] = useState<number>(initialState.timerModeMin ?? 0);
  const [secondsLeft, setSecondsLeft] = useState<number>(initialState.secondsLeft ?? 0);
  const [bookmarks, setBookmarks] = useState<string[]>(() => readJson<string[]>(BM_KEY, []));
  const [history, setHistory] = useState<QuizAttempt[]>(() => readJson<QuizAttempt[]>(HIST_KEY, []));
  const [showHistory, setShowHistory] = useState(false);
  const [reviewIncorrectOnly, setReviewIncorrectOnly] = useState(false);
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);
  const [quizSize, setQuizSize] = useState<number>(0); // 0 = Full bank
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [showPalette, setShowPalette] = useState<boolean>(false);
  const [restoredNotice, setRestoredNotice] = useState<boolean>(
    () => Object.keys(initialState.answers ?? {}).length > 0 && !initialState.submitted
  );

  // Hydrate Quiz attempt history & bookmarks from server when signed in (safe union merge, never wipes local!)
  useEffect(() => {
    fetch('/api/progress', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const remoteHist: unknown = d?.progress?.quiz?.history;
        if (Array.isArray(remoteHist) && remoteHist.length > 0) {
          setHistory((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            const merged = [...prev, ...(remoteHist as QuizAttempt[]).filter((x) => x && x.id && !seen.has(x.id))]
              .sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1))
              .slice(0, 15);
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

  // Auto-save quiz progress, immutable snapshot & timer state to localStorage on every change!
  useEffect(() => {
    try {
      localStorage.setItem(
        STATE_KEY,
        JSON.stringify({ topic, answers, submitted, timerModeMin, secondsLeft, snapshot })
      );
    } catch {
      // ignore quota errors
    }
  }, [topic, answers, submitted, timerModeMin, secondsLeft, snapshot]);

  useEffect(() => {
    try {
      localStorage.setItem(BM_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore
    }
  }, [bookmarks]);

  // When submitted, freeze questions to the original snapshot so expanding MCQ_BANK NEVER alters historical scores!
  const questions = useMemo(() => {
    if (submitted && snapshot?.questionIds?.length) {
      const idSet = new Set(snapshot.questionIds);
      return MCQ_BANK.filter((q) => idSet.has(q.id));
    }
    const base =
      topic === 'Bookmarked'
        ? MCQ_BANK.filter((q) => bookmarks.includes(q.id))
        : topic === 'All'
          ? MCQ_BANK
          : MCQ_BANK.filter((q) => q.topic === topic);
    if (shuffledOrder && shuffledOrder.length > 0) {
      const orderMap = new Map(shuffledOrder.map((id, idx) => [id, idx]));
      const sorted = [...base].sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
      return quizSize > 0 ? sorted.slice(0, quizSize) : sorted;
    }
    return quizSize > 0 ? base.slice(0, quizSize) : base;
  }, [topic, bookmarks, submitted, snapshot, shuffledOrder, quizSize]);

  const visibleQuestions = useMemo(() => {
    if (!submitted || !reviewIncorrectOnly) return questions;
    return questions.filter((q) => answers[q.id] !== q.correctIndex);
  }, [questions, submitted, reviewIncorrectOnly, answers]);

  useEffect(() => {
    if (submitted || timerModeMin <= 0) return;
    if (secondsLeft <= 0) {
      finishQuiz();
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted, timerModeMin, secondsLeft]);

  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const liveCorrectCount = questions.filter((q) => answers[q.id] === q.correctIndex).length;
  const correctCount = submitted && snapshot ? snapshot.correct : liveCorrectCount;
  const displayTotal = submitted && snapshot ? snapshot.total : questions.length;
  const scorePct =
    submitted && snapshot
      ? snapshot.pct
      : questions.length > 0
        ? Math.round((liveCorrectCount / questions.length) * 100)
        : 0;

  const topicBreakdown = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    for (const q of questions) {
      const cur = map.get(q.topic) ?? { correct: 0, total: 0 };
      cur.total++;
      if (answers[q.id] === q.correctIndex) cur.correct++;
      map.set(q.topic, cur);
    }
    return Array.from(map.entries()).map(([t, v]) => ({
      topic: t,
      correct: v.correct,
      total: v.total,
      pct: v.total > 0 ? Math.round((v.correct / v.total) * 100) : 0,
    }));
  }, [questions, answers]);

  const finishQuiz = () => {
    const qIds = questions.map((q) => q.id);
    const total = qIds.length;
    const correct = questions.filter((q) => answers[q.id] === q.correctIndex).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const snap: QuizSnapshot = { questionIds: qIds, correct, total, pct, bankVersion: QUIZ_BANK_VERSION };
    setSnapshot(snap);
    setSubmitted(true);
    setRestoredNotice(false);
    const attempt: QuizAttempt = {
      id: `qa-${Date.now().toString(36)}`,
      topic,
      questionIds: qIds,
      bankVersion: QUIZ_BANK_VERSION,
      correct,
      total,
      pct,
      completedAt: new Date().toISOString(),
    };
    setHistory((prev) => {
      const next = [attempt, ...prev].slice(0, 15);
      try {
        localStorage.setItem(HIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      fetch('/api/progress/quiz', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ payload: { history: next, bookmarks } }),
      }).catch(() => {});
      return next;
    });
  };

  const reset = (nextTopic?: McqTopic | 'All' | 'Bookmarked', nextTimerMin?: number) => {
    if (nextTopic !== undefined) setTopic(nextTopic);
    const chosenTimer = nextTimerMin !== undefined ? nextTimerMin : timerModeMin;
    if (nextTimerMin !== undefined) setTimerModeMin(nextTimerMin);
    setSecondsLeft(chosenTimer * 60);
    setAnswers({});
    setSnapshot(null);
    setSubmitted(false);
    setReviewIncorrectOnly(false);
    setFlaggedIds([]);
    setShuffledOrder(null);
    setCurrentIdx(0);
    setRestoredNotice(false);
  };

  const toggleBookmark = (id: string) => {
    setBookmarks((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          <div className="brand-icon">
            <Code2 size={18} />
          </div>
          <div>
            <span className="brand-name">Placement Prep</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="btn sm" onClick={() => setShowHistory((v) => !v)}>
            <History size={13} /> History ({history.length})
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          {timerModeMin > 0 && !submitted && (
            <span className={`nav-pill ${secondsLeft < 60 ? 'warn' : ''}`}>
              <Clock size={12} /> {formatTimer(secondsLeft)}
            </span>
          )}
          <span className="nav-pill">
            {answeredCount}/{questions.length} Answered
          </span>
        </div>
      </header>

      <main className="home-main">
        <div className="section-head">
          <h2>Campus Placement &amp; CS Fundamentals Quiz ({MCQ_BANK.length} Questions)</h2>
          <p>
            Progress, bookmarks, timer, and past attempts auto-save in your browser so refreshing never loses your work.
          </p>
        </div>

        {restoredNotice && (
          <div className="form-hint" style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span>Resumed your unfinished quiz attempt ({answeredCount} answer{answeredCount === 1 ? '' : 's'} saved locally).</span>
            <button type="button" className="btn sm" onClick={() => reset()}>Start Fresh</button>
          </div>
        )}

        {showHistory && (
          <div className="history-card" style={{ padding: 16, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>Previous Quiz Attempts ({history.length})</strong>
              <button type="button" className="btn sm" onClick={() => setShowHistory(false)}>Close</button>
            </div>
            {history.length === 0 ? (
              <div className="history-empty">No completed attempts saved yet.</div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr><th>Date</th><th>Topic</th><th>Score</th><th>Accuracy</th></tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="mono">{new Date(h.completedAt).toLocaleString()}</td>
                        <td><span className="lang-pill">{h.topic}</span></td>
                        <td className="mono">{h.correct}/{h.total}</td>
                        <td className="mono">{h.pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="problem-filter-row" style={{ marginBottom: 18 }}>
          <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
            {MCQ_TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                className={`filter-chip ${topic === t ? 'active' : ''}`}
                onClick={() => setTopic(t)}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              className={`filter-chip ${topic === 'Bookmarked' ? 'active' : ''}`}
              onClick={() => setTopic('Bookmarked')}
            >
              Bookmarked ({bookmarks.length})
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="vz2-mode-pills" role="group" aria-label="Quick quiz size">
              {([[5, '5'], [10, '10'], [20, '20'], [40, '40'], [0, 'All']] as Array<[number, string]>).map(([n, lbl]) => (
                <button
                  key={n}
                  type="button"
                  className={quizSize === n ? 'active' : ''}
                  onClick={() => { setQuizSize(n); setCurrentIdx(0); }}
                  title={n === 0 ? 'Full quiz bank' : `First ${n} questions`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="vz2-mode-pills" role="group" aria-label="Quiz layout">
              <button type="button" className={viewMode === 'single' ? 'active' : ''} onClick={() => setViewMode('single')}>
                One by One
              </button>
              <button type="button" className={viewMode === 'all' ? 'active' : ''} onClick={() => setViewMode('all')}>
                All
              </button>
            </div>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                const ids = MCQ_BANK.map((q) => q.id);
                for (let i = ids.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [ids[i], ids[j]] = [ids[j], ids[i]];
                }
                setShuffledOrder(ids);
                setCurrentIdx(0);
              }}
              title="Randomize question order"
            >
              <Shuffle size={13} /> Shuffle
            </button>
            <select
              className="input sm-select"
              value={timerModeMin}
              aria-label="Quiz timer mode"
              onChange={(e) => reset(undefined, Number(e.target.value))}
              style={{ maxWidth: 160 }}
            >
              <option value={0}>Untimed Mode</option>
              <option value={10}>Timed: 10 min</option>
              <option value={20}>Timed: 20 min</option>
            </select>
          </div>
        </div>

        {/* Collapsible Question Navigation Palette */}
        {visibleQuestions.length > 0 && (
          <div className="history-card" style={{ padding: 12, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: 'var(--muted)', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <strong>Progress: {answeredCount}/{questions.length} answered</strong>
                {flaggedIds.length > 0 && <span style={{ color: '#f59e0b' }}>• {flaggedIds.length} flagged</span>}
              </div>
              <button type="button" className="btn sm" onClick={() => setShowPalette((v) => !v)}>
                {showPalette ? 'Hide Navigator' : `Navigator (${visibleQuestions.length})`}
              </button>
            </div>
            <div style={{ width: '100%', height: 6, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
              <div style={{ width: `${questions.length ? Math.round((answeredCount / questions.length) * 100) : 0}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.2s ease' }} />
            </div>
            {showPalette && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, paddingTop: 4 }}>
                {visibleQuestions.map((q, idx) => {
                  const isAns = answers[q.id] !== undefined;
                  const isFlag = flaggedIds.includes(q.id);
                  const isCur = viewMode === 'single' && idx === Math.min(currentIdx, visibleQuestions.length - 1);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIdx(idx);
                        if (viewMode === 'all') {
                          document.getElementById(`mcq-card-${q.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                      }}
                      style={{
                        width: 32,
                        height: 28,
                        borderRadius: 6,
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: isCur ? '2px solid var(--accent)' : '1px solid var(--border)',
                        background: isFlag
                          ? 'rgba(251, 191, 36, 0.25)'
                          : isAns
                            ? 'rgba(16, 185, 129, 0.24)'
                            : 'var(--surface-2)',
                        color: 'var(--text)',
                      }}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {submitted && (
          <div className="history-card" style={{ padding: 18, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="mcq-summary" style={{ padding: 0, border: 'none', background: 'transparent', margin: 0 }}>
              <div>
                <h3 style={{ margin: '0 0 4px' }}>
                  Score: {correctCount} / {displayTotal} ({scorePct}%)
                </h3>
                <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                  Saved to your attempt history. Review explanations below to strengthen weak topics.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn sm ${reviewIncorrectOnly ? 'primary' : ''}`}
                  onClick={() => setReviewIncorrectOnly((v) => !v)}
                >
                  {reviewIncorrectOnly ? 'Showing Incorrect Only' : 'Review Incorrect Only'}
                </button>
                <button type="button" className="btn sm" onClick={() => reset()}>
                  <RotateCcw size={13} /> Retake Quiz
                </button>
              </div>
            </div>
            <div className="cls-kpi-strip">
              {topicBreakdown.map((tb) => (
                <div key={tb.topic} className={`cls-kpi ${tb.pct >= 70 ? 'ok' : tb.pct < 40 ? 'danger' : 'warn'}`}>
                  <strong>{tb.pct}%</strong>
                  <span>{tb.topic} ({tb.correct}/{tb.total})</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mcq-list">
          {visibleQuestions.length === 0 ? (
            <div className="history-card">
              <div className="history-empty">
                {topic === 'Bookmarked'
                  ? 'No bookmarked questions yet. Click the bookmark icon on any question to save it.'
                  : 'All questions answered correctly!'}
              </div>
            </div>
          ) : (
            (viewMode === 'single'
              ? [visibleQuestions[Math.min(currentIdx, Math.max(0, visibleQuestions.length - 1))]].filter(Boolean)
              : visibleQuestions
            ).map((q, renderIdx) => {
              const idx = viewMode === 'single' ? Math.min(currentIdx, Math.max(0, visibleQuestions.length - 1)) : renderIdx;
              const picked = answers[q.id];
              const isCorrect = picked === q.correctIndex;
              const isBm = bookmarks.includes(q.id);
              const isFlag = flaggedIds.includes(q.id);
              return (
                <div key={q.id} id={`mcq-card-${q.id}`} className="history-card mcq-card">
                  <div className="mcq-meta" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className="lang-pill">
                        Q{idx + 1} · {q.topic}
                      </span>
                      <span className={`diff-badge ${q.difficulty.toLowerCase()}`}>
                        {q.difficulty}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button
                        type="button"
                        className={`bookmark-btn ${isFlag ? 'active' : ''}`}
                        onClick={() => setFlaggedIds((prev) => (prev.includes(q.id) ? prev.filter((x) => x !== q.id) : [...prev, q.id]))}
                        aria-label={isFlag ? 'Unmark for review' : 'Mark for review'}
                        title={isFlag ? 'Marked for review' : 'Mark for review'}
                      >
                        <Flag size={13} fill={isFlag ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        className={`bookmark-btn ${isBm ? 'active' : ''}`}
                        onClick={() => toggleBookmark(q.id)}
                        aria-label={isBm ? 'Remove bookmark' : 'Bookmark question'}
                        title={isBm ? 'Bookmarked' : 'Bookmark question'}
                      >
                        <Bookmark size={14} fill={isBm ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>
                  <h3 className="mcq-q">{q.question}</h3>
                  <div className="mcq-options">
                    {q.options.map((opt, optIdx) => {
                      const selected = picked === optIdx;
                      let stateCls = selected ? 'selected' : '';
                      if (submitted) {
                        if (optIdx === q.correctIndex) stateCls = 'correct';
                        else if (selected) stateCls = 'wrong';
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          className={`mcq-opt ${stateCls}`}
                          disabled={submitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        >
                          <span className="mcq-letter">{String.fromCharCode(65 + optIdx)}</span>
                          <span>{opt}</span>
                          {submitted && optIdx === q.correctIndex && <CheckCircle2 size={14} />}
                          {submitted && selected && optIdx !== q.correctIndex && <XCircle size={14} />}
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <div className={`mcq-exp ${isCorrect ? 'ok' : 'bad'}`}>
                      <strong>{isCorrect ? 'Correct!' : 'Explanation:'}</strong> {q.explanation}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {viewMode === 'single' && visibleQuestions.length > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, gap: 10 }}>
            <button
              type="button"
              className="btn"
              disabled={currentIdx <= 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              ← Previous
            </button>
            <span className="mono muted" style={{ fontSize: 13 }}>
              Question {Math.min(currentIdx + 1, visibleQuestions.length)} of {visibleQuestions.length}
            </span>
            <button
              type="button"
              className="btn primary"
              disabled={currentIdx >= visibleQuestions.length - 1}
              onClick={() => setCurrentIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
            >
              Next →
            </button>
          </div>
        )}

        {!submitted && questions.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="btn" onClick={() => reset()}>
              <RotateCcw size={14} /> Clear Progress
            </button>
            <button type="button" className="btn primary lg" onClick={finishQuiz}>
              Submit Quiz ({answeredCount}/{questions.length} Answered)
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
