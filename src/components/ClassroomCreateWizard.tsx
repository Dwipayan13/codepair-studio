import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';
import {
  CLASSROOM_MODE_META,
  DEFAULT_CLASSROOM_RULES,
  type ClassroomMode,
  type ClassroomQuestion,
  type ClassroomRules,
  type StrictnessMode,
} from '../../shared/classroomTypes';
import type { Language, UserProfile } from '../../shared/types';
import type { RoomCreationPrefill } from '../data/roomCapabilities';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface ClassroomCreateWizardProps {
  user: UserProfile | null;
  theme: ThemeMode;
  prefill?: RoomCreationPrefill | null;
  onCycleTheme: () => void;
  onBack: () => void;
  onCreated: (code: string, hostKey: string) => void;
}

const STEPS = ['Mode & Basics', 'Candidates & Access', 'Questions', 'Exam Rules', 'Review & Publish'];

export const ClassroomCreateWizard: React.FC<ClassroomCreateWizardProps> = ({
  user,
  theme,
  prefill,
  onCycleTheme,
  onBack,
  onCreated,
}) => {
  const initialMode: ClassroomMode =
    prefill?.roomType === 'teaching'
      ? 'teaching_classroom'
      : prefill?.roomType === 'contest'
      ? 'coding_contest'
      : 'proctored_exam';
  const initialQuestions: ClassroomQuestion[] =
    prefill?.questionIds && prefill.questionIds.length > 0
      ? prefill.questionIds
          .filter((id) => PROBLEM_BANK.some((p) => p.id === id))
          .map((problemId, orderIndex) => ({ problemId, marks: 20, orderIndex }))
      : [
          { problemId: 'two-sum', marks: 20, orderIndex: 0 },
          { problemId: 'valid-parentheses', marks: 20, orderIndex: 1 },
        ];
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<ClassroomMode>(initialMode);
  const [title, setTitle] = useState(prefill?.title || 'Coding Assessment');
  const [classroomName, setClassroomName] = useState('');
  const [institution, setInstitution] = useState('');
  const [department, setDepartment] = useState('');
  const [batch] = useState('');
  const [subject, setSubject] = useState('Data Structures & Algorithms');
  const [instructorName, setInstructorName] = useState(user?.name ?? '');
  const [instructions, setInstructions] = useState(
    'Read every problem carefully. Save and run tests before submitting. Follow examination rules.'
  );
  const [durationMin, setDurationMin] = useState(prefill?.durationMin || 60);
  const [maxCandidates, setMaxCandidates] = useState(prefill?.maxCandidates || 50);
  const [password, setPassword] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(24);

  const [questions, setQuestions] = useState<ClassroomQuestion[]>(
    initialQuestions.length > 0
      ? initialQuestions
      : [{ problemId: 'two-sum', marks: 20, orderIndex: 0 }]
  );
  const [qSearch, setQSearch] = useState('');

  const [rules, setRules] = useState<ClassroomRules>(() => ({
    ...DEFAULT_CLASSROOM_RULES[initialMode],
    ...(prefill?.fullscreen !== undefined ? { requireFullscreen: false } : {}),
    ...(prefill?.visibilityAlerts !== undefined ? { monitorVisibility: false } : {}),
  }));
  const [monitoringConfirmed, setMonitoringConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInfo, setCreatedInfo] = useState<{ code: string; hostKey: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const selectMode = (m: ClassroomMode) => {
    setMode(m);
    setRules({ ...DEFAULT_CLASSROOM_RULES[m] });
  };

  const applyStrictness = (s: StrictnessMode) => {
    if (s === 'practice') {
      setRules((r) => ({
        ...r,
        strictness: s,
        requireFullscreen: false,
        monitorVisibility: false,
        lockOnFullscreenExit: false,
        lockOnPageHidden: false,
        lockPolicy: 'record_only',
        allowClipboard: true,
        allowAiHints: true,
      }));
    } else if (s === 'standard') {
      setRules((r) => ({
        ...r,
        strictness: s,
        requireFullscreen: false,
        monitorVisibility: true,
        lockOnFullscreenExit: false,
        lockOnPageHidden: false,
        lockPolicy: 'warn',
        allowClipboard: true,
        allowAiHints: false,
      }));
    } else if (s === 'strict') {
      setRules((r) => ({
        ...r,
        strictness: s,
        requireFullscreen: true,
        monitorVisibility: true,
        lockOnFullscreenExit: true,
        lockOnPageHidden: true,
        lockPolicy: 'lock_workspace',
        allowClipboard: false,
        allowAiHints: false,
      }));
    } else {
      setRules((r) => ({ ...r, strictness: 'custom' }));
    }
  };

  const toggleQuestion = (problemId: string) => {
    setQuestions((prev) => {
      const exists = prev.some((q) => q.problemId === problemId);
      if (exists) return prev.filter((q) => q.problemId !== problemId);
      return [...prev, { problemId, marks: 20, orderIndex: prev.length }];
    });
  };

  const updateMarks = (problemId: string, marks: number) => {
    setQuestions((prev) =>
      prev.map((q) => (q.problemId === problemId ? { ...q, marks: Math.max(1, Math.min(100, marks || 20)) } : q))
    );
  };

  const toggleLanguage = (lang: Language) => {
    setRules((r) => {
      const has = r.allowedLanguages.includes(lang);
      if (has && r.allowedLanguages.length === 1) return r; // keep at least 1 language
      return {
        ...r,
        allowedLanguages: has
          ? r.allowedLanguages.filter((l) => l !== lang)
          : [...r.allowedLanguages, lang],
      };
    });
  };

  const handlePublish = async () => {
    if (questions.length === 0) {
      setError('Please select at least one coding question.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/classrooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          mode,
          title: title.trim() || 'Classroom Examination',
          classroomName: classroomName.trim(),
          institution: institution.trim(),
          department: department.trim(),
          batch: batch.trim(),
          subject: subject.trim(),
          instructorName: user?.name || instructorName.trim() || 'Instructor',
          instructions,
          durationMin,
          maxCandidates,
          password: password.trim() || undefined,
          expiresInHours: expiresInHours > 0 ? expiresInHours : undefined,
          questions,
          rules,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create classroom.');
      setCreatedInfo({ code: data.classroom.code, hostKey: data.hostKey });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create classroom.');
    } finally {
      setBusy(false);
    }
  };

  const filteredProblems = PROBLEM_BANK.filter((p) => {
    const q = qSearch.trim().toLowerCase();
    if (!q) return true;
    return `${p.title} ${p.category} ${p.difficulty}`.toLowerCase().includes(q);
  });

  const totalMarks = questions.reduce((acc, q) => acc + q.marks, 0);

  if (createdInfo) {
    const inviteUrl = `${window.location.origin}/#/classroom/${createdInfo.code}`;
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <div className="cls-topbar-left">
            <strong>CodePair Classroom</strong>
            <span className="cls-code-badge">{createdInfo.code}</span>
          </div>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <div className="cls-gate-wrap">
          <div className="cls-gate-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={24} style={{ color: '#34d399' }} />
              <h2 style={{ margin: 0 }}>Classroom Published!</h2>
            </div>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>
              Share the link or classroom code below with your candidates. Every candidate receives a completely independent private workspace.
            </p>
            <div className="field">
              <span>Classroom Code</span>
              <div className="cls-code-badge" style={{ fontSize: 18, textAlign: 'center', padding: 10 }}>
                {createdInfo.code}
              </div>
            </div>
            <div className="field">
              <span>Candidate Invitation Link</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="input mono" style={{ flex: 1 }} readOnly value={inviteUrl} />
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    navigator.clipboard?.writeText(inviteUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={onBack}>
                Back to Hub
              </button>
              <button
                type="button"
                className="btn primary lg"
                onClick={() => onCreated(createdInfo.code, createdInfo.hostKey)}
              >
                Open Master Control Dashboard <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="cls-shell">
      <header className="cls-topbar">
        <div className="cls-topbar-left">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Classrooms
          </button>
          <strong>Create Classroom / Examination</strong>
        </div>
        <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
      </header>

      <main className="cls-main">
        {prefill && (
          <div
            style={{
              marginBottom: 14,
              padding: '12px 16px',
              borderRadius: 12,
              background: 'rgba(129, 140, 248, 0.12)',
              border: '1px solid rgba(129, 140, 248, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              Your recommended settings have been applied. You can customize them before creating the session.
            </div>
            {prefill.appliedNotes.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {prefill.appliedNotes.map((n) => (
                  <span key={n} className="lang-pill" style={{ fontSize: 11 }}>{n}</span>
                ))}
              </div>
            )}
            {(prefill.fullscreen || prefill.visibilityAlerts) && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={monitoringConfirmed}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setMonitoringConfirmed(checked);
                    setRules((r) => ({
                      ...r,
                      requireFullscreen: checked && Boolean(prefill.fullscreen),
                      monitorVisibility: checked && Boolean(prefill.visibilityAlerts || prefill.fullscreen),
                    }));
                  }}
                />
                <span>
                  I confirm enabling fullscreen readiness gate &amp; visibility monitoring for this examination.
                </span>
              </label>
            )}
          </div>
        )}
        <div className="cls-wizard-card">
          <div className="cls-stepper">
            {STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                className={`cls-step-pill ${step === idx ? 'active' : idx < step ? 'done' : ''}`}
                onClick={() => setStep(idx)}
              >
                {idx + 1}. {label}
              </button>
            ))}
          </div>

          {step === 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="field">
                <span>Select Room Type</span>
                <div className="cls-mode-grid">
                  {(Object.keys(CLASSROOM_MODE_META) as ClassroomMode[])
                    .filter((m) => m !== 'one_to_one')
                    .map((m) => {
                      const meta = CLASSROOM_MODE_META[m];
                      return (
                        <button
                          key={m}
                          type="button"
                          className={`cls-mode-card ${mode === m ? 'active' : ''}`}
                          onClick={() => selectMode(m)}
                        >
                          <span className="lang-pill">{meta.badge}</span>
                          <h4>{meta.label}</h4>
                          <p>{meta.desc}</p>
                        </button>
                      );
                    })}
                </div>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Examination / Session Title</span>
                  <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
                </label>
                <label className="field">
                  <span>Classroom Name (optional)</span>
                  <input className="input" placeholder="e.g. CSE Final Year Section A" value={classroomName} onChange={(e) => setClassroomName(e.target.value)} />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Institution / Organization</span>
                  <input className="input" placeholder="e.g. ABC Institute of Technology" value={institution} onChange={(e) => setInstitution(e.target.value)} />
                </label>
                <label className="field">
                  <span>Department / Batch</span>
                  <input className="input" placeholder="e.g. CSE / 2027" value={`${department}${batch ? ` ${batch}` : ''}`} onChange={(e) => setDepartment(e.target.value)} />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Subject</span>
                  <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
                </label>
                <label className="field">
                  <span>Instructor Name</span>
                  <input className="input" value={user ? user.name : instructorName} readOnly={Boolean(user)} onChange={(e) => setInstructorName(e.target.value)} placeholder="Your name" />
                </label>
                <label className="field">
                  <span>Duration (minutes)</span>
                  <input type="number" className="input mono" min={5} max={360} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value) || 60)} />
                </label>
              </div>
              <label className="field">
                <span>Candidate Instructions</span>
                <textarea className="input" rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
              </label>
            </div>
          )}

          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field-row">
                <label className="field">
                  <span>Maximum Candidates</span>
                  <input type="number" className="input mono" min={1} max={500} value={maxCandidates} onChange={(e) => setMaxCandidates(Number(e.target.value) || 50)} />
                </label>
                <label className="field">
                  <span>Classroom Password (optional)</span>
                  <input type="password" className="input" placeholder="Leave blank for code-only join" value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                <label className="field">
                  <span>Invite Expiry</span>
                  <select className="input" value={expiresInHours} onChange={(e) => setExpiresInHours(Number(e.target.value))}>
                    <option value={0}>Never expires</option>
                    <option value={6}>6 hours</option>
                    <option value={24}>24 hours</option>
                    <option value={72}>3 days</option>
                    <option value={168}>7 days</option>
                  </select>
                </label>
              </div>
              <div className="cls-toggle-grid">
                <label className="cls-toggle-item">
                  <span>Waiting Room Approval Required</span>
                  <input type="checkbox" checked={rules.requireApproval} onChange={(e) => setRules((r) => ({ ...r, requireApproval: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Allow Guest Participation</span>
                  <input type="checkbox" checked={rules.allowGuestJoin} onChange={(e) => setRules((r) => ({ ...r, allowGuestJoin: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Randomize Question Order per Student</span>
                  <input type="checkbox" checked={rules.randomizeQuestionOrder} onChange={(e) => setRules((r) => ({ ...r, randomizeQuestionOrder: e.target.checked }))} />
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong>Selected: {questions.length} questions ({totalMarks} total marks)</strong>
                <input
                  className="input"
                  style={{ maxWidth: 280 }}
                  placeholder="Search problems..."
                  value={qSearch}
                  onChange={(e) => setQSearch(e.target.value)}
                />
              </div>
              {questions.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {questions.map((q) => {
                    const prob = PROBLEM_BANK.find((p) => p.id === q.problemId);
                    return (
                      <div key={q.problemId} className="cls-toggle-item" style={{ padding: '6px 10px' }}>
                        <span>{prob?.title ?? q.problemId}</span>
                        <input
                          type="number"
                          className="input mono"
                          style={{ width: 62, padding: '2px 6px', fontSize: 12 }}
                          min={1}
                          max={100}
                          value={q.marks}
                          onChange={(e) => updateMarks(q.problemId, Number(e.target.value))}
                          title="Marks"
                        />
                        <button type="button" className="icon-pill danger" onClick={() => toggleQuestion(q.problemId)}>
                          <Trash2 size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="cls-q-pick-list">
                {filteredProblems.map((p) => {
                  const selected = questions.some((q) => q.problemId === p.id);
                  return (
                    <div key={p.id} className={`cls-q-pick-row ${selected ? 'selected' : ''}`}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                        <strong style={{ fontSize: 13 }}>{p.title}</strong>
                        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.category}</span>
                      </div>
                      <button type="button" className={`btn sm ${selected ? '' : 'primary'}`} onClick={() => toggleQuestion(p.id)}>
                        {selected ? 'Remove' : <><Plus size={12} /> Add</>}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="field">
                <span>Allowed Programming Languages</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {(['javascript', 'python', 'java'] as Language[]).map((lang) => (
                    <label key={lang} className="cls-toggle-item" style={{ width: 'auto' }}>
                      <input type="checkbox" checked={rules.allowedLanguages.includes(lang)} onChange={() => toggleLanguage(lang)} />
                      <span style={{ textTransform: 'capitalize' }}>{lang}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <span>Strictness Preset</span>
                <div className="cls-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                  {(['practice', 'standard', 'strict', 'custom'] as StrictnessMode[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`cls-tab ${rules.strictness === s ? 'active' : ''}`}
                      onClick={() => applyStrictness(s)}
                      style={{ textTransform: 'capitalize' }}
                    >
                      {s === 'strict' ? 'Strict Proctored' : s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="cls-toggle-grid">
                <label className="cls-toggle-item">
                  <span>Mandatory Fullscreen Mode</span>
                  <input type="checkbox" checked={rules.requireFullscreen} onChange={(e) => setRules((r) => ({ ...r, strictness: 'custom', requireFullscreen: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Tab Visibility &amp; Focus Alerts</span>
                  <input type="checkbox" checked={rules.monitorVisibility} onChange={(e) => setRules((r) => ({ ...r, strictness: 'custom', monitorVisibility: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Auto-Lock on Fullscreen Exit</span>
                  <input type="checkbox" checked={rules.lockOnFullscreenExit} onChange={(e) => setRules((r) => ({ ...r, strictness: 'custom', lockOnFullscreenExit: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Auto-Lock on Page Hidden</span>
                  <input type="checkbox" checked={rules.lockOnPageHidden} onChange={(e) => setRules((r) => ({ ...r, strictness: 'custom', lockOnPageHidden: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Allow Clipboard (Copy / Paste)</span>
                  <input type="checkbox" checked={rules.allowClipboard} onChange={(e) => setRules((r) => ({ ...r, strictness: 'custom', allowClipboard: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Allow Private Host Chat</span>
                  <input type="checkbox" checked={rules.allowChat} onChange={(e) => setRules((r) => ({ ...r, allowChat: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Allow Custom Test Input</span>
                  <input type="checkbox" checked={rules.allowCustomInput} onChange={(e) => setRules((r) => ({ ...r, allowCustomInput: e.target.checked }))} />
                </label>
                <label className="cls-toggle-item">
                  <span>Show Leaderboard (Contests)</span>
                  <input type="checkbox" checked={rules.showLeaderboard} onChange={(e) => setRules((r) => ({ ...r, showLeaderboard: e.target.checked }))} />
                </label>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                Monitoring uses only standard browser Fullscreen API, Page Visibility API, and focus events with transparent disclosure. Focus changes are never treated as automatic proof of misconduct.
              </p>
            </div>
          )}

          {step === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0 }}>{title}</h3>
              <div className="cls-kpi-strip">
                <div className="cls-kpi"><strong>{CLASSROOM_MODE_META[mode].label}</strong><span>Mode</span></div>
                <div className="cls-kpi"><strong>{user?.name || instructorName || 'Instructor'}</strong><span>Instructor</span></div>
                <div className="cls-kpi"><strong>{durationMin}m</strong><span>Duration</span></div>
                <div className="cls-kpi"><strong>{questions.length}</strong><span>Questions ({totalMarks} marks)</span></div>
                <div className="cls-kpi"><strong>{maxCandidates}</strong><span>Max Candidates</span></div>
                <div className="cls-kpi"><strong>{rules.requireFullscreen ? 'Required' : 'Optional'}</strong><span>Fullscreen</span></div>
                <div className="cls-kpi"><strong>{rules.lockOnFullscreenExit ? 'Auto-Lock' : 'Warn/Log'}</strong><span>Exit Policy</span></div>
                <div className="cls-kpi"><strong>{rules.allowClipboard ? 'Allowed' : 'Restricted'}</strong><span>Clipboard</span></div>
                <div className="cls-kpi"><strong>{rules.allowChat ? 'Enabled' : 'Disabled'}</strong><span>Private Chat</span></div>
                <div className="cls-kpi"><strong>{rules.requireApproval ? 'Required' : 'Auto-Join'}</strong><span>Approval</span></div>
                <div className="cls-kpi"><strong>{rules.allowGuestJoin ? 'Allowed' : 'Registered Only'}</strong><span>Guest Join</span></div>
                <div className="cls-kpi"><strong>{rules.randomizeQuestionOrder ? 'Yes' : 'Fixed Order'}</strong><span>Randomize Qs</span></div>
                <div className="cls-kpi"><strong>{expiresInHours > 0 ? `${expiresInHours}h` : 'Never'}</strong><span>Invite Expiry</span></div>
                <div className="cls-kpi"><strong>{rules.allowedLanguages.join(', ')}</strong><span>Languages</span></div>
              </div>
              {error && <div className="form-error">{error}</div>}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <button type="button" className="btn" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              <ArrowLeft size={14} /> Previous
            </button>
            {step < STEPS.length - 1 ? (
              <button type="button" className="btn primary" onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>
                Next <ArrowRight size={14} />
              </button>
            ) : (
              <button type="button" className="btn primary lg" disabled={busy} onClick={handlePublish}>
                {busy ? 'Creating Classroom...' : 'Publish & Create Classroom'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
