import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Code2,
  Compass,
  Flame,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  User,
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
import { ThemeToggle } from './ThemeToggle';
import { MarkdownText } from './MarkdownText';

interface CandidateAssessmentHistory {
  code: string;
  title: string;
  status: string;
  score: number;
  maxScore: number;
  updatedAt?: string;
}

interface DashboardViewProps {
  user: UserProfile | null;
  workspaceMode?: WorkspaceMode;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onPracticeProblem: (problemId: string, title: string, durationMin: number) => void;
  onOpenRoadmap?: () => void;
  onOpenAssessments?: () => void;
  onOpenAssessmentCode?: (code: string) => void;
  onOpenSchedule?: () => void;
  onOpenProblems?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  workspaceMode = 'candidate',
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
}) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [myRooms, setMyRooms] = useState<RoomSummary[]>([]);
  const [myAssessments, setMyAssessments] = useState<CandidateAssessmentHistory[]>([]);
  const [schedules, setSchedules] = useState<ScheduledInterview[]>([]);
  const [notifications, setNotifications] = useState<Array<{ id: string; kind: string; title: string; detail: string; href: string; createdAt: string }>>([]);
  const [moduleProgress, setModuleProgress] = useState<{ sqlSolved: number; quizAttempts: number; roadmapDone: number }>({ sqlSolved: 0, quizAttempts: 0, roadmapDone: 0 });
  const [dailyGoal, setDailyGoal] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem('codepair:daily-goal'));
      return Number.isFinite(n) && n >= 1 && n <= 10 ? n : 2;
    } catch {
      return 2;
    }
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachPlan, setCoachPlan] = useState<string | null>(null);
  const [coachModel, setCoachModel] = useState<string | null>(null);
  const [coachErr, setCoachErr] = useState<string | null>(null);

  const generateCoachPlan = async () => {
    setCoachBusy(true);
    setCoachErr(null);
    try {
      const res = await fetch('/api/ai/coach-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ dailyGoal }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || d.error || 'AI Coach unavailable.');
      setCoachPlan(d.review || null);
      setCoachModel(d.model || null);
    } catch (e) {
      setCoachErr(e instanceof Error ? e.message : 'Unable to generate study plan.');
    } finally {
      setCoachBusy(false);
    }
  };

  const updateDailyGoal = (val: number) => {
    const clamped = Math.max(1, Math.min(10, val));
    setDailyGoal(clamped);
    try {
      localStorage.setItem('codepair:daily-goal', String(clamped));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!user) {
      setStats(null);
      setMyRooms([]);
      setMyAssessments([]);
      setSchedules([]);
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
        .then((r) => (r.ok ? r.json() : { history: [] }))
        .catch(() => ({ history: [] })),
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
        setMyAssessments(a.history ?? []);
        setSchedules(s.schedules ?? []);
        setNotifications(n.notifications ?? []);
        const p = prog?.progress ?? {};
        setModuleProgress({
          sqlSolved: Array.isArray(p.sql?.solvedIds) ? p.sql.solvedIds.length : 0,
          quizAttempts: Array.isArray(p.quiz?.history) ? p.quiz.history.length : 0,
          roadmapDone: Array.isArray(p.roadmap?.doneIds) ? p.roadmap.doneIds.length : 0,
        });
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, [user]);

  const showInterviewMgmt =
    workspaceMode === 'interviewer' || user?.role === 'interviewer' || user?.role === 'both';
  const completedInterviews = myRooms.filter((r) => r.status === 'completed').length;
  const activeInterviews = myRooms.filter((r) => r.status === 'active').length;
  const upcomingSchedules = schedules.filter((s) => Date.parse(s.scheduledAt) >= Date.now() - 3600_000);
  const goalPct = stats ? Math.min(100, Math.round((stats.todaySolved / dailyGoal) * 100)) : 0;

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
          <div>
            <span className="brand-name">Dashboard</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {onOpenRoadmap && (
            <button type="button" className="btn sm" onClick={onOpenRoadmap}>
              <Compass size={13} /> Roadmaps
            </button>
          )}
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          {user ? (
            <span className="nav-pill">
              <User size={12} /> {user.name}
            </span>
          ) : (
            <button type="button" className="btn primary sm" onClick={() => onOpenAuth('login')}>
              Sign In
            </button>
          )}
        </div>
      </header>

      <main className="home-main">
        {!user ? (
          <div className="history-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
            <TrendingUp size={36} style={{ color: 'var(--accent)', marginBottom: 12 }} />
            <h2 style={{ margin: '0 0 8px' }}>Track Your Real Practice Progress</h2>
            <p style={{ color: 'var(--muted)', maxWidth: 460, margin: '0 auto 20px', fontSize: 14 }}>
              Sign in or create a free account to save solved problems, daily coding streaks,
              activity heatmaps, weak-topic recommendations, assessments, and bookmarked challenges.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn primary lg" onClick={() => onOpenAuth('register')}>
                Create Free Account
              </button>
              <button type="button" className="btn lg" onClick={() => onOpenAuth('login')}>
                Sign In
              </button>
              {onOpenRoadmap && (
                <button type="button" className="btn lg" onClick={onOpenRoadmap}>
                  <Compass size={15} /> Browse Roadmaps
                </button>
              )}
            </div>
          </div>
        ) : loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-label="Loading dashboard">
            <div className="kpi-grid">
              <div className="cp-skeleton" style={{ height: 82 }} />
              <div className="cp-skeleton" style={{ height: 82 }} />
              <div className="cp-skeleton" style={{ height: 82 }} />
              <div className="cp-skeleton" style={{ height: 82 }} />
            </div>
            <div className="cp-skeleton" style={{ height: 140 }} />
            <div className="cp-skeleton" style={{ height: 220 }} />
          </div>
        ) : error ? (
          <div className="history-card">
            <div className="history-empty">{error}</div>
          </div>
        ) : stats ? (
          <>
            <div className="section-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2>Welcome back, {user.name}</h2>
                <p>
                  {showInterviewMgmt
                    ? 'Personal coding practice metrics and conducted interview management are tracked strictly separately.'
                    : 'Live progress computed strictly from your recorded personal submissions, assessments, and bookmarks.'}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {onOpenProblems && (
                  <button type="button" className="btn sm" onClick={onOpenProblems}>
                    Problem Center
                  </button>
                )}
                {onOpenAssessments && (
                  <button type="button" className="btn sm" onClick={onOpenAssessments}>
                    My Assessments
                  </button>
                )}
                {onOpenRoadmap && (
                  <button type="button" className="btn primary sm" onClick={onOpenRoadmap}>
                    <Compass size={13} /> Open Learning Roadmap
                  </button>
                )}
              </div>
            </div>

            {showInterviewMgmt && (
              <div className="dash-section-banner">
                <strong>Section A — My Personal Practice</strong>
                <span>Independent learning stats only — never counts toward conducted interviews.</span>
              </div>
            )}

            {/* Top KPI Cards */}
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-icon"><CheckCircle2 size={18} /></div>
                <div>
                  <div className="kpi-val">{stats.totalSolved}/{stats.totalProblems}</div>
                  <div className="kpi-label">Problems Solved ({stats.weeklySolved} this week)</div>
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
                  <div className="kpi-label">Pass Rate ({stats.totalAttempts} runs)</div>
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-icon violet"><Clock size={18} /></div>
                <div>
                  <div className="kpi-val">{stats.avgDurationMs > 0 ? `${stats.avgDurationMs}ms` : '—'}</div>
                  <div className="kpi-label">Avg Runtime • {stats.bookmarkedIds.length} Saved</div>
                </div>
              </div>
            </div>

            {/* Unified Learning Profile (Cross-Device Synced Across All Modules!) */}
            <div className="history-card dash-box" style={{ marginTop: 14 }}>
              <div className="dash-box-title">
                <Compass size={15} style={{ color: 'var(--accent)' }} /> Unified Learning Profile (Synced Across Devices)
              </div>
              <div className="cls-kpi-strip" style={{ marginTop: 8 }}>
                <div className="cls-kpi ok"><strong>{stats.totalSolved}/{stats.totalProblems}</strong><span>Coding Problems</span></div>
                <div className="cls-kpi"><strong>{moduleProgress.sqlSolved}/28</strong><span>SQL Lab Solved</span></div>
                <div className="cls-kpi"><strong>{moduleProgress.quizAttempts}</strong><span>Quiz Attempts</span></div>
                <div className="cls-kpi"><strong>{moduleProgress.roadmapDone}</strong><span>Roadmap Steps</span></div>
                <div className="cls-kpi"><strong>{myAssessments.length}</strong><span>Assessments</span></div>
                <div className="cls-kpi"><strong>{upcomingSchedules.length}</strong><span>Upcoming Interviews</span></div>
              </div>
            </div>

            {/* Daily Goal & 12-Week Activity Heatmap */}
            <div className="dash-two-col">
              <div className="history-card dash-box">
                <div className="dash-box-title" style={{ justifyContent: 'space-between' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Target size={15} /> Daily Practice Goal
                  </span>
                  <select
                    className="input sm-select"
                    style={{ width: 'auto', padding: '2px 8px', fontSize: 12 }}
                    value={dailyGoal}
                    onChange={(e) => updateDailyGoal(Number(e.target.value))}
                    aria-label="Daily problem target"
                  >
                    {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>{n} / day</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 6 }}>
                  <strong className="mono" style={{ fontSize: 22 }}>{stats.todaySolved}/{dailyGoal}</strong>
                  <span style={{ fontSize: 12.5, color: stats.todaySolved >= dailyGoal ? 'var(--ok)' : 'var(--muted)' }}>
                    {stats.todaySolved >= dailyGoal ? 'Daily goal achieved!' : `${dailyGoal - stats.todaySolved} more accepted today`}
                  </span>
                </div>
                <div className="bar-track" style={{ height: 10, marginTop: 10 }}>
                  <div className="bar-fill easy" style={{ width: `${goalPct}%` }} />
                </div>
              </div>

              <div className="history-card dash-box">
                <div className="dash-box-title">
                  <Flame size={15} /> 12-Week Activity Heatmap ({stats.totalAttempts} runs)
                </div>
                <div className="heatmap-grid" aria-label="Daily coding activity heatmap">
                  {(stats.activityHeatmap ?? []).map((cell) => {
                    const lvl = cell.count === 0 ? 0 : cell.count === 1 ? 1 : cell.count <= 3 ? 2 : cell.count <= 5 ? 3 : 4;
                    return (
                      <div
                        key={cell.date}
                        className={`heatmap-cell lvl-${lvl}`}
                        title={`${cell.date}: ${cell.count} run(s), ${cell.accepted} accepted`}
                      />
                    );
                  })}
                </div>
                <div className="heatmap-legend">
                  <span>Less</span>
                  <span className="heatmap-cell lvl-0" />
                  <span className="heatmap-cell lvl-1" />
                  <span className="heatmap-cell lvl-2" />
                  <span className="heatmap-cell lvl-3" />
                  <span className="heatmap-cell lvl-4" />
                  <span>More</span>
                </div>
              </div>
            </div>

            {/* Difficulty & Topic Breakdown */}
            <div className="dash-two-col">
              <div className="history-card dash-box">
                <div className="dash-box-title">
                  <Trophy size={15} /> Difficulty Progress
                </div>
                {(['Easy', 'Medium', 'Hard'] as const).map((lvl) => {
                  const row = stats.difficulty[lvl];
                  const pct = row.total > 0 ? Math.round((row.solved / row.total) * 100) : 0;
                  return (
                    <div key={lvl} className="bar-row">
                      <div className="bar-meta">
                        <span className={`diff-badge ${lvl.toLowerCase()}`}>{lvl}</span>
                        <span className="mono">{row.solved}/{row.total} ({pct}%)</span>
                      </div>
                      <div className="bar-track">
                        <div className={`bar-fill ${lvl.toLowerCase()}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="history-card dash-box">
                <div className="dash-box-title">
                  <TrendingUp size={15} /> Topic Mastery
                </div>
                <div className="topic-list">
                  {stats.topics.map((t) => {
                    const pct = t.total > 0 ? Math.round((t.solved / t.total) * 100) : 0;
                    return (
                      <div key={t.topic} className="bar-row">
                        <div className="bar-meta">
                          <span>{t.topic}</span>
                          <span className="mono">{t.solved}/{t.total}</span>
                        </div>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Notifications & Action Feed */}
            {notifications.length > 0 && (
              <div className="history-card dash-box" style={{ marginTop: 14 }}>
                <div className="dash-box-title">
                  <Bell size={15} style={{ color: 'var(--accent)' }} /> Action Feed ({notifications.length})
                </div>
                <div className="dash-mini-list">
                  {notifications.map((n) => (
                    <div key={n.id} className="dash-mini-row">
                      <div>
                        <strong style={{ fontSize: 13 }}>{n.title}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{n.detail}</div>
                      </div>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          window.location.hash = n.href;
                        }}
                      >
                        Open <ArrowRight size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Personal Coding Coach */}
            <div className="history-card dash-box" style={{ marginTop: 14 }}>
              <div className="dash-box-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={15} style={{ color: 'var(--accent)' }} /> AI Personal Coding Coach
                </span>
                <button type="button" className="btn sm primary" disabled={coachBusy} onClick={generateCoachPlan}>
                  <Sparkles size={12} /> {coachBusy ? 'Generating Plan...' : coachPlan ? 'Refresh 7-Day Plan' : 'Generate 7-Day AI Study Plan'}
                </button>
              </div>
              {coachErr && <div className="form-error" style={{ marginTop: 8 }}>{coachErr}</div>}
              {coachPlan ? (
                <div style={{ marginTop: 10 }}>
                  <MarkdownText text={coachPlan} />
                  {coachModel && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Generated live by {coachModel} using your real dashboard metrics.</div>}
                </div>
              ) : (
                <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Uses your actual solved count, streak, accuracy, weak topics, and unresolved mistakes to generate a custom 7-day study plan matching your {dailyGoal}/day goal.
                </p>
              )}
            </div>

            {/* Weak Topics & Mistake Notebook */}
            <div className="dash-two-col" style={{ marginTop: 14 }}>
              <div className="history-card dash-box">
                <div className="dash-box-title">
                  <TrendingUp size={15} /> {stats.totalAttempts === 0 ? 'Recommended Diagnostic Start' : 'Topic Mastery & Focus Areas'}
                </div>
                {stats.totalAttempts === 0 ? (
                  <div className="form-hint" style={{ marginBottom: 8 }}>
                    No submissions recorded yet — these are starter diagnostic topics, not weaknesses.
                  </div>
                ) : null}
                {(stats.weakTopics ?? []).length === 0 ? (
                  <div className="history-empty">All attempted topics mastered!</div>
                ) : (
                  <div className="dash-mini-list">
                    {(stats.weakTopics ?? []).map((wt) => {
                      const statusLabel: Record<string, string> = {
                        unattempted: 'Unattempted',
                        insufficient_data: 'Insufficient Data',
                        needs_improvement: 'Needs Improvement',
                        developing: 'Developing',
                        proficient: 'Proficient',
                        mastered: 'Mastered',
                      };
                      return (
                      <div key={wt.topic} className="dash-mini-row">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13 }}>{wt.topic}</strong>
                            <span className="lang-pill" style={{ fontSize: 10.5 }}>{statusLabel[wt.masteryStatus] ?? wt.masteryStatus}</span>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                            {wt.solved}/{wt.total} solved{wt.attempted > 0 ? ` • ${wt.attempted} run(s)` : ''}
                          </div>
                        </div>
                        {wt.recommendedProblemId && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => {
                              const p = findProblem(wt.recommendedProblemId!);
                              onPracticeProblem(p.id, p.title, p.timeLimitMin);
                            }}
                          >
                            Practice Next <ArrowRight size={12} />
                          </button>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="history-card dash-box">
                <div className="dash-box-title">
                  <AlertTriangle size={15} /> Mistake Notebook (Retry Unsolved)
                </div>
                {(stats.frequentMistakes ?? []).length === 0 ? (
                  <div className="history-empty">No unresolved failed runs recorded yet.</div>
                ) : (
                  <div className="dash-mini-list">
                    {(stats.frequentMistakes ?? []).map((m) => (
                      <div key={m.problemId} className="dash-mini-row">
                        <div>
                          <strong style={{ fontSize: 13 }}>{m.problemTitle}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                            {m.difficulty} • {m.failCount} failed run(s)
                          </div>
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
            </div>

            {/* My Assessments & Upcoming Interviews */}
            <div className="dash-two-col" style={{ marginTop: 14 }}>
              <div className="history-card dash-box">
                <div className="dash-box-title" style={{ justifyContent: 'space-between' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Trophy size={15} /> My Assessments ({myAssessments.length})
                  </span>
                  {onOpenAssessments && (
                    <button type="button" className="btn sm" onClick={onOpenAssessments}>
                      Join / View All
                    </button>
                  )}
                </div>
                {myAssessments.length === 0 ? (
                  <div className="history-empty">No timed assessments joined yet.</div>
                ) : (
                  <div className="dash-mini-list">
                    {myAssessments.slice(0, 5).map((a) => (
                      <div key={a.code} className="dash-mini-row">
                        <div>
                          <strong style={{ fontSize: 13 }}>{a.title}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                            <span className="mono">{a.code}</span> • {a.status} • {a.score}/{a.maxScore}
                          </div>
                        </div>
                        {onOpenAssessmentCode && (
                          <button type="button" className="btn sm" onClick={() => onOpenAssessmentCode(a.code)}>
                            Open
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="history-card dash-box">
                <div className="dash-box-title" style={{ justifyContent: 'space-between' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={15} /> Upcoming Interviews ({upcomingSchedules.length})
                  </span>
                  {onOpenSchedule && (
                    <button type="button" className="btn sm" onClick={onOpenSchedule}>
                      Schedule
                    </button>
                  )}
                </div>
                {upcomingSchedules.length === 0 ? (
                  <div className="history-empty">No upcoming scheduled interviews.</div>
                ) : (
                  <div className="dash-mini-list">
                    {upcomingSchedules.slice(0, 5).map((s) => (
                      <div key={s.id} className="dash-mini-row">
                        <div>
                          <strong style={{ fontSize: 13 }}>{s.title}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                            {new Date(s.scheduledAt).toLocaleString()} • {s.durationMin}m
                          </div>
                        </div>
                        <span className="lang-pill">{s.language}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Bookmarks */}
            <section className="home-section">
              <div className="section-head">
                <h2>Bookmarked Problems ({stats.bookmarkedIds.length})</h2>
              </div>
              {stats.bookmarkedIds.length === 0 ? (
                <div className="history-card">
                  <div className="history-empty">No bookmarks yet. Star any problem on the Home page to save it here.</div>
                </div>
              ) : (
                <div className="problem-grid">
                  {stats.bookmarkedIds.map((pid) => {
                    const p = findProblem(pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        className="problem-card"
                        onClick={() => onPracticeProblem(p.id, p.title, p.timeLimitMin)}
                      >
                        <div className="problem-card-top">
                          <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                          <Play size={12} />
                        </div>
                        <h3>{p.title}</h3>
                        <div className="problem-cat">{p.category}</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Submissions */}
            <section className="home-section">
              <div className="section-head">
                <h2>Recent Test Runs</h2>
              </div>
              <div className="history-card">
                {stats.recentSubmissions.length === 0 ? (
                  <div className="history-empty">
                    No test runs recorded yet. Open any challenge in JavaScript and click <strong>Run Tests</strong> to record progress!
                  </div>
                ) : (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead>
                        <tr>
                          <th>Problem</th>
                          <th>Difficulty</th>
                          <th>Language</th>
                          <th>Result</th>
                          <th>Runtime</th>
                          <th>When</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.recentSubmissions.map((s) => (
                          <tr
                            key={s.id}
                            onClick={() => onPracticeProblem(s.problemId, s.problemTitle, findProblem(s.problemId).timeLimitMin)}
                          >
                            <td>
                              <div className="cell-title">{s.problemTitle}</div>
                              <div className="cell-sub">{s.category}</div>
                            </td>
                            <td>
                              <span className={`diff-badge ${s.difficulty.toLowerCase()}`}>{s.difficulty}</span>
                            </td>
                            <td><span className="lang-pill">{s.language}</span></td>
                            <td>
                              <span className={`test-summary-pill ${s.accepted ? 'pass' : 'fail'}`} style={{ marginLeft: 0 }}>
                                {s.accepted ? 'Accepted' : `${s.passedCount}/${s.totalCount} Passed`}
                              </span>
                            </td>
                            <td className="mono">{s.durationMs.toFixed(1)}ms</td>
                            <td className="cell-sub">{new Date(s.createdAt).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* Section B — Interview Management (Strictly separate from Personal Practice!) */}
            {showInterviewMgmt && (
              <section className="home-section">
                <div className="dash-section-banner interviewer">
                  <strong>Section B — Interview Management</strong>
                  <span>Owned live interview rooms only — personal practice never appears here.</span>
                </div>
                <div className="kpi-grid" style={{ marginTop: 12 }}>
                  <div className="kpi-card">
                    <div className="kpi-icon"><Code2 size={18} /></div>
                    <div>
                      <div className="kpi-val">{myRooms.length}</div>
                      <div className="kpi-label">Total Interview Rooms</div>
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-icon ok"><CheckCircle2 size={18} /></div>
                    <div>
                      <div className="kpi-val">{completedInterviews}</div>
                      <div className="kpi-label">Conducted &amp; Completed</div>
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-icon warn"><Target size={18} /></div>
                    <div>
                      <div className="kpi-val">{activeInterviews}</div>
                      <div className="kpi-label">Active Rooms</div>
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-icon violet"><TrendingUp size={18} /></div>
                    <div>
                      <div className="kpi-val">{myRooms.length > 0 ? Math.round((completedInterviews / myRooms.length) * 100) : 0}%</div>
                      <div className="kpi-label">Completion Rate</div>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                  {onOpenAssessments && (
                    <button type="button" className="btn primary sm" onClick={onOpenAssessments}>
                      Manage Timed Assessments
                    </button>
                  )}
                  {onOpenSchedule && (
                    <button type="button" className="btn sm" onClick={onOpenSchedule}>
                      Schedule Interview / Exam
                    </button>
                  )}
                  <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/classroom'; }}>
                    Classroom Exams
                  </button>
                </div>
                {myRooms.length > 0 && (
                  <div className="history-card" style={{ marginTop: 12 }}>
                    <div className="history-table-wrap">
                      <table className="history-table">
                        <thead><tr><th>Code</th><th>Session</th><th>Problem</th><th>Status</th></tr></thead>
                        <tbody>
                          {myRooms.slice(0, 5).map((r) => (
                            <tr key={r.id} onClick={() => { window.location.hash = `#/room/${r.id}`; }}>
                              <td><span className="cls-code-badge">{r.id}</span></td>
                              <td><div className="cell-title">{r.title}</div><div className="cell-sub">{r.candidateName}</div></td>
                              <td>{r.problemTitle}</td>
                              <td><span className={`cls-status-pill ${r.status === 'active' ? 'active' : r.status === 'completed' ? 'ended' : ''}`}>{r.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
};
