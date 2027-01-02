import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Code2,
  Compass,
  Database,
  Flag,
  Grid,
  List,
  Maximize2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  LEARNING_ROADMAPS,
  SQL_CHALLENGE_COUNT,
  type RoadmapItem,
  type RoadmapTrack,
} from '../../shared/roadmaps';
import type { McqTopic } from '../../shared/mcqs';
import { PROBLEM_BANK } from '../../shared/problems';
import type { Language, UserProfile, WorkspaceMode } from '../../shared/types';
import type { ThemeMode } from '../App';
import {
  CONCEPT_LESSONS,
  buildFallbackRoadmap,
  buildSkillTreeLayout,
  generateStudyPlan,
  getTrackMeta,
  groupTrackIntoModules,
  hasPrerequisiteCycle,
  loadCustomRoadmaps,
  loadRevisionIds,
  loadRoadmapNavState,
  rescheduleMissedTasks,
  saveCustomRoadmaps,
  saveRevisionIds,
  saveRoadmapNavState,
  saveRoadmapReturn,
  type RoadmapDisplayMode,
  type RoadmapMainTab,
  type StudyTask,
  type TrackDifficulty,
  type TrackPurpose,
} from '../utils/roadmapHelpers';
import { AppShell } from './AppShell';

interface RoadmapViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  onCycleTheme: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenCommandPalette?: () => void;
  initialTrackId?: string;
  onOpenProblem: (problemId: string, lang?: Language) => void;
  onOpenSql: () => void;
  onOpenQuiz: (topic?: McqTopic | 'All') => void;
  onOpenVisualizer: (opts?: {
    algo?: string;
    viewMode?: 'core' | 'labs' | 'advanced' | 'pathfinding' | 'cs' | 'code';
    csTopic?: string;
  }) => void;
  onOpenAiInterview: (mode?: string) => void;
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

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const RoadmapView: React.FC<RoadmapViewProps> = ({
  user,
  theme,
  workspaceMode,
  onSwitchWorkspace,
  onCycleTheme,
  onOpenAuth,
  onOpenCommandPalette,
  initialTrackId,
  onOpenProblem,
  onOpenSql,
  onOpenQuiz,
  onOpenVisualizer,
  onOpenAiInterview,
  onNavigate,
}) => {
  const savedState = useMemo(() => loadRoadmapNavState(), []);

  const [customTracks, setCustomTracks] = useState<RoadmapTrack[]>(() => loadCustomRoadmaps(user?.id));
  useEffect(() => {
    setCustomTracks(loadCustomRoadmaps(user?.id));
  }, [user?.id]);

  const allTracks = useMemo(() => [...LEARNING_ROADMAPS, ...customTracks], [customTracks]);

  const [activeTab, setActiveTab] = useState<RoadmapMainTab>(() => savedState.activeTab ?? 'my');
  const [displayMode, setDisplayMode] = useState<RoadmapDisplayMode>(() => savedState.displayMode ?? 'tree');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | TrackDifficulty>(
    () => savedState.difficultyFilter ?? 'All'
  );
  const [purposeFilter, setPurposeFilter] = useState<'All' | TrackPurpose>(
    () => savedState.purposeFilter ?? 'All'
  );
  const [statusFilter, setStatusFilter] = useState<'All' | 'In Progress' | 'Completed' | 'Not Started'>(
    () => savedState.statusFilter ?? 'All'
  );
  const [exploreLayout, setExploreLayout] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState<string>(() => savedState.search ?? '');

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialTrackId && [...LEARNING_ROADMAPS, ...loadCustomRoadmaps(user?.id)].some((t) => t.id === initialTrackId)) {
      return initialTrackId;
    }
    if (savedState.selectedId) return savedState.selectedId;
    return LEARNING_ROADMAPS[0].id;
  });

  // Sync URL ?track= changes without clobbering user choice
  useEffect(() => {
    if (initialTrackId && allTracks.some((t) => t.id === initialTrackId)) {
      setSelectedId(initialTrackId);
    }
  }, [initialTrackId, allTracks]);

  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>(
    () => savedState.expandedModules ?? {}
  );
  const [solvedIds, setSolvedIds] = useState<Set<string>>(new Set());
  const [manualDone, setManualDone] = useState<Set<string>>(() => loadManualDone());
  const [revisionIds, setRevisionIds] = useState<string[]>(() => loadRevisionIds());
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [treeZoom, setTreeZoom] = useState<number>(1);
  const [showLessonAnswer, setShowLessonAnswer] = useState<Record<string, boolean>>({});

  // Study Planner state
  const [planStart, setPlanStart] = useState<string>(() => todayIso());
  const [planTarget, setPlanTarget] = useState<string>(() => addDaysIso(21));
  const [planDailyMin, setPlanDailyMin] = useState<number>(45);
  const [planWeekdaysOnly, setPlanWeekdaysOnly] = useState<boolean>(false);
  const [rescheduledTasks, setRescheduledTasks] = useState<StudyTask[] | null>(null);

  // Builder state
  const [bTitle, setBTitle] = useState('');
  const [bGoal, setBGoal] = useState<'Placement' | 'Interview' | 'Academic' | 'Career'>('Placement');
  const [bLevel, setBLevel] = useState<TrackDifficulty>('Beginner');
  const [bWeeks, setBWeeks] = useState<number>(3);
  const [bLang, setBLang] = useState<'javascript' | 'python' | 'java'>('javascript');
  const [bFocus, setBFocus] = useState<string[]>(['Arrays', 'Strings']);
  const [builderMsg, setBuilderMsg] = useState<string | null>(null);

  const restoredScrollRef = useRef(false);

  // Hydrate server solved + manual checklist progress safely
  useEffect(() => {
    if (!user) {
      setSolvedIds(new Set());
      return;
    }
    fetch('/api/dashboard', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.stats?.solvedIds) setSolvedIds(new Set(d.stats.solvedIds));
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

  // Restore scroll position once after mount when returning from a quiz/lab
  useEffect(() => {
    if (!restoredScrollRef.current && savedState.scrollY && savedState.scrollY > 0) {
      restoredScrollRef.current = true;
      requestAnimationFrame(() => window.scrollTo(0, savedState.scrollY ?? 0));
    }
  }, [savedState.scrollY]);

  // Persist navigation state continuously (so returning from SQL quiz never resets to Beginner DSA!)
  useEffect(() => {
    saveRoadmapNavState({
      selectedId,
      activeTab,
      displayMode,
      difficultyFilter,
      purposeFilter,
      statusFilter,
      search,
      expandedModules,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    });
  }, [selectedId, activeTab, displayMode, difficultyFilter, purposeFilter, statusFilter, search, expandedModules]);

  const toggleManual = (itemId: string) => {
    setManualDone((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      const arr = Array.from(next);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(arr)); } catch { /* ignore */ }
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

  const toggleRevision = (itemId: string) => {
    setRevisionIds((prev) => {
      const next = prev.includes(itemId) ? prev.filter((x) => x !== itemId) : [...prev, itemId];
      saveRevisionIds(next);
      return next;
    });
  };

  const isItemDone = (item: RoadmapItem): boolean => {
    if (item.kind === 'problem' && item.problemId) {
      return solvedIds.has(item.problemId) || manualDone.has(item.id);
    }
    return manualDone.has(item.id);
  };

  const isItemVerified = (item: RoadmapItem): boolean =>
    Boolean(item.kind === 'problem' && item.problemId && solvedIds.has(item.problemId));

  const getTrackProgress = (track: RoadmapTrack) => {
    const total = track.items.length;
    const done = track.items.filter(isItemDone).length;
    const verified = track.items.filter(isItemVerified).length;
    return { done, total, verified, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  };

  const activeTrack = allTracks.find((t) => t.id === selectedId) ?? allTracks[0];
  const activeProg = getTrackProgress(activeTrack);
  const activeMeta = getTrackMeta(activeTrack);
  const activeModules = useMemo(() => groupTrackIntoModules(activeTrack), [activeTrack]);
  const treeLayout = useMemo(() => buildSkillTreeLayout(activeTrack), [activeTrack]);
  const treeHasCycle = useMemo(() => hasPrerequisiteCycle(treeLayout.nodes), [treeLayout.nodes]);

  const doneSetForTrack = useMemo(() => {
    const s = new Set<string>();
    for (const item of activeTrack.items) {
      if (isItemDone(item)) s.add(item.id);
    }
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrack, solvedIds, manualDone]);

  const computedPlan = useMemo(
    () =>
      generateStudyPlan({
        items: activeTrack.items,
        doneIds: doneSetForTrack,
        startDate: planStart,
        targetDate: planTarget,
        dailyMinutes: planDailyMin,
        weekdaysOnly: planWeekdaysOnly,
      }),
    [activeTrack, doneSetForTrack, planStart, planTarget, planDailyMin, planWeekdaysOnly]
  );

  // Clear stale rescheduled overlay when user changes track or planner inputs
  useEffect(() => {
    setRescheduledTasks(null);
  }, [activeTrack.id, planStart, planTarget, planDailyMin, planWeekdaysOnly]);

  const displayTasks = rescheduledTasks ?? computedPlan.tasks;
  const todaysTasks = useMemo(
    () => displayTasks.filter((t) => !t.done && t.date <= todayIso()).slice(0, 4),
    [displayTasks]
  );

  // Save return context + current scroll before launching any linked tool
  const selectTrack = (id: string, switchToMy = false) => {
    setSelectedId(id);
    setSelectedStepId(null);
    if (switchToMy) setActiveTab('my');
    window.history.replaceState(null, '', `#/roadmap?track=${encodeURIComponent(id)}`);
  };

  const launchItem = (item: RoadmapItem, track: RoadmapTrack = activeTrack) => {
    if (item.kind === 'guide' && !item.visualizerCsTopic) {
      setSelectedStepId(item.id);
      return;
    }
    saveRoadmapNavState({
      selectedId: track.id,
      activeTab,
      displayMode,
      difficultyFilter,
      purposeFilter,
      statusFilter,
      search,
      expandedModules,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    });
    saveRoadmapReturn({
      trackId: track.id,
      trackTitle: track.title,
      stepId: item.id,
      stepLabel: item.label,
    });
    if (item.kind === 'problem' && item.problemId) {
      onOpenProblem(item.problemId, item.preferredLang);
    } else if (item.kind === 'sql') {
      onOpenSql();
    } else if (item.kind === 'quiz') {
      onOpenQuiz(item.quizTopic ?? 'All');
    } else if (item.kind === 'visualizer' || (item.kind === 'guide' && item.visualizerCsTopic)) {
      onOpenVisualizer({
        algo: item.visualizerAlgo,
        viewMode: item.visualizerView ?? (item.visualizerCsTopic ? 'cs' : 'core'),
        csTopic: item.visualizerCsTopic,
      });
    } else if (item.kind === 'ai-interview') {
      onOpenAiInterview(item.aiMode);
    }
  };

  // Filtered tracks for Explore tab
  const filteredExploreTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTracks.filter((t) => {
      const m = getTrackMeta(t);
      const p = getTrackProgress(t);
      if (difficultyFilter !== 'All' && m.difficulty !== difficultyFilter) return false;
      if (purposeFilter !== 'All' && m.purpose !== purposeFilter) return false;
      if (statusFilter === 'In Progress' && !(p.done > 0 && p.done < p.total)) return false;
      if (statusFilter === 'Completed' && p.done < p.total) return false;
      if (statusFilter === 'Not Started' && p.done > 0) return false;
      if (q) {
        const hay = `${t.title} ${t.summary} ${m.tags.join(' ')} ${t.items.map((x) => x.label).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allTracks, difficultyFilter, purposeFilter, statusFilter, search, solvedIds, manualDone]);

  // Global real stats
  const globalStats = useMemo(() => {
    let activeRoadmaps = 0;
    let totalStepsDone = 0;
    let totalVerified = 0;
    let totalSteps = 0;
    for (const t of allTracks) {
      const p = getTrackProgress(t);
      totalSteps += p.total;
      totalStepsDone += p.done;
      totalVerified += p.verified;
      if (p.done > 0 && p.done < p.total) activeRoadmaps += 1;
    }
    return { activeRoadmaps, totalStepsDone, totalVerified, totalSteps };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allTracks, solvedIds, manualDone]);

  const revisionItems = useMemo(() => {
    const out: Array<{ track: RoadmapTrack; item: RoadmapItem }> = [];
    for (const t of allTracks) {
      for (const item of t.items) {
        if (revisionIds.includes(item.id)) out.push({ track: t, item });
      }
    }
    return out;
  }, [allTracks, revisionIds]);

  const nextIncompleteStep = activeTrack.items.find((x) => !isItemDone(x)) ?? activeTrack.items[0];
  const selectedStep = activeTrack.items.find((x) => x.id === selectedStepId) ?? null;

  const iconForKind = (kind: RoadmapItem['kind']) => {
    if (kind === 'problem') return <Code2 size={14} />;
    if (kind === 'sql') return <Database size={14} />;
    if (kind === 'ai-interview') return <Sparkles size={14} />;
    if (kind === 'visualizer') return <Play size={14} />;
    if (kind === 'quiz') return <Trophy size={14} />;
    return <BookOpen size={14} />;
  };

  const launchLabel = (item: RoadmapItem) => {
    if (item.kind === 'problem') {
      return item.preferredLang ? `Practice (${item.preferredLang})` : 'Practice';
    }
    if (item.kind === 'sql') return `SQL Lab (${SQL_CHALLENGE_COUNT})`;
    if (item.kind === 'quiz') return item.quizTopic ? `${item.quizTopic} Quiz` : 'Quiz';
    if (item.kind === 'ai-interview') return item.aiMode ? `AI ${item.aiMode}` : 'AI Mock';
    if (item.kind === 'visualizer') return 'Visualize';
    return item.visualizerCsTopic ? 'Open Visualizer' : 'Read Lesson';
  };

  const handleCreateCustomRoadmap = () => {
    const built = buildFallbackRoadmap({
      title: bTitle,
      goal: bGoal,
      level: bLevel,
      weeks: bWeeks,
      language: bLang,
      focusTopics: bFocus,
    });
    const next = [built, ...customTracks];
    setCustomTracks(next);
    saveCustomRoadmaps(next, user?.id);
    setBuilderMsg(`Created "${built.title}" with ${built.items.length} verified steps.`);
    setBTitle('');
    selectTrack(built.id, true);
  };

  const handleDeleteCustomTrack = (trackId: string) => {
    const next = customTracks.filter((t) => t.id !== trackId);
    setCustomTracks(next);
    saveCustomRoadmaps(next, user?.id);
    if (selectedId === trackId) selectTrack(LEARNING_ROADMAPS[0].id);
  };

  const renderStepDetailPanel = (item: RoadmapItem) => {
    const done = isItemDone(item);
    const verified = isItemVerified(item);
    const flagged = revisionIds.includes(item.id);
    const lesson = CONCEPT_LESSONS[item.id];
    const problemObj = item.problemId ? PROBLEM_BANK.find((p) => p.id === item.problemId) : null;

    return (
      <div className="rm-drawer" role="region" aria-label={`Step details: ${item.label}`}>
        <div className="rm-drawer-head">
          <div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
              <span className="lang-pill">{item.kind}</span>
              {item.estMinutes && <span className="mono muted" style={{ fontSize: 11.5 }}>~{item.estMinutes} min</span>}
              {verified ? (
                <span className="chip-green">Verified Accepted</span>
              ) : done ? (
                <span className="lang-pill" style={{ color: 'var(--ok)', borderColor: 'rgba(16,185,129,0.4)' }}>Self-Reported Done</span>
              ) : null}
            </div>
            <h4 style={{ margin: 0, fontSize: 16.5 }}>{item.label}</h4>
          </div>
          <button type="button" className="btn sm" onClick={() => setSelectedStepId(null)} aria-label="Close topic details">
            <X size={14} />
          </button>
        </div>

        <p className="muted" style={{ margin: '6px 0 12px', fontSize: 13 }}>{item.revisionNote}</p>

        {lesson && (
          <div className="rm-lesson-box">
            <p style={{ margin: '0 0 8px', fontSize: 13.5, lineHeight: 1.55 }}>{lesson.summary}</p>
            <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 4 }}>Core Takeaways</strong>
            <ul className="rm-lesson-list">
              {lesson.keyPoints.map((kp, i) => <li key={i}>{kp}</li>)}
            </ul>
            <div className="rm-example-card">
              <strong>{lesson.exampleTitle}</strong>
              <p>{lesson.exampleBody}</p>
            </div>
            <strong style={{ fontSize: 12.5, display: 'block', margin: '10px 0 6px' }}>Interview Check Questions</strong>
            {lesson.interviewQs.map((iq, idx) => {
              const key = `${item.id}-${idx}`;
              const open = Boolean(showLessonAnswer[key]);
              return (
                <div key={key} className="rm-qa-item">
                  <button
                    type="button"
                    className="rm-qa-btn"
                    onClick={() => setShowLessonAnswer((prev) => ({ ...prev, [key]: !prev[key] }))}
                  >
                    <span>{iq.q}</span>
                    {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                  {open && <div className="rm-qa-ans">{iq.a}</div>}
                </div>
              );
            })}
          </div>
        )}

        {problemObj && (
          <div className="rm-example-card" style={{ marginBottom: 10 }}>
            <strong>{problemObj.difficulty} · {problemObj.category}</strong>
            <p>{problemObj.prompt.slice(0, 220)}{problemObj.prompt.length > 220 ? '…' : ''}</p>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <button
            type="button"
            className="btn primary sm"
            onClick={() => {
              if (item.kind === 'guide' && !item.visualizerCsTopic) toggleManual(item.id);
              else launchItem(item);
            }}
          >
            {item.kind === 'guide' && !item.visualizerCsTopic
              ? (done ? 'Completed — Unmark' : 'Mark Lesson Understood')
              : <>{launchLabel(item)} <ArrowRight size={13} /></>}
          </button>
          {item.kind === 'guide' && item.visualizerCsTopic && (
            <button type="button" className="btn sm" onClick={() => launchItem(item)}>
              Open Interactive Lab <ArrowRight size={12} />
            </button>
          )}
          <button type="button" className="btn sm" onClick={() => toggleManual(item.id)}>
            {done ? 'Unmark Done' : 'Mark Done'}
          </button>
          <button type="button" className={`btn sm ${flagged ? 'warn-active' : ''}`} onClick={() => toggleRevision(item.id)}>
            <Flag size={13} /> {flagged ? 'Remove Revision Flag' : 'Mark for Revision'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <AppShell
      activePage="roadmap"
      user={user}
      theme={theme}
      workspaceMode={workspaceMode}
      onSwitchWorkspace={onSwitchWorkspace}
      onCycleTheme={onCycleTheme}
      onOpenAuth={onOpenAuth}
      onOpenCommandPalette={onOpenCommandPalette}
      onNavigate={onNavigate}
    >
      <div className="rm-page">
        {/* Compact Header */}
        <header className="rm-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="lang-pill" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <Compass size={12} /> Learning Roadmaps
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                {LEARNING_ROADMAPS.length} Official Tracks{customTracks.length > 0 ? ` · ${customTracks.length} Custom` : ''} · {SQL_CHALLENGE_COUNT} SQL Labs
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>Learning Roadmaps</h1>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
              Structured skill trees, rich concept lessons, contextual practice links, and smart scheduling — with zero lost progress.
            </p>
          </div>

          <div className="rm-header-actions">
            {nextIncompleteStep && (
              <button
                type="button"
                className="btn primary sm"
                onClick={() => launchItem(nextIncompleteStep)}
              >
                Continue Learning <ArrowRight size={13} />
              </button>
            )}
            <button type="button" className="btn sm" onClick={() => setActiveTab('explore')}>
              Explore Roadmaps
            </button>
            <button type="button" className="btn sm" onClick={() => setActiveTab('builder')}>
              <Sparkles size={13} /> Build Roadmap
            </button>
          </div>
        </header>

        {/* Compact Real Stats Strip */}
        <section className="rm-kpi-strip" aria-label="Learning overview">
          <div className="rm-kpi"><strong>{globalStats.activeRoadmaps}</strong><span>Active Roadmaps</span></div>
          <div className="rm-kpi"><strong>{globalStats.totalStepsDone}/{globalStats.totalSteps}</strong><span>Completed Steps</span></div>
          <div className="rm-kpi"><strong>{globalStats.totalVerified}</strong><span>Verified Accepted</span></div>
          <div className="rm-kpi"><strong>{todaysTasks.length}</strong><span>Due Today</span></div>
          <div className="rm-kpi"><strong>{revisionIds.length}</strong><span>Revision Queue</span></div>
        </section>

        {/* Primary Tabs */}
        <nav className="pc-tabs" role="tablist" aria-label="Roadmap sections">
          {([
            ['my', 'My Learning'],
            ['explore', `Explore (${allTracks.length})`],
            ['builder', 'AI / Custom Builder'],
            ['calendar', 'Study Calendar'],
            ['revision', `Revision (${revisionIds.length})`],
            ['progress', 'Progress'],
          ] as Array<[RoadmapMainTab, string]>).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={`pc-tab ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              {lbl}
            </button>
          ))}
        </nav>

        {/* ==================== TAB: MY LEARNING ==================== */}
        {activeTab === 'my' && (
          <div className="roadmap-layout">
            <aside className="roadmap-sidebar">
              {allTracks.map((track) => {
                const p = getTrackProgress(track);
                const m = getTrackMeta(track);
                const isSelected = activeTrack.id === track.id;
                const isCustom = track.id.startsWith('custom-');
                return (
                  <button
                    key={track.id}
                    type="button"
                    className={`roadmap-track-card ${isSelected ? 'active' : ''}`}
                    onClick={() => selectTrack(track.id)}
                  >
                    <div className="roadmap-track-top">
                      <span className="lang-pill">{m.difficulty}</span>
                      <span className="mono muted" style={{ fontSize: 11.5 }}>{p.done}/{p.total}</span>
                    </div>
                    <strong>{track.title}</strong>
                    <div className="roadmap-track-meta">
                      {m.purpose}{isCustom ? ' · Private' : ''} · {track.estWeeks}w · {track.items.length} steps
                    </div>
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                    <span className="lang-pill">{activeMeta.difficulty}</span>
                    <span className="lang-pill">{activeMeta.purpose}</span>
                    <span className="mono muted" style={{ fontSize: 12 }}>Est. {activeTrack.estWeeks} weeks</span>
                    {activeTrack.id.startsWith('custom-') && (
                      <button
                        type="button"
                        className="btn sm danger-outline"
                        onClick={() => handleDeleteCustomTrack(activeTrack.id)}
                        title="Delete custom roadmap"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    )}
                  </div>
                  <h2 style={{ margin: '0 0 6px', fontSize: 21 }}>{activeTrack.title}</h2>
                  <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{activeTrack.summary}</p>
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

              {/* Display Mode Switcher */}
              <div className="rm-mode-bar">
                <div className="vz2-mode-pills" role="group" aria-label="Roadmap display mode">
                  <button type="button" className={displayMode === 'tree' ? 'active' : ''} onClick={() => setDisplayMode('tree')}>
                    Visual Tree
                  </button>
                  <button type="button" className={displayMode === 'checklist' ? 'active' : ''} onClick={() => setDisplayMode('checklist')}>
                    Checklist
                  </button>
                  <button type="button" className={displayMode === 'calendar' ? 'active' : ''} onClick={() => setDisplayMode('calendar')}>
                    Calendar
                  </button>
                </div>
                {displayMode === 'tree' && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button type="button" className="btn sm" onClick={() => setTreeZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))} aria-label="Zoom out"><ZoomOut size={13} /></button>
                    <span className="mono muted" style={{ fontSize: 11.5 }}>{Math.round(treeZoom * 100)}%</span>
                    <button type="button" className="btn sm" onClick={() => setTreeZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))} aria-label="Zoom in"><ZoomIn size={13} /></button>
                    <button type="button" className="btn sm" onClick={() => setTreeZoom(1)} title="Reset zoom"><Maximize2 size={13} /></button>
                  </div>
                )}
              </div>

              {treeHasCycle && (
                <div className="vz2-mycode-alert warn" style={{ marginBottom: 10 }}>
                  <AlertTriangle size={14} /> Circular prerequisite detected in layout — fallback order displayed.
                </div>
              )}

              {/* VISUAL SKILL TREE MODE */}
              {displayMode === 'tree' && (
                <div className="rm-tree-wrap">
                  <div className="rm-tree-scroll">
                    <svg
                      viewBox={`0 0 ${treeLayout.width} ${treeLayout.height}`}
                      style={{ width: Math.round(treeLayout.width * treeZoom), height: 'auto', minWidth: 520, display: 'block' }}
                      role="img"
                      aria-label={`${activeTrack.title} interactive skill tree`}
                    >
                      {treeLayout.edges.map((e) => {
                        const fromDone = doneSetForTrack.has(e.from);
                        return (
                          <line
                            key={`${e.from}-${e.to}`}
                            x1={e.x1}
                            y1={e.y1}
                            x2={e.x2}
                            y2={e.y2}
                            stroke={fromDone ? '#10b981' : 'var(--border)'}
                            strokeWidth={fromDone ? 3 : 2}
                            strokeDasharray={fromDone ? undefined : '5 5'}
                          />
                        );
                      })}
                      {treeLayout.nodes.map((node) => {
                        const done = isItemDone(node.item);
                        const verified = isItemVerified(node.item);
                        const flagged = revisionIds.includes(node.item.id);
                        const isNext = nextIncompleteStep?.id === node.item.id;
                        const isSel = selectedStepId === node.item.id;
                        const fill = verified
                          ? 'rgba(16,185,129,0.22)'
                          : done
                            ? 'rgba(16,185,129,0.12)'
                            : flagged
                              ? 'rgba(245,158,11,0.18)'
                              : isNext
                                ? 'rgba(99,102,241,0.20)'
                                : 'var(--surface-2)';
                        const stroke = isSel
                          ? 'var(--accent)'
                          : verified || done
                            ? '#10b981'
                            : flagged
                              ? '#f59e0b'
                              : isNext
                                ? 'var(--accent)'
                                : 'var(--border)';
                        const shortTitle = node.item.label.length > 23 ? `${node.item.label.slice(0, 21)}…` : node.item.label;
                        return (
                          <g
                            key={node.id}
                            transform={`translate(${node.x}, ${node.y})`}
                            style={{ cursor: 'pointer' }}
                            onClick={() => setSelectedStepId(node.id)}
                          >
                            <rect
                              x={-98}
                              y={-32}
                              width={196}
                              height={64}
                              rx={12}
                              fill={fill}
                              stroke={stroke}
                              strokeWidth={isSel ? 2.8 : 1.7}
                            />
                            <text x={-84} y={-10} fontSize={10} fill="var(--muted)" fontFamily="var(--mono)">
                              #{String(node.index + 1).padStart(2, '0')} · {node.item.kind.toUpperCase()}
                            </text>
                            <text x={-84} y={10} fontSize={12} fontWeight={600} fill="var(--text)">
                              {shortTitle}
                            </text>
                            <text x={-84} y={24} fontSize={10} fill={done ? '#10b981' : isNext ? 'var(--accent)' : 'var(--muted)'}>
                              {verified ? '✓ Verified Accepted' : done ? '✓ Done' : flagged ? '⚑ Revision' : isNext ? '● Next Recommended' : 'Click to inspect'}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                  <div className="rm-legend">
                    <span><i style={{ background: '#10b981' }} /> Completed / Verified</span>
                    <span><i style={{ background: 'var(--accent)' }} /> Next Recommended</span>
                    <span><i style={{ background: '#f59e0b' }} /> Revision Flag</span>
                    <span><i style={{ background: 'var(--border)' }} /> Pending</span>
                  </div>
                </div>
              )}

              {/* CHECKLIST MODE (STRUCTURED COLLAPSIBLE MODULES) */}
              {displayMode === 'checklist' && (
                <div className="rm-modules">
                  {activeModules.map((mod) => {
                    const isOpen = expandedModules[mod.id] ?? true;
                    const mDone = mod.items.filter(isItemDone).length;
                    return (
                      <div key={mod.id} className="rm-module-card">
                        <button
                          type="button"
                          className="rm-module-head"
                          onClick={() => setExpandedModules((p) => ({ ...p, [mod.id]: !isOpen }))}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            <strong>{mod.title}</strong>
                          </div>
                          <span className="mono muted" style={{ fontSize: 12 }}>{mDone}/{mod.items.length}</span>
                        </button>
                        {isOpen && (
                          <div className="roadmap-steps" style={{ padding: '0 10px 10px' }}>
                            {mod.items.map((item) => {
                              const done = isItemDone(item);
                              const verified = isItemVerified(item);
                              const flagged = revisionIds.includes(item.id);
                              return (
                                <div key={item.id} className={`roadmap-step-row ${done ? 'done' : ''}`}>
                                  <button
                                    type="button"
                                    className="roadmap-check-btn"
                                    onClick={() => toggleManual(item.id)}
                                    aria-label={done ? 'Completed' : 'Mark complete'}
                                  >
                                    {done ? <CheckCircle2 size={18} style={{ color: 'var(--ok)' }} /> : <Circle size={18} />}
                                  </button>

                                  <div className="roadmap-step-body" style={{ cursor: 'pointer' }} onClick={() => setSelectedStepId(item.id)}>
                                    <div className="roadmap-step-title">
                                      <span style={{ color: 'var(--accent)' }}>{iconForKind(item.kind)}</span>
                                      <strong>{item.label}</strong>
                                      {verified ? (
                                        <span className="chip-green">Accepted</span>
                                      ) : done ? (
                                        <span className="lang-pill" style={{ fontSize: 10 }}>Self-reported</span>
                                      ) : null}
                                      {flagged && <span className="lang-pill" style={{ fontSize: 10, color: '#f59e0b' }}>Revision</span>}
                                    </div>
                                    <div className="roadmap-step-note">{item.revisionNote}</div>
                                  </div>

                                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <button
                                      type="button"
                                      className="btn sm"
                                      onClick={() => toggleRevision(item.id)}
                                      title={flagged ? 'Remove revision flag' : 'Flag for revision'}
                                    >
                                      <Flag size={12} style={{ color: flagged ? '#f59e0b' : undefined }} />
                                    </button>
                                    <button type="button" className="btn sm" onClick={() => launchItem(item)}>
                                      {launchLabel(item)} <ArrowRight size={12} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* CALENDAR MODE (INLINE FOR ACTIVE TRACK) */}
              {displayMode === 'calendar' && (
                <div className="rm-calendar-inline">
                  {computedPlan.warning && (
                    <div className="vz2-mycode-alert warn" style={{ marginBottom: 10 }}>
                      <AlertTriangle size={14} /> {computedPlan.warning}
                    </div>
                  )}
                  <div className="rm-task-list">
                    {displayTasks.map((t) => (
                      <div key={`${t.date}-${t.stepId}`} className={`rm-task-row ${t.done ? 'done' : t.overdue ? 'overdue' : ''}`}>
                        <span className="mono" style={{ fontSize: 12, minWidth: 92 }}>{t.date}</span>
                        <span style={{ flex: 1, fontWeight: 500 }}>{t.label}</span>
                        <span className="muted mono" style={{ fontSize: 11.5 }}>{t.estMinutes}m</span>
                        <span className="lang-pill">{t.done ? 'Done' : t.overdue ? 'Missed' : 'Planned'}</span>
                      </div>
                    ))}
                  </div>
                  {computedPlan.missedCount > 0 && (
                    <button
                      type="button"
                      className="btn sm primary"
                      style={{ marginTop: 10 }}
                      onClick={() => setRescheduledTasks(rescheduleMissedTasks(computedPlan.tasks, planDailyMin))}
                    >
                      <RefreshCw size={13} /> Reschedule {computedPlan.missedCount} Missed Task(s)
                    </button>
                  )}
                </div>
              )}

              {/* Topic Detail & Rich Concept Lesson Panel */}
              {selectedStep && renderStepDetailPanel(selectedStep)}
            </section>
          </div>
        )}

        {/* ==================== TAB: EXPLORE ==================== */}
        {activeTab === 'explore' && (
          <section className="history-card" style={{ padding: 18 }}>
            <div className="rm-explore-controls">
              <div className="rm-search-box">
                <Search size={14} className="muted" />
                <input
                  type="text"
                  className="input"
                  placeholder="Search tracks, topics or steps (e.g. SQL, Graphs, Java)…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select className="input" value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value as 'All' | TrackDifficulty)}>
                <option value="All">All Difficulties</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
              <select className="input" value={purposeFilter} onChange={(e) => setPurposeFilter(e.target.value as 'All' | TrackPurpose)}>
                <option value="All">All Purposes</option>
                <option value="Placement">Placement</option>
                <option value="Interview">Interview</option>
                <option value="Academic">Academic</option>
                <option value="Language">Language</option>
                <option value="Career">Career</option>
              </select>
              <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
                <option value="All">All Statuses</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Not Started">Not Started</option>
              </select>
              <div className="vz2-mode-pills">
                <button type="button" className={exploreLayout === 'grid' ? 'active' : ''} onClick={() => setExploreLayout('grid')} aria-label="Grid view"><Grid size={14} /></button>
                <button type="button" className={exploreLayout === 'list' ? 'active' : ''} onClick={() => setExploreLayout('list')} aria-label="List view"><List size={14} /></button>
              </div>
            </div>

            {filteredExploreTracks.length === 0 ? (
              <div className="empty-state">No roadmaps match your filters. Try clearing one filter.</div>
            ) : (
              <div className={exploreLayout === 'grid' ? 'rm-explore-grid' : 'rm-explore-list'}>
                {filteredExploreTracks.map((track) => {
                  const m = getTrackMeta(track);
                  const p = getTrackProgress(track);
                  return (
                    <article key={track.id} className="rm-explore-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <span className="lang-pill">{m.difficulty}</span>
                          <span className="lang-pill">{m.purpose}</span>
                        </div>
                        <span className="mono muted" style={{ fontSize: 11.5 }}>{track.estWeeks}w · {p.pct}%</span>
                      </div>
                      <h3 style={{ margin: '8px 0 4px', fontSize: 16.5 }}>{track.title}</h3>
                      <p className="muted" style={{ margin: '0 0 8px', fontSize: 13 }}>{track.summary}</p>
                      <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                        <strong>Best for:</strong> {m.bestFor}
                      </div>
                      <div className="bar-track" style={{ marginBottom: 10 }}>
                        <div className="bar-fill" style={{ width: `${p.pct}%` }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="mono muted" style={{ fontSize: 11.5 }}>{p.done}/{p.total} steps</span>
                        <button type="button" className="btn sm primary" onClick={() => selectTrack(track.id, true)}>
                          {p.done > 0 ? 'Continue' : 'Open Roadmap'} <ArrowRight size={12} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ==================== TAB: AI / CUSTOM BUILDER ==================== */}
        {activeTab === 'builder' && (
          <section className="history-card" style={{ padding: 20, maxWidth: 820 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: 19 }}>Build a Personalized Roadmap</h2>
            <p className="muted" style={{ margin: '0 0 16px', fontSize: 13.5 }}>
              Deterministic fallback generator using <strong>only verified CodePair Studio challenges</strong> (zero fabricated problem IDs or external links). Saved privately in your browser.
            </p>
            <div className="field-row">
              <label className="field">
                <span>Roadmap Title</span>
                <input className="input" placeholder="e.g. 3-Week Amazon Prep" value={bTitle} onChange={(e) => setBTitle(e.target.value)} />
              </label>
              <label className="field">
                <span>Primary Goal</span>
                <select className="input" value={bGoal} onChange={(e) => setBGoal(e.target.value as typeof bGoal)}>
                  <option value="Placement">Campus Placement</option>
                  <option value="Interview">Technical Interview</option>
                  <option value="Academic">College Exams</option>
                  <option value="Career">Career Growth</option>
                </select>
              </label>
            </div>
            <div className="field-row" style={{ marginTop: 10 }}>
              <label className="field">
                <span>Experience Level</span>
                <select className="input" value={bLevel} onChange={(e) => setBLevel(e.target.value as TrackDifficulty)}>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </label>
              <label className="field">
                <span>Target Duration (Weeks)</span>
                <input type="number" min={1} max={12} className="input mono" value={bWeeks} onChange={(e) => setBWeeks(Math.max(1, Math.min(12, Number(e.target.value) || 3)))} />
              </label>
              <label className="field">
                <span>Preferred Language</span>
                <select className="input" value={bLang} onChange={(e) => setBLang(e.target.value as typeof bLang)}>
                  <option value="javascript">JavaScript</option>
                  <option value="python">Python</option>
                  <option value="java">Java</option>
                </select>
              </label>
            </div>
            <div style={{ marginTop: 12 }}>
              <strong style={{ fontSize: 13, display: 'block', marginBottom: 6 }}>Focus Topics</strong>
              <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
                {['Arrays', 'Strings', 'Sliding Window', 'Trees', 'Graphs', 'DP', 'SQL', 'OS', 'Networks'].map((topic) => {
                  const on = bFocus.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      className={`filter-chip ${on ? 'active' : ''}`}
                      onClick={() => setBFocus((prev) => (on ? prev.filter((x) => x !== topic) : [...prev, topic]))}
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>
            {builderMsg && <div className="chip-green" style={{ marginTop: 12, padding: '6px 10px', display: 'inline-block' }}>{builderMsg}</div>}
            <div style={{ marginTop: 16 }}>
              <button type="button" className="btn primary" onClick={handleCreateCustomRoadmap}>
                <Plus size={15} /> Create &amp; Open Roadmap
              </button>
            </div>
          </section>
        )}

        {/* ==================== TAB: STUDY CALENDAR ==================== */}
        {activeTab === 'calendar' && (
          <section className="history-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 19, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Calendar size={18} /> Smart Study Planner — {activeTrack.title}
                </h2>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                  Checks schedule feasibility against estimated minutes and lets you reschedule missed tasks cleanly.
                </p>
              </div>
              <select className="input" value={selectedId} onChange={(e) => selectTrack(e.target.value)}>
                {allTracks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </div>
            <div className="field-row" style={{ marginBottom: 14 }}>
              <label className="field"><span>Start Date</span><input type="date" className="input mono" value={planStart} onChange={(e) => setPlanStart(e.target.value)} /></label>
              <label className="field"><span>Target Date</span><input type="date" className="input mono" value={planTarget} onChange={(e) => setPlanTarget(e.target.value)} /></label>
              <label className="field"><span>Daily Minutes</span><input type="number" min={15} max={360} className="input mono" value={planDailyMin} onChange={(e) => setPlanDailyMin(Math.max(15, Number(e.target.value) || 45))} /></label>
              <label className="field" style={{ justifyContent: 'flex-end' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input type="checkbox" checked={planWeekdaysOnly} onChange={(e) => setPlanWeekdaysOnly(e.target.checked)} /> Weekdays only
                </span>
              </label>
            </div>
            {computedPlan.warning && (
              <div className="vz2-mycode-alert warn" style={{ marginBottom: 12 }}>
                <AlertTriangle size={14} /> {computedPlan.warning}
              </div>
            )}
            <div className="rm-task-list">
              {displayTasks.map((t) => (
                <div key={`${t.date}-${t.stepId}`} className={`rm-task-row ${t.done ? 'done' : t.overdue ? 'overdue' : ''}`}>
                  <span className="mono" style={{ fontSize: 12, minWidth: 96 }}>{t.date}</span>
                  <span style={{ flex: 1, fontWeight: 500 }}>{t.label}</span>
                  <span className="mono muted" style={{ fontSize: 12 }}>{t.estMinutes} min</span>
                  <button type="button" className="btn sm" onClick={() => toggleManual(t.stepId)}>
                    {t.done ? 'Undo' : 'Done'}
                  </button>
                </div>
              ))}
            </div>
            {computedPlan.missedCount > 0 && (
              <button
                type="button"
                className="btn primary sm"
                style={{ marginTop: 12 }}
                onClick={() => setRescheduledTasks(rescheduleMissedTasks(computedPlan.tasks, planDailyMin))}
              >
                <RefreshCw size={13} /> Reschedule {computedPlan.missedCount} Missed Task(s)
              </button>
            )}
          </section>
        )}

        {/* ==================== TAB: REVISION ==================== */}
        {activeTab === 'revision' && (
          <section className="history-card" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 6px', fontSize: 19 }}>Unified Revision Queue</h2>
            <p className="muted" style={{ margin: '0 0 14px', fontSize: 13.5 }}>
              Flag any roadmap topic or coding problem while learning to review it here later.
            </p>
            {revisionItems.length === 0 ? (
              <div className="empty-state">No topics flagged for revision yet. Click the flag icon on any step in your roadmap to schedule review.</div>
            ) : (
              <div className="roadmap-steps">
                {revisionItems.map(({ track, item }) => (
                  <div key={item.id} className="roadmap-step-row">
                    <Flag size={15} style={{ color: '#f59e0b' }} />
                    <div className="roadmap-step-body">
                      <strong>{item.label}</strong>
                      <div className="roadmap-step-note">{track.title} · {item.revisionNote}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn sm" onClick={() => launchItem(item, track)}>Review <ArrowRight size={12} /></button>
                      <button type="button" className="btn sm" onClick={() => toggleRevision(item.id)}>Mark Revised</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ==================== TAB: PROGRESS ==================== */}
        {activeTab === 'progress' && (
          <section className="history-card" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 6px', fontSize: 19 }}>Real Learning Progress</h2>
            <p className="muted" style={{ margin: '0 0 16px', fontSize: 13.5 }}>
              Distinguishes <strong>Verified Accepted</strong> submissions from <strong>Self-Reported</strong> checklist marks. Zero fabricated metrics.
            </p>
            <div className="rm-progress-grid">
              {allTracks.map((t) => {
                const p = getTrackProgress(t);
                const m = getTrackMeta(t);
                return (
                  <div key={t.id} className="rm-prog-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong style={{ fontSize: 14 }}>{t.title}</strong>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>{p.pct}%</span>
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginBottom: 6 }}>
                      {m.difficulty} · {m.purpose} · {p.verified} verified / {p.done} done of {p.total}
                    </div>
                    <div className="bar-track"><div className="bar-fill" style={{ width: `${p.pct}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
};
