import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Code2,
  FileText,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

interface AiInterviewViewProps {
  onBack: () => void;
}

export const AiInterviewView: React.FC<AiInterviewViewProps> = ({ onBack }) => {
  const [mode, setMode] = useState('Technical DSA');
  const [personality, setPersonality] = useState('Professional');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [targetRole, setTargetRole] = useState('Software Engineer');

  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [modelTag, setModelTag] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy, report]);

  const callAi = async (history: ChatMsg[], requestSummary = false) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          personality,
          difficulty,
          targetRole,
          history,
          requestSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.review) {
        setError(data.message || data.error || 'AI service unavailable.');
        return;
      }
      if (data.provider && data.model) {
        setModelTag(`${data.provider} · ${data.model}`);
      }
      if (requestSummary) {
        setReport(data.review);
      } else {
        setMessages([...history, { role: 'assistant', content: data.review }]);
      }
    } catch {
      setError('Unable to reach AI interview endpoint.');
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setStarted(true);
    setMessages([]);
    setReport(null);
    await callAi([], false);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || busy) return;
    const next: ChatMsg[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(next);
    setInput('');
    await callAi(next, false);
  };

  const handleReset = () => {
    setStarted(false);
    setMessages([]);
    setReport(null);
    setError(null);
    setInput('');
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
          <span className="brand-name">AI Mock Interview</span>
        </div>
        {modelTag && <span className="nav-pill"><Sparkles size={12} /> {modelTag}</span>}
      </header>

      <main className="home-main">
        {!started ? (
          <form onSubmit={handleStart} className="create-card" style={{ maxWidth: 620, margin: '0 auto' }}>
            <div className="create-head">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bot size={20} style={{ color: 'var(--accent)' }} /> Configure Your AI Interviewer
              </h2>
              <span className="chip-green">Live AI</span>
            </div>
            <p className="hero-sub" style={{ fontSize: 13.5, marginBottom: 4 }}>
              Real multi-turn conversation powered by your connected AI provider. Practice explaining approaches, complexity, and behavioral stories with dynamic follow-up questions.
            </p>
            <div className="field-row">
              <label className="field">
                <span>Interview Mode</span>
                <select className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option>Technical DSA</option>
                  <option>Java &amp; OOP Fundamentals</option>
                  <option>Python &amp; Backend</option>
                  <option>DBMS &amp; SQL</option>
                  <option>System Design</option>
                  <option>Behavioral / HR</option>
                  <option>Campus Placement Round</option>
                </select>
              </label>
              <label className="field">
                <span>Interviewer Style</span>
                <select className="input" value={personality} onChange={(e) => setPersonality(e.target.value)}>
                  <option>Friendly</option>
                  <option>Professional</option>
                  <option>Strict</option>
                  <option>Senior Software Engineer</option>
                  <option>Campus Placement</option>
                </select>
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>Difficulty</span>
                <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>Advanced</option>
                  <option>Expert</option>
                </select>
              </label>
              <label className="field">
                <span>Target Role</span>
                <input
                  className="input"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  required
                />
              </label>
            </div>
            <button type="submit" className="btn primary lg" disabled={busy}>
              <Sparkles size={15} /> Start AI Mock Interview
            </button>
          </form>
        ) : (
          <div className="history-card" style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', minHeight: '68vh' }}>
            <div className="rubric-header">
              <div>
                <div className="rubric-title"><Bot size={14} /> {mode} · {difficulty}</div>
                <div className="rubric-sub">{personality} interviewer · {targetRole}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn sm"
                  disabled={busy || messages.length < 2}
                  onClick={() => callAi(messages, true)}
                >
                  <FileText size={13} /> End &amp; Feedback
                </button>
                <button type="button" className="btn sm" onClick={handleReset}>
                  <RotateCcw size={13} /> New
                </button>
              </div>
            </div>

            <div className="chat-list" style={{ flex: 1, maxHeight: '52vh' }}>
              {messages.map((m, i) => (
                <div key={i} className={`chat-bubble ${m.role === 'assistant' ? 'interviewer' : 'candidate'}`}>
                  <div className="chat-meta">
                    <strong>{m.role === 'assistant' ? 'AI Interviewer' : 'You'}</strong>
                  </div>
                  <div className="chat-text" style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>
                </div>
              ))}
              {busy && (
                <div className="chat-bubble interviewer">
                  <div className="chat-text" style={{ color: 'var(--muted)' }}>Thinking...</div>
                </div>
              )}
              {report && (
                <div className="ai-review-box" style={{ margin: 0 }}>
                  <div className="ai-review-head">
                    <span><Sparkles size={12} /> Final Learning Report (Advisory)</span>
                  </div>
                  <pre className="ai-review-body">{report}</pre>
                </div>
              )}
              {error && <div className="form-error">{error}</div>}
              <div ref={endRef} />
            </div>

            <form onSubmit={handleSend} className="chat-form">
              <input
                type="text"
                className="input"
                placeholder="Type your answer, approach, or complexity analysis..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={busy}
                autoFocus
              />
              <button type="submit" className="btn primary" disabled={busy || !input.trim()}>
                <Send size={14} /> Send
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
