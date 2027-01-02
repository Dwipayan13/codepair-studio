import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkCheck,
  Calendar,
  Check,
  Copy,
  Eye,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';
import {
  DEFAULT_ASSESSMENT_SETTINGS,
  type AssessmentPublicInfo,
  type AssessmentQuestionConfig,
  type AssessmentSettings,
  type AssessmentTemplate,
} from '../../shared/assessmentTypes';
import type { Language, Problem, UserProfile } from '../../shared/types';
import { saveRoomDraft, type RoomCreationPrefill } from '../data/roomCapabilities';
import type { ThemeMode } from '../App';
import {
  BUILTIN_ASSESSMENT_TEMPLATES,
  buildSchedulePreview,
  clearLocalWizardDraft,
  computeDifficultyBreakdown,
  detectAssessmentIssues,
  distributeMarksEqually,
  distributeTimeEqually,
  formatTimezoneLabel,
  loadLocalWizardDraft,
  saveLocalWizardDraft,
  suggestTimeByDifficulty,
  syncQuestionWithBank,
  type BuiltinTemplate,
} from '../utils/assessmentHelpers';
import { ConfirmDialog } from './ConfirmDialog';
import { MarkdownText } from './MarkdownText';
import { ThemeToggle } from './ThemeToggle';

type OwnedAssessment = AssessmentPublicInfo & { participantCount: number; completedCount: number };
type HubTab = 'overview' | 'mine' | 'scheduled' | 'live' | 'drafts' | 'templates' | 'completed';
type WizardStep = 1 | 2 | 3 | 4 | 5;

const TIMELINE_COLORS = ['#6366f1', '#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899'];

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
  } catch { /* ignore */ }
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
  } catch { /* ignore */ }
  return out;
}

function defaultTomorrow10Local(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface AssessmentHubViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  prefill?: RoomCreationPrefill | null;
  onClearPrefill?: () => void;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenHost: (code: string) => void;
  onOpenCandidate: (code: string) => void;
}

export const AssessmentHubView: React.FC<AssessmentHubViewProps> = ({
  user,
  theme,
  prefill,
  onClearPrefill,
  onCycleTheme,
  onBack,
  onOpenHost,
  onOpenCandidate,
}) => {
  const [creating, setCreating] = useState(Boolean(prefill));
  const [createChooserOpen, setCreateChooserOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [hubTab, setHubTab] = useState<HubTab>('overview');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'candidates' | 'title'>('newest');

  const [list, setList] = useState<OwnedAssessment[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [templates, setTemplates] = useState<AssessmentTemplate[]>([]);
  const [myHistory, setMyHistory] = useState<Array<{ code: string; title: string; companyName: string; status: string; totalScore: number; maxScore: number }>>([]);
  const [deleteTarget, setDeleteTarget] = useState<OwnedAssessment | null>(null);
  const [previewProblem, setPreviewProblem] = useState<Problem | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const createLockRef = useRef(false);
  const reqIdRef = useRef<string>(`req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

  // Wizard state (Start From Scratch starts with ZERO questions — fixes unwanted preloaded 3Q!)
  const [title, setTitle] = useState('Technical Assessment');
  const [companyName, setCompanyName] = useState('');
  const [roundName, setRoundName] = useState('Coding Assessment');
  const [instructorName, setInstructorName] = useState(user?.name ?? '');
  const [instructions, setInstructions] = useState(
    'Each question has its own independent timer. Submitting or letting a timer expire immediately advances you to the next question.'
  );
  const [password, setPassword] = useState('');
  const [questions, setQuestions] = useState<AssessmentQuestionConfig[]>([]);
  const [qSearch, setQSearch] = useState('');
  const [qDiff, setQDiff] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [qCat, setQCat] = useState('All');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [settings, setSettings] = useState<AssessmentSettings>({
    ...DEFAULT_ASSESSMENT_SETTINGS,
    resultsVisibility: 'personal_only',
  });
  const [fullscreenConfirmed, setFullscreenConfirmed] = useState(false);
  const [startMode, setStartMode] = useState<'immediate' | 'scheduled'>('immediate');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>('');
  const [appliedBanner, setAppliedBanner] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [localDraftBanner, setLocalDraftBanner] = useState(() => loadLocalWizardDraft());

  // AI Question Idea Generator
  const [aiTopic, setAiTopic] = useState('');
  const [aiDiff, setAiDiff] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [aiRole, setAiRole] = useState('Software Engineer');
  const [aiQBusy, setAiQBusy] = useState(false);
  const [aiQDraft, setAiQDraft] = useState<string | null>(null);
  const [aiQErr, setAiQErr] = useState<string | null>(null);

  const localTz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);

  const showToast = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2600);
  };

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
    return () => { sock.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.title) setTitle(prefill.title);
    if (prefill.questionIds?.length) {
      const synced = prefill.questionIds
        .map((id, i) => syncQuestionWithBank(id, { id: `q-pre-${i}-${id}` }))
        .filter((x): x is AssessmentQuestionConfig => Boolean(x));
      if (synced.length > 0) setQuestions(distributeMarksEqually(synced, 100));
    }
    if (prefill.startMode === 'scheduled') {
      setStartMode('scheduled');
      setScheduledDateTime((prev) => prev || defaultTomorrow10Local());
    } else if (prefill.startMode === 'immediate') {
      setStartMode('immediate');
    }
    setSettings((s) => ({
      ...s,
      ...(prefill.maxCandidates ? { maxCandidates: prefill.maxCandidates } : {}),
      ...(prefill.leaderboard ? { resultsVisibility: prefill.leaderboard } : {}),
      ...(prefill.autoStart !== undefined ? { autoStart: prefill.autoStart } : {}),
      ...(prefill.aiEval !== undefined ? { allowAiHints: prefill.aiEval } : {}),
      ...(prefill.fullscreen ? { requireFullscreen: false, monitorVisibility: false } : {}),
    }));
    setFullscreenConfirmed(false);
    setAppliedBanner(prefill.appliedNotes ?? null);
    setWizardStep(1);
    setCreating(true);
    saveRoomDraft({
      roomType: prefill.roomType,
      source: prefill.source,
      title: prefill.title || title,
      startMode: prefill.startMode,
      autoStart: prefill.autoStart,
      autoSubmit: prefill.autoSubmit,
      individualTimers: prefill.individualTimers,
      fullscreen: prefill.fullscreen,
      visibilityAlerts: prefill.visibilityAlerts,
      aiEval: prefill.aiEval,
      leaderboard: prefill.leaderboard,
      maxCandidates: prefill.maxCandidates,
      questionIds: prefill.questionIds,
    });
    onClearPrefill?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const totalDurationMin = questions.reduce((s, q) => s + q.timeLimitMin, 0);
  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
  const diffBreakdown = useMemo(() => computeDifficultyBreakdown(questions), [questions]);
  const issues = useMemo(
    () => detectAssessmentIssues({ title, questions, settings, startMode, scheduledDateTime }),
    [title, questions, settings, startMode, scheduledDateTime]
  );
  const blockingErrors = issues.filter((i) => i.level === 'error');
  const schedulePreview = useMemo(
    () => (startMode === 'scheduled' && scheduledDateTime ? buildSchedulePreview(scheduledDateTime, totalDurationMin, localTz) : null),
    [startMode, scheduledDateTime, totalDurationMin, localTz]
  );

  const openFreshScratch = () => {
    setTitle('New Coding Assessment');
    setCompanyName('');
    setRoundName('Coding Assessment');
    setPassword('');
    setQuestions([]); // Explicitly ZERO questions!
    setStartMode('immediate');
    setScheduledDateTime('');
    setSettings({ ...DEFAULT_ASSESSMENT_SETTINGS, resultsVisibility: 'personal_only' });
    setFullscreenConfirmed(false);
    setAppliedBanner(null);
    setMsg(null);
    setWizardStep(1);
    setCreateChooserOpen(false);
    setCreating(true);
  };

  const applyBuiltinTemplate = (t: BuiltinTemplate) => {
    setTitle(t.name);
    setRoundName(t.roundName);
    setInstructions(t.instructions);
    setQuestions(t.questions.map((q, i) => ({ ...q, id: `q-${Date.now().toString(36)}-${i}` })));
    if (t.settingsPatch) setSettings((s) => ({ ...s, ...t.settingsPatch }));
    setAppliedBanner([`Loaded template: ${t.name} (${t.questions.length} synced questions)`]);
    setMsg(null);
    setWizardStep(2);
    setCreateChooserOpen(false);
    setCreating(true);
  };

  const applySavedTemplate = (t: AssessmentTemplate) => {
    setTitle(t.name);
    setCompanyName(t.companyName);
    setRoundName(t.roundName);
    setInstructions(t.instructions);
    setQuestions(t.questions);
    setSettings(t.settings);
    setAppliedBanner([`Loaded saved template: ${t.name}`]);
    setWizardStep(2);
    setCreateChooserOpen(false);
    setCreating(true);
  };

  const addQuestion = (problemId: string, allowDup = false) => {
    if (!allowDup && questions.some((q) => q.problemId === problemId)) return;
    const synced = syncQuestionWithBank(problemId);
    if (!synced) return;
    setQuestions((prev) => [...prev, synced]);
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

  const handleSaveLocalDraft = () => {
    saveLocalWizardDraft({ title, companyName, roundName, instructions, questions, settings, startMode, scheduledDateTime });
    setLocalDraftBanner(loadLocalWizardDraft());
    showToast('Draft saved on this device (passwords excluded).');
  };

  const handleSaveTemplate = async () => {
    if (!user) {
      setMsg('Sign in to save reusable assessment templates to your account.');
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
      showToast(`Saved template "${d.template.name}".`);
    } else {
      setMsg('Could not save template.');
    }
  };

  const handleCreate = async (asDraft = false) => {
    if (createLockRef.current) return;
    if (!asDraft && blockingErrors.length > 0) {
      setMsg(blockingErrors[0].text);
      setWizardStep(blockingErrors[0].step);
      return;
    }
    createLockRef.current = true;
    setBusy(true);
    setMsg(null);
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
          scheduledStartAt: startMode === 'scheduled' && scheduledDateTime ? new Date(scheduledDateTime).toISOString() : null,
          settings: { ...settings, timezone: localTz },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create assessment.');
      reqIdRef.current = `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      clearLocalWizardDraft();
      setLocalDraftBanner(null);
      setAsmtHostKey(data.assessment.code, data.hostKey);
      onOpenHost(data.assessment.code);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed to create assessment.');
    } finally {
      setBusy(false);
      createLockRef.current = false;
    }
  };

  const handleGenerateAiIdea = async () => {
    setAiQBusy(true);
    setAiQErr(null);
    setAiQDraft(null);
    try {
      const res = await fetch('/api/ai/generate-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: aiTopic.trim() || 'Arrays & Hashing', difficulty: aiDiff, role: aiRole }),
      });
      const d = await res.json();
      if (!res.ok || !d.review) throw new Error(d.message || d.error || 'AI generator unavailable.');
      setAiQDraft(d.review);
    } catch (e) {
      setAiQErr(e instanceof Error ? e.message : 'AI generation failed.');
    } finally {
      setAiQBusy(false);
    }
  };

  const copyInviteLink = (code: string) => {
    const url = `${window.location.origin}/#/assessments/${code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedCode(code);
    showToast(`Copied invite link for ${code}`);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  // Real Overview Stats
  const stats = useMemo(() => {
    const total = list.length;
    const scheduled = list.filter((a) => a.scheduledStartAt && a.status === 'lobby').length;
    const live = list.filter((a) => a.status === 'active' || a.status === 'starting').length;
    const completed = list.filter((a) => a.status === 'ended').length;
    const participants = list.reduce((s, a) => s + (a.participantCount || 0), 0);
    return { total, scheduled, live, completed, participants };
  }, [list]);

  const categories = useMemo(() => ['All', ...Array.from(new Set(PROBLEM_BANK.map((p) => p.category)))], []);
  const filteredBank = useMemo(() => {
    const q = qSearch.trim().toLowerCase();
    return PROBLEM_BANK.filter((p) => {
      if (qDiff !== 'All' && p.difficulty !== qDiff) return false;
      if (qCat !== 'All' && p.category !== qCat) return false;
      if (q && !`${p.title} ${p.category} ${p.difficulty}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [qSearch, qDiff, qCat]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = list.filter((a) => {
      if (hubTab === 'scheduled' && !(a.scheduledStartAt && a.status === 'lobby')) return false;
      if (hubTab === 'live' && !(a.status === 'active' || a.status === 'starting')) return false;
      if (hubTab === 'drafts' && a.status !== 'draft') return false;
      if (hubTab === 'completed' && a.status !== 'ended') return false;
      if (q && !`${a.title} ${a.companyName} ${a.code} ${a.roundName}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortBy === 'candidates') return [...out].sort((a, b) => (b.participantCount || 0) - (a.participantCount || 0));
    if (sortBy === 'title') return [...out].sort((a, b) => a.title.localeCompare(b.title));
    return out;
  }, [list, hubTab, search, sortBy]);

  // ============================================================
  // RENDER: 5-STEP GUIDED ASSESSMENT BUILDER WIZARD
  // ============================================================
  if (creating) {
    return (
      <div className="home-shell">
        <header className="home-nav">
          <div className="brand">
            <button type="button" className="btn sm" onClick={() => setCreating(false)}><ArrowLeft size={14} /> Assessments</button>
            <div className="brand-icon"><Trophy size={17} /></div>
            <span className="brand-name">Assessment Builder</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" className="btn sm" onClick={handleSaveLocalDraft}>Save on Device</button>
            <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          </div>
        </header>

        <main className="home-main" style={{ maxWidth: 1280 }}>
          {toast && <div className="pc-toast" role="status">{toast}</div>}

          {/* 5-Step Progress Indicator */}
          <nav className="pc-tabs" aria-label="Assessment creation steps" style={{ marginBottom: 14 }}>
            {([
              [1, '1. Details'],
              [2, `2. Questions (${questions.length})`],
              [3, '3. Rules & Security'],
              [4, '4. Schedule'],
              [5, '5. Review & Publish'],
            ] as Array<[WizardStep, string]>).map(([s, lbl]) => (
              <button key={s} type="button" className={`pc-tab ${wizardStep === s ? 'active' : ''}`} onClick={() => setWizardStep(s)}>
                {lbl}
              </button>
            ))}
          </nav>

          {appliedBanner && appliedBanner.length > 0 && (
            <div className="vz2-mycode-alert" style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span><Check size={13} style={{ verticalAlign: 'middle' }} /> {appliedBanner.join(' · ')}</span>
              <button type="button" className="btn sm" onClick={() => setAppliedBanner(null)}><X size={12} /></button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.45fr) minmax(270px, 0.55fr)', gap: 16, alignItems: 'start' }}>
            {/* LEFT: ACTIVE WIZARD STEP */}
            <section className="history-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* STEP 1: DETAILS */}
              {wizardStep === 1 && (
                <>
                  <h2 style={{ margin: 0, fontSize: 19 }}>Step 1 — Assessment Details</h2>
                  <div className="field-row">
                    <label className="field"><span>Assessment Title *</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Campus SDE Round 1" /></label>
                    <label className="field"><span>Company / Institution</span><input className="input" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Optional organization name" /></label>
                  </div>
                  <div className="field-row">
                    <label className="field"><span>Round Name</span><input className="input" value={roundName} onChange={(e) => setRoundName(e.target.value)} /></label>
                    <label className="field"><span>Interviewer / Host Name</span><input className="input" value={instructorName} onChange={(e) => setInstructorName(e.target.value)} placeholder={user?.name || 'Host'} /></label>
                  </div>
                  <div className="field-row">
                    <label className="field"><span>Max Candidates</span><input type="number" min={1} max={500} className="input mono" value={settings.maxCandidates} onChange={(e) => setSettings((s) => ({ ...s, maxCandidates: Math.max(1, Number(e.target.value) || 50) }))} /></label>
                    <label className="field"><span>Passing Percentage (%)</span><input type="number" min={0} max={100} className="input mono" value={settings.passingPct} onChange={(e) => setSettings((s) => ({ ...s, passingPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))} /></label>
                    <label className="field"><span>Optional Join Password</span><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave blank for open invite" /></label>
                  </div>
                  <label className="field"><span>Candidate Instructions</span><textarea className="input" rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></label>
                </>
              )}

              {/* STEP 2: MODERN QUESTION SELECTION & VISUAL TIMELINE */}
              {wizardStep === 2 && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <h2 style={{ margin: 0, fontSize: 19 }}>Step 2 — Add Questions &amp; Timeline</h2>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn sm" disabled={questions.length === 0} onClick={() => setQuestions(distributeTimeEqually(questions))}>Equal Time</button>
                      <button type="button" className="btn sm" disabled={questions.length === 0} onClick={() => setQuestions(distributeMarksEqually(questions, 100))}>Equal Marks (100)</button>
                      <button type="button" className="btn sm" disabled={questions.length === 0} onClick={() => setQuestions(suggestTimeByDifficulty(questions))}>Suggest by Difficulty</button>
                    </div>
                  </div>

                  {/* Proportional Visual Question Timeline */}
                  {questions.length > 0 && (
                    <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                        <strong>Visual Question Timeline</strong>
                        <span className="mono muted">{totalDurationMin}m total · {totalMarks} marks</span>
                      </div>
                      <div style={{ display: 'flex', gap: 4, height: 34, borderRadius: 8, overflow: 'hidden' }}>
                        {questions.map((q, i) => {
                          const pct = totalDurationMin > 0 ? Math.max(8, (q.timeLimitMin / totalDurationMin) * 100) : 100 / questions.length;
                          return (
                            <div
                              key={q.id}
                              style={{
                                flex: `${pct} 0 0`,
                                background: TIMELINE_COLORS[i % TIMELINE_COLORS.length],
                                color: '#fff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '0 4px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                              }}
                              title={`Q${i + 1}: ${q.title} — ${q.timeLimitMin}m, ${q.marks} marks`}
                            >
                              Q{i + 1} · {q.timeLimitMin}m
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Selected Questions Reorderable List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {questions.length === 0 ? (
                      <div className="empty-state">Zero questions selected yet. Add verified problems from the library below — or load a template!</div>
                    ) : (
                      questions.map((q, idx) => (
                        <div
                          key={q.id}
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
                          className="rm-task-row"
                          style={{ flexWrap: 'wrap' }}
                        >
                          <span className="lang-pill mono">Q{idx + 1}</span>
                          <div style={{ flex: 1, minWidth: 160 }}>
                            <strong style={{ fontSize: 13 }}>{q.title}</strong>
                            <span className="lang-pill" style={{ marginLeft: 6, fontSize: 10 }}>{q.difficulty}</span>
                          </div>
                          <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            Min: <input type="number" min={1} max={180} className="input mono" style={{ width: 58, padding: '3px 6px' }} value={q.timeLimitMin} onChange={(e) => setQuestions((p) => p.map((x, i) => (i === idx ? { ...x, timeLimitMin: Math.max(1, Number(e.target.value) || 1) } : x)))} />
                          </label>
                          <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            Marks: <input type="number" min={1} max={500} className="input mono" style={{ width: 58, padding: '3px 6px' }} value={q.marks} onChange={(e) => setQuestions((p) => p.map((x, i) => (i === idx ? { ...x, marks: Math.max(1, Number(e.target.value) || 1) } : x)))} />
                          </label>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button type="button" className="btn sm" onClick={() => moveQ(idx, -1)} aria-label="Move up"><ArrowUp size={12} /></button>
                            <button type="button" className="btn sm" onClick={() => moveQ(idx, 1)} aria-label="Move down"><ArrowDown size={12} /></button>
                            <button type="button" className="btn sm" onClick={() => addQuestion(q.problemId, true)} title="Duplicate"><Copy size={12} /></button>
                            <button type="button" className="btn sm danger-outline" onClick={() => setQuestions((p) => p.filter((_, i) => i !== idx))} aria-label="Remove"><Trash2 size={12} /></button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Searchable Public Library */}
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                    <div className="rm-explore-controls">
                      <div className="rm-search-box">
                        <Search size={13} className="muted" />
                        <input className="input" placeholder="Search coding problem library…" value={qSearch} onChange={(e) => setQSearch(e.target.value)} />
                      </div>
                      <select className="input" value={qDiff} onChange={(e) => setQDiff(e.target.value as typeof qDiff)}>
                        <option value="All">All Difficulties</option>
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                      <select className="input" value={qCat} onChange={(e) => setQCat(e.target.value)}>
                        {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                      {filteredBank.slice(0, 40).map((p) => {
                        const existingIdx = questions.findIndex((x) => x.problemId === p.id);
                        return (
                          <div key={p.id} className="rm-explore-card" style={{ padding: 10 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                              <span className="lang-pill" style={{ fontSize: 10 }}>{p.difficulty}</span>
                              <span className="mono muted" style={{ fontSize: 10.5 }}>{p.timeLimitMin}m</span>
                            </div>
                            <strong style={{ fontSize: 12.5, margin: '5px 0 3px' }}>{p.title}</strong>
                            <span className="muted" style={{ fontSize: 11, marginBottom: 6 }}>{p.category}</span>
                            <div style={{ display: 'flex', gap: 5, marginTop: 'auto' }}>
                              <button type="button" className="btn sm" onClick={() => setPreviewProblem(p)}><Eye size={11} /></button>
                              {existingIdx >= 0 ? (
                                <span className="chip-green" style={{ fontSize: 11, padding: '3px 8px' }}>✓ Added as Q{existingIdx + 1}</span>
                              ) : (
                                <button type="button" className="btn sm primary" onClick={() => addQuestion(p.id)}><Plus size={11} /> Add</button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* AI Question Idea Generator (Real /api/ai/generate-question) */}
                  <div className="vz2-card" style={{ padding: 12 }}>
                    <strong style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}><Sparkles size={14} /> AI Question Idea Generator (Review before using)</strong>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="Topic (e.g. Sliding Window, Graphs)" value={aiTopic} onChange={(e) => setAiTopic(e.target.value)} />
                      <select className="input" value={aiDiff} onChange={(e) => setAiDiff(e.target.value as typeof aiDiff)}>
                        <option value="Easy">Easy</option><option value="Medium">Medium</option><option value="Hard">Hard</option>
                      </select>
                      <input className="input" style={{ maxWidth: 150 }} placeholder="Role" value={aiRole} onChange={(e) => setAiRole(e.target.value)} />
                      <button type="button" className="btn sm primary" disabled={aiQBusy} onClick={handleGenerateAiIdea}>{aiQBusy ? 'Generating…' : 'Generate Idea'}</button>
                    </div>
                    {aiQErr && <div className="form-error" style={{ marginTop: 6 }}>{aiQErr}</div>}
                    {aiQDraft && <div className="ai-review-body" style={{ marginTop: 8, padding: 10, background: 'var(--surface-2)', borderRadius: 8 }}><MarkdownText text={aiQDraft} /></div>}
                  </div>
                </>
              )}

              {/* STEP 3: RULES & SECURITY */}
              {wizardStep === 3 && (
                <>
                  <h2 style={{ margin: 0, fontSize: 19 }}>Step 3 — Rules, Languages &amp; Integrity</h2>
                  <div>
                    <strong style={{ fontSize: 13, display: 'block', marginBottom: 6 }}>Allowed Programming Languages</strong>
                    <div className="filter-chips">
                      {(['javascript', 'python', 'java'] as Language[]).map((lang) => {
                        const on = settings.allowedLanguages.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            className={`filter-chip ${on ? 'active' : ''}`}
                            onClick={() =>
                              setSettings((s) => ({
                                ...s,
                                allowedLanguages: on ? s.allowedLanguages.filter((l) => l !== lang) : [...s.allowedLanguages, lang],
                              }))
                            }
                          >
                            {lang.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <label className="field">
                    <span>Results Visibility (Default: Personal Result Only for privacy)</span>
                    <select className="input" value={settings.resultsVisibility} onChange={(e) => setSettings((s) => ({ ...s, resultsVisibility: e.target.value as AssessmentSettings['resultsVisibility'] }))}>
                      <option value="personal_only">Personal Result Only (Recommended)</option>
                      <option value="full_leaderboard">Full Leaderboard</option>
                      <option value="anonymous">Anonymous Leaderboard</option>
                      <option value="hidden">Hidden Until Host Releases</option>
                    </select>
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                    <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={settings.allowSkip} onChange={(e) => setSettings((s) => ({ ...s, allowSkip: e.target.checked }))} /> Allow candidates to skip questions</label>
                    <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={settings.transferUnusedTime} onChange={(e) => setSettings((s) => ({ ...s, transferUnusedTime: e.target.checked }))} /> Transfer unused time from early submissions to the next question</label>
                    <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={settings.requireApproval} onChange={(e) => setSettings((s) => ({ ...s, requireApproval: e.target.checked }))} /> Require host approval in lobby before joining</label>
                    <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={settings.allowLateJoin} onChange={(e) => setSettings((s) => ({ ...s, allowLateJoin: e.target.checked }))} /> Allow late joining after start</label>
                    <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                      <input type="checkbox" checked={fullscreenConfirmed} onChange={(e) => { setFullscreenConfirmed(e.target.checked); if (!e.target.checked) setSettings((s) => ({ ...s, requireFullscreen: false, monitorVisibility: false })); }} />
                      Enable browser-supported fullscreen &amp; visibility monitoring controls (disclosed to candidates)
                    </label>
                    {fullscreenConfirmed && (
                      <div style={{ paddingLeft: 24, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={settings.requireFullscreen} onChange={(e) => setSettings((s) => ({ ...s, requireFullscreen: e.target.checked }))} /> Require fullscreen mode during active coding</label>
                        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={settings.monitorVisibility} onChange={(e) => setSettings((s) => ({ ...s, monitorVisibility: e.target.checked }))} /> Record tab visibility / focus change events</label>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* STEP 4: SMART SCHEDULING */}
              {wizardStep === 4 && (
                <>
                  <h2 style={{ margin: 0, fontSize: 19 }}>Step 4 — Schedule &amp; Start Method</h2>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
                    <button
                      type="button"
                      className={`roadmap-track-card ${startMode === 'immediate' ? 'active' : ''}`}
                      onClick={() => { setStartMode('immediate'); setSettings((s) => ({ ...s, autoStart: false })); }}
                    >
                      <strong>Create Lobby &amp; Start Manually</strong>
                      <span className="muted" style={{ fontSize: 11.5 }}>Open lobby immediately and launch when ready.</span>
                    </button>
                    <button
                      type="button"
                      className={`roadmap-track-card ${startMode === 'scheduled' && settings.autoStart ? 'active' : ''}`}
                      onClick={() => {
                        setStartMode('scheduled');
                        setScheduledDateTime((p) => p || defaultTomorrow10Local());
                        setSettings((s) => ({ ...s, autoStart: true }));
                      }}
                    >
                      <strong>Schedule Automatic Start</strong>
                      <span className="muted" style={{ fontSize: 11.5 }}>Server auto-starts at the scheduled UTC time.</span>
                    </button>
                    <button
                      type="button"
                      className={`roadmap-track-card ${startMode === 'scheduled' && !settings.autoStart ? 'active' : ''}`}
                      onClick={() => {
                        setStartMode('scheduled');
                        setScheduledDateTime((p) => p || defaultTomorrow10Local());
                        setSettings((s) => ({ ...s, autoStart: false }));
                      }}
                    >
                      <strong>Schedule Manual Start</strong>
                      <span className="muted" style={{ fontSize: 11.5 }}>Share scheduled time; host clicks Start Round.</span>
                    </button>
                  </div>

                  {startMode === 'scheduled' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="field-row">
                        <label className="field"><span>Assessment Date &amp; Start Time *</span><input type="datetime-local" className="input mono" value={scheduledDateTime} onChange={(e) => setScheduledDateTime(e.target.value)} /></label>
                        <div className="field"><span>Detected Timezone</span><div className="input" style={{ background: 'var(--surface-2)' }}>{formatTimezoneLabel(localTz)}</div></div>
                      </div>
                      {schedulePreview && (
                        <div className="rm-example-card" style={{ fontSize: 12.5 }}>
                          <strong>Final Schedule Preview</strong>
                          <p>Lobby opens: {schedulePreview.lobbyOpens} · Starts: {schedulePreview.startsAt} · Expected finish: {schedulePreview.expectedFinish} · Method: {settings.autoStart ? 'Automatic' : 'Manual'}</p>
                        </div>
                      )}
                      <div className="muted" style={{ fontSize: 11.5 }}>
                        Note: Scheduled jobs persist in SQLite and sweep every 10 seconds when the server is awake. On free-tier Render plans that sleep when idle, wake-up latency may briefly delay exact auto-start until an incoming request wakes the instance.
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* STEP 5: REVIEW & PUBLISH */}
              {wizardStep === 5 && (
                <>
                  <h2 style={{ margin: 0, fontSize: 19 }}>Step 5 — Preview &amp; Publish</h2>
                  <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Review blocking checks below, then publish your assessment lobby, save as a draft, or save as a reusable template.</p>
                  {issues.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {issues.map((iss) => (
                        <button
                          key={iss.id}
                          type="button"
                          className={`vz2-mycode-alert ${iss.level === 'warning' ? 'warn' : ''}`}
                          style={{ textAlign: 'left', cursor: 'pointer', borderColor: iss.level === 'error' ? '#f43f5e' : undefined }}
                          onClick={() => setWizardStep(iss.step)}
                        >
                          <AlertTriangle size={13} /> <strong>[{iss.level.toUpperCase()}]</strong> {iss.text} (click to edit Step {iss.step})
                        </button>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn primary lg" disabled={busy || blockingErrors.length > 0} onClick={() => handleCreate(false)}>
                      {busy ? 'Creating…' : startMode === 'scheduled' ? 'Schedule Assessment' : 'Create & Open Lobby'}
                    </button>
                    <button type="button" className="btn lg" disabled={busy} onClick={() => handleCreate(true)}>Save as Draft</button>
                    <button type="button" className="btn lg" disabled={busy} onClick={handleSaveTemplate}><BookmarkCheck size={14} /> Save as Template</button>
                  </div>
                </>
              )}

              {msg && <div className="form-error">{msg}</div>}

              {/* Persistent Wizard Footer Navigation */}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <button type="button" className="btn sm" disabled={wizardStep === 1} onClick={() => setWizardStep((s) => Math.max(1, s - 1) as WizardStep)}>
                  <ArrowLeft size={13} /> Back
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn sm" onClick={handleSaveLocalDraft}>Save Draft</button>
                  {wizardStep < 5 && (
                    <button type="button" className="btn sm primary" onClick={() => setWizardStep((s) => Math.min(5, s + 1) as WizardStep)}>
                      Continue <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* RIGHT: STICKY LIVE ASSESSMENT SUMMARY */}
            <aside className="history-card" style={{ padding: 18, position: 'sticky', top: 76, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
              <strong style={{ fontSize: 14.5 }}>Live Assessment Summary</strong>
              <div><strong>{title || 'Untitled Assessment'}</strong></div>
              <div className="rm-kpi-strip" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="rm-kpi"><strong>{questions.length}</strong><span>Questions</span></div>
                <div className="rm-kpi"><strong>{totalDurationMin}m</strong><span>Max Time</span></div>
                <div className="rm-kpi"><strong>{totalMarks}</strong><span>Total Marks</span></div>
                <div className="rm-kpi"><strong>{settings.passingPct}%</strong><span>Pass %</span></div>
              </div>
              <div style={{ fontSize: 12 }}>
                <strong>Difficulty Mix:</strong>{' '}
                <span style={{ color: '#10b981' }}>Easy {diffBreakdown.Easy}</span> ·{' '}
                <span style={{ color: '#f59e0b' }}>Med {diffBreakdown.Medium}</span> ·{' '}
                <span style={{ color: '#f43f5e' }}>Hard {diffBreakdown.Hard}</span>
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                Languages: {settings.allowedLanguages.join(', ').toUpperCase() || 'None'}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                Results: {settings.resultsVisibility.replace('_', ' ')}
              </div>
              {issues.length > 0 && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, fontSize: 12 }}>
                  <strong style={{ color: blockingErrors.length > 0 ? '#f43f5e' : '#f59e0b' }}>
                    {blockingErrors.length} error(s), {issues.length - blockingErrors.length} suggestion(s)
                  </strong>
                </div>
              )}
            </aside>
          </div>
        </main>

        {/* Problem Preview Modal (Zero hidden tests exposed!) */}
        {previewProblem && (
          <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setPreviewProblem(null)}>
            <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
              <div className="vz2-modal-head">
                <h3 style={{ margin: 0, fontSize: 17 }}>{previewProblem.title} ({previewProblem.difficulty})</h3>
                <button type="button" className="btn sm" onClick={() => setPreviewProblem(null)}><X size={14} /></button>
              </div>
              <div className="vz2-modal-body" style={{ fontSize: 13 }}>
                <p>{previewProblem.prompt}</p>
                <strong style={{ display: 'block', marginBottom: 4 }}>Constraints</strong>
                <ul className="rm-lesson-list">{previewProblem.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul>
              </div>
              <div className="vz2-modal-foot">
                <button type="button" className="btn sm" onClick={() => setPreviewProblem(null)}>Close</button>
                <button type="button" className="btn sm primary" onClick={() => { addQuestion(previewProblem.id); setPreviewProblem(null); }}>Add to Assessment</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // RENDER: ASSESSMENTS LANDING DASHBOARD
  // ============================================================
  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}><ArrowLeft size={14} /> Home</button>
          <div className="brand-icon"><Trophy size={18} /></div>
          <span className="brand-name">Assessments</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          <a href="#/join" className="btn sm"><Users size={13} /> Join Assessment</a>
          <button type="button" className="btn primary sm" onClick={() => setCreateChooserOpen(true)}>
            <Plus size={14} /> Create Assessment
          </button>
        </div>
      </header>

      <main className="home-main" style={{ maxWidth: 1240, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {toast && <div className="pc-toast" role="status">{toast}</div>}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28 }}>Assessments</h1>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>Create, schedule, monitor and evaluate multi-question coding assessments in one place.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn sm" onClick={() => setHubTab('templates')}>Browse Templates</button>
            <a href="#/join" className="btn sm">Join Assessment</a>
            <button type="button" className="btn primary sm" onClick={() => setCreateChooserOpen(true)}><Plus size={14} /> Create Assessment</button>
          </div>
        </div>

        {/* Restore Interrupted Local Draft Banner */}
        {localDraftBanner && (
          <div className="vz2-mycode-alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span>Unfinished local draft: <strong>{localDraftBanner.title}</strong> ({localDraftBanner.questions.length} Qs)</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn sm primary"
                onClick={() => {
                  setTitle(localDraftBanner.title);
                  setCompanyName(localDraftBanner.companyName);
                  setRoundName(localDraftBanner.roundName);
                  setInstructions(localDraftBanner.instructions);
                  setQuestions(localDraftBanner.questions);
                  setSettings(localDraftBanner.settings);
                  setStartMode(localDraftBanner.startMode);
                  setScheduledDateTime(localDraftBanner.scheduledDateTime);
                  setCreating(true);
                }}
              >
                Restore Draft
              </button>
              <button type="button" className="btn sm" onClick={() => { clearLocalWizardDraft(); setLocalDraftBanner(null); }}>Dismiss</button>
            </div>
          </div>
        )}

        {/* Compact Real Stats Strip */}
        <section className="rm-kpi-strip" aria-label="Assessment statistics">
          <div className="rm-kpi"><strong>{stats.total}</strong><span>Total Assessments</span></div>
          <div className="rm-kpi"><strong>{stats.scheduled}</strong><span>Scheduled</span></div>
          <div className="rm-kpi"><strong>{stats.live}</strong><span>Live</span></div>
          <div className="rm-kpi"><strong>{stats.completed}</strong><span>Completed</span></div>
          <div className="rm-kpi"><strong>{stats.participants}</strong><span>Participants</span></div>
        </section>

        {/* Navigation Tabs */}
        <nav className="pc-tabs" role="tablist" aria-label="Assessment sections">
          {([
            ['overview', 'Overview'],
            ['mine', `My Assessments (${list.length})`],
            ['scheduled', `Scheduled (${stats.scheduled})`],
            ['live', `Live (${stats.live})`],
            ['drafts', 'Drafts'],
            ['templates', `Templates (${BUILTIN_ASSESSMENT_TEMPLATES.length + templates.length})`],
            ['completed', `Completed (${stats.completed})`],
          ] as Array<[HubTab, string]>).map(([id, lbl]) => (
            <button key={id} type="button" role="tab" aria-selected={hubTab === id} className={`pc-tab ${hubTab === id ? 'active' : ''}`} onClick={() => setHubTab(id)}>
              {lbl}
            </button>
          ))}
        </nav>

        {/* TEMPLATES TAB */}
        {hubTab === 'templates' ? (
          <section className="history-card" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>Ready-to-Use &amp; Saved Templates</h2>
            <div className="rm-explore-grid">
              {templates.map((t) => (
                <article key={t.id} className="rm-explore-card">
                  <span className="lang-pill">Saved Template</span>
                  <strong style={{ margin: '6px 0 4px' }}>{t.name}</strong>
                  <span className="muted" style={{ fontSize: 12, marginBottom: 8 }}>{t.questions.length} Qs · {t.companyName || t.roundName}</span>
                  <button type="button" className="btn sm primary" onClick={() => applySavedTemplate(t)}>Use Template</button>
                </article>
              ))}
              {BUILTIN_ASSESSMENT_TEMPLATES.map((t) => (
                <article key={t.id} className="rm-explore-card">
                  <span className="lang-pill">{t.category}</span>
                  <strong style={{ margin: '6px 0 4px' }}>{t.name}</strong>
                  <p className="muted" style={{ margin: '0 0 8px', fontSize: 12 }}>{t.desc}</p>
                  <button type="button" className="btn sm primary" onClick={() => applyBuiltinTemplate(t)}>Customize &amp; Use</button>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section className="history-card" style={{ padding: 18 }}>
            <div className="rm-explore-controls">
              <div className="rm-search-box">
                <Search size={14} className="muted" />
                <input className="input" placeholder="Search assessments by title, code or organization…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select className="input" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
                <option value="newest">Sort: Newest</option>
                <option value="candidates">Sort: Most Participants</option>
                <option value="title">Sort: Title A–Z</option>
              </select>
            </div>

            {loadingList ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="cp-skeleton" style={{ height: 52 }} />
                <div className="cp-skeleton" style={{ height: 52 }} />
              </div>
            ) : filteredList.length === 0 ? (
              <div className="empty-state">No assessments match this view yet. Click <strong>Create Assessment</strong> or pick a template.</div>
            ) : (
              <div className="rm-explore-grid">
                {filteredList.map((a) => (
                  <article key={a.id} className="rm-explore-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                      <span className="cls-code-badge">{a.code}</span>
                      <span className={`cls-status-pill ${a.status === 'active' ? 'active' : a.status === 'ended' ? 'ended' : ''}`}>{a.status}</span>
                    </div>
                    <h3 style={{ margin: '8px 0 3px', fontSize: 16 }}>{a.title}</h3>
                    <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                      {a.companyName || a.roundName}
                      {a.scheduledStartAt && <><br /><Calendar size={11} style={{ verticalAlign: 'middle' }} /> {new Date(a.scheduledStartAt).toLocaleString()}</>}
                    </div>
                    <div className="mono muted" style={{ fontSize: 11.5, marginBottom: 10 }}>
                      {a.questionCount} Qs · {a.totalMaxDurationMin}m · {a.totalMarks} marks · {a.completedCount}/{a.participantCount} done
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
                      <button type="button" className="btn sm primary" onClick={() => onOpenHost(a.code)}>Open</button>
                      <button type="button" className="btn sm" onClick={() => copyInviteLink(a.code)}>
                        {copiedCode === a.code ? <Check size={12} /> : <Copy size={12} />} Invite
                      </button>
                      <button type="button" className="btn sm danger-outline" onClick={() => setDeleteTarget(a)} aria-label="Delete assessment"><Trash2 size={12} /></button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Candidate Attempt History */}
        {myHistory.length > 0 && (
          <section className="history-card" style={{ padding: 18 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 17 }}>My Assessments (Candidate History)</h2>
            <div className="rm-task-list">
              {myHistory.map((h) => (
                <div key={h.code} className="rm-task-row" onClick={() => onOpenCandidate(h.code)} style={{ cursor: 'pointer' }}>
                  <span className="cls-code-badge">{h.code}</span>
                  <div style={{ flex: 1 }}><strong>{h.title}</strong> <span className="muted">· {h.companyName}</span></div>
                  <span className="lang-pill">{h.status}</span>
                  <span className="mono">{h.totalScore}/{h.maxScore}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* 4-Option Create Assessment Chooser Modal */}
      {createChooserOpen && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setCreateChooserOpen(false)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="vz2-modal-head">
              <h3 style={{ margin: 0, fontSize: 18 }}>Create Assessment</h3>
              <button type="button" className="btn sm" onClick={() => setCreateChooserOpen(false)}><X size={14} /></button>
            </div>
            <div className="vz2-modal-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <button type="button" className="roadmap-track-card" onClick={openFreshScratch}>
                <strong>Start From Scratch</strong>
                <span className="muted" style={{ fontSize: 12 }}>Begins with zero questions — choose exactly what you need.</span>
              </button>
              <button type="button" className="roadmap-track-card" onClick={() => { setCreateChooserOpen(false); setHubTab('templates'); }}>
                <strong>Use a Template</strong>
                <span className="muted" style={{ fontSize: 12 }}>Pick from 11 role-based templates or your saved templates.</span>
              </button>
              <button type="button" className="roadmap-track-card" onClick={() => { openFreshScratch(); setWizardStep(2); }}>
                <strong>Generate With AI</strong>
                <span className="muted" style={{ fontSize: 12 }}>Open the question builder with AI Question Idea Generator.</span>
              </button>
              <button type="button" className="roadmap-track-card" onClick={() => applyBuiltinTemplate(BUILTIN_ASSESSMENT_TEMPLATES[0])}>
                <strong>Sample 3-Question Round</strong>
                <span className="muted" style={{ fontSize: 12 }}>Load the 90-minute sample (Two Sum, Longest Substring, LRU Cache).</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
