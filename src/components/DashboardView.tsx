import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Code2,
  Compass,
  Copy,
  Flame,
  Lock,
  Play,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { findProblem } from '../../shared/problems';
import type {
  DashboardStats,
  RoomSummary,
  ScheduledInterview,
  UserProfile,
  WorkspaceMode,
} from '../../shared/types';
import { getAllStoredKeys, type ThemeMode } from '../App';
import {
  computeAchievements,
  filterByDateRange,
  getGreetingForHour,
  loadDashboardTab,
  saveDashboardTab,
  type DateRangeKey,
} from '../utils/dashboardHelpers';
import { formatRelativeTime, getContinueActivities } from '../utils/homePersonalization';
import { AppShell } from './AppShell';
import { CustomProblemsPanel } from './CustomProblemsPanel';
import { MarkdownText } from './MarkdownText';
import type { ProblemCenterTab } from './ProblemCenterView';

interface DashNotification {
  id: string;
  type: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string;
}

interface DashAssessmentRow {
  code: string;
  title: string;
  status: string;
  score: number;
  maxScore: number;
  updatedAt?: string;
}

type CandTab = 'overview' | 'progress' | 'interviews' | 'submissions' | 'bookmarks' | 'achievements';
type HostTab = 'overview' | 'interviews' | 'active' | 'scheduled' | 'reviews' | 'bank' | 'practice' | 'analytics';

interface DashboardViewProps {
  user: UserProfile | null;
  workspaceMode?: WorkspaceMode;
  onSwitchWorkspace?: (mode: WorkspaceMode) => void;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onPracticeProblem: (problemId: string, title: string, durationMin: number) => void;
  onOpenRoadmap?: () => void;
  onOpenAssessments?: () => void;
  onOpenAssessmentCode?: (code: string) => void;
  onOpenSchedule?: () => void;
  onOpenProblems?: (tab?: ProblemCenterTab) => void;
  onOpenCreateHub?: (action?: 'decide' | 'compare' | 'templates') => void;
  onLaunchCreatedRoom?: (roomId: string, interviewerKey: string) => void;
  onNavigate?: {
    home: () => void;
    visualizer: () => void;
    sql: () => void;
    quiz: () => void;
    aiInterview: () => void;
    coach: () => void;
    classroom: () => void;
  };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  workspaceMode = 'candidate',
  onSwitchWorkspace,
  theme,
  onCycleTheme,
  onBack,
  onOpenAuth,
  onPracticeProblem,
  onOpenRoadmap,
  onOpenAssessments,
  onOpenAssessmentCode,
  onOpenSchedule,
  onOpenProblems,
  onOpenCreateHub,
  onLaunchCreatedRoom,
  onNavigate,
}) => {
  const modeKey: 'candidate' | 'interviewer' = workspaceMode === 'interviewer' ? 'interviewer' : 'candidate';
  const isInterviewer = modeKey === 'interviewer';

  const [candTab, setCandTab] = useState<CandTab>(
    () => loadDashboardTab(user?.id, 'candidate', 'overview') as CandTab
  );
  const [hostTab, setHostTab] = useState<HostTab>(
    () => loadDashboardTab(user?.id, 'interviewer', 'overview') as HostTab
  );
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [myRooms, setMyRooms] = useState<RoomSummary[]>([]);
  const [myAssessments, setMyAssessments] = useState<DashAssessmentRow[]>([]);
  const [schedules, setSchedules] = useState<ScheduledInterview[]>([]);
  const [notifications, setNotifications] = useState<DashNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [moduleProgress, setModuleProgress] = useState<{ sqlSolved: number; quizAttempts: number; roadmapDone: number }>({
    sqlSolved: 0,
    quizAttempts: 0,
    roadmapDone: 0,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dailyGoal, setDailyGoal] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('codepair:daily-goal'));
      return saved >= 1 && saved <= 20 ? saved : 2;
    } catch {
      return 2;
    }
  });

  const [coachPlan, setCoachPlan] = useState<string | null>(() => {
    try {
      return localStorage.getItem('codepair:ai-coach-plan');
    } catch {
      return null;
    }
  });
  const [coachModel, setCoachModel] = useState<string | null>(null);
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachErr, setCoachErr] = useState<string | null>(null);
  const [coachGoalType, setCoachGoalType] = useState('Placement preparation');

  const [topicFilter, setTopicFilter] = useState<'all' | 'needs_improvement' | 'developing' | 'mastered' | 'unattempted'>('all');
  const [subFilter, setSubFilter] = useState<'all' | 'accepted' | 'failed'>('all');
  const [roomSearch, setRoomSearch] = useState('');
  const [roomStatusFilter, setRoomStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [selectedDay, setSelectedDay] = useState<{ date: string; count: number; accepted: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    setCandTab(loadDashboardTab(user?.id, 'candidate', 'overview') as CandTab);
    setHostTab(loadDashboardTab(user?.id, 'interviewer', 'overview') as HostTab);
  }, [user?.id]);

  const switchCandTab = (t: CandTab) => {
    setCandTab(t);
    saveDashboardTab(user?.id, 'candidate', t);
  };
  const switchHostTab = (t: HostTab) => {
    setHostTab(t);
    saveDashboardTab(user?.id, 'interviewer', t);
  };

  const updateDailyGoal = (n: number) => {
    const safe = Math.max(1, Math.min(20, n));
    setDailyGoal(safe);
    try {
      localStorage.setItem('codepair:daily-goal', String(safe));
    } catch {
      // ignore
    }
  };

  const loadAll = () => {
    if (!user) {
      setStats(null);
      setMyRooms([]);
      setMyAssessments([]);
      setSchedules([]);
      setNotifications([]);
      return;
    }
    setLoading(true);
    setError(null);
    Promise.all([
      fetch('/api/dashboard', { credentials: 'include' }).then(async (r) => {
        if (!r.ok) throw new Error('Unable to load dashboard analytics.');
        return r.json();
      }),
      fetch('/api/rooms', {
        credentials: 'include',
        headers: { 'x-owned-keys': JSON.stringify(getAllStoredKeys()) },
      })
        .then((r) => (r.ok ? r.json() : { rooms: [] }))
        .catch(() => ({ rooms: [] })),
      fetch('/api/assessments/my-history', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { items: [], history: [] }))
        .catch(() => ({ items: [], history: [] })),
      fetch('/api/schedules', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { schedules: [] }))
        .catch(() => ({ schedules: [] })),
      fetch('/api/notifications', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { notifications: [] }))
        .catch(() => ({ notifications: [] })),
      fetch('/api/progress', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { progress: {} }))
        .catch(() => ({ progress: {} })),
    ])
      .then(([d, r, a, s, n, prog]) => {
        setStats(d.stats);
        setMyRooms((r.rooms ?? []).filter((room: RoomSummary) => !room.isSample));
        setMyAssessments(a.history ?? a.items ?? []);
        setSchedules(s.schedules ?? []);
        setNotifications(n.notifications ?? []);
        const p = prog?.progress ?? {};
        setModuleProgress({
          sqlSolved: Object.keys(p.sqlSolved ?? {}).length,
          quizAttempts: Array.isArray(p.quizHistory) ? p.quizHistory.length : 0,
          roadmapDone: Object.keys(p.roadmapSteps ?? {}).length,
        });
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const generateCoachPlan = async () => {
    if (!stats || coachBusy) return;
    setCoachBusy(true);
    setCoachErr(null);
    try {
      const res = await fetch('/api/ai/coach-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          goal: `${dailyGoal} problems/day · Focus: ${coachGoalType}`,
          totalSolved: stats.totalSolved,
          totalProblems: stats.totalProblems,
          streakDays: stats.streakDays,
          accuracyPct: stats.accuracyPct,
          weakTopics: (stats.weakTopics ?? []).map((w) => w.topic),
          frequentMistakes: (stats.frequentMistakes ?? []).map((m) => m.problemTitle),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'AI Coach unavailable.');
      setCoachPlan(data.plan);
      setCoachModel(data.model ?? null);
      try {
        localStorage.setItem('codepair:ai-coach-plan', data.plan);
      } catch {
        // ignore
      }
    } catch (e) {
      setCoachErr(e instanceof Error ? e.message : 'Unable to generate study plan.');
    } finally {
      setCoachBusy(false);
    }
  };

  const handleRemoveBookmark = async (pid: string) => {
    const res = await fetch(`/api/bookmarks/${pid}`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok || !stats) return;
    const d = await res.json();
    const nextIds: string[] = Array.isArray(d.bookmarkedIds)
      ? d.bookmarkedIds
      : stats.bookmarkedIds.filter((x) => x !== pid);
    setStats({ ...stats, bookmarkedIds: nextIds });
    showToast('Removed bookmark.');
  };

  const continueItems = useMemo(() => getContinueActivities(isInterviewer), [isInterviewer, user?.id]);
  const completedInterviews = myRooms.filter((r) => r.status === 'completed');
  const activeRooms = myRooms.filter((r) => r.status === 'active');
  const pendingReviews = completedInterviews.filter((r) => r.verdict === 'pending');
  const upcomingSchedules = schedules
    .filter((s) => Date.parse(s.scheduledAt) >= Date.now() - 3600_000)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));

  const filteredSubs = useMemo(() => {
    const base = filterByDateRange(stats?.recentSubmissions ?? [], dateRange);
    if (subFilter === 'accepted') return base.filter((s) => s.accepted);
    if (subFilter === 'failed') return base.filter((s) => !s.accepted);
    return base;
  }, [stats?.recentSubmissions, dateRange, subFilter]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return myRooms.filter((r) => {
      const okSt = roomStatusFilter === 'all' || r.status === roomStatusFilter;
      const okQ = !q || `${r.title} ${r.id} ${r.candidateName} ${r.problemTitle}`.toLowerCase().includes(q);
      return okSt && okQ;
    });
  }, [myRooms, roomSearch, roomStatusFilter]);

  const filteredTopics = useMemo(() => {
    const list = stats?.weakTopics ?? [];
    if (topicFilter === 'all') return list;
    if (topicFilter === 'developing') {
      return list.filter((t) => t.masteryStatus === 'developing' || t.masteryStatus === 'proficient');
    }
    return list.filter((t) => t.masteryStatus === topicFilter);
  }, [stats?.weakTopics, topicFilter]);

  const achievements = useMemo(
    () =>
      computeAchievements({
        totalSolved: stats?.totalSolved ?? 0,
        longestStreakDays: stats?.longestStreakDays ?? 0,
        hardSolved: stats?.difficulty.Hard.solved ?? 0,
        sqlSolved: moduleProgress.sqlSolved,
        quizAttempts: moduleProgress.quizAttempts,
        roadmapDone: moduleProgress.roadmapDone,
        assessmentsCount: myAssessments.length,
        interviewsConducted: completedInterviews.length,
      }),
    [stats, moduleProgress, myAssessments.length, completedInterviews.length]
  );

  const greeting = getGreetingForHour(new Date().getHours());
  const firstName = user?.name?.split(' ')[0] || 'there';
  const goalPct = stats ? Math.min(100, Math.round((stats.todaySolved / dailyGoal) * 100)) : 0;
  const unreadNotifs = notifications.filter((n) => !readNotifIds.includes(n.id));
  const ringOffset = 100 - goalPct;

  const last14Cells = (stats?.activityHeatmap ?? []).slice(-14);
  const maxBar = Math.max(1, ...last14Cells.map((c) => c.count));

  const statusLabel: Record<string, string> = {
    unattempted: 'Unattempted',
    insufficient_data: 'Insufficient Data',
    needs_improvement: 'Needs Improvement',
    developing: 'Developing',
    proficient: 'Proficient',
    mastered: 'Mastered',
  };

  const CAND_TABS: Array<{ id: CandTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'progress', label: 'Practice Progress' },
    { id: 'interviews', label: 'My Interviews' },
    { id: 'submissions', label: 'Submissions' },
    { id: 'bookmarks', label: 'Bookmarks' },
    { id: 'achievements', label: 'Achievements' },
  ];

  const HOST_TABS: Array<{ id: HostTab; label: string; badge?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'active', label: 'Active Rooms', badge: activeRooms.length || undefined },
    { id: 'reviews', label: 'Candidate Reviews', badge: pendingReviews.length || undefined },
    { id: 'scheduled', label: 'Scheduled Sessions', badge: upcomingSchedules.length || undefined },
    { id: 'interviews', label: 'My Interviews' },
    { id: 'bank', label: 'Question Bank' },
    { id: 'practice', label: 'Personal Practice' },
    { id: 'analytics', label: 'Analytics' },
  ];

  return (
    <AppShell
      activePage="dashboard"
      user={user}
      theme={theme}
      workspaceMode={workspaceMode}
      onSwitchWorkspace={onSwitchWorkspace ?? (() => {})}
      onCycleTheme={onCycleTheme}
      onOpenAuth={onOpenAuth}
      dailySolvedIds={stats?.solvedIds ?? []}
      onDailyChallengeClick={() => onOpenProblems?.('all')}
      onNavigate={{
        home: onNavigate?.home ?? onBack,
        dashboard: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
        problems: () => onOpenProblems?.('all'),
        visualizer: onNavigate?.visualizer ?? (() => { window.location.hash = '#/visualizer'; }),
        sql: onNavigate?.sql ?? (() => { window.location.hash = '#/sql'; }),
        quiz: onNavigate?.quiz ?? (() => { window.location.hash = '#/practice'; }),
        roadmap: onOpenRoadmap ?? (() => { window.location.hash = '#/roadmap'; }),
        aiInterview: onNavigate?.aiInterview ?? (() => { window.location.hash = '#/ai-interview'; }),
        coach: onNavigate?.coach ?? (() => { window.location.hash = '#/coach'; }),
        assessments: onOpenAssessments ?? (() => { window.location.hash = '#/assessments'; }),
        classroom: onNavigate?.classroom ?? (() => { window.location.hash = '#/classroom'; }),
        createHub: () => (onOpenCreateHub ? onOpenCreateHub() : (window.location.hash = '#/create')),
        schedule: onOpenSchedule ?? (() => { window.location.hash = '#/schedule'; }),
        joinRoom: () => { window.location.hash = '#/join'; },
      }}
    >
      <div className="dash-v2-shell">
        {toast && <div className="pc-toast" role="status">{toast}</div>}

        {/* ============================================================
         * GUEST DASHBOARD (Compact Intro + Clearly Labeled Sample Preview)
         * ============================================================ */}
        {!user ? (
          <>
            <section className="p1-welcome-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
                <div>
                  <span className="lang-pill" style={{ marginBottom: 6, display: 'inline-block' }}>Guest Preview</span>
                  <h1 style={{ margin: 0, fontSize: 30, letterSpacing: '-0.02em' }}>
                    Your progress, all in one place.
                  </h1>
                  <p className="muted" style={{ margin: '5px 0 0', fontSize: 15, maxWidth: 580 }}>
                    Track your coding journey, prepare for interviews and discover what to practice next.
                    Guest code drafts stay stored locally in this browser until you sign in.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn primary" onClick={() => onOpenAuth('register')}>
                    Create Free Account
                  </button>
                  <button type="button" className="btn" onClick={() => onOpenAuth('login')}>
                    Sign In
                  </button>
                  <button type="button" className="btn" onClick={() => onOpenProblems?.('all')}>
                    Continue as Guest
                  </button>
                </div>
              </div>
            </section>

            <div className="dash-demo-banner">
              <strong>DEMO DATA · SAMPLE PREVIEW</strong>
              <span>Examples below illustrate what your Dashboard tracks after signing in — zero fake personal history is saved.</span>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card"><div className="kpi-icon"><CheckCircle2 size={18} /></div><div><div className="kpi-val">24 / 100</div><div className="kpi-label">Sample Solved</div></div></div>
              <div className="kpi-card"><div className="kpi-icon warn"><Flame size={18} /></div><div><div className="kpi-val">6 days</div><div className="kpi-label">Sample Streak</div></div></div>
              <div className="kpi-card"><div className="kpi-icon ok"><Target size={18} /></div><div><div className="kpi-val">78%</div><div className="kpi-label">Sample Acceptance</div></div></div>
              <div className="kpi-card"><div className="kpi-icon violet"><Clock size={18} /></div><div><div className="kpi-val">42ms</div><div className="kpi-label">Sample Avg Runtime</div></div></div>
            </div>

            <div className="dash-two-col">
              <div className="history-card dash-box">
                <div className="dash-box-title"><TrendingUp size={15} /> Sample 7-Day Activity</div>
                <svg viewBox="0 0 280 96" className="dash-svg-chart" role="img" aria-label="Sample bar chart">
                  {[35, 62, 48, 84, 52, 74, 42].map((h, i) => (
                    <rect key={i} x={14 + i * 38} y={82 - h * 0.72} width="22" height={h * 0.72} rx="5" fill="var(--accent)" opacity={0.45 + (i % 3) * 0.2} />
                  ))}
                </svg>
              </div>
              <div className="history-card dash-box">
                <div className="dash-box-title"><Compass size={15} /> Explore Public Features Now</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  <button type="button" className="btn sm primary" onClick={() => onOpenProblems?.('all')}>Problem Center</button>
                  <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/visualizer'; }}>Algorithm Visualizer</button>
                  <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/sql'; }}>SQL Lab</button>
                  <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/practice'; }}>Quiz</button>
                  <button type="button" className="btn sm" onClick={() => onOpenRoadmap?.()}>Learning Roadmaps</button>
                </div>
              </div>
            </div>
          </>
        ) : loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-label="Loading dashboard">
            <div className="cp-skeleton" style={{ height: 112 }} />
            <div className="kpi-grid">
              <div className="cp-skeleton" style={{ height: 82 }} />
              <div className="cp-skeleton" style={{ height: 82 }} />
              <div className="cp-skeleton" style={{ height: 82 }} />
              <div className="cp-skeleton" style={{ height: 82 }} />
            </div>
            <div className="cp-skeleton" style={{ height: 220 }} />
          </div>
        ) : error ? (
          <div className="history-card" style={{ padding: 24, textAlign: 'center' }}>
            <AlertTriangle size={24} style={{ color: '#f43f5e', marginBottom: 8 }} />
            <div style={{ marginBottom: 12 }}>{error}</div>
            <button type="button" className="btn primary sm" onClick={loadAll}>Retry</button>
          </div>
        ) : stats ? (
          <>
            {/* Compact Personalized Welcome Section */}
            <section className="p1-welcome-card" style={{ padding: '18px 22px', marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  {!isInterviewer && (
                    <svg width="56" height="56" viewBox="0 0 40 40" aria-label={`Daily goal ${goalPct}% complete`} style={{ flexShrink: 0 }}>
                      <circle cx="20" cy="20" r="15.9" fill="none" stroke="var(--surface-2)" strokeWidth="4" />
                      <circle
                        cx="20"
                        cy="20"
                        r="15.9"
                        fill="none"
                        stroke={goalPct >= 100 ? '#10b981' : 'var(--accent)'}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray="100"
                        strokeDashoffset={ringOffset}
                        transform="rotate(-90 20 20)"
                      />
                      <text x="20" y="24" textAnchor="middle" fill="var(--text)" fontSize="9.5" fontWeight="700" fontFamily="var(--mono)">
                        {goalPct}%
                      </text>
                    </svg>
                  )}
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} · {isInterviewer ? 'Interviewer Workspace' : 'Candidate Workspace'}
                    </div>
                    <h1 style={{ margin: '2px 0 0', fontSize: 28, letterSpacing: '-0.02em' }}>
                      {greeting}, {firstName}
                    </h1>
                    <p className="muted" style={{ margin: '3px 0 0', fontSize: 13.5 }}>
                      {isInterviewer
                        ? `${activeRooms.length} live room${activeRooms.length === 1 ? '' : 's'} · ${pendingReviews.length} pending review${pendingReviews.length === 1 ? '' : 's'} · ${upcomingSchedules.length} upcoming.`
                        : stats.todaySolved >= dailyGoal
                          ? `Daily goal achieved (${stats.todaySolved}/${dailyGoal}) · ${stats.streakDays}-day streak!`
                          : `You're ${dailyGoal - stats.todaySolved} problem${dailyGoal - stats.todaySolved === 1 ? '' : 's'} away from today's goal · ${stats.streakDays}-day streak.`}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {isInterviewer ? (
                    <>
                      <button type="button" className="btn primary sm" onClick={() => onOpenCreateHub?.()}>
                        <Plus size={14} /> Create Interview
                      </button>
                      <button type="button" className="btn sm" onClick={() => onOpenSchedule?.()}>
                        Schedule Interview
                      </button>
                      <button type="button" className="btn sm" onClick={() => switchHostTab('reviews')}>
                        Review Submissions
                      </button>
                      <button type="button" className="btn sm" onClick={() => switchHostTab('practice')}>
                        Solo Practice
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn primary sm"
                        onClick={() => {
                          const last = continueItems.find((c) => c.problemId);
                          if (last?.problemId) {
                            const p = findProblem(last.problemId);
                            onPracticeProblem(p.id, p.title, p.timeLimitMin);
                          } else {
                            onOpenProblems?.('all');
                          }
                        }}
                      >
                        <Play size={13} /> Continue Practice
                      </button>
                      <button type="button" className="btn sm" onClick={() => onOpenProblems?.('all')}>
                        Problem Center
                      </button>
                      <button type="button" className="btn sm" onClick={() => onOpenAssessments?.()}>
                        Join Interview
                      </button>
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* Role-Based Dashboard Tabs */}
            <nav className="pc-tabs" role="tablist" aria-label="Dashboard sections">
              {(isInterviewer ? HOST_TABS : CAND_TABS).map((t) => {
                const active = isInterviewer ? hostTab === t.id : candTab === t.id;
                const badge = 'badge' in t ? t.badge : undefined;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`pc-tab ${active ? 'active' : ''}`}
                    onClick={() => (isInterviewer ? switchHostTab(t.id as HostTab) : switchCandTab(t.id as CandTab))}
                  >
                    <span>{t.label}</span>
                    {badge !== undefined && <span className="pc-tab-count mono">{badge}</span>}
                  </button>
                );
              })}
            </nav>

            {/* Date Filter (shown on personal practice / analytics views) */}
            {((!isInterviewer && (candTab === 'overview' || candTab === 'progress' || candTab === 'submissions')) ||
              (isInterviewer && (hostTab === 'practice' || hostTab === 'analytics'))) && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                {(['7d', '30d', '90d', 'all'] as DateRangeKey[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`filter-chip ${dateRange === r ? 'active' : ''}`}
                    onClick={() => setDateRange(r)}
                  >
                    {r === 'all' ? 'All Time' : `Last ${r}`}
                  </button>
                ))}
              </div>
            )}

            {/* ============================================================
             * CANDIDATE OVERVIEW / INTERVIEWER PERSONAL PRACTICE
             * ============================================================ */}
            {((!isInterviewer && candTab === 'overview') || (isInterviewer && hostTab === 'practice')) && (
              <>
                {isInterviewer && (
                  <div className="dash-section-banner">
                    <strong>Personal Solo Practice</strong>
                    <span>Private learning metrics — strictly separated from conducted interviews.</span>
                  </div>
                )}

                {/* Clean Separated KPIs (Fixed: Saved Bookmarks NO longer bundled with Avg Runtime!) */}
                <div className="kpi-grid">
                  <div className="kpi-card">
                    <div className="kpi-icon"><CheckCircle2 size={18} /></div>
                    <div>
                      <div className="kpi-val">{stats.totalSolved}/{stats.totalProblems}</div>
                      <div className="kpi-label">Problems Solved ({stats.weeklySolved} this wk)</div>
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-icon warn"><Flame size={18} /></div>
                    <div>
                      <div className="kpi-val">{stats.streakDays}d</div>
                      <div className="kpi-label">Current Streak (Best: {stats.longestStreakDays}d)</div>
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-icon ok"><Target size={18} /></div>
                    <div>
                      <div className="kpi-val">{stats.accuracyPct}%</div>
                      <div className="kpi-label">Acceptance ({stats.totalAttempts} runs)</div>
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-icon violet"><Clock size={18} /></div>
                    <div>
                      <div className="kpi-val">{stats.avgDurationMs > 0 ? `${stats.avgDurationMs}ms` : '—'}</div>
                      <div className="kpi-label">Avg Execution Runtime</div>
                    </div>
                  </div>
                </div>

                {/* Secondary Stats Strip */}
                <div className="cls-kpi-strip">
                  <button type="button" className="cls-kpi" style={{ cursor: 'pointer', border: '1px solid var(--border)' }} onClick={() => onOpenProblems?.('bookmarked')}>
                    <strong>{stats.bookmarkedIds.length}</strong><span>Bookmarked</span>
                  </button>
                  <div className="cls-kpi ok"><strong>{moduleProgress.sqlSolved}/28</strong><span>SQL Solved</span></div>
                  <div className="cls-kpi"><strong>{moduleProgress.quizAttempts}</strong><span>Quiz Attempts</span></div>
                  <div className="cls-kpi"><strong>{moduleProgress.roadmapDone}</strong><span>Roadmap Steps</span></div>
                  <div className="cls-kpi"><strong>{myAssessments.length}</strong><span>Assessments</span></div>
                  <div className="cls-kpi"><strong>{upcomingSchedules.length}</strong><span>Upcoming</span></div>
                </div>

                {/* Continue Practice + Daily Goal */}
                <div className="dash-two-col">
                  <div className="history-card dash-box">
                    <div className="dash-box-title"><Play size={15} style={{ color: 'var(--accent)' }} /> Continue Where You Left Off</div>
                    {continueItems.length === 0 ? (
                      <div className="history-empty">
                        No unfinished practice yet. Start a challenge from{' '}
                        <button type="button" className="btn sm primary" onClick={() => onOpenProblems?.('all')}>Problem Center</button>
                      </div>
                    ) : (
                      <div className="dash-mini-list">
                        {continueItems.map((it) => (
                          <div key={it.id} className="dash-mini-row">
                            <div>
                              <strong style={{ fontSize: 13.5 }}>{it.title}</strong>
                              <div className="muted" style={{ fontSize: 12 }}>{it.subtitle} · {formatRelativeTime(it.updatedAtMs)}</div>
                            </div>
                            <button
                              type="button"
                              className="btn sm primary"
                              onClick={() => {
                                if (it.kind === 'problem' && it.problemId) {
                                  const p = findProblem(it.problemId);
                                  onPracticeProblem(p.id, p.title, p.timeLimitMin);
                                } else if (it.kind === 'quiz') window.location.hash = '#/practice';
                                else if (it.kind === 'visualizer') window.location.hash = '#/visualizer';
                              }}
                            >
                              {it.cta}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="history-card dash-box">
                    <div className="dash-box-title" style={{ justifyContent: 'space-between' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Target size={15} /> Daily Practice Goal</span>
                      <select
                        className="input sm-select"
                        style={{ width: 'auto', padding: '2px 8px', fontSize: 12 }}
                        value={dailyGoal}
                        onChange={(e) => updateDailyGoal(Number(e.target.value))}
                        aria-label="Daily problem target"
                      >
                        {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n} / day</option>)}
                      </select>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 6 }}>
                      <strong className="mono" style={{ fontSize: 22 }}>{stats.todaySolved}/{dailyGoal}</strong>
                      <span style={{ fontSize: 12.5, color: stats.todaySolved >= dailyGoal ? '#10b981' : 'var(--muted)' }}>
                        {stats.todaySolved >= dailyGoal ? 'Daily goal achieved!' : `${dailyGoal - stats.todaySolved} more accepted today`}
                      </span>
                    </div>
                    <div className="bar-track" style={{ height: 10, marginTop: 10 }}>
                      <div className="bar-fill easy" style={{ width: `${goalPct}%` }} />
                    </div>
                  </div>
                </div>

                {/* Activity Heatmap (clickable date detail!) + Notifications */}
                <div className="dash-two-col">
                  <div className="history-card dash-box">
                    <div className="dash-box-title"><Flame size={15} /> 12-Week Activity Heatmap</div>
                    <div className="heatmap-grid" aria-label="Daily coding activity heatmap">
                      {(stats.activityHeatmap ?? []).map((cell) => {
                        const lvl = cell.count === 0 ? 0 : cell.count === 1 ? 1 : cell.count <= 3 ? 2 : cell.count <= 5 ? 3 : 4;
                        return (
                          <button
                            key={cell.date}
                            type="button"
                            className={`heatmap-cell lvl-${lvl}`}
                            style={{ border: 'none', padding: 0, cursor: 'pointer' }}
                            title={`${cell.date}: ${cell.count} run(s), ${cell.accepted} accepted`}
                            aria-label={`${cell.date}: ${cell.count} runs`}
                            onClick={() => setSelectedDay(cell)}
                          />
                        );
                      })}
                    </div>
                    {selectedDay && (
                      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                        <strong>{selectedDay.date}:</strong> {selectedDay.count} run(s) · {selectedDay.accepted} accepted
                      </div>
                    )}
                  </div>

                  <div className="history-card dash-box">
                    <div className="dash-box-title" style={{ justifyContent: 'space-between' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Bell size={15} style={{ color: 'var(--accent)' }} /> Notifications ({unreadNotifs.length} unread)
                      </span>
                      {unreadNotifs.length > 0 && (
                        <button type="button" className="btn sm" onClick={() => setReadNotifIds(notifications.map((n) => n.id))}>
                          Mark all read
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 ? (
                      <div className="history-empty">You&apos;re all caught up — no pending alerts.</div>
                    ) : (
                      <div className="dash-mini-list">
                        {notifications.slice(0, 4).map((n) => {
                          const isRead = readNotifIds.includes(n.id);
                          return (
                            <div key={n.id} className="dash-mini-row" style={{ opacity: isRead ? 0.6 : 1 }}>
                              <div>
                                <strong style={{ fontSize: 13 }}>{n.title}</strong>
                                <div className="muted" style={{ fontSize: 11.5 }}>{n.detail}</div>
                              </div>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => {
                                  setReadNotifIds((p) => Array.from(new Set([...p, n.id])));
                                  window.location.hash = n.href;
                                }}
                              >
                                Open
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* 7-Day AI Study Plan */}
                <div className="history-card dash-box">
                  <div className="dash-box-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Sparkles size={15} style={{ color: 'var(--accent)' }} /> 7-Day AI Study Plan
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <select
                        className="input sm-select"
                        style={{ width: 'auto' }}
                        value={coachGoalType}
                        onChange={(e) => setCoachGoalType(e.target.value)}
                        aria-label="Study plan focus goal"
                      >
                        <option>Placement preparation</option>
                        <option>Internship preparation</option>
                        <option>DSA improvement</option>
                        <option>SQL preparation</option>
                        <option>Coding interview preparation</option>
                        <option>Beginner learning</option>
                        <option>Revision</option>
                      </select>
                      <button type="button" className="btn sm primary" disabled={coachBusy} onClick={generateCoachPlan}>
                        <Sparkles size={12} /> {coachBusy ? 'Generating...' : coachPlan ? 'Refresh Plan' : 'Generate Study Plan'}
                      </button>
                    </div>
                  </div>
                  {coachErr && <div className="form-error" style={{ marginTop: 8 }}>{coachErr}</div>}
                  {coachPlan ? (
                    <div style={{ marginTop: 10 }}>
                      <MarkdownText text={coachPlan} />
                      {coachModel && <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>Generated live by {coachModel} from your real metrics.</div>}
                    </div>
                  ) : (
                    <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>
                      Uses your real solved count, streak, accuracy, weak topics, and unresolved mistakes for your {dailyGoal}/day target.
                    </p>
                  )}
                </div>
              </>
            )}

            {/* ============================================================
             * CANDIDATE: PRACTICE PROGRESS / INTERVIEWER: ANALYTICS
             * ============================================================ */}
            {((!isInterviewer && candTab === 'progress') || (isInterviewer && hostTab === 'analytics')) && (
              <>
                <div className="dash-two-col">
                  <div className="history-card dash-box">
                    <div className="dash-box-title"><TrendingUp size={15} /> Recent 14-Day Practice Activity</div>
                    <svg viewBox="0 0 360 110" className="dash-svg-chart" role="img" aria-label="14-day practice bar chart">
                      {last14Cells.map((c, i) => {
                        const h = c.count > 0 ? Math.max(8, Math.round((c.count / maxBar) * 76)) : 3;
                        return (
                          <g key={c.date}>
                            <rect
                              x={10 + i * 24.5}
                              y={92 - h}
                              width="17"
                              height={h}
                              rx="4"
                              fill={c.accepted > 0 ? '#10b981' : c.count > 0 ? 'var(--accent)' : 'var(--surface-2)'}
                            >
                              <title>{`${c.date}: ${c.count} run(s), ${c.accepted} accepted`}</title>
                            </rect>
                          </g>
                        );
                      })}
                    </svg>
                    <div className="muted" style={{ fontSize: 11.5 }}>Green = accepted submission day · Purple = attempted</div>
                  </div>

                  <div className="history-card dash-box">
                    <div className="dash-box-title"><Trophy size={15} /> Difficulty Distribution</div>
                    {(['Easy', 'Medium', 'Hard'] as const).map((lvl) => {
                      const row = stats.difficulty[lvl];
                      const pct = row.total > 0 ? Math.round((row.solved / row.total) * 100) : 0;
                      return (
                        <div key={lvl} className="bar-row">
                          <div className="bar-meta">
                            <span className={`diff-badge ${lvl.toLowerCase()}`}>{lvl}</span>
                            <span className="mono">{row.solved}/{row.total} ({pct}%)</span>
                          </div>
                          <div className="bar-track"><div className={`bar-fill ${lvl.toLowerCase()}`} style={{ width: `${pct}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="history-card dash-box">
                  <div className="dash-box-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <span>{stats.totalAttempts === 0 ? 'Recommended Diagnostic Topics' : 'Topic Mastery & Focus Areas'}</span>
                    <div className="filter-chips">
                      {([
                        ['all', 'All'],
                        ['needs_improvement', 'Needs Improvement'],
                        ['developing', 'In Progress'],
                        ['mastered', 'Mastered'],
                        ['unattempted', 'Not Started'],
                      ] as const).map(([id, label]) => (
                        <button key={id} type="button" className={`filter-chip ${topicFilter === id ? 'active' : ''}`} onClick={() => setTopicFilter(id)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {stats.totalAttempts === 0 && (
                    <div className="form-hint" style={{ marginBottom: 8 }}>
                      No submissions recorded yet — these are starter diagnostic topics, not weaknesses.
                    </div>
                  )}
                  <div className="dash-mini-list">
                    {filteredTopics.length === 0 ? (
                      <div className="history-empty">No topics match this filter yet.</div>
                    ) : (
                      filteredTopics.map((wt) => (
                        <div key={wt.topic} className="dash-mini-row">
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 13 }}>{wt.topic}</strong>
                              <span className="lang-pill" style={{ fontSize: 10.5 }}>{statusLabel[wt.masteryStatus] ?? wt.masteryStatus}</span>
                            </div>
                            <div className="muted" style={{ fontSize: 11.5 }}>{wt.solved}/{wt.total} solved{wt.attempted > 0 ? ` · ${wt.attempted} run(s)` : ''}</div>
                          </div>
                          <button type="button" className="btn sm" onClick={() => onOpenProblems?.('all')}>
                            Practice This Topic <ArrowRight size={12} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Mistake Notebook */}
                <div className="history-card dash-box">
                  <div className="dash-box-title"><AlertTriangle size={15} /> Mistake Notebook (Retry Unsolved)</div>
                  {(stats.frequentMistakes ?? []).length === 0 ? (
                    <div className="history-empty">No unresolved failed runs recorded yet.</div>
                  ) : (
                    <div className="dash-mini-list">
                      {(stats.frequentMistakes ?? []).map((m) => (
                        <div key={m.problemId} className="dash-mini-row">
                          <div>
                            <strong style={{ fontSize: 13 }}>{m.problemTitle}</strong>
                            <div className="muted" style={{ fontSize: 11.5 }}>{m.difficulty} · {m.failCount} failed run(s)</div>
                          </div>
                          <button
                            type="button"
                            className="btn sm primary"
                            onClick={() => {
                              const p = findProblem(m.problemId);
                              onPracticeProblem(p.id, p.title, p.timeLimitMin);
                            }}
                          >
                            Retry
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ============================================================
             * CANDIDATE: SUBMISSIONS
             * ============================================================ */}
            {!isInterviewer && candTab === 'submissions' && (
              <div className="history-card dash-box">
                <div className="dash-box-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <span>Submission History ({filteredSubs.length})</span>
                  <div className="filter-chips">
                    {(['all', 'accepted', 'failed'] as const).map((st) => (
                      <button key={st} type="button" className={`filter-chip ${subFilter === st ? 'active' : ''}`} onClick={() => setSubFilter(st)}>
                        {st === 'all' ? 'All' : st === 'accepted' ? 'Accepted' : 'Failed / Needs Retry'}
                      </button>
                    ))}
                  </div>
                </div>
                {filteredSubs.length === 0 ? (
                  <div className="history-empty">No submissions match this range/filter yet.</div>
                ) : (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead>
                        <tr><th>Problem</th><th>Language</th><th>Result</th><th>Runtime</th><th>When</th><th /></tr>
                      </thead>
                      <tbody>
                        {filteredSubs.map((s) => (
                          <tr key={s.id}>
                            <td><div className="cell-title">{s.problemTitle}</div><div className="cell-sub">{s.difficulty} · {s.category}</div></td>
                            <td><span className="lang-pill">{s.language}</span></td>
                            <td>
                              <span className={`test-summary-pill ${s.accepted ? 'pass' : 'fail'}`} style={{ marginLeft: 0 }}>
                                {s.accepted ? 'Accepted' : `${s.passedCount}/${s.totalCount} Passed`}
                              </span>
                            </td>
                            <td className="mono">{s.durationMs.toFixed(1)}ms</td>
                            <td className="cell-sub">{new Date(s.createdAt).toLocaleString()}</td>
                            <td>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => onPracticeProblem(s.problemId, s.problemTitle, findProblem(s.problemId).timeLimitMin)}
                              >
                                {s.accepted ? 'View' : 'Retry'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================
             * CANDIDATE: BOOKMARKS (Fixed: directs to Problem Center!)
             * ============================================================ */}
            {!isInterviewer && candTab === 'bookmarks' && (
              <div className="history-card dash-box">
                <div className="dash-box-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Bookmark size={15} /> Saved Problems ({stats.bookmarkedIds.length})
                  </span>
                  <button type="button" className="btn sm primary" onClick={() => onOpenProblems?.('bookmarked')}>
                    View All Bookmarks in Problem Center
                  </button>
                </div>
                {stats.bookmarkedIds.length === 0 ? (
                  <div className="history-empty">
                    No saved problems yet. Explore the{' '}
                    <button type="button" className="btn sm primary" onClick={() => onOpenProblems?.('all')}>
                      Problem Center
                    </button>{' '}
                    and bookmark challenges to save them here.
                  </div>
                ) : (
                  <div className="problem-grid" style={{ marginTop: 8 }}>
                    {stats.bookmarkedIds.map((pid) => {
                      const p = findProblem(pid);
                      const isSolved = stats.solvedIds.includes(pid);
                      return (
                        <div key={pid} className="problem-card" style={{ cursor: 'default' }}>
                          <div className="problem-card-top">
                            <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                            {isSolved && <span className="chip-green" style={{ fontSize: 10 }}>Solved</span>}
                          </div>
                          <h3>{p.title}</h3>
                          <div className="problem-cat">{p.category}</div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                            <button type="button" className="btn sm primary" onClick={() => onPracticeProblem(p.id, p.title, p.timeLimitMin)}>
                              Practice
                            </button>
                            <button type="button" className="btn sm danger" onClick={() => handleRemoveBookmark(pid)}>
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ============================================================
             * CANDIDATE: ACHIEVEMENTS
             * ============================================================ */}
            {!isInterviewer && candTab === 'achievements' && (
              <div className="p1-three-grid">
                {achievements.map((a) => {
                  const pct = Math.round((a.current / a.target) * 100);
                  return (
                    <div key={a.id} className="p1-card" style={{ opacity: a.unlocked ? 1 : 0.78, borderColor: a.unlocked ? 'rgba(16,185,129,0.5)' : 'var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Award size={18} style={{ color: a.unlocked ? '#10b981' : 'var(--dim)' }} />
                        <span className={a.unlocked ? 'chip-green' : 'lang-pill'} style={{ fontSize: 10.5 }}>
                          {a.unlocked ? 'Unlocked' : `${a.current}/${a.target}`}
                        </span>
                      </div>
                      <strong style={{ fontSize: 14.5 }}>{a.title}</strong>
                      <span className="muted" style={{ fontSize: 12.5 }}>{a.desc}</span>
                      <div className="pc-progress-track">
                        <div className="pc-progress-fill" style={{ width: `${pct}%`, background: a.unlocked ? '#10b981' : 'var(--accent)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ============================================================
             * INTERVIEWER: OVERVIEW
             * ============================================================ */}
            {isInterviewer && hostTab === 'overview' && (
              <>
                <div className="kpi-grid">
                  <div className="kpi-card"><div className="kpi-icon"><Code2 size={18} /></div><div><div className="kpi-val">{myRooms.length}</div><div className="kpi-label">Total Interviews</div></div></div>
                  <div className="kpi-card"><div className="kpi-icon ok"><Users size={18} /></div><div><div className="kpi-val">{activeRooms.length}</div><div className="kpi-label">Active Rooms</div></div></div>
                  <div className="kpi-card"><div className="kpi-icon warn"><AlertTriangle size={18} /></div><div><div className="kpi-val">{pendingReviews.length}</div><div className="kpi-label">Pending Reviews</div></div></div>
                  <div className="kpi-card"><div className="kpi-icon violet"><TrendingUp size={18} /></div><div><div className="kpi-val">{myRooms.length > 0 ? Math.round((completedInterviews.length / myRooms.length) * 100) : 0}%</div><div className="kpi-label">Completion Rate</div></div></div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn primary sm" onClick={() => onOpenCreateHub?.()}>+ Create Interview</button>
                  <button type="button" className="btn sm" onClick={() => onOpenAssessments?.()}>Create Timed Assessment</button>
                  <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/classroom'; }}>Create Classroom Exam</button>
                  <button type="button" className="btn sm" onClick={() => switchHostTab('bank')}><Lock size={12} /> Open Question Bank</button>
                </div>

                <div className="dash-two-col">
                  <div className="history-card dash-box">
                    <div className="dash-box-title">Currently Live ({activeRooms.length})</div>
                    {activeRooms.length === 0 ? (
                      <div className="history-empty">No live rooms right now.</div>
                    ) : (
                      activeRooms.slice(0, 4).map((r) => (
                        <div key={r.id} className="dash-mini-row">
                          <div><strong>{r.title}</strong><div className="muted" style={{ fontSize: 11.5 }}>{r.id} · {r.problemTitle}</div></div>
                          <button type="button" className="btn sm primary" onClick={() => { window.location.hash = `#/room/${r.id}`; }}>Enter Room</button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="history-card dash-box">
                    <div className="dash-box-title">Pending Reviews ({pendingReviews.length})</div>
                    {pendingReviews.length === 0 ? (
                      <div className="history-empty">All completed sessions are reviewed.</div>
                    ) : (
                      pendingReviews.slice(0, 4).map((r) => (
                        <div key={r.id} className="dash-mini-row">
                          <div><strong>{r.title}</strong><div className="muted" style={{ fontSize: 11.5 }}>{r.candidateName} · {r.problemTitle}</div></div>
                          <button type="button" className="btn sm" onClick={() => { window.location.hash = `#/room/${r.id}`; }}>Review</button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}

            {/* ============================================================
             * INTERVIEWER: ACTIVE ROOMS / REVIEWS / INTERVIEWS
             * ============================================================ */}
            {isInterviewer && hostTab === 'active' && (
              <div className="p1-three-grid">
                {activeRooms.length === 0 ? (
                  <div className="history-card" style={{ gridColumn: '1 / -1' }}>
                    <div className="history-empty">No active rooms right now.</div>
                  </div>
                ) : (
                  activeRooms.map((r) => (
                    <div key={r.id} className="p1-card" style={{ borderColor: 'rgba(16,185,129,0.45)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="chip-green">Live</span>
                        <span className="room-code">{r.id}</span>
                      </div>
                      <strong>{r.title}</strong>
                      <span className="muted" style={{ fontSize: 12.5 }}>{r.problemTitle} · {r.language}</span>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <button type="button" className="btn sm primary" onClick={() => { window.location.hash = `#/room/${r.id}`; }}>Enter Room</button>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => {
                            navigator.clipboard?.writeText(`${window.location.origin}/#/room/${r.id}?as=candidate`);
                            showToast('Invite link copied.');
                          }}
                        >
                          <Copy size={12} /> Copy Invite
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {isInterviewer && hostTab === 'reviews' && (
              <div className="history-card dash-box">
                <div className="dash-box-title">Pending Candidate Reviews ({pendingReviews.length})</div>
                {pendingReviews.length === 0 ? (
                  <div className="history-empty">No pending candidate reviews.</div>
                ) : (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead><tr><th>Candidate</th><th>Interview</th><th>Problem</th><th>Status</th><th /></tr></thead>
                      <tbody>
                        {pendingReviews.map((r) => (
                          <tr key={r.id}>
                            <td><strong>{r.candidateName}</strong></td>
                            <td>{r.title}</td>
                            <td className="muted">{r.problemTitle}</td>
                            <td><span className="lang-pill">Pending Review</span></td>
                            <td><button type="button" className="btn sm primary" onClick={() => { window.location.hash = `#/room/${r.id}`; }}>Review</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {isInterviewer && hostTab === 'interviews' && (
              <div className="history-card dash-box">
                <div className="dash-box-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <span>Interview History ({filteredRooms.length})</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input className="input" style={{ maxWidth: 220 }} placeholder="Search room, candidate..." value={roomSearch} onChange={(e) => setRoomSearch(e.target.value)} />
                    <select className="input sm-select" style={{ width: 'auto' }} value={roomStatusFilter} onChange={(e) => setRoomStatusFilter(e.target.value as 'all' | 'active' | 'completed')}>
                      <option value="all">All Status</option>
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>
                {filteredRooms.length === 0 ? (
                  <div className="history-empty">No interview rooms match your filter.</div>
                ) : (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead><tr><th>Code</th><th>Session</th><th>Candidate</th><th>Problem</th><th>Status</th><th /></tr></thead>
                      <tbody>
                        {filteredRooms.map((r) => (
                          <tr key={r.id} onClick={() => { window.location.hash = `#/room/${r.id}`; }}>
                            <td><span className="cls-code-badge">{r.id}</span></td>
                            <td><div className="cell-title">{r.title}</div></td>
                            <td>{r.candidateName}</td>
                            <td className="muted">{r.problemTitle}</td>
                            <td><span className={`cls-status-pill ${r.status === 'active' ? 'active' : 'ended'}`}>{r.status}</span></td>
                            <td><button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); window.location.hash = `#/room/${r.id}`; }}>Open</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Shared Upcoming Sessions & Assessments */}
            {((!isInterviewer && candTab === 'interviews') || (isInterviewer && hostTab === 'scheduled')) && (
              <div className="dash-two-col">
                <div className="history-card dash-box">
                  <div className="dash-box-title" style={{ justifyContent: 'space-between' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Calendar size={15} /> Upcoming Scheduled ({upcomingSchedules.length})</span>
                    {onOpenSchedule && <button type="button" className="btn sm" onClick={onOpenSchedule}>Schedule</button>}
                  </div>
                  {upcomingSchedules.length === 0 ? (
                    <div className="history-empty">No upcoming scheduled interviews.</div>
                  ) : (
                    <div className="dash-mini-list">
                      {upcomingSchedules.map((s) => (
                        <div key={s.id} className="dash-mini-row">
                          <div>
                            <strong style={{ fontSize: 13 }}>{s.title}</strong>
                            <div className="muted" style={{ fontSize: 11.5 }}>{new Date(s.scheduledAt).toLocaleString()} · {s.durationMin}m</div>
                          </div>
                          <span className="lang-pill">{s.language}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="history-card dash-box">
                  <div className="dash-box-title" style={{ justifyContent: 'space-between' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Trophy size={15} /> My Assessments ({myAssessments.length})</span>
                    {onOpenAssessments && <button type="button" className="btn sm" onClick={onOpenAssessments}>View All</button>}
                  </div>
                  {myAssessments.length === 0 ? (
                    <div className="history-empty">No timed assessments joined yet.</div>
                  ) : (
                    <div className="dash-mini-list">
                      {myAssessments.map((a) => (
                        <div key={a.code} className="dash-mini-row">
                          <div>
                            <strong style={{ fontSize: 13 }}>{a.title}</strong>
                            <div className="muted" style={{ fontSize: 11.5 }}><span className="mono">{a.code}</span> · {a.status} · {a.score}/{a.maxScore}</div>
                          </div>
                          {onOpenAssessmentCode && (
                            <button type="button" className="btn sm" onClick={() => onOpenAssessmentCode(a.code)}>Open</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Interviewer Question Bank */}
            {isInterviewer && hostTab === 'bank' && (
              <CustomProblemsPanel
                user={user}
                onOpenAuth={onOpenAuth}
                onLaunchRoom={onLaunchCreatedRoom ?? ((id) => { window.location.hash = `#/room/${id}`; })}
                onOpenAssessments={onOpenAssessments}
              />
            )}
          </>
        ) : null}

        {selectedDay && (
          <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedDay(null)}>
            <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 360 }}>
              <div className="vz2-modal-head">
                <h3 style={{ margin: 0, fontSize: 16 }}>Activity on {selectedDay.date}</h3>
                <button type="button" className="btn sm" onClick={() => setSelectedDay(null)}><X size={14} /></button>
              </div>
              <div className="vz2-modal-body" style={{ fontSize: 14 }}>
                <div>Total runs: <strong className="mono">{selectedDay.count}</strong></div>
                <div>Accepted: <strong className="mono" style={{ color: '#10b981' }}>{selectedDay.accepted}</strong></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};
