import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Clock,
  Code2,
  Download,
  Play,
  Trash2,
} from 'lucide-react';
import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import type { Language, ScheduledInterview, UserProfile } from '../../shared/types';
import { ConfirmDialog } from './ConfirmDialog';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface ScheduleViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onLaunchRoom: (roomId: string, interviewerKey: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  user,
  theme,
  onCycleTheme,
  onBack,
  onOpenAuth,
  onLaunchRoom,
}) => {
  const [schedules, setSchedules] = useState<ScheduledInterview[]>([]);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState('Technical Interview');
  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [problemId, setProblemId] = useState(PROBLEM_BANK[0].id);
  const [language, setLanguage] = useState<Language>('javascript');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 1000 * 60 * 60 * 24);
    d.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [durationMin, setDurationMin] = useState(45);
  const [timezone, setTimezone] = useState<string>(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata');
  const [calView, setCalView] = useState<'upcoming' | 'today' | 'weekly' | 'past'>('upcoming');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduledInterview | null>(null);

  const load = () => {
    if (!user) return;
    setLoading(true);
    fetch('/api/schedules', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { schedules: [] }))
      .then((d) => setSchedules(d.schedules ?? []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title,
          candidateName: candidateName || 'Candidate',
          candidateEmail,
          problemId,
          language,
          scheduledAt: new Date(scheduledAt).toISOString(),
          durationMin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not schedule interview.');
        return;
      }
      setCandidateName('');
      setCandidateEmail('');
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleLaunch = async (sch: ScheduledInterview) => {
    const res = await fetch(`/api/schedules/${sch.id}/launch`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) return;
    const data = await res.json();
    onLaunchRoom(data.room.id, data.interviewerKey);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await fetch(`/api/schedules/${deleteTarget.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    setDeleteTarget(null);
    load();
  };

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
          <span className="brand-name">Schedule</span>
        </div>
        <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
      </header>

      <main className="home-main">
        {!user ? (
          <div className="history-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
            <Calendar size={36} style={{ color: 'var(--accent)', marginBottom: 12 }} />
            <h2 style={{ margin: '0 0 8px' }}>Schedule Interviews &amp; Export Calendar Invites</h2>
            <p style={{ color: 'var(--muted)', maxWidth: 460, margin: '0 auto 20px', fontSize: 14 }}>
              Sign in to plan upcoming interviews, download <code>.ics</code> files for Google/Outlook Calendar,
              and launch live rooms with one click.
            </p>
            <button type="button" className="btn primary lg" onClick={() => onOpenAuth('login')}>
              Sign In to Continue
            </button>
          </div>
        ) : (() => {
          const nowMs = Date.now();
          const todayStr = new Date().toISOString().slice(0, 10);
          const filteredSchedules = schedules.filter((sch) => {
            const ts = Date.parse(sch.scheduledAt);
            if (calView === 'today') return new Date(ts).toISOString().slice(0, 10) === todayStr;
            if (calView === 'weekly') return ts >= nowMs - 3600_000 && ts <= nowMs + 7 * 86400_000;
            if (calView === 'past') return ts < nowMs - 3600_000;
            return ts >= nowMs - 3600_000;
          });
          const schedDateObj = new Date(scheduledAt);
          const validPreview = !Number.isNaN(schedDateObj.getTime());
          const lobbyOpenObj = validPreview ? new Date(schedDateObj.getTime() - 15 * 60_000) : null;
          const finishObj = validPreview ? new Date(schedDateObj.getTime() + durationMin * 60_000) : null;
          return (
          <>
          {/* Unified Scheduling Mode Strip (reuses existing engines without duplication!) */}
          <div className="history-card" style={{ padding: 14, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <strong style={{ fontSize: 13.5 }}>Unified Scheduler — Choose Format:</strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="btn sm primary">1-to-1 Interview</span>
              <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/assessments'; }}>Multi-Question Assessment</button>
              <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/classroom'; }}>Classroom Examination</button>
              <button type="button" className="btn sm" onClick={() => { window.location.hash = '#/create'; }}>All Room Modes</button>
            </div>
          </div>

          <div className="hero-grid">
            <div>
              <div className="section-head">
                <h2>Scheduled Interviews ({filteredSchedules.length}/{schedules.length})</h2>
                <p>Export a `.ics` calendar file or launch the live room right on time.</p>
              </div>
              <div className="cls-tabs" style={{ marginBottom: 12 }}>
                {(['upcoming', 'today', 'weekly', 'past'] as const).map((v) => (
                  <button key={v} type="button" className={`cls-tab ${calView === v ? 'active' : ''}`} onClick={() => setCalView(v)}>
                    {v[0].toUpperCase() + v.slice(1)}
                  </button>
                ))}
              </div>
              {loading ? (
                <div className="history-card"><div className="history-empty">Loading schedule...</div></div>
              ) : filteredSchedules.length === 0 ? (
                <div className="history-card"><div className="history-empty">No {calView} interviews in this view.</div></div>
              ) : (
                <div className="mcq-list">
                  {filteredSchedules.map((sch) => (
                    <div key={sch.id} className="history-card mcq-card">
                      <div className="mcq-meta">
                        <span className="room-code">
                          <Clock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                          {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(new Date(sch.scheduledAt))} ({timezone}) · {sch.durationMin}m
                        </span>
                        <span className="lang-pill">{sch.language}</span>
                      </div>
                      <h3 className="mcq-q" style={{ marginBottom: 4 }}>{sch.title}</h3>
                      <div className="cell-sub" style={{ marginBottom: 12 }}>
                        Candidate: <strong>{sch.candidateName}</strong>
                        {sch.candidateEmail && ` (${sch.candidateEmail})`} · {sch.problemTitle}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn primary sm" onClick={() => handleLaunch(sch)}>
                          <Play size={12} /> {sch.roomId ? 'Launch New Room' : 'Start Live Room'}
                        </button>
                        <a
                          className="btn sm"
                          href={`/api/schedules/${sch.id}/ics`}
                          style={{ textDecoration: 'none' }}
                        >
                          <Download size={12} /> Download .ics
                        </a>
                        <button
                          type="button"
                          className="icon-pill danger"
                          title="Delete schedule"
                          onClick={() => setDeleteTarget(sch)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleCreate} className="create-card">
              <div className="create-head">
                <h2>Schedule New Session</h2>
                <CalendarPlus size={16} style={{ color: 'var(--accent)' }} />
              </div>
              <label className="field">
                <span>Interview Title</span>
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>Candidate Name</span>
                  <input className="input" placeholder="e.g. Alex" value={candidateName} onChange={(e) => setCandidateName(e.target.value)} required />
                </label>
                <label className="field">
                  <span>Email (optional)</span>
                  <input type="email" className="input" placeholder="alex@example.com" value={candidateEmail} onChange={(e) => setCandidateEmail(e.target.value)} />
                </label>
              </div>
              <label className="field">
                <span>Problem</span>
                <select
                  className="input"
                  value={problemId}
                  onChange={(e) => {
                    setProblemId(e.target.value);
                    setDurationMin(findProblem(e.target.value).timeLimitMin);
                  }}
                >
                  {PROBLEM_BANK.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.difficulty}] {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="field-row">
                <label className="field">
                  <span>Date &amp; Time</span>
                  <input
                    type="datetime-local"
                    className="input"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  <span>Duration (min)</span>
                  <input
                    type="number"
                    className="input mono"
                    min={15}
                    max={180}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    required
                  />
                </label>
              </div>
              <label className="field">
                <span>Timezone</span>
                <select className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {Array.from(new Set([Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata', 'Asia/Kolkata', 'UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Asia/Singapore', 'Asia/Tokyo'])).map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </label>
              {validPreview && (
                <div className="form-hint" style={{ fontSize: 12 }}>
                  <div><strong>Local ({timezone}):</strong> {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(schedDateObj)}</div>
                  <div><strong>UTC:</strong> {schedDateObj.toISOString().replace('T', ' ').slice(0, 16)} UTC</div>
                  <div><strong>Lobby Opens:</strong> {lobbyOpenObj ? new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: timezone }).format(lobbyOpenObj) : '—'} • <strong>Est. Finish:</strong> {finishObj ? new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: timezone }).format(finishObj) : '—'}</div>
                </div>
              )}
              <label className="field">
                <span>Language</span>
                <select className="input" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                  <option value="javascript">JavaScript (Live Tests)</option>
                  <option value="python">Python 3 (Live Pyodide)</option>
                  <option value="java">Java (Remote Exec)</option>
                </select>
              </label>
              {error && <div className="form-error">{error}</div>}
              <button type="submit" className="btn primary lg" disabled={saving}>
                {saving ? 'Saving...' : 'Schedule Interview'}
              </button>
            </form>
          </div>
          </>
          );
        })()}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Scheduled Interview?"
        message={`Remove "${deleteTarget?.title ?? ''}" from your schedule?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
