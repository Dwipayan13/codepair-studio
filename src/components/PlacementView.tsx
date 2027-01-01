import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  RotateCcw,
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

export const PlacementView: React.FC<PlacementViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
}) => {
  const [topic, setTopic] = useState<McqTopic | 'All'>('All');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [timerModeMin, setTimerModeMin] = useState<number>(0); // 0 = untimed
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const questions = useMemo(
    () => (topic === 'All' ? MCQ_BANK : MCQ_BANK.filter((q) => q.topic === topic)),
    [topic]
  );

  useEffect(() => {
    if (submitted || timerModeMin <= 0) return;
    if (secondsLeft <= 0) {
      setSubmitted(true);
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [submitted, timerModeMin, secondsLeft]);

  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const correctCount = questions.filter((q) => answers[q.id] === q.correctIndex).length;
  const scorePct =
    questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;

  const reset = (nextTopic?: McqTopic | 'All', nextTimerMin?: number) => {
    if (nextTopic !== undefined) setTopic(nextTopic);
    const chosenTimer = nextTimerMin !== undefined ? nextTimerMin : timerModeMin;
    if (nextTimerMin !== undefined) setTimerModeMin(nextTimerMin);
    setSecondsLeft(chosenTimer * 60);
    setAnswers({});
    setSubmitted(false);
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
            Original practice material covering DSA, DBMS/SQL, OS, Computer Networks, OOP, Java/Python, and Aptitude &amp; Reasoning — with instant explanations.
          </p>
        </div>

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
          </div>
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

        {submitted && (
          <div className="history-card mcq-summary">
            <div>
              <h3 style={{ margin: '0 0 4px' }}>
                Score: {correctCount} / {questions.length} ({scorePct}%)
              </h3>
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                Review the highlighted answers and explanations below to reinforce weak topics.
              </p>
            </div>
            <button type="button" className="btn sm" onClick={() => reset()}>
              <RotateCcw size={13} /> Retake Quiz
            </button>
          </div>
        )}

        <div className="mcq-list">
          {questions.map((q, idx) => {
            const picked = answers[q.id];
            const isCorrect = picked === q.correctIndex;
            return (
              <div key={q.id} className="history-card mcq-card">
                <div className="mcq-meta">
                  <span className="lang-pill">
                    Q{idx + 1} · {q.topic}
                  </span>
                  <span className={`diff-badge ${q.difficulty.toLowerCase()}`}>
                    {q.difficulty}
                  </span>
                </div>
                <h3 className="mcq-q">{q.question}</h3>
                <div className="mcq-options">
                  {q.options.map((opt, optIdx) => {
                    const selected = picked === optIdx;
                    let stateCls = selected ? 'selected' : '';
                    if (submitted) {
                      if (optIdx === q.correctIndex) stateCls = 'correct';
                      else if (selected && optIdx !== q.correctIndex) stateCls = 'wrong';
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        className={`mcq-opt ${stateCls}`}
                        disabled={submitted}
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                        }
                      >
                        <span className="mcq-letter">
                          {String.fromCharCode(65 + optIdx)}
                        </span>
                        <span>{opt}</span>
                        {submitted && optIdx === q.correctIndex && (
                          <CheckCircle2 size={15} style={{ marginLeft: 'auto' }} />
                        )}
                        {submitted && selected && optIdx !== q.correctIndex && (
                          <XCircle size={15} style={{ marginLeft: 'auto' }} />
                        )}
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
          })}
        </div>

        {!submitted && (
          <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn primary lg"
              disabled={answeredCount === 0}
              onClick={() => {
                setSubmitted(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              Submit Quiz ({answeredCount}/{questions.length})
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
