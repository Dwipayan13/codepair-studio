import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Code2,
  Columns,
  Database,
  FileText,
  HelpCircle,
  Lock,
  Map as MapIcon,
  Play,
  Plus,
  RefreshCw,
  Settings,
  SkipForward,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import {
  Language,
  RoomSummary,
  ScheduledInterview,
  UserProfile,
  VERDICT_META,
  WorkspaceMode,
} from '../../shared/types';
import { getAllStoredKeys, getStoredKey, type ThemeMode } from '../App';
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
import {
  DEFAULT_HOME_PREFS,
  DEFAULT_QUICK_TOOLS,
  ONBOARDING_GOALS,
  TIME_SLOTS,
  formatRelativeTime,
  getContinueActivities,
  getTimeRecommendations,
  loadDailyPlan,
  loadHomePrefs,
  loadQuickTools,
  saveDailyPlan,
  saveHomePrefs,
  saveOnboardingGoal,
  saveQuickTools,
  type DailyPlanItem,
  type HomeSectionPrefs,
  type QuickToolId,
  type TimeSlotMin,
} from '../utils/homePersonalization';
import { AppShell } from './AppShell';
import { ConfirmDialog } from './ConfirmDialog';
import { HeroPreview } from './HeroPreview';
import { validateJoinForm, parseInvitationInput } from '../utils/joinHelpers';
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
  onOpenCreateHub?: (action?: 'decide' | 'compare' | 'templates') => void;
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

interface DashSummary {
  totalSolved: number;
  weeklySolved: number;
  currentStreak: number;
  solvedIds: string[];
}

interface AssessmentLite {
  id: string;
  code: string;
  title: string;
  status: string;
  scheduledStartAt: string | null;
  totalMaxDurationMin?: number;
  questionCount?: number;
}

function formatDurationShort(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

function formatCountdownMs(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60_000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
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
  const modeKey: 'candidate' | 'interviewer' = workspaceMode === 'interviewer' ? 'interviewer' : 'candidate';
  const isGuest = !user;
  const isInterviewer = modeKey === 'interviewer';

  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [dashStats, setDashStats] = useState<DashSummary | null>(null);
  const [schedules, setSchedules] = useState<ScheduledInterview[]>([]);
  const [assessments, setAssessments] = useState<AssessmentLite[]>([]);
  const [loadingWidgets, setLoadingWidgets] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const [onboardDismissed, setOnboardDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('codepair:v3-onboard-done') === '1';
    } catch {
      return false;
    }
  });

  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [, setDailySyncRev] = useState(0);
  const [timeSlot, setTimeSlot] = useState<TimeSlotMin>(15);
  const [timeRecIdx, setTimeRecIdx] = useState(0);
  const [dailyPlan, setDailyPlan] = useState<DailyPlanItem[]>(() => loadDailyPlan(user?.id, []));

  const [quickTools, setQuickTools] = useState<QuickToolId[]>(() => loadQuickTools(user?.id, modeKey));
  const [homePrefs, setHomePrefs] = useState<HomeSectionPrefs>(() => loadHomePrefs(user?.id, modeKey));
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [quickEditOpen, setQuickEditOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RoomSummary | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    setQuickTools(loadQuickTools(user?.id, modeKey));
    setHomePrefs(loadHomePrefs(user?.id, modeKey));
  }, [user?.id, modeKey]);

  useEffect(() => {
    if (user?.name) setJoinName((prev) => prev || user.name);
  }, [user?.name]);

  // Listen to daily challenge updates, UTC rollover & restart onboarding event
  useEffect(() => {
    const onDaily = () => setDailySyncRev((v) => v + 1);
    const onRestartOnboard = () => setOnboardDismissed(false);
    window.addEventListener(DAILY_EVENT_NAME, onDaily);
    window.addEventListener('storage', onDaily);
    window.addEventListener('focus', onDaily);
    window.addEventListener('codepair:restart-onboarding', onRestartOnboard);
    const id = window.setInterval(onDaily, 60_000);
    return () => {
      window.removeEventListener(DAILY_EVENT_NAME, onDaily);
      window.removeEventListener('storage', onDaily);
      window.removeEventListener('focus', onDaily);
      window.removeEventListener('codepair:restart-onboarding', onRestartOnboard);
      window.clearInterval(id);
    };
  }, []);

  const loadRooms = async () => {
    setRoomsError(null);
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms', {
        credentials: 'include',
        headers: { 'x-owned-keys': JSON.stringify(getAllStoredKeys()) },
      });
      if (!res.ok) throw new Error('Failed to load rooms');
      const data = await res.json();
      setRooms(data.rooms ?? []);
    } catch {
      setRoomsError('Could not load rooms.');
    } finally {
      setLoadingRooms(false);
    }
  };

  const loadUserWidgets = () => {
    if (!user) {
      setDashStats(null);
      setSchedules([]);
      setAssessments([]);
      setSolvedIds([]);
      return;
    }
    setLoadingWidgets(true);
    Promise.all([
      fetch('/api/dashboard', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/api/schedules', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/api/assessments', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([d, s, a]) => {
        if (d?.stats) {
          const sIds: string[] = d.stats.solvedIds ?? [];
          setSolvedIds(sIds);
          setDashStats({
            totalSolved: d.stats.totalSolved ?? sIds.length,
            weeklySolved: d.stats.weeklySolved ?? 0,
            currentStreak: d.stats.currentStreak ?? 0,
            solvedIds: sIds,
          });
          setDailyPlan(loadDailyPlan(user.id, sIds));
        }
        setSchedules(Array.isArray(s?.schedules) ? s.schedules : []);
        setAssessments(Array.isArray(a?.assessments) ? a.assessments : []);
      })
      .finally(() => setLoadingWidgets(false));
  };

  useEffect(() => {
    loadRooms();
    loadUserWidgets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateJoinForm(joinCode, joinName || user?.name || 'Guest', false);
    if (!check.valid) {
      setJoinError(check.errors.code ?? 'Please enter your interview or exam code.');
      document.getElementById('join-room-code')?.focus();
      return;
    }
    const parsed = parseInvitationInput(check.cleanCode, window.location.origin);
    if (!parsed.ok) {
      setJoinError(parsed.error);
      document.getElementById('join-room-code')?.focus();
      return;
    }
    setJoinError(null);
    const cleaned = parsed.code;
    if (cleaned.toUpperCase().startsWith('CLS') && onOpenClassroomCode) {
      onOpenClassroomCode(cleaned.toUpperCase());
      return;
    }
    if (cleaned.toUpperCase().startsWith('ASM') && onOpenAssessmentCode) {
      onOpenAssessmentCode(cleaned.toUpperCase());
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
  const activeRooms = myRooms.filter((r) => r.status === 'active');
  const pendingEvals = myRooms.filter((r) => r.status === 'completed' && r.verdict === 'pending');
  const draftAssessments = assessments.filter((a) => a.status === 'draft');
  const activeAssessments = assessments.filter((a) => a.status === 'active' || a.status === 'lobby');
  const upcomingSchedules = schedules
    .filter((s) => Date.parse(s.scheduledAt) > Date.now() - 3600_000)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const nextSchedule = upcomingSchedules[0] ?? null;

  const nowMs = Date.now();
  const dayKey = getUtcDayKey(nowMs);
  const daily = getDailyProblem(nowMs);
  const dailyDone = solvedIds.includes(daily.id) || isDailyCompletedLocally(daily.id, dayKey);
  const nextDailyIn = formatCountdownHuman(getMsUntilNextDaily(nowMs));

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
  const continueItems = useMemo(() => getContinueActivities(isInterviewer), [isInterviewer, user?.id]);
  const timeRecs = useMemo(() => getTimeRecommendations(timeSlot, solvedIds), [timeSlot, solvedIds]);
  const activeTimeRec = timeRecs[timeRecIdx % timeRecs.length];

  const hasCandidateActivity =
    Boolean(lastSoloProblem) || (dashStats?.totalSolved ?? 0) > 0 || continueItems.length > 0;

  const TOOL_META: Record<QuickToolId, { label: string; desc: string; color: string; icon: React.ReactNode; run: () => void }> = {
    practice: { label: 'Coding Practice', desc: 'Open solo editor', color: 'var(--feat-practice)', icon: <Code2 size={16} />, run: () => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id) },
    problems: { label: 'Problem Center', desc: `${PROBLEM_BANK.length} DSA challenges`, color: 'var(--feat-practice)', icon: <Code2 size={16} />, run: () => onOpenProblems('all') },
    visualizer: { label: 'Algorithm Visualizer', desc: '70+ DSA & CS labs', color: 'var(--feat-viz)', icon: <Activity size={16} />, run: onOpenVisualizer },
    'ai-interview': { label: 'AI Mock Interview', desc: '8 modes & STAR coach', color: 'var(--feat-ai)', icon: <Bot size={16} />, run: onOpenAiInterview },
    sql: { label: 'SQL Lab', desc: '28 SQLite challenges', color: 'var(--feat-sql)', icon: <Database size={16} />, run: onOpenSql },
    quiz: { label: 'Quiz', desc: '80 CS & aptitude MCQs', color: 'var(--feat-quiz)', icon: <BookOpen size={16} />, run: onOpenPractice },
    roadmap: { label: 'Learning Roadmaps', desc: '11 guided tracks', color: 'var(--feat-viz)', icon: <MapIcon size={16} />, run: () => (onOpenRoadmap ? onOpenRoadmap() : onOpenDashboard()) },
    'create-interview': { label: 'Create Interview', desc: 'Launch live 1-to-1', color: 'var(--feat-interview)', icon: <Plus size={16} />, run: () => onOpenCreateHub?.() },
    'create-assessment': { label: 'Create Assessment', desc: 'Multi-question timed', color: 'var(--feat-interview)', icon: <Trophy size={16} />, run: () => onOpenAssessments?.() },
    schedule: { label: 'Schedule', desc: 'Calendar & auto-start', color: 'var(--feat-schedule)', icon: <Calendar size={16} />, run: onOpenSchedule },
    'question-bank': { label: 'Question Bank', desc: 'Private custom prompts', color: 'var(--feat-interview)', icon: <Lock size={16} />, run: () => onOpenProblems('private') },
    reports: { label: 'Interview Reports', desc: 'Sessions & scorecards', color: 'var(--feat-dash)', icon: <ClipboardCheck size={16} />, run: onOpenDashboard },
  };

  const runTimeRec = (r: typeof activeTimeRec) => {
    if (r.target === 'problem' && r.problemId) onOpenSoloPractice(r.problemId);
    else if (r.target === 'quiz') onOpenPractice();
    else if (r.target === 'sql') onOpenSql();
    else if (r.target === 'visualizer') onOpenVisualizer();
    else if (r.target === 'ai-interview') onOpenAiInterview();
    else if (r.target === 'roadmap') (onOpenRoadmap ? onOpenRoadmap() : onOpenDashboard());
    else onOpenProblems('all');
  };

  const togglePlanDone = (id: string) => {
    const next = dailyPlan.map((it) => (it.id === id ? { ...it, done: !it.done } : it));
    setDailyPlan(next);
    saveDailyPlan(user?.id, next);
  };

  const skipPlanItem = (id: string) => {
    const next = dailyPlan.map((it) => (it.id === id ? { ...it, skipped: true } : it));
    setDailyPlan(next);
    saveDailyPlan(user?.id, next);
  };

  const replacePlanItem = (id: string) => {
    const fallbackPool = PROBLEM_BANK.filter((p) => !solvedIds.includes(p.id));
    const pick = fallbackPool[Math.floor(Math.random() * fallbackPool.length)] ?? PROBLEM_BANK[0];
    const next = dailyPlan.map((it) =>
      it.id === id
        ? { ...it, title: `Solve ${pick.title}`, target: 'problem' as const, problemId: pick.id, estimateMin: Math.min(30, pick.timeLimitMin || 25), skipped: false, done: false }
        : it
    );
    setDailyPlan(next);
    saveDailyPlan(user?.id, next);
  };

  const visiblePlan = dailyPlan.filter((it) => !it.skipped);
  const completedPlanCount = visiblePlan.filter((it) => it.done).length;

  const updatePref = (key: keyof HomeSectionPrefs, val: boolean) => {
    const next = { ...homePrefs, [key]: val };
    setHomePrefs(next);
    saveHomePrefs(user?.id, modeKey, next);
  };

  const toggleQuickTool = (id: QuickToolId) => {
    const exists = quickTools.includes(id);
    if (exists && quickTools.length === 1) return;
    const next = exists ? quickTools.filter((x) => x !== id) : [...quickTools, id].slice(0, 6);
    setQuickTools(next);
    saveQuickTools(user?.id, modeKey, next);
  };

  const handleOnboardingPick = (goalId: typeof ONBOARDING_GOALS[number]['id']) => {
    saveOnboardingGoal(goalId);
    setOnboardDismissed(true);
    if (goalId === 'practice_coding' || goalId === 'placements') onOpenProblems('all');
    else if (goalId === 'visualizer') onOpenVisualizer();
    else if (goalId === 'sql') onOpenSql();
    else if (goalId === 'practice_interviews') onOpenAiInterview();
    else if (goalId === 'conduct_interviews') {
      onSwitchWorkspace('interviewer');
      onOpenCreateHub?.();
    } else if (goalId === 'examinations') {
      onSwitchWorkspace('interviewer');
      onOpenAssessments?.();
    }
  };

  const firstName = user?.name?.split(' ')[0] || 'there';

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
        } else {
          onOpenProblems('all');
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
        createHub: () => onOpenCreateHub?.(),
        schedule: onOpenSchedule,
        joinRoom: () => { window.location.hash = '#/join'; },
      }}
    >
      <div className="home-main" style={{ padding: 0, maxWidth: 'none' }}>
        {/* ============================================================
         * A. FIRST-TIME / GUEST HOMEPAGE
         * ============================================================ */}
        {isGuest && (
          <section className="v3-hero">
            <div className="hero-copy">
              <div className="hero-badge">
                <Sparkles size={13} /> CodePair Studio · Connected Prep &amp; Interview Workspace
              </div>
              <h1 className="v3-hero-h1">
                Learn. Practice.
                <br />
                <span className="grad-text">Interview.</span>
              </h1>
              <p className="v3-hero-sub">
                Practice coding, master computer science concepts, prepare with AI and conduct
                professional technical interviews in one connected workspace.
              </p>
              <div className="hero-cta-row">
                <button
                  type="button"
                  className="btn primary lg"
                  onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}
                >
                  <Code2 size={15} /> Start Practicing
                </button>
                <button
                  type="button"
                  className="btn lg"
                  onClick={() => {
                    onSwitchWorkspace('interviewer');
                    onOpenCreateHub?.();
                  }}
                >
                  <Plus size={15} /> Host an Interview
                </button>
                <button
                  type="button"
                  className="btn lg"
                  onClick={() => document.getElementById('join-room-code')?.focus()}
                >
                  <Users size={15} /> Join with a Code
                </button>
              </div>
              <form onSubmit={handleJoin} noValidate className="join-card" style={{ marginTop: 14 }}>
                <div className="join-title">
                  <Users size={14} /> Have an interview or exam code?
                </div>
                <div className="join-row">
                  <input
                    id="join-room-code"
                    type="text"
                    placeholder="Room code (e.g. DEMO42)"
                    value={joinCode}
                    onChange={(e) => { setJoinCode(e.target.value); if (joinError) setJoinError(null); }}
                    className="input mono"
                    aria-label="Room code"
                    aria-invalid={Boolean(joinError)}
                  />
                  <input
                    type="text"
                    placeholder="Your display name"
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    className="input"
                    aria-label="Display name"
                  />
                  <button type="submit" className="btn">Join <ArrowRight size={14} /></button>
                </div>
                {joinError && <div className="form-error" role="alert" style={{ marginTop: 6 }}>{joinError}</div>}
              </form>
            </div>
            <HeroPreview
              defaultTab={isInterviewer ? 'interview' : 'code'}
              onStartPractice={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}
              onOpenVisualizer={onOpenVisualizer}
              onOpenAi={onOpenAiInterview}
              onOpenCreateHub={() => onOpenCreateHub?.()}
            />
          </section>
        )}

        {/* ============================================================
         * B. PERSONALIZED CANDIDATE HOMEPAGE
         * ============================================================ */}
        {!isGuest && !isInterviewer && (
          <section className="p1-welcome-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
              <div>
                <div className="hero-badge" style={{ marginBottom: 8 }}>
                  <Sparkles size={12} /> Candidate Workspace
                </div>
                <h1 style={{ margin: 0, fontSize: 32, letterSpacing: '-0.025em' }}>
                  Welcome back, {firstName}!
                </h1>
                <p className="muted" style={{ margin: '5px 0 0', fontSize: 15 }}>
                  {hasCandidateActivity
                    ? 'Ready to continue your preparation?'
                    : 'Your coding journey starts here. Try your first challenge.'}
                </p>
              </div>
              <button type="button" className="btn sm" onClick={() => setCustomizeOpen(true)}>
                <Settings size={13} /> Customize Home
              </button>
            </div>

            {homePrefs.showCompactStats && (
              <div className="p1-kpi-strip">
                {loadingWidgets ? (
                  <>
                    <div className="cp-skeleton" style={{ height: 54 }} />
                    <div className="cp-skeleton" style={{ height: 54 }} />
                    <div className="cp-skeleton" style={{ height: 54 }} />
                    <div className="cp-skeleton" style={{ height: 54 }} />
                  </>
                ) : (
                  <>
                    <div className="p1-kpi-item">
                      <span className="muted">Current Streak</span>
                      <strong className="mono">{dashStats?.currentStreak ?? 0} day{(dashStats?.currentStreak ?? 0) === 1 ? '' : 's'}</strong>
                    </div>
                    <div className="p1-kpi-item">
                      <span className="muted">Problems Solved</span>
                      <strong className="mono" style={{ color: '#10b981' }}>{dashStats?.totalSolved ?? solvedIds.length} / {PROBLEM_BANK.length}</strong>
                    </div>
                    <div className="p1-kpi-item">
                      <span className="muted">Solved This Week</span>
                      <strong className="mono" style={{ color: 'var(--accent-2)' }}>{dashStats?.weeklySolved ?? 0}</strong>
                    </div>
                    <div className="p1-kpi-item">
                      <span className="muted">Next Session</span>
                      <strong style={{ fontSize: 14 }}>
                        {nextSchedule ? `In ${formatCountdownMs(Date.parse(nextSchedule.scheduledAt) - nowMs)}` : 'None scheduled'}
                      </strong>
                    </div>
                  </>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              {hasCandidateActivity ? (
                <>
                  <button type="button" className="btn primary lg" onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}>
                    <Play size={14} /> Resume Practice
                  </button>
                  <button type="button" className="btn lg" onClick={onOpenAiInterview}>
                    <Bot size={15} /> Start AI Interview
                  </button>
                  <button type="button" className="btn lg" onClick={() => onOpenAssessments?.()}>
                    <ClipboardCheck size={15} /> Join Assessment
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn primary lg" onClick={() => onOpenProblems('all')}>
                    <Code2 size={15} /> Start Practicing
                  </button>
                  <button type="button" className="btn lg" onClick={() => (onOpenRoadmap ? onOpenRoadmap() : onOpenDashboard())}>
                    <MapIcon size={15} /> Explore Learning Roadmaps
                  </button>
                  <button type="button" className="btn lg" onClick={onOpenAiInterview}>
                    <Bot size={15} /> Try an AI Interview
                  </button>
                </>
              )}
            </div>

            <form onSubmit={handleJoin} noValidate style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
              <input
                id="join-room-code"
                type="text"
                placeholder="Have a room / exam code?"
                value={joinCode}
                onChange={(e) => { setJoinCode(e.target.value); if (joinError) setJoinError(null); }}
                className="input mono"
                style={{ maxWidth: 220 }}
                aria-label="Room code"
                aria-invalid={Boolean(joinError)}
              />
              <button type="submit" className="btn sm">Join <ArrowRight size={13} /></button>
              <a href="#/join" className="btn sm">Open Join Page</a>
              {joinError && <span className="form-error" role="alert" style={{ width: '100%' }}>{joinError}</span>}
            </form>
          </section>
        )}

        {/* ============================================================
         * C. PERSONALIZED INTERVIEWER HOMEPAGE (Hosting Priority #1!)
         * ============================================================ */}
        {isInterviewer && (
          <>
            {!isGuest && (
              <section className="p1-welcome-card" style={{ padding: '18px 22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div className="hero-badge" style={{ marginBottom: 6 }}>
                      <Sparkles size={12} /> Interviewer Workspace
                    </div>
                    <h1 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>
                      Welcome back, {firstName}.
                    </h1>
                    <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
                      {myRooms.length > 0
                        ? `${activeRooms.length} active room${activeRooms.length === 1 ? '' : 's'} · ${pendingEvals.length} pending evaluation${pendingEvals.length === 1 ? '' : 's'}.`
                        : 'Ready to conduct your first interview?'}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn primary sm" onClick={() => onOpenCreateHub?.()}>
                      <Plus size={14} /> Create Interview
                    </button>
                    <button type="button" className="btn sm" onClick={onOpenSchedule}>
                      <Calendar size={14} /> Schedule Session
                    </button>
                    <button type="button" className="btn sm" onClick={() => onOpenAssessments?.()}>
                      Manage Rooms
                    </button>
                    <button type="button" className="btn sm" onClick={() => setCustomizeOpen(true)} title="Customize Home">
                      <Settings size={14} />
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Active Sessions Requiring Attention (Always shown if live!) */}
            {(activeRooms.length > 0 || activeAssessments.length > 0) && (
              <section className="home-section">
                <div className="section-head">
                  <h2>Active Sessions Requiring Attention</h2>
                </div>
                <div className="problem-grid">
                  {activeRooms.map((r) => (
                    <div key={r.id} className="p1-card" style={{ borderColor: 'rgba(16,185,129,0.45)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="chip-green">Live Room</span>
                        <span className="room-code">{r.id}</span>
                      </div>
                      <strong>{r.title}</strong>
                      <span className="muted" style={{ fontSize: 12.5 }}>{r.problemTitle} · {r.language}</span>
                      <button type="button" className="btn primary sm" onClick={() => onOpenRoom(r.id)}>
                        Open Room <ArrowRight size={12} />
                      </button>
                    </div>
                  ))}
                  {activeAssessments.map((a) => (
                    <div key={a.id} className="p1-card" style={{ borderColor: 'rgba(129,140,248,0.45)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="lang-pill">{a.status === 'lobby' ? 'Lobby Open' : 'Live Assessment'}</span>
                        <span className="room-code">{a.code}</span>
                      </div>
                      <strong>{a.title}</strong>
                      <button type="button" className="btn primary sm" onClick={() => onOpenAssessments?.()}>
                        Open Host Dashboard <ArrowRight size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Primary Hosting Section — All 6 Room Types */}
            <section id="create-room-form" className="home-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 22 }}>What would you like to host today?</h2>
                  <p className="muted" style={{ margin: '3px 0 0', fontSize: 13.5 }}>
                    Create live interviews, assessments, examinations and interactive coding classrooms.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn sm" onClick={() => onOpenCreateHub?.('decide')}>
                    <HelpCircle size={13} /> Help Me Decide
                  </button>
                  <button type="button" className="btn sm" onClick={() => onOpenCreateHub?.('compare')}>
                    <Columns size={13} /> Compare Room Types
                  </button>
                  <button type="button" className="btn sm" onClick={() => onOpenCreateHub?.('templates')}>
                    View Templates
                  </button>
                  <button type="button" className="btn sm primary" onClick={() => onOpenCreateHub?.()}>
                    Open Creation Center <ArrowRight size={13} />
                  </button>
                </div>
              </div>
              <div className="v3-room-grid">
                {ROOM_TYPES.map((r) => (
                  <div key={r.id} className="v3-room-card" style={{ borderTopColor: r.accent, padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 15 }}>{r.name}</strong>
                      <span className="lang-pill" style={{ fontSize: 10.5, color: r.accent }}>{r.badge}</span>
                    </div>
                    <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.48 }}>{r.shortDesc}</p>
                    <div style={{ fontSize: 11.5, color: 'var(--dim)' }}>{r.capacityLabel}</div>
                    <button
                      type="button"
                      className="btn sm"
                      style={{ marginTop: 'auto' }}
                      onClick={() => {
                        const prefill: RoomCreationPrefill = {
                          roomType: r.id,
                          source: 'direct',
                          title: r.name,
                          startMode: 'immediate',
                          maxCandidates: r.id === 'one-to-one' || r.id === 'quick' ? 1 : 50,
                          questionIds: r.id === 'assessment' || r.id === 'contest' ? ['two-sum', 'longest-unique-substring', 'lru-cache'] : ['two-sum'],
                          appliedNotes: [],
                        };
                        if (r.id === 'assessment' || r.id === 'contest') onOpenAssessments?.(prefill);
                        else if (r.id === 'proctored' || r.id === 'teaching') onOpenClassroom?.(prefill);
                        else onOpenCreateHub?.();
                      }}
                    >
                      {r.cta} <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* First-time Onboarding Picker (7 options, dismissible & restartable via Help) */}
        {!onboardDismissed && (
          <section className="v3-onboard-card" aria-label="Quick start goal picker" style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ fontSize: 15 }}>What brings you to CodePair Studio?</strong>
                <span className="muted" style={{ marginLeft: 8, fontSize: 12.5 }}>
                  Pick a focus so we tailor your recommendations (restart anytime from Help).
                </span>
              </div>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  try { localStorage.setItem('codepair:v3-onboard-done', '1'); } catch { /* ignore */ }
                  setOnboardDismissed(true);
                }}
              >
                Dismiss
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {ONBOARDING_GOALS.map((g) => (
                <button key={g.id} type="button" className="btn sm" onClick={() => handleOnboardingPick(g.id)}>
                  {g.label}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Upcoming Scheduled Interview / Assessment Widget (real server data only!) */}
        {!isGuest && nextSchedule && (
          <section className="home-section">
            <div className="p1-upcoming-card">
              <div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                  <span className="chip-green">Upcoming Session</span>
                  <span className="lang-pill">{nextSchedule.roomId ? 'Room Ready' : 'Scheduled'}</span>
                </div>
                <strong style={{ fontSize: 17 }}>{nextSchedule.title}</strong>
                <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                  {new Date(nextSchedule.scheduledAt).toLocaleString()} ({Intl.DateTimeFormat().resolvedOptions().timeZone}) ·{' '}
                  {nextSchedule.durationMin} min · Starts in {formatCountdownMs(Date.parse(nextSchedule.scheduledAt) - nowMs)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn primary sm" onClick={onOpenSchedule}>
                  View Details
                </button>
                {isInterviewer && (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${window.location.origin}/#/schedule`);
                      showToast('Invitation link copied.');
                    }}
                  >
                    Copy Link
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Continue Where You Left Off (MAX 3 real resumable items) */}
        {!isInterviewer && homePrefs.showContinue && continueItems.length > 0 && (
          <section className="home-section">
            <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>Continue Where You Left Off</h2>
              <button type="button" className="btn sm" onClick={onOpenDashboard}>View All Activity</button>
            </div>
            <div className="p1-three-grid">
              {continueItems.map((it) => (
                <div key={it.id} className="p1-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <span className="lang-pill" style={{ textTransform: 'capitalize' }}>{it.kind.replace('_', ' ')}</span>
                    <span className="muted">{formatRelativeTime(it.updatedAtMs)}</span>
                  </div>
                  <strong style={{ fontSize: 15 }}>{it.title}</strong>
                  <span className="muted" style={{ fontSize: 12.5 }}>{it.subtitle}</span>
                  <button
                    type="button"
                    className="btn sm primary"
                    style={{ marginTop: 'auto', alignSelf: 'flex-start' }}
                    onClick={() => {
                      if (it.kind === 'problem' && it.problemId) onOpenSoloPractice(it.problemId);
                      else if (it.kind === 'quiz') onOpenPractice();
                      else if (it.kind === 'visualizer') onOpenVisualizer();
                      else onOpenCreateHub?.();
                    }}
                  >
                    {it.cta} <ArrowRight size={12} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Practice by Available Time + Today's Learning Plan (Candidate / Guest) */}
        {!isInterviewer && (homePrefs.showTimePicker || homePrefs.showDailyPlan) && (
          <section className="home-section p1-dual-grid">
            {homePrefs.showTimePicker && (
              <div className="p1-card" style={{ padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={16} style={{ color: 'var(--accent)' }} />
                  <h3 style={{ margin: 0, fontSize: 17 }}>How much time do you have today?</h3>
                </div>
                <div className="filter-chips" style={{ flexWrap: 'wrap', marginTop: 8 }}>
                  {TIME_SLOTS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`filter-chip ${timeSlot === m ? 'active' : ''}`}
                      onClick={() => {
                        setTimeSlot(m);
                        setTimeRecIdx(0);
                      }}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)', marginTop: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 14.5 }}>{activeTimeRec.title}</strong>
                    <span className="lang-pill" style={{ fontSize: 11 }}>{activeTimeRec.estimateLabel}</span>
                  </div>
                  <p className="muted" style={{ margin: '5px 0 10px', fontSize: 13 }}>{activeTimeRec.desc}</p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn primary sm" onClick={() => runTimeRec(activeTimeRec)}>
                      {activeTimeRec.actionLabel} <ArrowRight size={12} />
                    </button>
                    <button type="button" className="btn sm" onClick={() => setTimeRecIdx((i) => i + 1)}>
                      <RefreshCw size={12} /> Suggest Another
                    </button>
                  </div>
                </div>
                <span className="muted" style={{ fontSize: 11.5 }}>
                  Durations are estimates — you can start or stop anytime with zero room created.
                </span>
              </div>
            )}

            {homePrefs.showDailyPlan && (
              <div className="p1-card" style={{ padding: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 17 }}>Today&apos;s Learning Plan</h3>
                  <span className="lang-pill mono" style={{ fontSize: 11 }}>{completedPlanCount}/{visiblePlan.length} done</span>
                </div>
                <div className="pc-progress-track" style={{ margin: '6px 0 8px' }}>
                  <div
                    className="pc-progress-fill"
                    style={{
                      width: `${visiblePlan.length > 0 ? Math.round((completedPlanCount / visiblePlan.length) * 100) : 0}%`,
                      background: '#10b981',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {visiblePlan.map((it) => (
                    <div key={it.id} className="p1-plan-row">
                      <button
                        type="button"
                        onClick={() => togglePlanDone(it.id)}
                        style={{ border: 'none', background: 'transparent', color: it.done ? '#10b981' : 'var(--dim)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                        aria-label={it.done ? 'Mark incomplete' : 'Mark complete'}
                      >
                        <CheckCircle2 size={16} />
                      </button>
                      <button
                        type="button"
                        style={{ flex: 1, textAlign: 'left', border: 'none', background: 'transparent', color: it.done ? 'var(--muted)' : 'var(--text)', textDecoration: it.done ? 'line-through' : 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: 500, padding: 0 }}
                        onClick={() => {
                          if (it.target === 'problem' && it.problemId) onOpenSoloPractice(it.problemId);
                          else if (it.target === 'sql') onOpenSql();
                          else if (it.target === 'quiz') onOpenPractice();
                          else if (it.target === 'visualizer') onOpenVisualizer();
                          else onOpenProblems('all');
                        }}
                      >
                        {it.title} <span className="muted" style={{ fontSize: 11.5 }}>· ~{it.estimateMin}m</span>
                      </button>
                      <button type="button" className="icon-pill" title="Replace activity" onClick={() => replacePlanItem(it.id)}>
                        <RefreshCw size={12} />
                      </button>
                      <button type="button" className="icon-pill" title="Skip" onClick={() => skipPlanItem(it.id)}>
                        <SkipForward size={12} />
                      </button>
                    </div>
                  ))}
                  {visiblePlan.length === 0 && (
                    <button type="button" className="btn sm" onClick={() => {
                      const reset = dailyPlan.map((x) => ({ ...x, skipped: false }));
                      setDailyPlan(reset);
                      saveDailyPlan(user?.id, reset);
                    }}>
                      Restore Today&apos;s Plan
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Interviewer Draft Assessments & Pending Evaluations */}
        {isInterviewer && (draftAssessments.length > 0 || pendingEvals.length > 0) && (
          <section className="home-section p1-dual-grid">
            <div className="p1-card">
              <h3 style={{ margin: 0, fontSize: 16 }}>Draft Assessments ({draftAssessments.length})</h3>
              {draftAssessments.length === 0 ? (
                <p className="muted" style={{ fontSize: 13, margin: 0 }}>No unfinished drafts right now.</p>
              ) : (
                draftAssessments.slice(0, 3).map((a) => (
                  <button key={a.id} type="button" className="p1-plan-row" onClick={() => onOpenAssessments?.()}>
                    <span className="room-code">{a.code}</span>
                    <span style={{ flex: 1, textAlign: 'left', fontSize: 13 }}>{a.title}</span>
                    <ArrowRight size={13} />
                  </button>
                ))
              )}
            </div>
            <div className="p1-card">
              <h3 style={{ margin: 0, fontSize: 16 }}>Pending Evaluations ({pendingEvals.length})</h3>
              {pendingEvals.length === 0 ? (
                <p className="muted" style={{ fontSize: 13, margin: 0 }}>All completed interviews have verdicts.</p>
              ) : (
                pendingEvals.slice(0, 3).map((r) => (
                  <button key={r.id} type="button" className="p1-plan-row" onClick={() => onOpenRoom(r.id)}>
                    <span className="room-code">{r.id}</span>
                    <span style={{ flex: 1, textAlign: 'left', fontSize: 13 }}>{r.title}</span>
                    <ArrowRight size={13} />
                  </button>
                ))
              )}
            </div>
          </section>
        )}

        {/* Compact Daily Challenge + Single Problem Center Shortcut */}
        {homePrefs.showDailyChallenge && !isInterviewer && (
          <section className="home-section">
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
                  {dailyDone ? ` • Next in ${nextDailyIn}` : ''}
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
            <div className="history-card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <strong style={{ fontSize: 15 }}>Problem Center ({PROBLEM_BANK.length} Challenges)</strong>
                <p className="muted" style={{ margin: '3px 0 0', fontSize: 13 }}>
                  Full challenge library, Easy/Medium/Hard progress, collections, and private question bank.
                </p>
              </div>
              <button type="button" className="btn primary sm" onClick={() => onOpenProblems('all')}>
                Explore All Problems <ArrowRight size={13} />
              </button>
            </div>
          </section>
        )}

        {/* Customizable Quick Access (Max 6 shortcuts per workspace) */}
        {homePrefs.showQuickAccess && (
          <section className="home-section">
            <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>Quick Access</h2>
              <button type="button" className="btn sm" onClick={() => setQuickEditOpen(true)}>
                <Settings size={13} /> Edit Shortcuts
              </button>
            </div>
            <div className="p1-three-grid">
              {quickTools.slice(0, 6).map((tid) => {
                const t = TOOL_META[tid];
                if (!t) return null;
                return (
                  <button key={tid} type="button" className="v3-feat-card" onClick={t.run}>
                    <div className="v3-feat-icon" style={{ background: 'var(--surface-2)', color: t.color }}>
                      {t.icon}
                    </div>
                    <strong>{t.label}</strong>
                    <span>{t.desc}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Compact Recent Interviews Preview (Interviewer mode) */}
        {isInterviewer && (
          <section id="history" className="home-section">
            <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2>Recent Interviews</h2>
                <p>{user ? `Showing latest rooms owned by ${user.name}.` : 'Latest rooms created in this browser.'}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {sampleRooms[0] && (
                  <button type="button" className="btn sm" onClick={() => onOpenRoom(sampleRooms[0].id)}>
                    View Sample Report
                  </button>
                )}
                <button type="button" className="btn sm" onClick={onOpenDashboard}>
                  All Reports <ArrowRight size={12} />
                </button>
              </div>
            </div>
            <div className="history-card">
              {loadingRooms ? (
                <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="cp-skeleton" style={{ height: 34 }} />
                  <div className="cp-skeleton" style={{ height: 34 }} />
                </div>
              ) : roomsError ? (
                <div className="history-empty">
                  {roomsError} <button type="button" className="btn sm" onClick={loadRooms}>Retry</button>
                </div>
              ) : myRooms.length === 0 ? (
                <div className="history-empty">
                  No interview rooms yet. Choose any room type above to host your first session.
                </div>
              ) : (
                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr><th>Room</th><th>Session</th><th>Lang</th><th>Duration</th><th>Verdict</th><th>Status</th><th /></tr>
                    </thead>
                    <tbody>
                      {myRooms.slice(0, 5).map((r) => {
                        const vm = VERDICT_META[r.verdict] ?? VERDICT_META.pending;
                        return (
                          <tr key={r.id} onClick={() => onOpenRoom(r.id)}>
                            <td><span className="room-code">{r.id}</span></td>
                            <td>
                              <div className="cell-title">{r.title}</div>
                              <div className="cell-sub">{r.problemTitle}</div>
                            </td>
                            <td><span className="lang-pill">{r.language}</span></td>
                            <td className="mono">{r.status === 'completed' ? formatDurationShort(r.actualDurationSec) : 'Active'}</td>
                            <td><span className="verdict-pill" style={{ color: vm.color, background: vm.bg }}>{vm.label}</span></td>
                            <td><span className={`status-dot ${r.status}`}>{r.status}</span></td>
                            <td>
                              <button
                                type="button"
                                className="icon-pill danger"
                                title="Delete room"
                                onClick={(e) => { e.stopPropagation(); setDeleteTarget(r); }}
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

        {/* Compact Sample Report Link for Guests/Candidates */}
        {!isInterviewer && sampleRooms[0] && (
          <section className="home-section">
            <div className="history-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <span className="muted" style={{ fontSize: 13 }}>
                Curious how completed live interviews and rubric reports look?
              </span>
              <button type="button" className="btn sm" onClick={() => onOpenRoom(sampleRooms[0].id)}>
                View Sample Report <ArrowRight size={12} />
              </button>
            </div>
          </section>
        )}

        <footer className="home-footer">
          <FileText size={13} />
          <span>CodePair Studio — Learn. Practice. Interview.</span>
        </footer>
      </div>

      {/* Customize Home Modal */}
      {customizeOpen && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setCustomizeOpen(false)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="vz2-modal-head">
              <h3 style={{ margin: 0, fontSize: 17 }}>Customize Home ({isInterviewer ? 'Interviewer' : 'Candidate'})</h3>
              <button type="button" className="btn sm" onClick={() => setCustomizeOpen(false)}><X size={14} /></button>
            </div>
            <div className="vz2-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
                Active sessions and upcoming assessments are always shown for safety.
              </p>
              {(
                [
                  ['showCompactStats', 'Compact progress strip'],
                  ['showContinue', 'Continue Where You Left Off'],
                  ['showTimePicker', 'Practice by Available Time'],
                  ['showDailyPlan', "Today's Learning Plan"],
                  ['showDailyChallenge', 'Daily Challenge & Problem Center shortcut'],
                  ['showQuickAccess', 'Quick Access tools'],
                ] as Array<[keyof HomeSectionPrefs, string]>
              ).map(([k, label]) => (
                <label key={k} className="cls-toggle-item">
                  <span>{label}</span>
                  <input type="checkbox" checked={homePrefs[k]} onChange={(e) => updatePref(k, e.target.checked)} />
                </label>
              ))}
              <button
                type="button"
                className="btn sm"
                style={{ alignSelf: 'flex-start', marginTop: 6 }}
                onClick={() => {
                  setHomePrefs({ ...DEFAULT_HOME_PREFS });
                  saveHomePrefs(user?.id, modeKey, DEFAULT_HOME_PREFS);
                }}
              >
                Restore Defaults
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customize Quick Access Modal */}
      {quickEditOpen && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setQuickEditOpen(false)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="vz2-modal-head">
              <h3 style={{ margin: 0, fontSize: 17 }}>Edit Quick Access (Max 6)</h3>
              <button type="button" className="btn sm" onClick={() => setQuickEditOpen(false)}><X size={14} /></button>
            </div>
            <div className="vz2-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(Object.keys(TOOL_META) as QuickToolId[]).map((id) => (
                <label key={id} className="cls-toggle-item">
                  <span>{TOOL_META[id].label}</span>
                  <input type="checkbox" checked={quickTools.includes(id)} onChange={() => toggleQuickTool(id)} />
                </label>
              ))}
              <button
                type="button"
                className="btn sm"
                style={{ alignSelf: 'flex-start', marginTop: 6 }}
                onClick={() => {
                  const def = DEFAULT_QUICK_TOOLS[modeKey];
                  setQuickTools(def);
                  saveQuickTools(user?.id, modeKey, def);
                }}
              >
                Restore Defaults
              </button>
            </div>
          </div>
        </div>
      )}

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
