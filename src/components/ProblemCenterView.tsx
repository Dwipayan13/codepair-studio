import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  FolderPlus,
  LayoutGrid,
  List,
  Lock,
  Plus,
  Shuffle,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';
import type { Difficulty, Language, UserProfile, WorkspaceMode } from '../../shared/types';
import type { ThemeMode } from '../App';
import { AppShell } from './AppShell';
import { ConfirmDialog } from './ConfirmDialog';
import { CustomProblemsPanel, type CustomProblemItem } from './CustomProblemsPanel';
import {
  DAILY_EVENT_NAME,
  formatCountdownHuman,
  getDailyProblem,
  getMsUntilNextDaily,
  getUtcDayKey,
  isDailyCompletedLocally,
  markDailyOpened,
} from '../utils/dailyChallenge';

export type ProblemCenterTab =
  | 'all'
  | 'private'
  | 'bookmarked'
  | 'solved'
  | 'attempted'
  | 'collections';

interface RecentSubmissionLite {
  problemId: string;
  language?: string;
  passedCount?: number;
  totalCount?: number;
  accepted?: boolean;
  statusLabel?: string;
  createdAt?: string;
}

interface CollectionEntry {
  kind: 'bank' | 'custom';
  id: string;
  title: string;
  difficulty: Difficulty;
  category: string;
}

interface ProblemCollection {
  id: string;
  name: string;
  description: string;
  items: CollectionEntry[];
  createdAt: string;
}

const STATE_KEY = 'codepair:problem-center-state';
const COLLECTIONS_PREFIX = 'codepair:problem-collections:';

const SEARCH_ALIASES: Record<string, string[]> = {
  dp: ['dynamic programming'],
  bfs: ['breadth first search', 'bfs'],
  dfs: ['depth first search', 'dfs'],
  bst: ['binary search tree', 'bst'],
  ll: ['linked list'],
  dsa: ['arrays', 'strings', 'trees', 'graphs', 'dynamic programming'],
  oop: ['object oriented'],
  js: ['javascript'],
  ts: ['typescript'],
  dbms: ['database', 'sql'],
  sw: ['sliding window'],
  tp: ['two pointers'],
};

function loadSavedState(): {
  query: string;
  topic: string;
  difficulty: 'All' | Difficulty;
  status: 'All' | 'Solved' | 'Attempted' | 'Unsolved' | 'Bookmarked';
  sortBy: 'default' | 'easy_first' | 'hard_first' | 'shortest' | 'longest';
  view: 'list' | 'grid';
  scrollY: number;
} {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        query: typeof p.query === 'string' ? p.query : '',
        topic: typeof p.topic === 'string' ? p.topic : 'All',
        difficulty: p.difficulty || 'All',
        status: p.status || 'All',
        sortBy: p.sortBy || 'default',
        view: p.view === 'grid' ? 'grid' : 'list',
        scrollY: typeof p.scrollY === 'number' ? p.scrollY : 0,
      };
    }
  } catch {
    // ignore
  }
  return {
    query: '',
    topic: 'All',
    difficulty: 'All',
    status: 'All',
    sortBy: 'default',
    view: 'list',
    scrollY: 0,
  };
}

function getGuestSubmissions(): RecentSubmissionLite[] {
  const out: RecentSubmissionLite[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('codepair:solo-subs:')) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) out.push(...arr);
      }
    }
  } catch {
    // ignore
  }
  return out.sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
}

function getCollectionKey(userId?: string | null): string {
  return `${COLLECTIONS_PREFIX}${userId || 'guest'}`;
}

function loadCollections(userId?: string | null): ProblemCollection[] {
  try {
    const raw = localStorage.getItem(getCollectionKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCollections(userId: string | null | undefined, list: ProblemCollection[]): void {
  try {
    localStorage.setItem(getCollectionKey(userId), JSON.stringify(list));
  } catch {
    // ignore
  }
}

interface ProblemCenterViewProps {
  initialTab?: ProblemCenterTab;
  user: UserProfile | null;
  theme: ThemeMode;
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  onCycleTheme: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenSoloPractice: (problemId: string) => void;
  onCreateRoom: (payload: {
    title: string;
    candidateName: string;
    interviewerName: string;
    problemId: string;
    language: Language;
    durationMin: number;
  }) => Promise<void>;
  onLaunchCreatedRoom: (roomId: string, interviewerKey: string) => void;
  onTabChange?: (tab: ProblemCenterTab) => void;
  onNavigate: {
    home: () => void;
    dashboard: () => void;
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
  };
}

export const ProblemCenterView: React.FC<ProblemCenterViewProps> = ({
  initialTab = 'all',
  user,
  theme,
  workspaceMode,
  onSwitchWorkspace,
  onCycleTheme,
  onOpenAuth,
  onOpenSoloPractice,
  onCreateRoom,
  onLaunchCreatedRoom,
  onTabChange,
  onNavigate,
}) => {
  const initialSaved = useRef(loadSavedState()).current;
  const [tab, setTab] = useState<ProblemCenterTab>(initialTab);
  const [query, setQuery] = useState(initialSaved.query);
  const [topicFilter, setTopicFilter] = useState(initialSaved.topic);
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | Difficulty>(initialSaved.difficulty);
  const [statusFilter, setStatusFilter] = useState(initialSaved.status);
  const [sortBy, setSortBy] = useState(initialSaved.sortBy);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(initialSaved.view);

  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [recentSubs, setRecentSubs] = useState<RecentSubmissionLite[]>([]);
  const [privateItems, setPrivateItems] = useState<CustomProblemItem[]>([]);
  const [createSignal, setCreateSignal] = useState(0);
  const [, setDailyRev] = useState(0);

  const [collections, setCollections] = useState<ProblemCollection[]>(() => loadCollections(user?.id));
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [addToColTarget, setAddToColTarget] = useState<CollectionEntry | null>(null);
  const [deleteColTarget, setDeleteColTarget] = useState<ProblemCollection | null>(null);

  const [interviewTarget, setInterviewTarget] = useState<{ id: string; title: string; timeLimitMin: number } | null>(null);
  const [interviewTitle, setInterviewTitle] = useState('');
  const [interviewLang, setInterviewLang] = useState<Language>('javascript');
  const [interviewDuration, setInterviewDuration] = useState(30);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setCollections(loadCollections(user?.id));
  }, [user?.id]);

  // Load real user bookmarks, submissions, solved IDs & private questions count
  useEffect(() => {
    const guestSubs = getGuestSubmissions();
    if (user) {
      fetch('/api/bookmarks', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setBookmarkedIds(d.bookmarkedIds ?? []))
        .catch(() => {});
      fetch('/api/dashboard', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.stats) {
            setSolvedIds(d.stats.solvedIds ?? []);
            setRecentSubs(d.stats.recentSubmissions ?? []);
          }
        })
        .catch(() => {});
      fetch('/api/custom-problems', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setPrivateItems(d.items ?? []))
        .catch(() => {});
    } else {
      setBookmarkedIds([]);
      const localSolved = Array.from(
        new Set(guestSubs.filter((s) => s.accepted).map((s) => s.problemId))
      );
      setSolvedIds(localSolved);
      setRecentSubs(guestSubs);
      setPrivateItems([]);
    }
  }, [user?.id]);

  // Sync Daily Challenge live
  useEffect(() => {
    const onDaily = () => setDailyRev((v) => v + 1);
    window.addEventListener(DAILY_EVENT_NAME, onDaily);
    window.addEventListener('storage', onDaily);
    const id = window.setInterval(onDaily, 60_000);
    return () => {
      window.removeEventListener(DAILY_EVENT_NAME, onDaily);
      window.removeEventListener('storage', onDaily);
      window.clearInterval(id);
    };
  }, []);

  // Restore scroll once on mount
  useEffect(() => {
    if (initialSaved.scrollY > 0) {
      window.requestAnimationFrame(() => window.scrollTo(0, initialSaved.scrollY));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist filters + scroll
  useEffect(() => {
    const persist = () => {
      try {
        sessionStorage.setItem(
          STATE_KEY,
          JSON.stringify({
            query,
            topic: topicFilter,
            difficulty: difficultyFilter,
            status: statusFilter,
            sortBy,
            view: viewMode,
            scrollY: window.scrollY,
          })
        );
      } catch {
        // ignore
      }
    };
    persist();
    window.addEventListener('scroll', persist, { passive: true });
    return () => window.removeEventListener('scroll', persist);
  }, [query, topicFilter, difficultyFilter, statusFilter, sortBy, viewMode]);

  const switchTab = (next: ProblemCenterTab) => {
    setTab(next);
    const hash = next === 'all' ? '#/problems' : `#/problems?tab=${next}`;
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash);
    }
    onTabChange?.(next);
  };

  const openProblem = (problemId: string) => {
    try {
      sessionStorage.setItem(
        STATE_KEY,
        JSON.stringify({
          query,
          topic: topicFilter,
          difficulty: difficultyFilter,
          status: statusFilter,
          sortBy,
          view: viewMode,
          scrollY: window.scrollY,
        })
      );
    } catch {
      // ignore
    }
    onOpenSoloPractice(problemId);
  };

  const handleToggleBookmark = async (e: React.MouseEvent, pid: string) => {
    e.stopPropagation();
    if (!user) {
      showToast('Sign in to bookmark problems.');
      onOpenAuth('login');
      return;
    }
    const res = await fetch(`/api/bookmarks/${pid}`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) return;
    const d = await res.json();
    if (Array.isArray(d.bookmarkedIds)) {
      setBookmarkedIds(d.bookmarkedIds);
    } else {
      setBookmarkedIds((prev) =>
        d.bookmarked ? Array.from(new Set([...prev, pid])) : prev.filter((id) => id !== pid)
      );
    }
    showToast(d.bookmarked ? 'Saved to Bookmarks.' : 'Removed from Bookmarks.');
  };

  const latestByProblem = useMemo(() => {
    const map = new Map<string, RecentSubmissionLite>();
    for (const s of recentSubs) {
      if (!map.has(s.problemId)) map.set(s.problemId, s);
    }
    return map;
  }, [recentSubs]);

  const attemptedIds = useMemo(
    () => Array.from(new Set(recentSubs.map((s) => s.problemId))),
    [recentSubs]
  );

  const topics = useMemo(
    () => Array.from(new Set(PROBLEM_BANK.map((p) => p.category))).sort(),
    []
  );

  const diffCounts = useMemo(() => {
    const out = {
      Easy: { total: 0, solved: 0 },
      Medium: { total: 0, solved: 0 },
      Hard: { total: 0, solved: 0 },
    };
    for (const p of PROBLEM_BANK) {
      out[p.difficulty].total += 1;
      if (solvedIds.includes(p.id)) out[p.difficulty].solved += 1;
    }
    return out;
  }, [solvedIds]);

  const filteredProblems = useMemo(() => {
    const diffRank: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };
    const q = query.trim().toLowerCase();
    return PROBLEM_BANK.filter((p) => {
      const okDiff = difficultyFilter === 'All' || p.difficulty === difficultyFilter;
      const okTopic =
        topicFilter === 'All' || p.category.toLowerCase().includes(topicFilter.toLowerCase());
      const okStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Solved' && solvedIds.includes(p.id)) ||
        (statusFilter === 'Attempted' && attemptedIds.includes(p.id) && !solvedIds.includes(p.id)) ||
        (statusFilter === 'Unsolved' && !solvedIds.includes(p.id)) ||
        (statusFilter === 'Bookmarked' && bookmarkedIds.includes(p.id));
      if (!okDiff || !okTopic || !okStatus) return false;
      if (!q) return true;
      const hay = `${p.title} ${p.category} ${p.difficulty}`.toLowerCase();
      return q
        .split(/\s+/)
        .filter(Boolean)
        .every((tok) => hay.includes(tok) || (SEARCH_ALIASES[tok]?.some((a) => hay.includes(a)) ?? false));
    }).sort((a, b) => {
      if (sortBy === 'easy_first') return diffRank[a.difficulty] - diffRank[b.difficulty];
      if (sortBy === 'hard_first') return diffRank[b.difficulty] - diffRank[a.difficulty];
      if (sortBy === 'shortest') return a.timeLimitMin - b.timeLimitMin;
      if (sortBy === 'longest') return b.timeLimitMin - a.timeLimitMin;
      return 0;
    });
  }, [query, difficultyFilter, topicFilter, statusFilter, sortBy, solvedIds, attemptedIds, bookmarkedIds]);

  const bookmarkedProblems = useMemo(
    () =>
      PROBLEM_BANK.filter((p) => {
        if (!bookmarkedIds.includes(p.id)) return false;
        const okDiff = difficultyFilter === 'All' || p.difficulty === difficultyFilter;
        const okQ = !query.trim() || `${p.title} ${p.category}`.toLowerCase().includes(query.trim().toLowerCase());
        return okDiff && okQ;
      }),
    [bookmarkedIds, difficultyFilter, query]
  );

  const solvedProblems = useMemo(
    () => PROBLEM_BANK.filter((p) => solvedIds.includes(p.id)),
    [solvedIds]
  );

  const attemptedProblems = useMemo(
    () => PROBLEM_BANK.filter((p) => attemptedIds.includes(p.id) && !solvedIds.includes(p.id)),
    [attemptedIds, solvedIds]
  );

  const nowMs = Date.now();
  const dayKey = getUtcDayKey(nowMs);
  const daily = getDailyProblem(nowMs);
  const dailyDone = solvedIds.includes(daily.id) || isDailyCompletedLocally(daily.id, dayKey);
  const nextDailyIn = formatCountdownHuman(getMsUntilNextDaily(nowMs));
  const lastSoloId = (() => {
    try {
      const saved = localStorage.getItem('codepair:lastSoloProblem');
      if (saved && PROBLEM_BANK.some((p) => p.id === saved)) return saved;
    } catch {
      // ignore
    }
    return PROBLEM_BANK[0].id;
  })();

  const totalCount = PROBLEM_BANK.length;
  const solvedCount = solvedProblems.length;
  const completionPct = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;
  const isCandidateMode = workspaceMode === 'candidate';

  const createCollection = (name: string, desc = '') => {
    const clean = name.trim();
    if (!clean) return;
    const next: ProblemCollection[] = [
      {
        id: `col-${Date.now().toString(36)}`,
        name: clean,
        description: desc.trim(),
        items: [],
        createdAt: new Date().toISOString(),
      },
      ...collections,
    ];
    setCollections(next);
    saveCollections(user?.id, next);
    setNewColName('');
    setNewColDesc('');
    showToast(`Created collection "${clean}".`);
  };

  const addEntryToCollection = (colId: string, entry: CollectionEntry) => {
    const next = collections.map((c) => {
      if (c.id !== colId) return c;
      if (c.items.some((x) => x.kind === entry.kind && x.id === entry.id)) return c;
      return { ...c, items: [entry, ...c.items] };
    });
    setCollections(next);
    saveCollections(user?.id, next);
    setAddToColTarget(null);
    showToast(`Added "${entry.title}" to collection.`);
  };

  const removeFromCollection = (colId: string, entryId: string) => {
    const next = collections.map((c) =>
      c.id === colId ? { ...c, items: c.items.filter((x) => x.id !== entryId) } : c
    );
    setCollections(next);
    saveCollections(user?.id, next);
  };

  const TABS: Array<{ id: ProblemCenterTab; label: string; count?: number }> = [
    { id: 'all', label: 'All Problems', count: PROBLEM_BANK.length },
    { id: 'private', label: 'My Question Bank', count: privateItems.length },
    { id: 'bookmarked', label: 'Bookmarked', count: bookmarkedIds.length },
    { id: 'solved', label: 'Solved', count: solvedCount },
    { id: 'attempted', label: 'Attempted', count: attemptedProblems.length },
    { id: 'collections', label: 'My Collections', count: collections.length },
  ];

  return (
    <AppShell
      activePage="problems"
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
        }
      }}
      onNavigate={{
        ...onNavigate,
        problems: () => switchTab('all'),
        joinRoom: onNavigate.home,
      }}
    >
      <div className="pc-shell">
        {toast && <div className="pc-toast" role="status">{toast}</div>}

        {/* Problem Center Header */}
        <header className="pc-header">
          <div>
            <h1 style={{ margin: 0, fontSize: 30, letterSpacing: '-0.02em' }}>Problem Center</h1>
            <p className="muted" style={{ margin: '5px 0 0', fontSize: 14.5 }}>
              Explore coding challenges, practice your skills and manage your own question bank.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                const pick = PROBLEM_BANK[Math.floor(Math.random() * PROBLEM_BANK.length)];
                openProblem(pick.id);
              }}
            >
              <Shuffle size={14} /> Random Problem
            </button>
            <button type="button" className="btn sm" onClick={() => openProblem(lastSoloId)}>
              Resume Practice
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                markDailyOpened(dayKey);
                openProblem(daily.id);
              }}
            >
              {dailyDone ? 'Daily: See Code' : 'Daily Challenge'}
            </button>
            <button
              type="button"
              className="btn sm primary"
              onClick={() => {
                if (!user) {
                  onOpenAuth('login');
                  return;
                }
                switchTab('private');
                setCreateSignal((s) => s + 1);
              }}
            >
              <Plus size={14} /> Create Custom Question
            </button>
          </div>
        </header>

        {/* Compact Progress Overview */}
        <section className="pc-stats-grid" aria-label="Coding progress overview">
          <div className="pc-stat-card">
            <span className="muted">Total Problems</span>
            <strong className="mono">{totalCount}</strong>
          </div>
          <div className="pc-stat-card">
            <span className="muted">Solved</span>
            <strong className="mono" style={{ color: '#10b981' }}>{solvedCount}</strong>
          </div>
          <div className="pc-stat-card">
            <span className="muted">Attempted</span>
            <strong className="mono" style={{ color: '#f59e0b' }}>{attemptedProblems.length}</strong>
          </div>
          <div className="pc-stat-card">
            <span className="muted">Bookmarked</span>
            <strong className="mono" style={{ color: 'var(--accent)' }}>{bookmarkedIds.length}</strong>
          </div>
          <div className="pc-stat-card">
            <span className="muted">Private Questions</span>
            <strong className="mono">{user ? privateItems.length : '—'}</strong>
          </div>
          <div className="pc-stat-card">
            <span className="muted">Completion</span>
            <strong className="mono" style={{ color: 'var(--accent-2)' }}>{completionPct}%</strong>
          </div>
        </section>

        {/* Difficulty Progress Bars */}
        <section className="pc-diff-bars">
          {(['Easy', 'Medium', 'Hard'] as const).map((d) => {
            const { solved, total } = diffCounts[d];
            const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
            const color = d === 'Easy' ? '#10b981' : d === 'Medium' ? '#f59e0b' : '#f43f5e';
            return (
              <div key={d} className="pc-diff-bar-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                  <strong style={{ color }}>{d}</strong>
                  <span className="mono muted">{solved} / {total} ({pct}%)</span>
                </div>
                <div className="pc-progress-track">
                  <div className="pc-progress-fill" style={{ width: `${pct}%`, background: color }} />
                </div>
              </div>
            );
          })}
        </section>

        {/* Full Daily Challenge Card */}
        <section
          id="daily-challenge"
          className="history-card daily-challenge-card"
          style={{
            padding: 16,
            marginBottom: 18,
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
            <strong style={{ fontSize: 15.5 }}>{daily.title}</strong>
            <span className={`diff-badge ${daily.difficulty.toLowerCase()}`}>{daily.difficulty}</span>
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              {daily.category} • ~{daily.timeLimitMin}m • Next refresh in {nextDailyIn}
            </span>
          </div>
          <button
            type="button"
            className={dailyDone ? 'btn sm' : 'btn primary sm'}
            onClick={() => {
              markDailyOpened(dayKey);
              openProblem(daily.id);
            }}
          >
            {dailyDone ? 'See the code' : 'Start Challenge'} <ArrowRight size={13} />
          </button>
        </section>

        {/* Horizontal Tabs */}
        <nav className="pc-tabs" role="tablist" aria-label="Problem Center sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`pc-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => switchTab(t.id)}
            >
              <span>{t.label}</span>
              {typeof t.count === 'number' && <span className="pc-tab-count mono">{t.count}</span>}
            </button>
          ))}
        </nav>

        {/* TAB 1: ALL PROBLEMS */}
        {tab === 'all' && (
          <section>
            <div className="pc-sticky-toolbar">
              <div className="problem-filter-row" style={{ marginBottom: 8 }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                  <input
                    type="text"
                    className="input"
                    style={{ width: '100%', paddingRight: query ? 30 : undefined }}
                    placeholder="Search title or pattern (e.g. DP, BFS, Binary Search, Stack)..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--muted)',
                        cursor: 'pointer',
                        fontSize: 16,
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
                <select
                  className="input sm-select"
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  aria-label="Filter by topic"
                  style={{ maxWidth: 190 }}
                >
                  <option value="All">All Topics ({PROBLEM_BANK.length})</option>
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <div className="filter-chips">
                  {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className={`filter-chip ${difficultyFilter === lvl ? 'active' : ''}`}
                      onClick={() => setDifficultyFilter(lvl)}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="problem-filter-row" style={{ marginBottom: 0 }}>
                <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
                  {(['All', 'Solved', 'Attempted', 'Unsolved', 'Bookmarked'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`filter-chip ${statusFilter === st ? 'active' : ''}`}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    className="input sm-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    aria-label="Sort problems"
                    style={{ maxWidth: 165 }}
                  >
                    <option value="default">Sort: Default</option>
                    <option value="easy_first">Easy → Hard</option>
                    <option value="hard_first">Hard → Easy</option>
                    <option value="shortest">Shortest Time</option>
                    <option value="longest">Longest Time</option>
                  </select>
                  <div className="vz2-mode-pills" role="group" aria-label="Problem display mode">
                    <button type="button" className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} title="List View">
                      <List size={14} />
                    </button>
                    <button type="button" className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} title="Grid View">
                      <LayoutGrid size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {filteredProblems.length === 0 ? (
              <div className="history-card">
                <div className="history-empty">No problems match your search filter.</div>
              </div>
            ) : viewMode === 'list' ? (
              <div className="v3-prob-table-wrap">
                <table className="v3-prob-table">
                  <thead>
                    <tr>
                      <th style={{ width: 52 }}>Status</th>
                      <th>Problem</th>
                      <th>Difficulty</th>
                      <th>Topic</th>
                      <th>Est. Time</th>
                      <th style={{ width: 48 }}>Save</th>
                      <th style={{ width: 170, textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProblems.map((p) => {
                      const isBm = bookmarkedIds.includes(p.id);
                      const isSolved = solvedIds.includes(p.id);
                      const isTried = !isSolved && attemptedIds.includes(p.id);
                      return (
                        <tr key={p.id} onClick={() => openProblem(p.id)}>
                          <td style={{ textAlign: 'center' }}>
                            {isSolved ? (
                              <CheckCircle2 size={16} color="#10b981" aria-label="Solved" />
                            ) : isTried ? (
                              <Clock size={15} color="#f59e0b" aria-label="Attempted" />
                            ) : (
                              <span style={{ color: 'var(--dim)' }}>—</span>
                            )}
                          </td>
                          <td><strong>{p.title}</strong></td>
                          <td><span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span></td>
                          <td className="muted">{p.category}</td>
                          <td className="mono muted">{p.timeLimitMin}m</td>
                          <td>
                            <button
                              type="button"
                              className={`bookmark-btn ${isBm ? 'active' : ''}`}
                              onClick={(e) => handleToggleBookmark(e, p.id)}
                              aria-label={isBm ? `Remove bookmark for ${p.title}` : `Bookmark ${p.title}`}
                            >
                              <Bookmark size={14} fill={isBm ? 'currentColor' : 'none'} />
                            </button>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                              <button
                                type="button"
                                className="btn sm primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openProblem(p.id);
                                }}
                              >
                                Practice
                              </button>
                              <button
                                type="button"
                                className="btn sm"
                                title="Add to collection"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAddToColTarget({
                                    kind: 'bank',
                                    id: p.id,
                                    title: p.title,
                                    difficulty: p.difficulty,
                                    category: p.category,
                                  });
                                }}
                              >
                                <FolderPlus size={12} />
                              </button>
                              {!isCandidateMode && (
                                <button
                                  type="button"
                                  className="btn sm"
                                  title="Use in live interview"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInterviewTarget({ id: p.id, title: p.title, timeLimitMin: p.timeLimitMin });
                                    setInterviewTitle(`${p.title} Interview`);
                                    setInterviewLang('javascript');
                                    setInterviewDuration(p.timeLimitMin);
                                  }}
                                >
                                  <Users size={12} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="problem-grid">
                {filteredProblems.map((p) => {
                  const isBm = bookmarkedIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      role="button"
                      tabIndex={0}
                      className="problem-card"
                      onClick={() => openProblem(p.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openProblem(p.id);
                        }
                      }}
                    >
                      <div className="problem-card-top">
                        <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {solvedIds.includes(p.id) && <span className="chip-green" style={{ fontSize: 10 }}>Solved</span>}
                          {!solvedIds.includes(p.id) && attemptedIds.includes(p.id) && <span className="lang-pill" style={{ fontSize: 10 }}>Tried</span>}
                          <span className="problem-time"><Clock size={11} /> {p.timeLimitMin}m</span>
                          <button
                            type="button"
                            className={`bookmark-btn ${isBm ? 'active' : ''}`}
                            onClick={(e) => handleToggleBookmark(e, p.id)}
                            aria-label={isBm ? `Remove bookmark for ${p.title}` : `Bookmark ${p.title}`}
                          >
                            <Bookmark size={13} fill={isBm ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      </div>
                      <h3>{p.title}</h3>
                      <div className="problem-card-foot">
                        <span className="problem-cat">{p.category}</span>
                        {!isCandidateMode ? (
                          <button
                            type="button"
                            className="card-practice-pill card-interview-pill"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInterviewTarget({ id: p.id, title: p.title, timeLimitMin: p.timeLimitMin });
                              setInterviewTitle(`${p.title} Interview`);
                              setInterviewLang('javascript');
                              setInterviewDuration(p.timeLimitMin);
                            }}
                          >
                            Use in Interview
                          </button>
                        ) : (
                          <span className="card-practice-hint">Practice</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: MY QUESTION BANK */}
        {tab === 'private' && (
          <CustomProblemsPanel
            user={user}
            onOpenAuth={onOpenAuth}
            onLaunchRoom={onLaunchCreatedRoom}
            onOpenAssessments={onNavigate.assessments}
            onItemsChange={setPrivateItems}
            openCreateSignal={createSignal}
            onAddToCollection={(entry) => setAddToColTarget(entry)}
          />
        )}

        {/* TAB 3: BOOKMARKED */}
        {tab === 'bookmarked' && (
          <section>
            {!user ? (
              <div className="history-card" style={{ padding: 26, textAlign: 'center' }}>
                <Bookmark size={26} style={{ color: 'var(--accent)', marginBottom: 8 }} />
                <h3 style={{ margin: '4px 0 6px' }}>Sign in to sync your bookmarks</h3>
                <p className="muted" style={{ fontSize: 13.5, margin: '0 auto 14px', maxWidth: 420 }}>
                  Bookmark your favorite DSA challenges and revisit them anytime across devices.
                </p>
                <button type="button" className="btn primary" onClick={() => onOpenAuth('login')}>Sign In</button>
              </div>
            ) : bookmarkedProblems.length === 0 ? (
              <div className="history-card">
                <div className="history-empty">No bookmarked problems yet. Click the bookmark icon on any challenge to save it here.</div>
              </div>
            ) : (
              <div className="v3-prob-table-wrap">
                <table className="v3-prob-table">
                  <thead>
                    <tr>
                      <th>Problem</th>
                      <th>Difficulty</th>
                      <th>Topic</th>
                      <th>Time</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookmarkedProblems.map((p) => (
                      <tr key={p.id} onClick={() => openProblem(p.id)}>
                        <td><strong>{p.title}</strong></td>
                        <td><span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span></td>
                        <td className="muted">{p.category}</td>
                        <td className="mono muted">{p.timeLimitMin}m</td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="btn sm primary" onClick={(e) => { e.stopPropagation(); openProblem(p.id); }}>
                              Resume Practice
                            </button>
                            <button type="button" className="btn sm danger" onClick={(e) => handleToggleBookmark(e, p.id)}>
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: SOLVED */}
        {tab === 'solved' && (
          <section>
            {solvedProblems.length === 0 ? (
              <div className="history-card">
                <div className="history-empty">No solved problems yet. Start your first challenge from All Problems!</div>
              </div>
            ) : (
              <div className="v3-prob-table-wrap">
                <table className="v3-prob-table">
                  <thead>
                    <tr>
                      <th>Problem</th>
                      <th>Difficulty</th>
                      <th>Topic</th>
                      <th>Language</th>
                      <th>Completed</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {solvedProblems.map((p) => {
                      const sub = latestByProblem.get(p.id);
                      return (
                        <tr key={p.id} onClick={() => openProblem(p.id)}>
                          <td><strong>{p.title}</strong></td>
                          <td><span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span></td>
                          <td className="muted">{p.category}</td>
                          <td className="mono muted" style={{ textTransform: 'capitalize' }}>{sub?.language || '—'}</td>
                          <td className="muted" style={{ fontSize: 12.5 }}>
                            {sub?.createdAt ? new Date(sub.createdAt).toLocaleDateString() : 'Solved'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button type="button" className="btn sm primary" onClick={(e) => { e.stopPropagation(); openProblem(p.id); }}>
                              Practice Again
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 5: ATTEMPTED */}
        {tab === 'attempted' && (
          <section>
            {attemptedProblems.length === 0 ? (
              <div className="history-card">
                <div className="history-empty">No in-progress or previously attempted problems right now.</div>
              </div>
            ) : (
              <div className="v3-prob-table-wrap">
                <table className="v3-prob-table">
                  <thead>
                    <tr>
                      <th>Problem</th>
                      <th>Difficulty</th>
                      <th>Last Result</th>
                      <th>Language</th>
                      <th>Last Attempt</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attemptedProblems.map((p) => {
                      const sub = latestByProblem.get(p.id);
                      return (
                        <tr key={p.id} onClick={() => openProblem(p.id)}>
                          <td><strong>{p.title}</strong></td>
                          <td><span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span></td>
                          <td className="mono" style={{ fontSize: 12.5 }}>
                            {sub?.passedCount ?? 0}/{sub?.totalCount ?? 0} {sub?.statusLabel ? `· ${sub.statusLabel}` : ''}
                          </td>
                          <td className="mono muted" style={{ textTransform: 'capitalize' }}>{sub?.language || '—'}</td>
                          <td className="muted" style={{ fontSize: 12.5 }}>
                            {sub?.createdAt ? new Date(sub.createdAt).toLocaleDateString() : '—'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button type="button" className="btn sm primary" onClick={(e) => { e.stopPropagation(); openProblem(p.id); }}>
                              Resume Practice
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 6: MY COLLECTIONS */}
        {tab === 'collections' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="history-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Lock size={14} style={{ color: 'var(--accent)' }} /> Create Private Collection
                </strong>
                <span className="muted" style={{ fontSize: 12 }}>Stored privately for your workspace</span>
              </div>
              <div className="field-row" style={{ flexWrap: 'wrap' }}>
                <input
                  className="input"
                  style={{ flex: 2, minWidth: 180 }}
                  placeholder="Collection name (e.g. Placement Preparation)"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                />
                <input
                  className="input"
                  style={{ flex: 2, minWidth: 180 }}
                  placeholder="Short note (optional)"
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                />
                <button type="button" className="btn primary sm" onClick={() => createCollection(newColName, newColDesc)}>
                  <Plus size={13} /> Create
                </button>
              </div>
              {collections.length === 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  {['Placement Preparation', 'Important DSA Questions', 'Revision List', 'Difficult Problems'].map((preset) => (
                    <button key={preset} type="button" className="btn sm" onClick={() => createCollection(preset)}>
                      + {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {collections.length === 0 ? (
              <div className="history-card">
                <div className="history-empty">No collections yet. Create one above or click a quick preset!</div>
              </div>
            ) : (
              <div className="problem-grid">
                {collections.map((c) => (
                  <div key={c.id} className="problem-card" style={{ cursor: 'default' }}>
                    <div className="problem-card-top">
                      <span className="lang-pill">{c.items.length} item{c.items.length === 1 ? '' : 's'}</span>
                      <button type="button" className="icon-pill danger" onClick={() => setDeleteColTarget(c)} title="Delete collection">
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <h3>{c.name}</h3>
                    {c.description && <p className="muted" style={{ fontSize: 12.5, margin: '2px 0 8px' }}>{c.description}</p>}
                    {c.items.length === 0 ? (
                      <div className="muted" style={{ fontSize: 12 }}>Use the folder button on any problem to add it here.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                        {c.items.map((it) => (
                          <div
                            key={`${it.kind}-${it.id}`}
                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, padding: '5px 8px', borderRadius: 7, background: 'var(--surface-2)', gap: 8 }}
                          >
                            <button
                              type="button"
                              style={{ border: 'none', background: 'transparent', color: 'var(--text)', cursor: 'pointer', textAlign: 'left', fontWeight: 500, padding: 0 }}
                              onClick={() => (it.kind === 'bank' ? openProblem(it.id) : switchTab('private'))}
                            >
                              {it.title}
                            </button>
                            <button
                              type="button"
                              style={{ border: 'none', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 2 }}
                              onClick={() => removeFromCollection(c.id, it.id)}
                              aria-label={`Remove ${it.title}`}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Add to Collection Modal */}
      {addToColTarget && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setAddToColTarget(null)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="vz2-modal-head">
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>Add to Collection</h3>
                <div className="muted" style={{ fontSize: 12.5 }}>{addToColTarget.title}</div>
              </div>
              <button type="button" className="btn sm" onClick={() => setAddToColTarget(null)}><X size={14} /></button>
            </div>
            <div className="vz2-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {collections.length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>No collections yet. Create one right now:</div>
              ) : (
                collections.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="btn sm"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => addEntryToCollection(c.id, addToColTarget)}
                  >
                    <span>{c.name}</span>
                    <span className="muted mono">{c.items.length}</span>
                  </button>
                ))
              )}
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="New collection name..."
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => {
                    const clean = newColName.trim();
                    if (!clean) return;
                    const created: ProblemCollection = {
                      id: `col-${Date.now().toString(36)}`,
                      name: clean,
                      description: '',
                      items: [addToColTarget],
                      createdAt: new Date().toISOString(),
                    };
                    const next = [created, ...collections];
                    setCollections(next);
                    saveCollections(user?.id, next);
                    setNewColName('');
                    setAddToColTarget(null);
                    showToast(`Created "${clean}" & added problem.`);
                  }}
                >
                  Create &amp; Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Use in Interview Modal */}
      {interviewTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInterviewTarget(null)}>
          <div className="modal-card auth-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><h3>Create Interview Room</h3></div>
            <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>
              Confirm details to intentionally create a live room for <strong>{interviewTarget.title}</strong>.
            </p>
            <label className="field">
              <span>Session Title</span>
              <input className="input" value={interviewTitle} onChange={(e) => setInterviewTitle(e.target.value)} />
            </label>
            <div className="field-row">
              <label className="field">
                <span>Language</span>
                <select className="input" value={interviewLang} onChange={(e) => setInterviewLang(e.target.value as Language)}>
                  <option value="javascript">JavaScript</option>
                  <option value="python">Python 3</option>
                  <option value="java">Java</option>
                </select>
              </label>
              <label className="field">
                <span>Duration (min)</span>
                <input type="number" className="input mono" min={5} max={180} value={interviewDuration} onChange={(e) => setInterviewDuration(Number(e.target.value) || 30)} />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button type="button" className="btn sm" onClick={() => setInterviewTarget(null)}>Cancel</button>
              <button
                type="button"
                className="btn sm primary"
                disabled={creatingRoom}
                onClick={async () => {
                  setCreatingRoom(true);
                  try {
                    await onCreateRoom({
                      title: interviewTitle.trim() || `${interviewTarget.title} Interview`,
                      candidateName: 'Candidate',
                      interviewerName: user?.name || 'Interviewer',
                      problemId: interviewTarget.id,
                      language: interviewLang,
                      durationMin: interviewDuration,
                    });
                    setInterviewTarget(null);
                  } finally {
                    setCreatingRoom(false);
                  }
                }}
              >
                {creatingRoom ? 'Creating...' : 'Create Room'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteColTarget)}
        title="Delete Collection?"
        message={`Delete private collection "${deleteColTarget?.name ?? ''}"? Problems themselves will not be deleted.`}
        confirmLabel="Delete Collection"
        danger
        onConfirm={() => {
          if (!deleteColTarget) return;
          const next = collections.filter((c) => c.id !== deleteColTarget.id);
          setCollections(next);
          saveCollections(user?.id, next);
          setDeleteColTarget(null);
        }}
        onCancel={() => setDeleteColTarget(null)}
      />
    </AppShell>
  );
};
