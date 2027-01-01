import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Code2,
  Mic,
  MicOff,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MarkdownText } from './MarkdownText';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface CommunicationCoachViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
}

const FILLER_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'um', regex: /\bum+\b/gi },
  { label: 'uh', regex: /\buh+\b/gi },
  { label: 'like', regex: /\blike\b/gi },
  { label: 'basically', regex: /\bbasically\b/gi },
  { label: 'actually', regex: /\bactually\b/gi },
  { label: 'you know', regex: /\byou know\b/gi },
  { label: 'sort of', regex: /\bsort of\b/gi },
  { label: 'kind of', regex: /\bkind of\b/gi },
  { label: 'literally', regex: /\bliterally\b/gi },
];

const SAMPLE_QUESTIONS: Record<string, string> = {
  'Behavioral (STAR Method)':
    'Tell me about a time you solved a difficult bug or disagreement while working on a project.',
  'Technical Explanation':
    'Explain how you would solve Two Sum optimally, including edge cases and time/space complexity.',
  'Project Deep-Dive':
    'Walk me through the architecture of your best software project and one trade-off you made.',
};

type SpeechRecCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor;
    webkitSpeechRecognition?: SpeechRecCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const CommunicationCoachView: React.FC<CommunicationCoachViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
}) => {
  const [mode, setMode] = useState('Behavioral (STAR Method)');
  const [question, setQuestion] = useState(SAMPLE_QUESTIONS['Behavioral (STAR Method)']);
  const [answer, setAnswer] = useState('');
  const [consent, setConsent] = useState(false);

  const [recording, setRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [modelTag, setModelTag] = useState<string | null>(null);

  const recRef = useRef<InstanceType<SpeechRecCtor> | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const metrics = useMemo(() => {
    const trimmed = answer.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const fillerBreakdown: Array<{ label: string; count: number }> = [];
    let fillerTotal = 0;
    for (const f of FILLER_PATTERNS) {
      const matches = trimmed.match(f.regex);
      if (matches && matches.length > 0) {
        fillerBreakdown.push({ label: f.label, count: matches.length });
        fillerTotal += matches.length;
      }
    }
    const wpm = durationSec >= 5 && words > 0 ? Math.round((words / durationSec) * 60) : null;
    const sentences = trimmed
      ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
      : 0;
    return { words, fillerTotal, fillerBreakdown, wpm, sentences };
  }, [answer, durationSec]);

  const startMic = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError('Voice dictation is not supported in this browser (try Chrome or Edge).');
      return;
    }
    if (!consent) {
      setSpeechError('Please check the consent box below before starting microphone dictation.');
      return;
    }
    setSpeechError(null);
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (ev) => {
      let chunk = '';
      for (let i = 0; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) {
          chunk += ev.results[i][0].transcript + ' ';
        }
      }
      if (chunk.trim()) setAnswer((prev) => `${prev ? prev.trimEnd() + ' ' : ''}${chunk.trim()}`);
    };
    rec.onerror = (ev) => {
      setSpeechError(`Microphone dictation error: ${ev.error || 'permission denied'}`);
      setRecording(false);
    };
    rec.onend = () => {
      setRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
    recRef.current = rec;
    startTimeRef.current = Date.now();
    setDurationSec(0);
    setRecording(true);
    timerRef.current = window.setInterval(() => {
      if (startTimeRef.current) {
        setDurationSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }
    }, 500);
    rec.start();
  };

  const stopMic = () => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setError('Check the consent box before submitting for AI feedback.');
      return;
    }
    if (answer.trim().length < 20) {
      setError('Write or dictate at least 20 characters for useful feedback.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          question,
          answer,
          durationSec: durationSec >= 5 ? durationSec : undefined,
          fillerCount: metrics.fillerTotal,
          wordCount: metrics.words,
          consent: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.review) {
        setError(data.message || data.error || 'AI Communication Coach unavailable.');
        return;
      }
      if (data.provider && data.model) {
        setModelTag(`${data.provider} · ${data.model}`);
      }
      setFeedback(data.review);
    } catch {
      setError('Unable to reach AI Communication Coach.');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    stopMic();
    setAnswer('');
    setDurationSec(0);
    setFeedback(null);
    setError(null);
    setSpeechError(null);
  };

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
          <span className="brand-name">Communication Coach</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          {modelTag && (
            <span className="nav-pill">
              <Sparkles size={12} /> {modelTag}
            </span>
          )}
        </div>
      </header>

      <main className="home-main">
        <form
          onSubmit={handleAnalyze}
          className="create-card"
          style={{ maxWidth: 800, margin: '0 auto' }}
        >
          <div className="create-head">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={19} style={{ color: 'var(--accent)' }} /> AI Communication &amp; STAR Coach
            </h2>
            <span className="chip-green">Advisory Only</span>
          </div>

          <div className="resume-privacy">
            <ShieldCheck size={14} />
            <span>
              Evaluates answer structure, technical clarity, and filler words only — never
              personality, honesty, accent, or employability. Audio is never uploaded to the server.
            </span>
          </div>

          <div className="field-row">
            <label className="field">
              <span>Practice Focus</span>
              <select
                className="input"
                value={mode}
                onChange={(e) => {
                  const next = e.target.value;
                  setMode(next);
                  setQuestion(SAMPLE_QUESTIONS[next] ?? '');
                }}
              >
                {Object.keys(SAMPLE_QUESTIONS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Interview Question</span>
              <input
                className="input"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </label>
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span>Your Answer (type or dictate via browser mic)</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {recording ? (
                  <button type="button" className="btn sm danger" onClick={stopMic}>
                    <MicOff size={13} /> Stop ({durationSec}s)
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn sm"
                    disabled={!speechSupported}
                    onClick={startMic}
                    title={speechSupported ? 'Dictate using browser speech recognition' : 'Not supported in this browser'}
                  >
                    <Mic size={13} /> {speechSupported ? 'Dictate Answer' : 'Mic Unavailable'}
                  </button>
                )}
                <button type="button" className="btn sm" onClick={handleClear}>
                  <Trash2 size={13} /> Clear
                </button>
              </div>
            </div>
            <textarea
              className="input resume-textarea"
              rows={6}
              placeholder="Explain your situation, task, action, and result — or walk through your algorithm, complexity, and edge cases..."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          </div>

          {speechError && <div className="form-error">{speechError}</div>}

          {/* Deterministic Live Metrics */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <div>
                <div className="kpi-val">{metrics.words}</div>
                <div className="kpi-label">Words</div>
              </div>
            </div>
            <div className="kpi-card">
              <div>
                <div className="kpi-val">{metrics.wpm !== null ? `${metrics.wpm}` : '—'}</div>
                <div className="kpi-label">Est. WPM (timed)</div>
              </div>
            </div>
            <div className="kpi-card">
              <div>
                <div className="kpi-val">{metrics.fillerTotal}</div>
                <div className="kpi-label">Filler Words</div>
              </div>
            </div>
            <div className="kpi-card">
              <div>
                <div className="kpi-val">{metrics.sentences}</div>
                <div className="kpi-label">Sentences</div>
              </div>
            </div>
          </div>

          {metrics.fillerBreakdown.length > 0 && (
            <div className="resume-hint">
              Detected fillers:{' '}
              {metrics.fillerBreakdown.map((f) => `"${f.label}" (${f.count})`).join(', ')}
            </div>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I consent to sending this transcript to the configured AI provider solely for advisory
            structure and clarity feedback.
          </label>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="btn primary lg" disabled={busy || !consent || answer.trim().length < 20}>
            <Sparkles size={15} /> {busy ? 'Analyzing Structure...' : 'Analyze My Answer'}
          </button>

          {feedback && (
            <div className="ai-review-box" style={{ margin: 0 }}>
              <div className="ai-review-head">
                <span><Sparkles size={12} /> Coaching Report (Advisory)</span>
              </div>
              <div className="ai-review-body">
                <MarkdownText text={feedback} />
              </div>
            </div>
          )}
        </form>
      </main>
    </div>
  );
};
