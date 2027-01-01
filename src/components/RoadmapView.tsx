import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Code2,
  Compass,
  Database,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { LEARNING_ROADMAPS, type RoadmapItem, type RoadmapTrack } from '../../shared/roadmaps';
import type { UserProfile } from '../../shared/types';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface RoadmapViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenProblem: (problemId: string) => void;
  onOpenSql: () => void;
  onOpenQuiz: () => void;
  onOpenVisualizer: () => void;
  onOpenAiInterview: () => void;
}

const STORAGE_KEY = 'codepair:roadmap-manual-done';

function loadManualDone(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export const RoadmapView: React.FC<RoadmapViewProps> = ({
  user,
  theme,
  onCycleTheme,
  onBack,
  onOpenProblem,
  onOpenSql,
  onOpenQuiz,
  onOpenVisualizer,
  onOpenAiInterview,
}) => {
  const [levelFilter, setLevelFilter] = useState<'All' | RoadmapTrack['level']>('All');
  const [selectedId, setSelectedId] = useState<string>(LEARNING_ROADMAPS[0].id);
  const [solvedIds, setSolvedIds] = useState<Set<string>>(new Set());
  const [manualDone, setManualDone] = useState<Set<string>>(() => loadManualDone());

  useEffect(() => {
    if (!user) {
      setSolvedIds(new Set());
      return;
    }
    fetch('/api/dashboard', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.stats?.solvedIds) {
          setSolvedIds(new Set(d.stats.solvedIds));
        }
      })
      .catch(() => {});
    fetch('/api/progress', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const remoteDone: unknown = d?.progress?.roadmap?.doneIds;
        if (Array.isArray(remoteDone) && remoteDone.length > 0) {
          setManualDone((prev) => {
            const merged = new Set([...prev, ...remoteDone.map(String)]);
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(merged))); } catch { /* ignore */ }
            return merged;
          });
        }
      })
      .catch(() => {});
  }, [user]);

  const toggleManual = (itemId: string) => {
    setManualDone((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      const arr = Array.from(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
      } catch {
        // ignore storage quota errors
      }
      if (user) {
        fetch('/api/progress/roadmap', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ payload: { doneIds: arr } }),
        }).catch(() => {});
      }
      return next;
    });
  };

  const isItemDone = (item: RoadmapItem): boolean => {
    if (item.kind === 'problem' && item.problemId) {
      return solvedIds.has(item.problemId) || manualDone.has(item.id);
    }
    return manualDone.has(item.id);
  };

  const visibleTracks = useMemo(
    () =>
      levelFilter === 'All'
        ? LEARNING_ROADMAPS
        : LEARNING_ROADMAPS.filter((t) => t.level === levelFilter),
    [levelFilter]
  );

  const activeTrack =
    visibleTracks.find((t) => t.id === selectedId) ?? visibleTracks[0] ?? LEARNING_ROADMAPS[0];

  const trackProgress = (track: RoadmapTrack) => {
    const total = track.items.length;
    const done = track.items.filter(isItemDone).length;
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  };

  const launchItem = (item: RoadmapItem) => {
    if (item.kind === 'problem' && item.problemId) onOpenProblem(item.problemId);
    else if (item.kind === 'sql') onOpenSql();
    else if (item.kind === 'quiz') onOpenQuiz();
    else if (item.kind === 'visualizer') onOpenVisualizer();
    else if (item.kind === 'ai-interview') onOpenAiInterview();
    else toggleManual(item.id);
  };

  const iconForKind = (kind: RoadmapItem['kind']) => {
    if (kind === 'problem') return <Code2 size={15} />;
    if (kind === 'sql') return <Database size={15} />;
    if (kind === 'ai-interview') return <Sparkles size={15} />;
    if (kind === 'visualizer') return <Play size={15} />;
    if (kind === 'quiz') return <Trophy size={15} />;
    return <BookOpen size={15} />;
  };

  const labelForKind = (kind: RoadmapItem['kind']) => {
    if (kind === 'problem') return 'Practice';
    if (kind === 'sql') return 'SQL Lab';
    if (kind === 'ai-interview') return 'AI Mock';
    if (kind === 'visualizer') return 'Visualize';
    if (kind === 'quiz') return 'Quiz';
    return 'Mark Done';
  };

  const activeProg = trackProgress(activeTrack);

  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          <div className="brand-icon">
            <Compass size={18} />
          </div>
          <span className="brand-name">Learning Roadmaps</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className="home-main">
        <div className="section-head" style={{ marginBottom: 14 }}>
          <h2>Structured Placement &amp; Interview Roadmaps</h2>
          <p>
            11 guided tracks linking directly to real challenges in Solo Practice, SQL Lab, Quiz, Visualizer, and AI Mock Interview.
            {user
              ? ' Coding problems auto-check as Accepted from your real submissions.'
              : ' Sign in to auto-sync solved coding problems (study checklists save locally in your browser).'}
          </p>
        </div>

        <div className="cls-tabs" style={{ marginBottom: 16 }}>
          {(['All', 'Beginner', 'Intermediate', 'Advanced', 'Placement'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`cls-tab ${levelFilter === lvl ? 'active' : ''}`}
              onClick={() => setLevelFilter(lvl)}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="roadmap-layout">
          <aside className="roadmap-sidebar">
            {visibleTracks.map((track) => {
              const p = trackProgress(track);
              const isSelected = activeTrack.id === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  className={`roadmap-track-card ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedId(track.id)}
                >
                  <div className="roadmap-track-top">
                    <span className="lang-pill">{track.level}</span>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                      {p.done}/{p.total}
                    </span>
                  </div>
                  <strong>{track.title}</strong>
                  <div className="roadmap-track-meta">{track.estWeeks}w • {track.items.length} steps</div>
                  <div className="bar-track" style={{ marginTop: 6 }}>
                    <div className="bar-fill" style={{ width: `${p.pct}%` }} />
                  </div>
                </button>
              );
            })}
          </aside>

          <section className="history-card roadmap-detail">
            <div className="roadmap-detail-head">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span className="lang-pill">{activeTrack.level}</span>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Est. {activeTrack.estWeeks} weeks
                  </span>
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 20 }}>{activeTrack.title}</h3>
                <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>{activeTrack.summary}</p>
              </div>
              <div className="roadmap-pct-box">
                <strong>{activeProg.pct}%</strong>
                <span>{activeProg.done}/{activeProg.total} done</span>
              </div>
            </div>

            <div className="bar-track" style={{ height: 8, margin: '14px 0' }}>
              <div className="bar-fill" style={{ width: `${activeProg.pct}%` }} />
            </div>

            <div className="roadmap-meta-grid">
              <div className="roadmap-info-box">
                <strong>Prerequisites</strong>
                <span>{activeTrack.prerequisites.join(' • ')}</span>
              </div>
              <div className="roadmap-info-box">
                <strong>Completion Milestone</strong>
                <span>{activeTrack.milestone}</span>
              </div>
            </div>

            <div className="roadmap-steps">
              {activeTrack.items.map((item, idx) => {
                const done = isItemDone(item);
                const autoSolved = Boolean(item.kind === 'problem' && item.problemId && solvedIds.has(item.problemId));
                return (
                  <div key={item.id} className={`roadmap-step-row ${done ? 'done' : ''}`}>
                    <button
                      type="button"
                      className="roadmap-check-btn"
                      onClick={() => toggleManual(item.id)}
                      title={autoSolved ? 'Accepted submission recorded' : done ? 'Unmark step' : 'Mark step complete'}
                      aria-label={done ? 'Completed' : 'Mark complete'}
                    >
                      {done ? <CheckCircle2 size={18} style={{ color: 'var(--ok)' }} /> : <Circle size={18} />}
                    </button>

                    <div className="roadmap-step-body">
                      <div className="roadmap-step-title">
                        <span className="mono" style={{ color: 'var(--muted)', fontSize: 11.5 }}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span style={{ color: 'var(--accent)' }}>{iconForKind(item.kind)}</span>
                        <strong>{item.label}</strong>
                        {autoSolved && <span className="chip-green">Accepted</span>}
                      </div>
                      <div className="roadmap-step-note">{item.revisionNote}</div>
                    </div>

                    <button type="button" className="btn sm" onClick={() => launchItem(item)}>
                      {labelForKind(item.kind)} {item.kind !== 'guide' && <ArrowRight size={12} />}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
