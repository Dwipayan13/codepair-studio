import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  Calendar,
  Code2,
  Database,
  FileText,
  LayoutDashboard,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { AppShell } from './AppShell';
import { HeroPreview } from './HeroPreview';
import { ROOM_TYPES, type RoomCreationPrefill } from '../data/roomCapabilities';
import {
  DAILY_EVENT_NAME,
  formatCountdownHuman,
  getDailyProblem,
  getMsUntilNextDaily,
  getUtcDayKey,
  isDailyCompletedLocally,
  markDailyOpened,
} from '../utils/dailyChallenge';
import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import {
  Language,
  RoomSummary,
  UserProfile,
  VERDICT_META,
  WorkspaceMode,
} from '../../shared/types';
import { getAllStoredKeys, getStoredKey, type ThemeMode } from '../App';
import { ConfirmDialog } from './ConfirmDialog';
import type { ProblemCenterTab } from './ProblemCenterView';

interface HomeViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  onCycleTheme: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenDashboard: () => void;
  onOpenVisualizer: () => void;
  onOpenPractice: () => void;
  onOpenProblems: (tab?: ProblemCenterTab) => void;
  onOpenSoloPractice: (problemId: string) => void;
  onOpenSchedule: () => void;
  onOpenSql: () => void;
  onOpenAiInterview: () => void;
  onOpenClassroom?: (prefill?: RoomCreationPrefill) => void;
  onOpenClassroomCode?: (code: string) => void;
  onOpenAssessments?: (prefill?: RoomCreationPrefill) => void;
  onOpenAssessmentCode?: (code: string) => void;
  onOpenCreateHub?: () => void;
  onOpenRoadmap?: () => void;
  onCreateRoom: (payload: {
    title: string;
    candidateName: string;
    interviewerName: string;
    problemId: string;
    language: Language;
    durationMin: number;
    roomPassword?: string;
    expiresInHours?: number;
  }) => Promise<void>;
  onJoinRoom: (roomId: string, name: string) => void;
  onOpenRoom: (roomId: string) => void;
  onLaunchCreatedRoom: (roomId: string, interviewerKey: string) => void;
}

function formatDurationShort(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  theme,
  workspaceMode,
  onSwitchWorkspace,
  onCycleTheme,
  onOpenAuth,
  onOpenDashboard,
  onOpenVisualizer,
  onOpenPractice,
  onOpenProblems,
  onOpenSoloPractice,
  onOpenSchedule,
  onOpenSql,
  onOpenAiInterview,
  onOpenClassroom,
  onOpenClassroomCode,
  onOpenAssessments,
  onOpenAssessmentCode,
  onOpenCreateHub,
  onOpenRoadmap,
  onJoinRoom,
  onOpenRoom,
}) => {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  // Join room form
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');

  const [onboardDismissed, setOnboardDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('codepair:v3-onboard-done') === '1';
    } catch {
      return false;
    }
  });
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [, setDailySyncRev] = useState(0);

  useEffect(() => {
    const onDaily = () => setDailySyncRev((v) => v + 1);
    window.addEventListener(DAILY_EVENT_NAME, onDaily);
    window.addEventListener('storage', onDaily);
    window.addEventListener('focus', onDaily);
    const id = window.setInterval(onDaily, 60_000);
    return () => {
      window.removeEventListener(DAILY_EVENT_NAME, onDaily);
      window.removeEventListener('storage', onDaily);
      window.removeEventListener('focus', onDaily);
      window.clearInterval(id);
    };
  }, []);

  // Confirmation modal for deletion
  const [deleteTarget, setDeleteTarget] = useState<RoomSummary | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    if (user?.name) {
      setJoinName((prev) => prev || user.name);
    }
  }, [user?.name]);

  const loadRooms = async () => {
    setRoomsError(null);
    try {
      const res = await fetch('/api/rooms', {
        credentials: 'include',
        headers: {
          'x-owned-keys': JSON.stringify(getAllStoredKeys()),
        },
      });
      if (!res.ok) throw new Error('Failed to load rooms');
      const data = await res.json();
      setRooms(data.rooms ?? []);
    } catch {
      setRoomsError('Could not load interview history. Please retry.');
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    loadRooms();
    if (user) {
      fetch('/api/dashboard', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.stats) {
            setSolvedIds(d.stats.solvedIds ?? []);
          }
        })
        .catch(() => {});
    } else {
      setSolvedIds([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    if (cleaned.startsWith('CLS') && onOpenClassroomCode) {
      onOpenClassroomCode(cleaned);
      return;
    }
    if (cleaned.startsWith('ASM') && onOpenAssessmentCode) {
      onOpenAssessmentCode(cleaned);
      return;
    }
    onJoinRoom(cleaned, joinName.trim() || user?.name || 'Guest');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    const key = getStoredKey(id) ?? '';
    const res = await fetch(`/api/rooms/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: key ? { 'x-interviewer-key': key } : undefined,
    });
    setDeleteTarget(null);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Unable to delete room.');
      return;
    }
    setRooms((prev) => prev.filter((r) => r.id !== id));
    showToast(`Deleted room ${id}`);
  };

  const sampleRooms = rooms.filter((r) => r.isSample);
  const myRooms = rooms.filter((r) => !r.isSample);
  const isCandidateMode = workspaceMode === 'candidate';
  const lastSoloProblemId = (() => {
    try {
      const saved = localStorage.getItem('codepair:lastSoloProblem');
      if (saved && PROBLEM_BANK.some((p) => p.id === saved)) return saved;
    } catch {
      // ignore
    }
    return null;
  })();
  const lastSoloProblem = lastSoloProblemId ? findProblem(lastSoloProblemId) : null;

  const dismissOnboarding = (cb?: () => void) => {
    setOnboardDismissed(true);
    try {
      localStorage.setItem('codepair:v3-onboard-done', '1');
    } catch {
      // ignore
    }
    cb?.();
  };

  return (
    <AppShell
      activePage="home"
      user={user}
      theme={theme}
      workspaceMode={workspaceMode}
      onSwitchWorkspace={onSwitchWorkspace}
      onCycleTheme={onCycleTheme}
      onOpenAuth={onOpenAuth}
      dailySolvedIds={solvedIds}
      onDailyChallengeClick={() => {
        const el = document.getElementById('daily-challenge');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.remove('daily-card-pulse');
          void el.offsetWidth;
          el.classList.add('daily-card-pulse');
          window.setTimeout(() => el.classList.remove('daily-card-pulse'), 2400);
        }
      }}
      onNavigate={{
        home: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
        dashboard: onOpenDashboard,
        problems: () => onOpenProblems('all'),
        visualizer: onOpenVisualizer,
        sql: onOpenSql,
        quiz: onOpenPractice,
        roadmap: () => (onOpenRoadmap ? onOpenRoadmap() : onOpenDashboard()),
        aiInterview: onOpenAiInterview,
        coach: onOpenAiInterview,
        assessments: () => (onOpenAssessments ? onOpenAssessments() : onOpenSchedule()),
        classroom: () => (onOpenClassroom ? onOpenClassroom() : onOpenSchedule()),
        createHub: () => (onOpenCreateHub ? onOpenCreateHub() : document.getElementById('create-room-form')?.scrollIntoView({ behavior: 'smooth' })),
        schedule: onOpenSchedule,
        joinRoom: () => document.getElementById('join-room-code')?.focus(),
      }}
    >
      <div className="home-main" style={{ padding: 0, maxWidth: 'none' }}>
        {/* 3.0 Hero + Live Interactive Product Preview */}
        <section className="v3-hero">
          <div className="hero-copy">
            <div className="hero-badge">
              <Sparkles size={13} />
              {user
                ? `${isCandidateMode ? 'Candidate' : 'Interviewer'} Workspace`
                : 'CodePair Studio · Learn, Practice & Interview'}
            </div>
            <h1 className="v3-hero-h1">
              {user ? (
                <>
                  Welcome back, {user.name.split(' ')[0]}.
                  <br />
                  <span className="grad-text">Ready to continue?</span>
                </>
              ) : (
                <>
                  Learn. Practice.
                  <br />
                  <span className="grad-text">Interview.</span>
                </>
              )}
            </h1>
            <p className="v3-hero-sub">
              Build your coding skills, visualize 70+ DSA and CS algorithms, prepare with AI, and
              run real technical interviews in one connected workspace.
            </p>

            <div className="hero-cta-row">
              <button
                type="button"
                className="btn primary lg"
                onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}
              >
                <Code2 size={15} /> {lastSoloProblem ? 'Resume Practice' : 'Start Practicing'}
              </button>
              <button
                type="button"
                className="btn lg"
                onClick={() => {
                  onSwitchWorkspace('interviewer');
                  if (onOpenCreateHub) onOpenCreateHub();
                  else window.setTimeout(() => document.getElementById('create-room-form')?.scrollIntoView({ behavior: 'smooth' }), 80);
                }}
              >
                <Plus size={15} /> Host Interview
              </button>
              <button
                type="button"
                className="btn lg"
                onClick={() => document.getElementById('join-room-code')?.focus()}
              >
                <Users size={15} /> Join with a Code
              </button>
            </div>

            {/* Compact Join Existing Room */}
            <form onSubmit={handleJoin} className="join-card" style={{ marginTop: 14 }}>
              <div className="join-title">
                <Users size={14} /> Have an interview or exam code?
              </div>
              <div className="join-row">
                <input
                  id="join-room-code"
                  type="text"
                  placeholder="Room code (e.g. DEMO42)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={10}
                  className="input mono"
                  aria-label="Room code"
                />
                <input
                  type="text"
                  placeholder="Your display name"
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  className="input"
                  aria-label="Display name"
                />
                <button type="submit" className="btn">
                  Join <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Live Interactive Preview */}
          <HeroPreview
            onStartPractice={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}
            onOpenVisualizer={onOpenVisualizer}
            onOpenAi={onOpenAiInterview}
          />
        </section>

        {/* Optional First-Time Onboarding Goal Selector */}
        {!onboardDismissed && (
          <section className="v3-onboard-card" aria-label="Quick start goal picker">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ fontSize: 15 }}>What brings you to CodePair Studio?</strong>
                <span className="muted" style={{ marginLeft: 8, fontSize: 12.5 }}>Pick a starting path (you can switch anytime).</span>
              </div>
              <button type="button" className="btn sm" onClick={() => dismissOnboarding()}>Dismiss</button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => dismissOnboarding(() => onOpenSoloPractice(PROBLEM_BANK[0].id))}>Practice Coding</button>
              <button type="button" className="btn sm" onClick={() => dismissOnboarding(onOpenVisualizer)}>Visualize Algorithms</button>
              <button type="button" className="btn sm" onClick={() => dismissOnboarding(onOpenAiInterview)}>AI Mock Interview</button>
              <button type="button" className="btn sm" onClick={() => dismissOnboarding(onOpenSql)}>Learn SQL</button>
              <button type="button" className="btn sm" onClick={() => dismissOnboarding(() => { onSwitchWorkspace('interviewer'); onOpenCreateHub?.(); })}>Host Interviews / Exams</button>
            </div>
          </section>
        )}

        {/* Interviewer Workspace Priority #1: Host section ABOVE learning/practice cards */}
        {!isCandidateMode && (
          <section id="create-room-form" style={{ margin: '18px 0 8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 22 }}>What would you like to host today?</h2>
                <p className="muted" style={{ margin: '3px 0 0', fontSize: 13.5 }}>
                  Choose the right experience for your interview, assessment, classroom or coding competition.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn sm" onClick={() => onOpenCreateHub?.()}>
                  Help Me Decide
                </button>
                <button type="button" className="btn sm primary" onClick={() => onOpenCreateHub?.()}>
                  Open Creation Center <ArrowRight size={13} />
                </button>
              </div>
            </div>
            <div className="v3-room-grid">
              {ROOM_TYPES.map((r) => (
                <div key={r.id} className="v3-room-card" style={{ borderTopColor: r.accent, padding: 15 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 14.5 }}>{r.name}</strong>
                    <span className="lang-pill" style={{ fontSize: 10.5, color: r.accent }}>{r.badge}</span>
                  </div>
                  <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45 }}>{r.shortDesc}</p>
                  <div style={{ fontSize: 11.5, color: 'var(--dim)' }}>{r.capacityLabel}</div>
                  <button
                    type="button"
                    className="btn sm"
                    style={{ marginTop: 'auto' }}
                    onClick={() => {
                      const directPrefill: RoomCreationPrefill = {
                        roomType: r.id,
                        source: 'direct',
                        title: r.name,
                        startMode: 'immediate',
                        maxCandidates: r.id === 'one-to-one' || r.id === 'quick' ? 1 : 50,
                        questionIds:
                          r.id === 'assessment' || r.id === 'contest'
                            ? ['two-sum', 'longest-unique-substring', 'lru-cache']
                            : ['two-sum'],
                        appliedNotes: [],
                      };
                      if (r.id === 'assessment' || r.id === 'contest') onOpenAssessments?.(directPrefill);
                      else if (r.id === 'proctored' || r.id === 'teaching') onOpenClassroom?.(directPrefill);
                      else onOpenCreateHub?.();
                    }}
                  >
                    {r.cta} <ArrowRight size={12} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Feature Accent Quick Launch Cards */}
        <section className="v3-quick-grid" aria-label="Explore platform features" style={{ margin: '18px 0 8px' }}>
          <button type="button" className="v3-feat-card" onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}>
            <div className="v3-feat-icon" style={{ background: 'rgba(59,130,246,0.14)', color: 'var(--feat-practice)' }}><Code2 size={17} /></div>
            <strong>Coding Practice</strong>
            <span>{PROBLEM_BANK.length} DSA problems with JS &amp; Python tests.</span>
          </button>
          <button type="button" className="v3-feat-card" onClick={onOpenVisualizer}>
            <div className="v3-feat-icon" style={{ background: 'rgba(16,185,129,0.14)', color: 'var(--feat-viz)' }}><Activity size={17} /></div>
            <strong>Algorithm Visualizer</strong>
            <span>70+ DSA, Pathfinding, OS/DBMS/Net &amp; My Code labs.</span>
          </button>
          <button type="button" className="v3-feat-card" onClick={onOpenAiInterview}>
            <div className="v3-feat-icon" style={{ background: 'rgba(139,92,246,0.14)', color: 'var(--feat-ai)' }}><Bot size={17} /></div>
            <strong>AI Mock Interview</strong>
            <span>8 interview modes, voice input &amp; STAR Coach.</span>
          </button>
          <button type="button" className="v3-feat-card" onClick={onOpenSql}>
            <div className="v3-feat-icon" style={{ background: 'rgba(6,182,212,0.14)', color: 'var(--feat-sql)' }}><Database size={17} /></div>
            <strong>SQL Lab</strong>
            <span>28 challenges across 5 in-browser SQLite datasets.</span>
          </button>
          <button type="button" className="v3-feat-card" onClick={onOpenPractice}>
            <div className="v3-feat-icon" style={{ background: 'rgba(249,115,22,0.14)', color: 'var(--feat-quiz)' }}><BookOpen size={17} /></div>
            <strong>Quiz</strong>
            <span>80 CS, DBMS, OS &amp; aptitude MCQs with review.</span>
          </button>
          <button type="button" className="v3-feat-card" onClick={onOpenDashboard}>
            <div className="v3-feat-icon" style={{ background: 'rgba(245,158,11,0.14)', color: 'var(--feat-dash)' }}><LayoutDashboard size={17} /></div>
            <strong>Progress Dashboard</strong>
            <span>Real streaks, activity heatmap &amp; AI study plans.</span>
          </button>
          <button type="button" className="v3-feat-card" onClick={onOpenSchedule}>
            <div className="v3-feat-icon" style={{ background: 'rgba(244,63,94,0.14)', color: 'var(--feat-schedule)' }}><Calendar size={17} /></div>
            <strong>Schedule &amp; Calendar</strong>
            <span>Plan interviews &amp; auto-start assessments.</span>
          </button>
          <button type="button" className="v3-feat-card" onClick={() => (onOpenAssessments ? onOpenAssessments() : onOpenSchedule())}>
            <div className="v3-feat-icon" style={{ background: 'rgba(99,102,241,0.14)', color: 'var(--feat-interview)' }}><Users size={17} /></div>
            <strong>Assessments &amp; Rooms</strong>
            <span>Multi-question exams &amp; isolated classrooms.</span>
          </button>
        </section>

        {/* Candidate Quick Hub: Assessments & Learning Progress (mirrors Interviewer dual bar without changing navbar!) */}
        {isCandidateMode && (
          <section className="home-section interviewer-dual-bar">
            <div className="dual-hub-card">
              <div className="create-head">
                <h3>Assessments &amp; Live Interviews</h3>
                <span className="activity-pill">Direct Join</span>
              </div>
              <p className="solo-launch-desc">
                View your active and completed timed assessments, join an exam lobby, or check upcoming scheduled interviews.
              </p>
              <div className="dual-hub-actions">
                <button type="button" className="btn sm primary" onClick={() => onOpenAssessments?.()}>
                  My Assessments
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => document.querySelector<HTMLInputElement>('input[aria-label="Room code"]')?.focus()}
                >
                  Join with Code
                </button>
                <button type="button" className="btn sm" onClick={() => onOpenClassroom?.()}>
                  Classroom Exams
                </button>
                <button type="button" className="btn sm" onClick={onOpenSchedule}>
                  Upcoming Interviews
                </button>
              </div>
            </div>
            <div className="dual-hub-card">
              <div className="create-head">
                <h3>Learning Progress &amp; Roadmaps</h3>
                <span className="chip-green">11 Tracks</span>
              </div>
              <p className="solo-launch-desc">
                Follow structured placement roadmaps, review your activity heatmap &amp; weak topics, and practice independently.
              </p>
              <div className="dual-hub-actions">
                <button type="button" className="btn sm primary" onClick={() => onOpenRoadmap?.()}>
                  Learning Roadmaps
                </button>
                <button type="button" className="btn sm" onClick={onOpenDashboard}>
                  Dashboard
                </button>
                <button type="button" className="btn sm" onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}>
                  Practice
                </button>
                <button type="button" className="btn sm" onClick={onOpenAiInterview}>
                  AI Interview
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Two-Section Interviewer Quick Access: (A) My Personal Practice | (B) Interview Management */}
        {!isCandidateMode && (
          <section className="home-section interviewer-dual-bar">
            <div className="dual-hub-card">
              <div className="create-head">
                <h3>Section A — My Personal Practice</h3>
                <span className="activity-pill">No Room Created</span>
              </div>
              <p className="solo-launch-desc">
                Practice privately without changing your account role or creating an interview room.
              </p>
              <div className="dual-hub-actions">
                <button type="button" className="btn sm primary" onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}>
                  {lastSoloProblem ? `Resume: ${lastSoloProblem.title}` : 'Practice'}
                </button>
                <button type="button" className="btn sm" onClick={onOpenAiInterview}>AI Mock Interview</button>
                <button type="button" className="btn sm" onClick={onOpenSql}>SQL Lab</button>
                <button type="button" className="btn sm" onClick={onOpenPractice}>Quiz</button>
                <button type="button" className="btn sm" onClick={onOpenVisualizer}>Visualizer</button>
              </div>
            </div>
            <div className="dual-hub-card">
              <div className="create-head">
                <h3>Section B — Interview Management</h3>
                <span className="account-role-pill">Interviewer Tools</span>
              </div>
              <p className="solo-launch-desc">
                Intentionally host live rooms, schedule sessions, prepare private questions, and review reports.
              </p>
              <div className="dual-hub-actions">
                <button type="button" className="btn sm primary" onClick={() => onOpenCreateHub?.()}>
                  + Create Room / Exam
                </button>
                <button type="button" className="btn sm" onClick={() => onOpenAssessments?.()}>
                  Timed Assessment (Multi-Q)
                </button>
                <button type="button" className="btn sm" onClick={() => onOpenClassroom?.()}>
                  Classroom / Proctored Exam
                </button>
                <button type="button" className="btn sm" onClick={() => document.getElementById('create-room-form')?.scrollIntoView({ behavior: 'smooth' })}>
                  1-to-1 Interview Room
                </button>
                <button type="button" className="btn sm" onClick={onOpenSchedule}>Schedule Interview</button>
                <button type="button" className="btn sm" onClick={() => onOpenProblems('private')}>
                  My Question Bank
                </button>
                <button type="button" className="btn sm" onClick={() => document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' })}>
                  Interview Reports
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Compact Daily Challenge + Single Problem Center Shortcut */}
        <section className="home-section">
          {(() => {
            const nowMs = Date.now();
            const dayKey = getUtcDayKey(nowMs);
            const daily = getDailyProblem(nowMs);
            const dailyDone =
              solvedIds.includes(daily.id) || isDailyCompletedLocally(daily.id, dayKey);
            const nextIn = formatCountdownHuman(getMsUntilNextDaily(nowMs));
            return (
              <div
                id="daily-challenge"
                className="history-card daily-challenge-card"
                style={{
                  padding: 16,
                  marginBottom: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  scrollMarginTop: 84,
                  ...(dailyDone ? { borderColor: 'rgba(16, 185, 129, 0.45)' } : {}),
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span className="chip-green">{dailyDone ? 'Completed' : 'Daily Challenge'}</span>
                  <strong>{daily.title}</strong>
                  <span className={`diff-badge ${daily.difficulty.toLowerCase()}`}>{daily.difficulty}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {daily.category} • ~{daily.timeLimitMin}m
                    {dailyDone ? ` • Next in ${nextIn}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className={dailyDone ? 'btn sm' : 'btn primary sm'}
                  onClick={() => {
                    markDailyOpened(dayKey);
                    onOpenSoloPractice(daily.id);
                  }}
                >
                  {dailyDone ? 'See the code' : 'Solve Daily Challenge'} <ArrowRight size={13} />
                </button>
              </div>
            );
          })()}
          <div
            className="history-card"
            style={{
              padding: 18,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <strong style={{ fontSize: 15.5 }}>Problem Center ({PROBLEM_BANK.length} Challenges)</strong>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                Browse the full library, track Easy/Medium/Hard progress, manage collections, and access your private question bank in one dedicated workspace.
              </p>
            </div>
            <button type="button" className="btn primary sm" onClick={() => onOpenProblems('all')}>
              Explore All Problems <ArrowRight size={13} />
            </button>
          </div>
        </section>

        {/* Sample Scorecards (Clearly separated from real user sessions) */}
        {sampleRooms.length > 0 && (
          <section id="samples" className="home-section">
            <div className="section-head">
              <div>
                <h2>Sample Scorecards (Demo Data)</h2>
                <p>Explore read-only example evaluations to see how finished interviews and feedback reports look.</p>
              </div>
            </div>
            <div className="sample-grid">
              {sampleRooms.map((r) => {
                const vm = VERDICT_META[r.verdict] ?? VERDICT_META.pending;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="sample-card"
                    onClick={() => onOpenRoom(r.id)}
                  >
                    <div className="sample-top">
                      <span className="sample-badge">Sample Demo</span>
                      <span className="verdict-pill" style={{ color: vm.color, background: vm.bg }}>
                        {vm.label}
                      </span>
                    </div>
                    <h3>{r.title.replace(/^Sample:\s*/i, '')}</h3>
                    <div className="sample-meta">
                      <span>{r.problemTitle}</span>
                      <span>•</span>
                      <span className="mono">{r.language}</span>
                      <span>•</span>
                      <span className="mono">{formatDurationShort(r.actualDurationSec)}</span>
                      <span>•</span>
                      <strong className="mono">
                        {r.averageScore !== null ? `${r.averageScore.toFixed(1)}/5` : '—'}
                      </strong>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Private User Interview History (Always shown in Interviewer mode; shown in Candidate mode only when rooms exist) */}
        {(!isCandidateMode || myRooms.length > 0) && (
        <section id="history" className="home-section">
          <div className="section-head">
            <div>
              <h2>Your Private Interview Sessions</h2>
              <p>
                {user
                  ? `Showing rooms owned by ${user.name}.`
                  : 'Only rooms created from this browser are shown here. Sign in to sync ownership across devices.'}
              </p>
            </div>
          </div>

          <div className="history-card">
            {loadingRooms ? (
              <div className="history-empty">Loading your sessions...</div>
            ) : roomsError ? (
              <div className="history-empty">
                {roomsError}{' '}
                <button type="button" className="btn sm" onClick={loadRooms}>
                  Retry
                </button>
              </div>
            ) : myRooms.length === 0 ? (
              <div className="history-empty">
                You have no private interview rooms yet. Create one above to get started.
              </div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>Room</th>
                      <th>Session &amp; Problem</th>
                      <th>Lang</th>
                      <th>Duration</th>
                      <th>Verdict</th>
                      <th>Score</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {myRooms.map((r) => {
                      const vm = VERDICT_META[r.verdict] ?? VERDICT_META.pending;
                      return (
                        <tr key={r.id} onClick={() => onOpenRoom(r.id)}>
                          <td>
                            <span className="room-code">{r.id}</span>
                          </td>
                          <td>
                            <div className="cell-title">{r.title}</div>
                            <div className="cell-sub">{r.problemTitle}</div>
                          </td>
                          <td>
                            <span className="lang-pill">{r.language}</span>
                          </td>
                          <td className="mono">
                            {r.status === 'completed'
                              ? formatDurationShort(r.actualDurationSec)
                              : 'Active'}
                          </td>
                          <td>
                            <span
                              className="verdict-pill"
                              style={{ color: vm.color, background: vm.bg }}
                            >
                              {vm.label}
                            </span>
                          </td>
                          <td className="mono">
                            {r.averageScore !== null ? `${r.averageScore.toFixed(1)}/5` : '—'}
                          </td>
                          <td>
                            <span className={`status-dot ${r.status}`}>{r.status}</span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="icon-pill danger"
                              title="Delete room"
                              aria-label={`Delete room ${r.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(r);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
        )}

        <footer className="home-footer">
          <FileText size={13} />
          <span>CodePair Studio — Learn. Practice. Interview.</span>
        </footer>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Interview Room?"
        message={`This will permanently delete room ${deleteTarget?.id ?? ''} and all saved candidate workspaces, chat messages, and scorecards inside it.`}
        confirmLabel="Delete Room"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {toast && <div className="toast-pill">{toast}</div>}
    </AppShell>
  );

};
