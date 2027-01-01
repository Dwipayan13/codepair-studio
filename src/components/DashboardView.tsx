import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Code2,
  Flame,
  Play,
  Target,
  TrendingUp,
  Trophy,
  User,
} from 'lucide-react';
import { findProblem } from '../../shared/problems';
import type { DashboardStats, UserProfile } from '../../shared/types';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface DashboardViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onPracticeProblem: (problemId: string, title: string, durationMin: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  theme,
  onCycleTheme,
  onBack,
  onOpenAuth,
  onPracticeProblem,
}) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setStats(null);
      return;
    }
    setLoading(true);
    setError(null);
    fetch('/api/dashboard', { credentials: 'include' })
      .then(async (r) => {
        if (!r.ok) throw new Error('Unable to load dashboard analytics.');
        return r.json();
      })
      .then((d) => setStats(d.stats))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, [user]);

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
              topic mastery analytics, and bookmarked challenges. All stats come from your actual runs.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button type="button" className="btn primary lg" onClick={() => onOpenAuth('register')}>
                Create Free Account
              </button>
              <button type="button" className="btn lg" onClick={() => onOpenAuth('login')}>
                Sign In
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="history-card">
            <div className="history-empty">Loading your analytics...</div>
          </div>
        ) : error ? (
          <div className="history-card">
            <div className="history-empty">{error}</div>
          </div>
        ) : stats ? (
          <>
            <div className="section-head">
              <h2>Welcome back, {user.name}</h2>
              <p>Live progress computed strictly from your recorded test submissions and bookmarks.</p>
            </div>

            {/* Top KPI Cards */}
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-icon"><CheckCircle2 size={18} /></div>
                <div>
                  <div className="kpi-val">{stats.totalSolved}/{stats.totalProblems}</div>
                  <div className="kpi-label">Problems Solved</div>
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-icon warn"><Flame size={18} /></div>
                <div>
                  <div className="kpi-val">{stats.streakDays}d</div>
                  <div className="kpi-label">Active Streak</div>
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
                <div className="kpi-icon violet"><Bookmark size={18} /></div>
                <div>
                  <div className="kpi-val">{stats.bookmarkedIds.length}</div>
                  <div className="kpi-label">Bookmarked</div>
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
          </>
        ) : null}
      </main>
    </div>
  );
};
