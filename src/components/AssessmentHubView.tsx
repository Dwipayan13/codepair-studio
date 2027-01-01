import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkCheck,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';
import {
  DEFAULT_ASSESSMENT_SETTINGS,
  type AssessmentPublicInfo,
  type AssessmentQuestionConfig,
  type AssessmentSettings,
  type AssessmentTemplate,
} from '../../shared/assessmentTypes';
import type { Language, UserProfile } from '../../shared/types';
import type { ThemeMode } from '../App';
import { ConfirmDialog } from './ConfirmDialog';
import { MarkdownText } from './MarkdownText';
import { ThemeToggle } from './ThemeToggle';

type OwnedAssessment = AssessmentPublicInfo & { participantCount: number; completedCount: number };

export function getAsmtHostKey(code: string): string | null {
  try {
    return localStorage.getItem(`codepair:asmt-host:${code.toUpperCase()}`);
  } catch {
    return null;
  }
}

export function setAsmtHostKey(code: string, key: string): void {
  try {
    localStorage.setItem(`codepair:asmt-host:${code.toUpperCase()}`, key);
  } catch {
    // ignore
  }
}

export function getAllAsmtHostKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('codepair:asmt-host:')) {
        const val = localStorage.getItem(k);
        if (val) out[k.slice('codepair:asmt-host:'.length)] = val;
      }
    }
  } catch {
    // ignore
  }
  return out;
}

interface AssessmentHubViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenHost: (code: string) => void;
  onOpenCandidate: (code: string) => void;
}

export const AssessmentHubView: React.FC<AssessmentHubViewProps> = ({
  user,
  theme,
  onCycleTheme,
  onBack,
  onOpenHost,
  onOpenCandidate,
}) => {
  const [creating, setCreating] = useState(false);
  const [list, setList] = useState<OwnedAssessment[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [templates, setTemplates] = useState<AssessmentTemplate[]>([]);
  const [myHistory, setMyHistory] = useState<Array<{ code: string; title: string; companyName: string; status: string; totalScore: number; maxScore: number }>>([]);
  const [joinCode, setJoinCode] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<OwnedAssessment | null>(null);
  const createLockRef = useRef(false);
  const reqIdRef = useRef<string>(`req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

  // Create form state
  const [title, setTitle] = useState('Technical Round 1');
  const [companyName, setCompanyName] = useState('');
  const [roundName, setRoundName] = useState('Coding Assessment');
  const [instructorName, setInstructorName] = useState(user?.name ?? '');
  const [instructions, setInstructions] = useState(
    'Each question has its own independent timer. Submitting or letting a timer expire immediately advances you to the next question.'
  );
  const [password, setPassword] = useState('');
  const [questions, setQuestions] = useState<AssessmentQuestionConfig[]>([
    { id: 'q1', problemId: 'two-sum', title: 'Two Sum', difficulty: 'Easy', timeLimitMin: 40, marks: 30 },
    { id: 'q2', problemId: 'longest-unique-substring', title: 'Longest Substring Without Repeating Characters', difficulty: 'Medium', timeLimitMin: 30, marks: 30 },
    { id: 'q3', problemId: 'lru-cache', title: 'LRU Cache', difficulty: 'Hard', timeLimitMin: 20, marks: 40 },
  ]);
  const [qSearch, setQSearch] = useState('');
  const [qDiff, setQDiff] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [settings, setSettings] = useState<AssessmentSettings>({ ...DEFAULT_ASSESSMENT_SETTINGS });
  const [startMode, setStartMode] = useState<'immediate' | 'scheduled'>('immediate');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [aiTopic, setAiTopic] = useState('');
  const [aiDiff, setAiDiff] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [aiRole, setAiRole] = useState('Software Engineer');
  const [aiQBusy, setAiQBusy] = useState(false);
  const [aiQDraft, setAiQDraft] = useState<string | null>(null);
  const [aiQErr, setAiQErr] = useState<string | null>(null);

  const loadData = () => {
    fetch('/api/assessments', {
      credentials: 'include',
      headers: { 'x-assessment-host-keys': JSON.stringify(getAllAsmtHostKeys()) },
    })
      .then((r) => (r.ok ? r.json() : { assessments: [] }))
      .then((d) => setList(d.assessments ?? []))
      .catch(() => {})
      .finally(() => setLoadingList(false));
    if (user) {
      fetch('/api/assessments/templates', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { templates: [] }))
        .then((d) => setTemplates(d.templates ?? []))
        .catch(() => {});
      fetch('/api/assessments/my-history', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setMyHistory(d.items ?? []))
        .catch(() => {});
    }
  };

  useEffect(() => {
    loadData();
    const sock = io({ transports: ['websocket', 'polling'], withCredentials: true });
    sock.on('asmt:history_dirty', () => loadData());
    return () => {
      sock.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const totalDurationMin = questions.reduce((s, q) => s + q.timeLimitMin, 0);
  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);

  const addQuestion = (problemId: string) => {
    const p = PROBLEM_BANK.find((x) => x.id === problemId);
    if (!p) return;
    setQuestions((prev) => [
      ...prev,
      { id: `q-${Date.now().toString(36)}-${prev.length}`, problemId: p.id, title: p.title, difficulty: p.difficulty, timeLimitMin: p.timeLimitMin, marks: 20 },
    ]);
  };

  const moveQ = (idx: number, dir: -1 | 1) => {
    setQuestions((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleCreate = async (asDraft = false) => {
    if (createLockRef.current) return;
    if (questions.length === 0) {
      setMsg('Please add at least one question.');
      return;
    }
    if (!asDraft && startMode === 'scheduled' && !scheduledDateTime) {
      setMsg('Please pick a scheduled date and time.');
      return;
    }
    createLockRef.current = true;
    setBusy(true);
    setMsg(null);
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    try {
      const res = await fetch('/api/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          requestId: reqIdRef.current,
          title,
          companyName,
          roundName,
          instructorName: user?.name || instructorName || 'Interviewer',
          instructions,
          password: password.trim() || undefined,
          questions,
          initialStatus: asDraft ? 'draft' : 'lobby',
          scheduledStartAt:
            startMode === 'scheduled' && scheduledDateTime
              ? new Date(scheduledDateTime).toISOString()
              : null,
          settings: { ...settings, timezone: localTz },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create assessment.');
      reqIdRef.current = `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      setAsmtHostKey(data.assessment.code, data.hostKey);
      onOpenHost(data.assessment.code);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed.');
    } finally {
      setBusy(false);
      createLockRef.current = false;
    }
  };

  const handleSaveTemplate = async () => {
    if (!user) {
      setMsg('Sign in to save reusable assessment templates.');
      return;
    }
    const res = await fetch('/api/assessments/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name: title, companyName, roundName, instructions, questions, settings }),
    });
    if (res.ok) {
      const d = await res.json();
      setTemplates((prev) => [d.template, ...prev]);
      setMsg(`Saved template "${d.template.name}".`);
    }
  };

  const applyTemplate = (t: AssessmentTemplate) => {
    setTitle(t.name);
    setCompanyName(t.companyName);
    setRoundName(t.roundName);
    setInstructions(t.instructions);
    setQuestions(t.questions);
    setSettings(t.settings);
    setCreating(true);
  };

  const filteredBank = PROBLEM_BANK.filter((p) => {
    const matchDiff = qDiff === 'All' || p.difficulty === qDiff;
    const q = qSearch.trim().toLowerCase();
    return matchDiff && (!q || `${p.title} ${p.category} ${p.difficulty}`.toLowerCase().includes(q));
  });

  if (creating) {
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <div className="cls-topbar-left">
            <button type="button" className="btn sm" onClick={() => setCreating(false)}><ArrowLeft size={14} /> Assessments</button>
            <strong>Create Timed Multi-Question Assessment</strong>
          </div>
          <div className="cls-topbar-right">
            <span className="cls-code-badge">{questions.length} Q • {totalDurationMin}m Max • {totalMarks} Marks</span>
            <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          </div>
        </header>

        <main className="cls-main">
          <div className="cls-wizard-card">
            <div className="field-row">
              <label className="field"><span>Assessment Room Name</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
              <label className="field"><span>Company / Institution</span><input className="input" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Optional" /></label>
              <label className="field"><span>Round Name</span><input className="input" value={roundName} onChange={(e) => setRoundName(e.target.value)} /></label>
              <label className="field"><span>Instructor Name</span><input className="input" value={user ? user.name : instructorName} readOnly={Boolean(user)} onChange={(e) => setInstructorName(e.target.value)} /></label>
            </div>

            <div className="field-row">
              <label className="field"><span>Room Password (optional)</span><input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave blank for open link" /></label>
              <label className="field"><span>Max Candidates</span><input type="number" className="input mono" min={1} max={300} value={settings.maxCandidates} onChange={(e) => setSettings((s) => ({ ...s, maxCandidates: Number(e.target.value) || 50 }))} /></label>
              <label className="field"><span>Passing %</span><input type="number" className="input mono" min={1} max={100} value={settings.passingPct} onChange={(e) => setSettings((s) => ({ ...s, passingPct: Number(e.target.value) || 60 }))} /></label>
              <label className="field"><span>Negative Mark % (0/all fail)</span><input type="number" className="input mono" min={0} max={100} value={settings.negativeMarkingPct} onChange={(e) => setSettings((s) => ({ ...s, negativeMarkingPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))} /></label>
              <label className="field">
                <span>Invite Expiry</span>
                <select className="input" value={settings.expiresInHours ?? 0} onChange={(e) => setSettings((s) => ({ ...s, expiresInHours: Number(e.target.value) || undefined }))}>
                  <option value={0}>Never</option>
                  <option value={6}>6 hours</option>
                  <option value={24}>24 hours</option>
                  <option value={72}>3 days</option>
                  <option value={168}>7 days</option>
                </select>
              </label>
              <label className="field">
                <span>Results Visibility</span>
                <select className="input" value={settings.resultsVisibility} onChange={(e) => setSettings((s) => ({ ...s, resultsVisibility: e.target.value as AssessmentSettings['resultsVisibility'] }))}>
                  <option value="full_leaderboard">Full Leaderboard</option>
                  <option value="anonymous">Anonymous Leaderboard</option>
                  <option value="personal_only">Personal Result Only</option>
                  <option value="hidden">Hidden Until Released</option>
                </select>
              </label>
            </div>

            {/* Multi-question configuration with reorder, timers & marks */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <strong>Assigned Questions ({questions.length}) — Auto-Total: {totalDurationMin}m max, {totalMarks} marks</strong>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="asmt-roster-row"
                    style={{ flexWrap: 'wrap', cursor: 'grab' }}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx === null || dragIdx === idx) return;
                      setQuestions((prev) => {
                        const copy = [...prev];
                        const [moved] = copy.splice(dragIdx, 1);
                        copy.splice(idx, 0, moved);
                        return copy;
                      });
                      setDragIdx(null);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 200 }}>
                      <span className="cls-code-badge">Q{idx + 1}</span>
                      <strong>{q.title}</strong>
                      <span className={`diff-badge ${q.difficulty.toLowerCase()}`}>{q.difficulty}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                        Min:
                        <input
                          type="number"
                          className="input mono"
                          style={{ width: 64, padding: '3px 6px' }}
                          min={1}
                          max={180}
                          value={q.timeLimitMin}
                          onChange={(e) =>
                            setQuestions((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, timeLimitMin: Math.max(1, Number(e.target.value) || 20) } : x))
                            )
                          }
                        />
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                        Marks:
                        <input
                          type="number"
                          className="input mono"
                          style={{ width: 64, padding: '3px 6px' }}
                          min={1}
                          max={200}
                          value={q.marks}
                          onChange={(e) =>
                            setQuestions((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, marks: Math.max(1, Number(e.target.value) || 20) } : x))
                            )
                          }
                        />
                      </label>
                      <button type="button" className="icon-pill" title="Duplicate question" onClick={() => setQuestions((prev) => [...prev, { ...q, id: `q-${Date.now().toString(36)}` }])}><Plus size={13} /></button>
                      <button type="button" className="icon-pill" onClick={() => moveQ(idx, -1)} disabled={idx === 0}><ArrowUp size={13} /></button>
                      <button type="button" className="icon-pill" onClick={() => moveQ(idx, 1)} disabled={idx === questions.length - 1}><ArrowDown size={13} /></button>
                      <button type="button" className="icon-pill danger" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                <strong>Add Question from Bank (Drag rows above to reorder)</strong>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select className="input sm-select" style={{ maxWidth: 110 }} value={qDiff} onChange={(e) => setQDiff(e.target.value as 'All' | 'Easy' | 'Medium' | 'Hard')}>
                    <option value="All">All</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                  <input className="input" style={{ maxWidth: 240 }} placeholder="Search title, topic..." value={qSearch} onChange={(e) => setQSearch(e.target.value)} />
                </div>
              </div>
              <div className="cls-q-pick-list" style={{ maxHeight: 210 }}>
                {filteredBank.map((p) => (
                  <div key={p.id} className="cls-q-pick-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                      <span style={{ fontSize: 13 }}>{p.title}</span>
                      <span style={{ fontSize: 11, color: 'var(--muted)' }}>{p.category}</span>
                    </div>
                    <button type="button" className="btn sm primary" onClick={() => addQuestion(p.id)}>
                      <Plus size={12} /> Add
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="cls-toggle-grid">
              <label className="cls-toggle-item"><span>Allow Skip Question</span><input type="checkbox" checked={settings.allowSkip} onChange={(e) => setSettings((s) => ({ ...s, allowSkip: e.target.checked }))} /></label>
              <label className="cls-toggle-item"><span>Transfer Unused Time</span><input type="checkbox" checked={settings.transferUnusedTime} onChange={(e) => setSettings((s) => ({ ...s, transferUnusedTime: e.target.checked }))} /></label>
              <label className="cls-toggle-item"><span>Require Fullscreen Mode</span><input type="checkbox" checked={settings.requireFullscreen} onChange={(e) => setSettings((s) => ({ ...s, requireFullscreen: e.target.checked }))} /></label>
              <label className="cls-toggle-item"><span>Auto-Lock on Fullscreen Exit</span><input type="checkbox" checked={settings.lockOnFullscreenExit} onChange={(e) => setSettings((s) => ({ ...s, lockOnFullscreenExit: e.target.checked }))} /></label>
              <label className="cls-toggle-item"><span>Allow Late Joining</span><input type="checkbox" checked={settings.allowLateJoin} onChange={(e) => setSettings((s) => ({ ...s, allowLateJoin: e.target.checked }))} /></label>
            </div>

            <div className="field">
              <span>Allowed Languages</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(['javascript', 'python', 'java'] as Language[]).map((lang) => (
                  <label key={lang} className="cls-toggle-item" style={{ width: 'auto' }}>
                    <input
                      type="checkbox"
                      checked={settings.allowedLanguages.includes(lang)}
                      onChange={() =>
                        setSettings((s) => {
                          const has = s.allowedLanguages.includes(lang);
                          if (has && s.allowedLanguages.length === 1) return s;
                          return { ...s, allowedLanguages: has ? s.allowedLanguages.filter((l) => l !== lang) : [...s.allowedLanguages, lang] };
                        })
                      }
                    />
                    <span style={{ textTransform: 'capitalize' }}>{lang}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* AI Question Idea Generator */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} style={{ color: 'var(--accent)' }} /> AI Question Idea Generator (Optional Draft)
              </strong>
              <div className="field-row">
                <input className="input" style={{ flex: 2 }} placeholder="Topic (e.g. Monotonic Stack, Intervals, BFS)" value={aiTopic} onChange={(e) => setAiTopic(e.target.value)} />
                <select className="input sm-select" value={aiDiff} onChange={(e) => setAiDiff(e.target.value as 'Easy' | 'Medium' | 'Hard')}>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <input className="input" style={{ flex: 1 }} placeholder="Role focus" value={aiRole} onChange={(e) => setAiRole(e.target.value)} />
                <button
                  type="button"
                  className="btn sm primary"
                  disabled={aiQBusy}
                  onClick={async () => {
                    if (!aiTopic.trim()) { setAiQErr('Enter a topic first.'); return; }
                    setAiQBusy(true);
                    setAiQErr(null);
                    try {
                      const res = await fetch('/api/ai/generate-question', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                          topic: aiTopic.trim(),
                          difficulty: aiDiff,
                          roleFocus: aiRole.trim() || 'Software Engineer',
                          language: settings.allowedLanguages[0] ?? 'javascript',
                        }),
                      });
                      const d = await res.json();
                      if (!res.ok) throw new Error(d.message || d.error || 'AI generator unavailable.');
                      setAiQDraft(d.review || null);
                    } catch (e) {
                      setAiQErr(e instanceof Error ? e.message : 'Unable to generate question.');
                    } finally {
                      setAiQBusy(false);
                    }
                  }}
                >
                  <Sparkles size={12} /> {aiQBusy ? 'Generating...' : 'Generate Draft'}
                </button>
              </div>
              {aiQErr && <div className="form-error">{aiQErr}</div>}
              {aiQDraft && (
                <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)' }}>
                  <MarkdownText text={aiQDraft} />
                </div>
              )}
            </div>

            {/* Unified Scheduling Controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <strong>Start Schedule</strong>
              <div className="cls-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                <button type="button" className={`cls-tab ${startMode === 'immediate' ? 'active' : ''}`} onClick={() => setStartMode('immediate')}>Start Immediately</button>
                <button type="button" className={`cls-tab ${startMode === 'scheduled' ? 'active' : ''}`} onClick={() => setStartMode('scheduled')}>Schedule for Later</button>
              </div>
              {startMode === 'scheduled' && (
                <>
                  <div className="field-row">
                    <label className="field">
                      <span>Assessment Date &amp; Time ({Intl.DateTimeFormat().resolvedOptions().timeZone})</span>
                      <input type="datetime-local" className="input" value={scheduledDateTime} onChange={(e) => setScheduledDateTime(e.target.value)} />
                    </label>
                    <label className="cls-toggle-item" style={{ alignSelf: 'flex-end' }}>
                      <span>Auto-start on server at scheduled time</span>
                      <input type="checkbox" checked={Boolean(settings.autoStart)} onChange={(e) => setSettings((s) => ({ ...s, autoStart: e.target.checked }))} />
                    </label>
                  </div>
                  <div className="form-hint">
                    Server-side scheduling runs automatically without needing an open interviewer browser. Note: on Render&apos;s free tier, sleeping instances wake on first HTTP traffic; use an always-on host for guaranteed exact-second cold-start timing.
                  </div>
                </>
              )}
            </div>

            <label className="field"><span>Candidate Instructions</span><textarea className="input" rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></label>

            {msg && <div className="form-hint">{msg}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={handleSaveTemplate}><BookmarkCheck size={14} /> Save as Template</button>
              <button type="button" className="btn" disabled={busy} onClick={() => handleCreate(true)}>Save Draft</button>
              <button type="button" className="btn primary lg" disabled={busy} onClick={() => handleCreate(false)}>
                {busy ? 'Creating...' : startMode === 'scheduled' ? 'Schedule Assessment' : 'Create Assessment Room'}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="cls-shell">
      <header className="cls-topbar">
        <div className="cls-topbar-left">
          <button type="button" className="btn sm" onClick={onBack}><ArrowLeft size={14} /> Home</button>
          <Trophy size={18} style={{ color: 'var(--accent)' }} />
          <strong>Timed Coding Assessments</strong>
          <span className="lang-pill">Waiting Lobby • Auto-Transition • Leaderboard</span>
        </div>
        <div className="cls-topbar-right">
          <button type="button" className="btn primary sm" onClick={() => setCreating(true)}><Plus size={14} /> Create Assessment Room</button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className="cls-main">
        <section className="hero-grid" style={{ alignItems: 'stretch' }}>
          <div className="dual-hub-card" style={{ padding: 22 }}>
            <h2 style={{ margin: 0 }}>Multi-Question Live Assessments</h2>
            <p className="solo-launch-desc">
              Configure multiple questions with independent timers (e.g. 40m / 30m / 20m = 90m max), gather candidates in a live waiting lobby, launch with a synchronized <code>3-2-1</code> countdown, auto-transition on timeout, run AI post-submission review, and reveal the leaderboard.
            </p>
            <div>
              <button type="button" className="btn primary lg" onClick={() => setCreating(true)}><Plus size={16} /> Create Assessment Room</button>
            </div>
          </div>

          <form
            className="dual-hub-card"
            style={{ padding: 22, justifyContent: 'center' }}
            onSubmit={(e) => {
              e.preventDefault();
              const c = joinCode.trim().toUpperCase();
              if (c) onOpenCandidate(c);
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={16} style={{ color: 'var(--accent)' }} />
              <h3 style={{ margin: 0 }}>Join Waiting Lobby</h3>
            </div>
            <p className="solo-launch-desc">Enter your assessment room code (e.g. <code>ASM4K9R</code>).</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input mono" style={{ flex: 1 }} placeholder="Assessment code" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} maxLength={12} />
              <button type="submit" className="btn primary">Join <ArrowRight size={14} /></button>
            </div>
          </form>
        </section>

        {templates.length > 0 && (
          <section>
            <h3 style={{ margin: '0 0 10px' }}>Saved Assessment Templates</h3>
            <div className="sample-grid">
              {templates.map((t) => (
                <button key={t.id} type="button" className="sample-card" onClick={() => applyTemplate(t)}>
                  <div className="sample-top"><span className="sample-badge">Template</span><span className="mono">{t.questions.length} Q</span></div>
                  <h3 style={{ margin: '6px 0' }}>{t.name}</h3>
                  <div className="sample-meta">{t.questions.reduce((s, q) => s + q.timeLimitMin, 0)}m max • {t.questions.reduce((s, q) => s + q.marks, 0)} marks</div>
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="section-head"><h2>Your Assessment Rooms (Room History)</h2></div>
          <div className="history-card">
            {loadingList ? (
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Loading assessments">
                <div className="cp-skeleton" style={{ height: 34 }} />
                <div className="cp-skeleton" style={{ height: 34 }} />
                <div className="cp-skeleton" style={{ height: 34 }} />
              </div>
            ) : list.length === 0 ? (
              <div className="history-empty">No assessment rooms created yet.</div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr><th>Code</th><th>Assessment</th><th>Questions</th><th>Max Time</th><th>Marks</th><th>Candidates</th><th>Status</th><th /></tr>
                  </thead>
                  <tbody>
                    {list.map((a) => (
                      <tr key={a.id} onClick={() => onOpenHost(a.code)}>
                        <td><span className="cls-code-badge">{a.code}</span></td>
                        <td>
                          <div className="cell-title">{a.title}</div>
                          <div className="cell-sub">
                            {a.companyName || a.roundName}
                            {a.scheduledStartAt ? ` • ${new Date(a.scheduledStartAt).toLocaleString()}` : ''}
                          </div>
                        </td>
                        <td className="mono">{a.questionCount}</td>
                        <td className="mono">{a.totalMaxDurationMin}m</td>
                        <td className="mono">{a.totalMarks}</td>
                        <td className="mono">{a.completedCount}/{a.participantCount} done</td>
                        <td><span className={`cls-status-pill ${a.status === 'active' ? 'active' : a.status === 'ended' ? 'ended' : ''}`}>{a.status}</span></td>
                        <td>
                          <button type="button" className="icon-pill danger" onClick={(e) => { e.stopPropagation(); setDeleteTarget(a); }}>
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {myHistory.length > 0 && (
          <section>
            <div className="section-head"><h2>My Assessments (Candidate History)</h2></div>
            <div className="history-card">
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead><tr><th>Code</th><th>Assessment</th><th>Status</th><th>Score</th></tr></thead>
                  <tbody>
                    {myHistory.map((h) => (
                      <tr key={h.code} onClick={() => onOpenCandidate(h.code)}>
                        <td><span className="cls-code-badge">{h.code}</span></td>
                        <td><div className="cell-title">{h.title}</div><div className="cell-sub">{h.companyName}</div></td>
                        <td><span className="lang-pill">{h.status}</span></td>
                        <td className="mono">{h.totalScore}/{h.maxScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Assessment?"
        message={`Permanently delete ${deleteTarget?.code ?? ''} and all submissions inside it?`}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (!deleteTarget) return;
          const hk = getAsmtHostKey(deleteTarget.code) ?? '';
          await fetch(`/api/assessments/${deleteTarget.code}`, { method: 'DELETE', credentials: 'include', headers: hk ? { 'x-host-key': hk } : undefined });
          setDeleteTarget(null);
          loadData();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
