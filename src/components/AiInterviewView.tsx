import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Code2,
  FileText,
  FileUp,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { MarkdownText } from './MarkdownText';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';
import { clearRoadmapReturn, loadRoadmapReturn } from '../utils/roadmapHelpers';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

interface ResumeProfile {
  summary: string;
  skills: string[];
  languages: string[];
  frameworks: string[];
  projects: string[];
  experience: string[];
  education: string[];
  certifications: string[];
}

interface AiInterviewViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenCoach?: () => void;
  initialMode?: string;
  onReturnToRoadmap?: (trackId: string) => void;
}

const EMPTY_PROFILE: ResumeProfile = {
  summary: '',
  skills: [],
  languages: [],
  frameworks: [],
  projects: [],
  experience: [],
  education: [],
  certifications: [],
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function splitComma(val: string): string[] {
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLines(val: string): string[] {
  return val
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const AiInterviewView: React.FC<AiInterviewViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
  onOpenCoach,
  initialMode,
  onReturnToRoadmap,
}) => {
  const roadmapReturn = React.useMemo(() => loadRoadmapReturn(), []);
  const [mode, setMode] = useState(() => initialMode || 'Technical DSA');
  const [personality, setPersonality] = useState('Professional');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [interviewLang, setInterviewLang] = useState<'en-US' | 'hi-IN' | 'bn-IN'>('en-US');
  const [targetQuestions, setTargetQuestions] = useState<number>(5);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recogRef = useRef<{ stop: () => void } | null>(null);

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceNote('Text-to-speech is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[#*`_]/g, ''));
    u.lang = interviewLang;
    window.speechSynthesis.speak(u);
  };

  const toggleMic = () => {
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Recog = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recog) {
      setVoiceNote('Speech-to-text requires Chrome/Edge. Please type your answer below.');
      return;
    }
    setVoiceNote(null);
    const r = new Recog();
    r.lang = interviewLang;
    r.interimResults = false;
    r.onresult = (ev) => {
      const idx = ev.results.length - 1;
      const chunk = ev.results[idx]?.[0]?.transcript ?? '';
      if (chunk) setInput((prev) => (prev ? `${prev} ${chunk}` : chunk));
    };
    r.onerror = () => {
      setVoiceNote('Microphone access denied or unavailable. Text fallback remains active.');
      setListening(false);
    };
    r.onend = () => setListening(false);
    recogRef.current = r;
    setListening(true);
    r.start();
  };

  // Resume state (kept strictly in browser memory — never persisted to server disk)
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumeInputMode, setResumeInputMode] = useState<'file' | 'paste'>('file');
  const [resumeFileName, setResumeFileName] = useState<string | null>(null);
  const [resumeRawText, setResumeRawText] = useState('');
  const [resumeProfile, setResumeProfile] = useState<ResumeProfile | null>(null);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const extractStructuredResume = async (textToAnalyze: string) => {
    const extRes = await fetch('/api/ai/resume/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: textToAnalyze }),
    });
    const extData = await extRes.json();
    if (!extRes.ok || !extData.profile) {
      throw new Error(extData.message || extData.error || 'AI extraction failed.');
    }
    if (extData.provider && extData.model) {
      setModelTag(`${extData.provider} · ${extData.model}`);
    }
    setResumeProfile({ ...EMPTY_PROFILE, ...extData.profile });
    setMode('Resume-Based Interview');
  };

  const handleResumeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResumeError(null);
    if (file.size > 2 * 1024 * 1024) {
      setResumeError('File is larger than 2 MB. Please upload a smaller PDF, DOCX, or TXT file.');
      return;
    }
    setResumeBusy(true);
    try {
      const base64 = await readFileAsBase64(file);
      const parseRes = await fetch('/api/ai/resume/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, base64 }),
      });
      const parseData = await parseRes.json();
      if (!parseRes.ok || !parseData.text) {
        throw new Error(parseData.error || 'Could not extract text from resume.');
      }
      setResumeFileName(file.name);
      setResumeRawText(parseData.text);
      await extractStructuredResume(parseData.text);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Resume upload failed.');
    } finally {
      setResumeBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAnalyzePasted = async () => {
    if (resumeRawText.trim().length < 20) {
      setResumeError('Paste at least 20 characters of your resume to analyze.');
      return;
    }
    setResumeError(null);
    setResumeBusy(true);
    try {
      setResumeFileName('Pasted Resume');
      await extractStructuredResume(resumeRawText);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Resume analysis failed.');
    } finally {
      setResumeBusy(false);
    }
  };

  const handleClearResume = () => {
    setResumeFileName(null);
    setResumeRawText('');
    setResumeProfile(null);
    setResumeError(null);
    if (mode === 'Resume-Based Interview') setMode('Technical DSA');
  };

  const updateProfileField = <K extends keyof ResumeProfile>(key: K, value: ResumeProfile[K]) => {
    setResumeProfile((prev) => ({ ...(prev ?? EMPTY_PROFILE), [key]: value }));
  };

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
          resumeContext: resumeProfile ?? undefined,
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
    if (mode === 'Resume-Based Interview' && !resumeProfile) {
      setResumeOpen(true);
      setError('Resume-Based Interview requires attaching or pasting your resume first (or switch to another mode like Technical DSA).');
      return;
    }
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

  const resumeSummaryCount = resumeProfile
    ? resumeProfile.projects.length + resumeProfile.experience.length
    : 0;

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
          <div className="brand-icon">
            <Code2 size={18} />
          </div>
          <span className="brand-name">AI Mock Interview</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          {onOpenCoach && (
            <button type="button" className="btn sm" onClick={onOpenCoach}>
              <Sparkles size={13} /> STAR Coach
            </button>
          )}
          {resumeProfile && (
            <span className="nav-pill" title="Resume attached in browser memory only">
              <FileText size={12} /> Resume Loaded
            </span>
          )}
          {modelTag && (
            <span className="nav-pill">
              <Sparkles size={12} /> {modelTag}
            </span>
          )}
        </div>
      </header>

      <main className="home-main">
        {!started ? (
          <form
            onSubmit={handleStart}
            className="create-card"
            style={{ maxWidth: 680, margin: '0 auto' }}
          >
            <div className="create-head">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bot size={20} style={{ color: 'var(--accent)' }} /> Configure Your AI Interviewer
              </h2>
              <span className="chip-green">Live AI</span>
            </div>
            <p className="hero-sub" style={{ fontSize: 13.5, marginBottom: 4 }}>
              Real multi-turn conversation powered by your connected AI provider. Optionally attach
              your resume to get tailored project, architecture, and technology follow-up questions.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>Choose Interview Mode</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 8 }}>
                {(
                  [
                    ['Technical DSA', 'Arrays, trees, graphs, DP & complexity'],
                    ['Resume-Based Interview', 'Tailored questions from your uploaded resume'],
                    ['Java & OOP Fundamentals', 'Collections, JVM, OOP & multithreading'],
                    ['Python & Backend', 'APIs, backend design, async & databases'],
                    ['DBMS & SQL', 'Joins, indexing, ACID & normalization'],
                    ['System Design', 'Scaling, caching, trade-offs & reliability'],
                    ['Behavioral / HR', 'STAR teamwork, conflict & leadership'],
                    ['Campus Placement Round', 'Intro, core CS, project & HR mix'],
                  ] as Array<[string, string]>
                ).map(([m, desc]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 11,
                      border: mode === m ? '2px solid var(--accent)' : '1px solid var(--border)',
                      background: mode === m ? 'rgba(129, 140, 248, 0.14)' : 'var(--surface-2)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                    }}
                  >
                    <strong style={{ fontSize: 12.5 }}>{m}</strong>
                    <span style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.35 }}>{desc}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field-row">
              <label className="field">
                <span>Interviewer Style</span>
                <select
                  className="input"
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                >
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
                <select
                  className="input"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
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

            {/* Resume Upload & Review Section */}
            <div className="resume-box">
              <div className="resume-head">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setResumeOpen((v) => !v)}
                >
                  <FileUp size={13} />{' '}
                  {resumeProfile
                    ? `Resume Attached (${resumeFileName ?? 'Ready'})`
                    : resumeOpen
                      ? 'Hide Resume Upload'
                      : 'Attach Resume (PDF / DOCX / TXT)'}
                </button>
                {resumeProfile && (
                  <button type="button" className="btn sm danger" onClick={handleClearResume}>
                    <Trash2 size={13} /> Clear Resume
                  </button>
                )}
              </div>

              {(resumeOpen || resumeProfile) && (
                <div className="resume-body">
                  <div className="resume-privacy">
                    <ShieldCheck size={13} />
                    <span>
                      Processed in memory only — your resume is never saved to disk or shared.
                      Review and edit extracted details before starting.
                    </span>
                  </div>

                  {!resumeProfile && (
                    <>
                      <div className="resume-tabs">
                        <button
                          type="button"
                          className={`btn sm ${resumeInputMode === 'file' ? 'primary' : ''}`}
                          onClick={() => setResumeInputMode('file')}
                        >
                          Upload File
                        </button>
                        <button
                          type="button"
                          className={`btn sm ${resumeInputMode === 'paste' ? 'primary' : ''}`}
                          onClick={() => setResumeInputMode('paste')}
                        >
                          Paste Text
                        </button>
                      </div>

                      {resumeInputMode === 'file' ? (
                        <div className="resume-upload-zone">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.docx,.txt,.md"
                            onChange={handleResumeFile}
                            disabled={resumeBusy}
                            aria-label="Upload resume file"
                          />
                          <div className="resume-hint">
                            PDF, DOCX, TXT, or MD · Max 2 MB · Text is extracted and analyzed by AI
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <textarea
                            className="input resume-textarea"
                            rows={5}
                            placeholder="Paste your resume text here (skills, projects, internships, education)..."
                            value={resumeRawText}
                            onChange={(e) => setResumeRawText(e.target.value)}
                            disabled={resumeBusy}
                          />
                          <button
                            type="button"
                            className="btn sm primary"
                            disabled={resumeBusy || resumeRawText.trim().length < 20}
                            onClick={handleAnalyzePasted}
                            style={{ alignSelf: 'flex-start' }}
                          >
                            <Sparkles size={13} />{' '}
                            {resumeBusy ? 'Extracting...' : 'Extract Resume Details'}
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {resumeBusy && (
                    <div className="resume-hint" style={{ color: 'var(--accent)' }}>
                      Reading and extracting resume details with AI...
                    </div>
                  )}
                  {resumeError && <div className="form-error">{resumeError}</div>}

                  {resumeProfile && (
                    <div className="resume-fields">
                      <label className="field">
                        <span>Summary (editable)</span>
                        <textarea
                          className="input resume-textarea"
                          rows={2}
                          value={resumeProfile.summary}
                          onChange={(e) => updateProfileField('summary', e.target.value)}
                        />
                      </label>
                      <div className="field-row">
                        <label className="field">
                          <span>Languages (comma-separated)</span>
                          <input
                            className="input"
                            value={resumeProfile.languages.join(', ')}
                            onChange={(e) =>
                              updateProfileField('languages', splitComma(e.target.value))
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Frameworks &amp; Tools (comma-separated)</span>
                          <input
                            className="input"
                            value={resumeProfile.frameworks.join(', ')}
                            onChange={(e) =>
                              updateProfileField('frameworks', splitComma(e.target.value))
                            }
                          />
                        </label>
                      </div>
                      <label className="field">
                        <span>Projects (one per line)</span>
                        <textarea
                          className="input resume-textarea"
                          rows={3}
                          value={resumeProfile.projects.join('\n')}
                          onChange={(e) =>
                            updateProfileField('projects', splitLines(e.target.value))
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Experience / Internships (one per line)</span>
                        <textarea
                          className="input resume-textarea"
                          rows={2}
                          value={resumeProfile.experience.join('\n')}
                          onChange={(e) =>
                            updateProfileField('experience', splitLines(e.target.value))
                          }
                        />
                      </label>
                      <div className="field-row">
                        <label className="field">
                          <span>Core Skills (comma-separated)</span>
                          <input
                            className="input"
                            value={resumeProfile.skills.join(', ')}
                            onChange={(e) =>
                              updateProfileField('skills', splitComma(e.target.value))
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Certifications (comma-separated)</span>
                          <input
                            className="input"
                            value={resumeProfile.certifications.join(', ')}
                            onChange={(e) =>
                              updateProfileField('certifications', splitComma(e.target.value))
                            }
                          />
                        </label>
                      </div>
                      <label className="field">
                        <span>Education (one per line)</span>
                        <textarea
                          className="input resume-textarea"
                          rows={2}
                          value={resumeProfile.education.join('\n')}
                          onChange={(e) =>
                            updateProfileField('education', splitLines(e.target.value))
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button type="submit" className="btn primary lg" disabled={busy || resumeBusy}>
              <Sparkles size={15} /> Start AI Mock Interview
            </button>
          </form>
        ) : (
          <div
            className="history-card"
            style={{
              maxWidth: 820,
              margin: '0 auto',
              display: 'flex',
              flexDirection: 'column',
              minHeight: '68vh',
            }}
          >
            <div className="rubric-header">
              <div>
                <div className="rubric-title">
                  <Bot size={14} /> {mode} · {difficulty}
                </div>
                <div className="rubric-sub">
                  Q{Math.max(1, messages.filter((m) => m.role === 'assistant').length)}/{targetQuestions} · {personality} · {targetRole}
                  {resumeProfile ? ` · Resume (${resumeSummaryCount} items)` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <select
                  className="input sm-select"
                  value={interviewLang}
                  onChange={(e) => setInterviewLang(e.target.value as 'en-US' | 'hi-IN' | 'bn-IN')}
                  aria-label="Voice language"
                >
                  <option value="en-US">English</option>
                  <option value="hi-IN">Hindi</option>
                  <option value="bn-IN">Bengali</option>
                </select>
                <select
                  className="input sm-select"
                  value={targetQuestions}
                  onChange={(e) => setTargetQuestions(Number(e.target.value))}
                  aria-label="Target questions"
                >
                  {[3, 5, 8, 10].map((n) => <option key={n} value={n}>{n} Qs</option>)}
                </select>
                <button
                  type="button"
                  className="btn sm"
                  disabled={busy || messages.length < 2}
                  onClick={() => callAi(messages, true)}
                >
                  <FileText size={13} /> End &amp; Feedback
                </button>
                {report && (
                  <button type="button" className="btn sm" onClick={() => window.print()}>
                    PDF Report
                  </button>
                )}
                <button type="button" className="btn sm" onClick={handleReset}>
                  <RotateCcw size={13} /> New
                </button>
              </div>
            </div>

            <div className="chat-list" style={{ flex: 1, maxHeight: '52vh' }}>
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`chat-bubble ${m.role === 'assistant' ? 'interviewer' : 'candidate'}`}
                >
                  <div className="chat-meta" style={{ justifyContent: 'space-between' }}>
                    <strong>{m.role === 'assistant' ? 'AI Interviewer' : 'You'}</strong>
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        className="icon-pill"
                        onClick={() => speakText(m.content)}
                        title="Read question aloud"
                        aria-label="Read question aloud"
                      >
                        <Volume2 size={12} />
                      </button>
                    )}
                  </div>
                  <div className="chat-text">
                    {m.role === 'assistant' ? (
                      <MarkdownText text={m.content} />
                    ) : (
                      <span style={{ whiteSpace: 'pre-wrap' }}>{m.content}</span>
                    )}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="chat-bubble interviewer">
                  <div className="chat-text" style={{ color: 'var(--muted)' }}>
                    Thinking...
                  </div>
                </div>
              )}
              {report && (
                <div className="ai-review-box" style={{ margin: 0 }}>
                  <div className="ai-review-head">
                    <span>
                      <Sparkles size={12} /> Final Learning Report (Advisory)
                    </span>
                  </div>
                  <div className="ai-review-body">
                    <MarkdownText text={report} />
                  </div>
                </div>
              )}
              {error && <div className="form-error">{error}</div>}
              <div ref={endRef} />
            </div>

            {voiceNote && <div className="form-hint" style={{ margin: '6px 12px 0' }}>{voiceNote}</div>}
            <form onSubmit={handleSend} className="chat-form">
              <button
                type="button"
                className={`btn sm ${listening ? 'primary' : ''}`}
                onClick={toggleMic}
                title={listening ? 'Stop microphone' : 'Speak your answer (Speech-to-Text)'}
                aria-label={listening ? 'Stop microphone' : 'Start microphone'}
              >
                {listening ? <MicOff size={15} /> : <Mic size={15} />}
              </button>
              <input
                type="text"
                className="input"
                placeholder={listening ? 'Listening... speak your answer' : 'Type or speak your answer...'}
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
