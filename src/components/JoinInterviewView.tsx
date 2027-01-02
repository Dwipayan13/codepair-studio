import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Link2,
  Lock,
  Mic,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { UserProfile, WorkspaceMode } from '../../shared/types';
import type { ThemeMode } from '../App';
import {
  DEMO_INTERVIEW_PREVIEW,
  clearRecentJoinedSession,
  getStatusBadgeMeta,
  loadRecentJoinedSessions,
  parseInvitationInput,
  recordRecentJoinedSession,
  validateJoinForm,
  type RecentJoinedSession,
  type ResolvedSessionPreview,
} from '../utils/joinHelpers';
import { AppShell } from './AppShell';

interface JoinInterviewViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  workspaceMode: WorkspaceMode;
  initialCode?: string;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  onCycleTheme: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenCommandPalette?: () => void;
  onJoinRoom: (code: string, displayName: string) => void;
  onOpenAssessmentCode: (code: string) => void;
  onOpenClassroomCode: (code: string) => void;
  onNavigate: {
    home: () => void;
    dashboard: () => void;
    problems: () => void;
    visualizer: () => void;
    sql: () => void;
    quiz: () => void;
    roadmap: () => void;
    aiInterview: () => void;
    coach: () => void;
    assessments: () => void;
    classroom: () => void;
    createHub: () => void;
    schedule: () => void;
    joinRoom: () => void;
  };
}

type JoinTab = 'code' | 'link' | 'upcoming' | 'rejoin';

interface CheckItem {
  id: string;
  label: string;
  state: 'idle' | 'checking' | 'ready' | 'failed' | 'optional' | 'unsupported';
  detail: string;
}

interface UpcomingItem {
  id: string;
  title: string;
  scheduledAt: string;
  durationMin: number;
  language: string;
  roomId?: string | null;
}

export const JoinInterviewView: React.FC<JoinInterviewViewProps> = ({
  user,
  theme,
  workspaceMode,
  initialCode,
  onSwitchWorkspace,
  onCycleTheme,
  onOpenAuth,
  onOpenCommandPalette,
  onJoinRoom,
  onOpenAssessmentCode,
  onOpenClassroomCode,
  onNavigate,
}) => {
  const [tab, setTab] = useState<JoinTab>('code');
  const [codeInput, setCodeInput] = useState(initialCode ?? '');
  const [linkInput, setLinkInput] = useState('');
  const [displayName, setDisplayName] = useState(() => user?.name ?? '');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolveErr, setResolveErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<ResolvedSessionPreview | null>(null);
  const [instructionsAck, setInstructionsAck] = useState(false);

  // Recent & Upcoming sessions
  const [recentSessions, setRecentSessions] = useState<RecentJoinedSession[]>(() => loadRecentJoinedSessions());
  const [upcoming, setUpcoming] = useState<UpcomingItem[]>([]);
  const [upcomingLoading, setUpcomingLoading] = useState(false);

  // Interactive Demo walkthrough (clearly labeled — ZERO server writes!)
  const [demoStep, setDemoStep] = useState<'off' | 'lobby' | 'countdown' | 'done'>('off');
  const [demoCount, setDemoCount] = useState(3);

  // Real Device Readiness state
  const [checks, setChecks] = useState<CheckItem[]>([
    { id: 'server', label: 'CodePair Server Connectivity', state: 'idle', detail: 'Not checked yet' },
    { id: 'storage', label: 'Browser Storage (Draft Recovery)', state: 'idle', detail: 'Not checked yet' },
    { id: 'fullscreen', label: 'Fullscreen API Support', state: 'idle', detail: 'Not checked yet' },
    { id: 'mic', label: 'Microphone (Optional)', state: 'optional', detail: 'Click Test Mic to check permission' },
    { id: 'cam', label: 'Camera (Optional)', state: 'optional', detail: 'Click Test Camera if required' },
  ]);
  const [showDevicePanel, setShowDevicePanel] = useState(false);

  const codeRef = useRef<HTMLInputElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (user?.name) setDisplayName((prev) => prev || user.name);
  }, [user?.name]);

  // Auto-resolve when user opens #/join?code=... directly
  useEffect(() => {
    if (initialCode && initialCode.trim().length >= 3) {
      setCodeInput(initialCode.trim());
      resolveCode(initialCode.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  // Load real upcoming scheduled sessions for signed-in users
  useEffect(() => {
    if (tab !== 'upcoming' || !user) return;
    setUpcomingLoading(true);
    fetch('/api/schedules', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.schedules)) setUpcoming(d.schedules as UpcomingItem[]);
      })
      .catch(() => {})
      .finally(() => setUpcomingLoading(false));
  }, [tab, user]);

  // Demo countdown animation
  useEffect(() => {
    if (demoStep !== 'countdown') return;
    if (demoCount <= 0) {
      setDemoStep('done');
      return;
    }
    const t = window.setTimeout(() => setDemoCount((c) => c - 1), 900);
    return () => window.clearTimeout(t);
  }, [demoStep, demoCount]);

  const resolveCode = async (rawCode: string) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setResolving(true);
    setResolveErr(null);
    setPreview(null);
    setInstructionsAck(false);
    try {
      const res = await fetch(`/api/join/resolve?code=${encodeURIComponent(rawCode.trim())}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.session) {
        setResolveErr(
          data.error || 'Could not locate an authorized session for this code. Please verify it with your host.'
        );
        return;
      }
      setPreview(data.session as ResolvedSessionPreview);
    } catch {
      setResolveErr('Unable to reach CodePair Studio server. Check your connection and retry.');
    } finally {
      setResolving(false);
      inFlightRef.current = false;
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateJoinForm(codeInput, displayName, true);
    setCodeError(check.errors.code ?? null);
    setNameError(check.errors.displayName ?? null);
    if (!check.valid) {
      if (check.errors.code) codeRef.current?.focus();
      else if (check.errors.displayName) nameRef.current?.focus();
      return;
    }
    const parsed = parseInvitationInput(check.cleanCode, window.location.origin);
    if (!parsed.ok) {
      setCodeError(parsed.error);
      codeRef.current?.focus();
      return;
    }
    await resolveCode(parsed.code);
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInvitationInput(linkInput, window.location.origin);
    if (!parsed.ok) {
      setLinkError(parsed.error);
      return;
    }
    setLinkError(null);
    setCodeInput(parsed.code);
    await resolveCode(parsed.code);
  };

  const enterResolvedSession = (session: ResolvedSessionPreview) => {
    if (session.isDemo && session.code === 'DEMO-PREVIEW') {
      setDemoCount(3);
      setDemoStep('lobby');
      return;
    }
    const finalName = displayName.trim() || user?.name || 'Guest';
    setRecentSessions(
      recordRecentJoinedSession({
        code: session.code,
        kind: session.kind,
        title: session.title,
        sessionTypeLabel: session.sessionTypeLabel,
        displayName: finalName,
        lastJoinedAt: new Date().toISOString(),
        targetRoute: session.targetRoute,
      })
    );
    if (session.kind === 'assessment') onOpenAssessmentCode(session.code);
    else if (session.kind === 'classroom') onOpenClassroomCode(session.code);
    else onJoinRoom(session.code, finalName);
  };

  const runReadinessChecks = async () => {
    setShowDevicePanel(true);
    setChecks((prev) => prev.map((c) => (c.id === 'server' ? { ...c, state: 'checking', detail: 'Pinging server…' } : c)));

    // 1. Actual server health check (NEVER trusts navigator.onLine alone!)
    let serverOk = false;
    try {
      const r = await fetch('/api/health');
      const d = r.ok ? await r.json() : null;
      serverOk = Boolean(d?.ok);
    } catch {
      serverOk = false;
    }

    // 2. Actual localStorage write/delete test
    let storageOk = false;
    try {
      localStorage.setItem('codepair:probe', '1');
      localStorage.removeItem('codepair:probe');
      storageOk = true;
    } catch {
      storageOk = false;
    }

    const fsOk = typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);

    setChecks((prev) =>
      prev.map((c) => {
        if (c.id === 'server') {
          return { ...c, state: serverOk ? 'ready' : 'failed', detail: serverOk ? 'Connected to backend API' : 'Server unreachable — retry' };
        }
        if (c.id === 'storage') {
          return { ...c, state: storageOk ? 'ready' : 'failed', detail: storageOk ? 'Local draft backup available' : 'Storage blocked by browser privacy settings' };
        }
        if (c.id === 'fullscreen') {
          return { ...c, state: fsOk ? 'ready' : 'unsupported', detail: fsOk ? 'Supported by this browser' : 'Fullscreen unavailable on this device' };
        }
        return c;
      })
    );
  };

  const testOptionalMedia = async (kind: 'mic' | 'cam') => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setChecks((p) => p.map((c) => (c.id === kind ? { ...c, state: 'unsupported', detail: 'Browser does not expose media devices' } : c)));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(kind === 'mic' ? { audio: true } : { video: true });
      stream.getTracks().forEach((t) => t.stop()); // Immediately release hardware tracks!
      setChecks((p) => p.map((c) => (c.id === kind ? { ...c, state: 'ready', detail: `${kind === 'mic' ? 'Microphone' : 'Camera'} accessible (released cleanly)` } : c)));
    } catch {
      setChecks((p) => p.map((c) => (c.id === kind ? { ...c, state: 'failed', detail: 'Permission denied — allow in browser address bar or continue without it' } : c)));
    }
  };

  const currentStep = !preview ? 1 : showDevicePanel ? 3 : 2;
  const blockedByStatus = preview && ['expired', 'cancelled'].includes(preview.status);
  const canProceed =
    Boolean(preview) &&
    !blockedByStatus &&
    (!preview?.requiresFullscreen || instructionsAck);

  return (
    <AppShell
      activePage="join"
      user={user}
      theme={theme}
      workspaceMode={workspaceMode}
      onSwitchWorkspace={onSwitchWorkspace}
      onCycleTheme={onCycleTheme}
      onOpenAuth={onOpenAuth}
      onOpenCommandPalette={onOpenCommandPalette}
      onNavigate={onNavigate}
    >
      <div className="rm-page" style={{ maxWidth: 980 }}>
        <header className="rm-header">
          <div>
            <h1 style={{ margin: 0, fontSize: 28 }}>Join an Interview</h1>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
              Enter your invitation code or link to join an interview, assessment, classroom, or examination.
            </p>
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setPreview(DEMO_INTERVIEW_PREVIEW);
              setResolveErr(null);
            }}
          >
            <Play size={13} /> Try Demo Interview
          </button>
        </header>

        {/* Simple 4-Step Progress Indicator */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
          {[
            [1, '1. Invitation'],
            [2, '2. Session Details'],
            [3, '3. Device Check'],
            [4, '4. Lobby / Entry'],
          ].map(([num, lbl]) => (
            <span
              key={num}
              className="lang-pill"
              style={{
                borderColor: currentStep === num ? 'var(--accent)' : undefined,
                color: currentStep >= Number(num) ? 'var(--text)' : 'var(--muted)',
                fontWeight: currentStep === num ? 700 : 500,
              }}
            >
              {lbl}
            </span>
          ))}
        </div>

        {/* 4 Primary Joining Tabs */}
        <nav className="pc-tabs" role="tablist" aria-label="Join options">
          {([
            ['code', 'Enter Room Code'],
            ['link', 'Paste Invitation Link'],
            ['upcoming', 'Upcoming Sessions'],
            ['rejoin', `Rejoin Session (${recentSessions.length})`],
          ] as Array<[JoinTab, string]>).map(([id, lbl]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`pc-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
              {lbl}
            </button>
          ))}
        </nav>

        {/* TAB 1: ENTER ROOM CODE */}
        {tab === 'code' && !preview && (
          <section className="history-card" style={{ padding: 22, maxWidth: 620 }}>
            <form onSubmit={handleCodeSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label className="field">
                <span>Interview or Exam Code *</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    ref={codeRef}
                    type="text"
                    className="input mono"
                    placeholder="e.g. DEMO42, ASM1234, CLS5678"
                    value={codeInput}
                    aria-invalid={Boolean(codeError)}
                    aria-describedby={codeError ? 'join-code-err' : undefined}
                    onChange={(e) => {
                      setCodeInput(e.target.value);
                      if (codeError) setCodeError(null);
                      if (resolveErr) setResolveErr(null);
                    }}
                    autoFocus
                  />
                  {codeInput && (
                    <button type="button" className="btn sm" onClick={() => { setCodeInput(''); setCodeError(null); }} aria-label="Clear code">
                      <X size={14} />
                    </button>
                  )}
                </div>
                {codeError && <span id="join-code-err" className="form-error" role="alert">{codeError}</span>}
              </label>

              <label className="field">
                <span>Display Name *</span>
                <input
                  ref={nameRef}
                  type="text"
                  className="input"
                  placeholder="Enter your name"
                  value={displayName}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? 'join-name-err' : undefined}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                />
                {nameError && <span id="join-name-err" className="form-error" role="alert">{nameError}</span>}
              </label>

              <div className="muted" style={{ fontSize: 12 }}>
                Your interviewer or instructor provides this code. Joining never creates a new room or turns you into a host.
              </div>

              {resolveErr && (
                <div className="vz2-mycode-alert warn" role="alert">
                  <AlertTriangle size={14} style={{ verticalAlign: 'middle' }} /> {resolveErr}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="submit" className="btn primary lg" disabled={resolving}>
                  {resolving ? <><RefreshCw size={14} /> Checking Invitation…</> : <>Continue to Interview <ArrowRight size={15} /></>}
                </button>
                <button type="button" className="btn sm" onClick={() => setTab('link')}><Link2 size={13} /> Paste Link Instead</button>
              </div>
            </form>
          </section>
        )}

        {/* TAB 2: PASTE INVITATION LINK */}
        {tab === 'link' && !preview && (
          <section className="history-card" style={{ padding: 22, maxWidth: 620 }}>
            <form onSubmit={handleLinkSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="field">
                <span>CodePair Studio Invitation Link</span>
                <input
                  type="url"
                  className="input"
                  placeholder="https://codepair-studio.onrender.com/#/assessments/ASM..."
                  value={linkInput}
                  onChange={(e) => { setLinkInput(e.target.value); if (linkError) setLinkError(null); }}
                />
                {linkError && <span className="form-error" role="alert">{linkError}</span>}
              </label>
              <div className="muted" style={{ fontSize: 12 }}>
                Only trusted CodePair Studio links are accepted. Host suffixes (<code>/host</code>) are stripped automatically for candidate safety.
              </div>
              {resolveErr && <div className="vz2-mycode-alert warn" role="alert">{resolveErr}</div>}
              <button type="submit" className="btn primary lg" disabled={resolving} style={{ alignSelf: 'flex-start' }}>
                {resolving ? 'Validating Link…' : 'Validate Invitation Link'}
              </button>
            </form>
          </section>
        )}

        {/* TAB 3: UPCOMING SESSIONS */}
        {tab === 'upcoming' && !preview && (
          <section className="history-card" style={{ padding: 20 }}>
            {!user ? (
              <div className="empty-state" style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
                <span>Sign in to view your scheduled interviews and invitations.</span>
                <button type="button" className="btn primary sm" onClick={() => onOpenAuth('login')}>Sign In</button>
              </div>
            ) : upcomingLoading ? (
              <div className="muted" style={{ padding: 16 }}>Loading scheduled sessions…</div>
            ) : upcoming.length === 0 ? (
              <div className="empty-state">No upcoming scheduled interviews found for your account.</div>
            ) : (
              <div className="rm-task-list">
                {upcoming.map((s) => (
                  <div key={s.id} className="rm-task-row" style={{ flexWrap: 'wrap' }}>
                    <Calendar size={15} style={{ color: 'var(--accent)' }} />
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <strong>{s.title}</strong>
                      <div className="muted" style={{ fontSize: 11.5 }}>
                        {new Date(s.scheduledAt).toLocaleString()} · {s.durationMin} min · {s.language}
                      </div>
                    </div>
                    {s.roomId ? (
                      <button type="button" className="btn sm primary" onClick={() => resolveCode(s.roomId!)}>Preview &amp; Join</button>
                    ) : (
                      <span className="lang-pill">Scheduled</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: REJOIN SESSION */}
        {tab === 'rejoin' && !preview && (
          <section className="history-card" style={{ padding: 20 }}>
            {recentSessions.length === 0 ? (
              <div className="empty-state">No recently joined sessions found on this browser.</div>
            ) : (
              <div className="rm-task-list">
                {recentSessions.map((r) => (
                  <div key={r.code} className="rm-task-row" style={{ flexWrap: 'wrap' }}>
                    <Users size={15} style={{ color: 'var(--accent)' }} />
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <strong>{r.title}</strong> <span className="mono muted" style={{ fontSize: 11.5 }}>({r.code})</span>
                      <div className="muted" style={{ fontSize: 11.5 }}>
                        {r.sessionTypeLabel} · Joined as {r.displayName} · {new Date(r.lastJoinedAt).toLocaleString()}
                      </div>
                    </div>
                    <button type="button" className="btn sm primary" onClick={() => { setDisplayName(r.displayName); resolveCode(r.code); }}>
                      <RotateCcw size={12} /> Resume
                    </button>
                    <button type="button" className="btn sm danger-outline" onClick={() => setRecentSessions(clearRecentJoinedSession(r.code))} aria-label="Remove from recent list">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* AUTHORITATIVE SESSION PREVIEW CARD (AFTER RESOLUTION) */}
        {preview && (
          <div style={{ display: 'grid', gridTemplateColumns: showDevicePanel ? 'minmax(0, 1.2fr) minmax(260px, 0.8fr)' : '1fr', gap: 16, alignItems: 'start' }}>
            <section className="history-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="lang-pill">{preview.sessionTypeLabel}</span>
                  <span className="lang-pill" style={{ color: getStatusBadgeMeta(preview.status).color }}>
                    ● {getStatusBadgeMeta(preview.status).label}
                  </span>
                  {preview.isDemo && <span className="lang-pill" style={{ color: '#f59e0b' }}>DEMO PREVIEW</span>}
                </div>
                <button type="button" className="btn sm" onClick={() => { setPreview(null); setDemoStep('off'); }}>
                  <ArrowLeft size={12} /> Edit Code
                </button>
              </div>

              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: 22 }}>{preview.title}</h2>
                <div className="muted" style={{ fontSize: 13 }}>
                  Code: <strong className="mono">{preview.code}</strong> · Host: {preview.hostName}
                  {preview.organization ? ` · ${preview.organization}` : ''}
                </div>
              </div>

              <div className="rm-kpi-strip">
                <div className="rm-kpi"><strong>{preview.durationMin}m</strong><span>Duration</span></div>
                <div className="rm-kpi"><strong>{preview.questionCount || '—'}</strong><span>Questions</span></div>
                <div className="rm-kpi"><strong>{preview.allowedLanguages.join(', ')}</strong><span>Languages</span></div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                <span className="lang-pill"><Lock size={11} /> {preview.requiresPassword ? 'Password Required' : 'No Password'}</span>
                <span className="lang-pill">{preview.requiresFullscreen ? 'Fullscreen Required' : 'Fullscreen Optional'}</span>
                <span className="lang-pill">{preview.requiresApproval ? 'Host Approval Required' : 'Direct Lobby Entry'}</span>
                <span className="lang-pill">{preview.lateJoinAllowed ? 'Late Entry Allowed' : 'No Late Entry'}</span>
              </div>

              {preview.scheduledStartAt && (
                <div className="muted" style={{ fontSize: 12.5 }}>
                  <Clock size={12} style={{ verticalAlign: 'middle' }} /> Scheduled Start: {new Date(preview.scheduledStartAt).toLocaleString()}
                </div>
              )}

              {preview.requiresFullscreen && !blockedByStatus && (
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <input type="checkbox" checked={instructionsAck} onChange={(e) => setInstructionsAck(e.target.checked)} />
                  I have read and understood the fullscreen &amp; examination rules.
                </label>
              )}

              {blockedByStatus && (
                <div className="vz2-mycode-alert warn">
                  <AlertTriangle size={14} /> This session is <strong>{preview.status}</strong> and cannot be entered right now.
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn sm" onClick={runReadinessChecks}>
                  <ShieldCheck size={14} /> Check My Device
                </button>
                <button type="button" className="btn primary lg" disabled={!canProceed} onClick={() => enterResolvedSession(preview)}>
                  {preview.isDemo ? 'Start Demo Lobby' : 'Continue to Lobby'} <ArrowRight size={15} />
                </button>
              </div>
            </section>

            {/* REAL DEVICE READINESS PANEL */}
            {showDevicePanel && (
              <aside className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 14 }}>Device Readiness</strong>
                  <button type="button" className="btn sm" onClick={runReadinessChecks}><RefreshCw size={12} /> Recheck</button>
                </div>
                {checks.map((c) => (
                  <div key={c.id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong>{c.label}</strong>
                      <span style={{ color: c.state === 'ready' ? 'var(--ok)' : c.state === 'failed' ? '#f43f5e' : 'var(--muted)' }}>
                        {c.state === 'ready' ? 'Ready' : c.state === 'checking' ? 'Checking…' : c.state === 'failed' ? 'Failed' : c.state === 'unsupported' ? 'Unsupported' : 'Optional'}
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{c.detail}</div>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn sm" onClick={() => testOptionalMedia('mic')}><Mic size={12} /> Test Mic</button>
                  <button type="button" className="btn sm" onClick={() => testOptionalMedia('cam')}><Camera size={12} /> Test Cam</button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      if ('speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                        window.speechSynthesis.speak(new SpeechSynthesisUtterance('Speaker test passed.'));
                      }
                    }}
                  >
                    <Volume2 size={12} /> Test Speaker
                  </button>
                </div>
              </aside>
            )}
          </div>
        )}

        {/* INTERACTIVE DEMO LOBBY MODAL (CLEARLY LABELED, ZERO SERVER WRITES!) */}
        {demoStep !== 'off' && (
          <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setDemoStep('off')}>
            <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
              <div className="vz2-modal-head">
                <h3 style={{ margin: 0, fontSize: 17 }}>Demo Waiting Lobby (Not Real)</h3>
                <button type="button" className="btn sm" onClick={() => setDemoStep('off')}><X size={14} /></button>
              </div>
              <div className="vz2-modal-body" style={{ fontSize: 13.5, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {demoStep === 'lobby' && (
                  <>
                    <div className="lang-pill" style={{ alignSelf: 'center', color: '#f59e0b' }}>DEMO ONLY · No room created</div>
                    <p style={{ margin: 0 }}>This simulates the candidate waiting lobby before a host starts the synchronized round.</p>
                    <button type="button" className="btn primary" onClick={() => { setDemoCount(3); setDemoStep('countdown'); }}>I&apos;m Ready — Preview Countdown</button>
                  </>
                )}
                {demoStep === 'countdown' && (
                  <>
                    <div style={{ fontSize: 48, fontWeight: 800, color: 'var(--accent)' }}>{demoCount || 'GO!'}</div>
                    <div className="muted">Synchronized start animation preview…</div>
                  </>
                )}
                {demoStep === 'done' && (
                  <>
                    <CheckCircle2 size={36} style={{ color: 'var(--ok)', alignSelf: 'center' }} />
                    <strong>Demo Walkthrough Complete!</strong>
                    <div className="muted">Zero rooms created, zero official submissions saved.</div>
                    <button type="button" className="btn sm" onClick={() => setDemoStep('off')}>Close Demo</button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};
