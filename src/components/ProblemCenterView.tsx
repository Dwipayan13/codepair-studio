import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import type { Difficulty, Language, Problem, UserProfile, WorkspaceMode } from '../../shared/types';
import type { ThemeMode } from '../App';
import type { RoomCreationPrefill } from '../data/roomCapabilities';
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
  CONFIDENCE_INTERVAL_DAYS,
  PARENT_TOPIC_LIST,
  PRACTICE_SETS,
  SEARCH_ALIASES,
  generateSmartPracticeSession,
  getParentTopic,
  getProblemTags,
  loadBuilderCart,
  loadPersonalNotes,
  loadRevisions,
  matchesDurationBucket,
  saveBuilderCart,
  savePersonalNotes,
  saveRevisions,
  upsertRevision,
  type BuilderQuestion,
  type ConfidenceLevel,
  type DurationBucket,
  type RevisionEntry,
  type SmartPracticeConfig,
} from '../utils/problemCenterHelpers';
import { AppShell } from './AppShell';
import { ConfirmDialog } from './ConfirmDialog';
import { CustomProblemsPanel, type CustomProblemItem } from './CustomProblemsPanel';

export type ProblemCenterTab =
  | 'all'
  | 'private'
  | 'bookmarked'
  | 'solved'
  | 'attempted'
  | 'collections'
  | 'revision'
  | 'history';

type NormalizedTab = 'all' | 'private' | 'bookmarked' | 'collections' | 'revision' | 'history';

interface RecentSubmissionLite {
  id?: string;
  problemId: string;
  language?: string;
  passedCount?: number;
  totalCount?: number;
  accepted?: boolean;
  statusLabel?: string;
  durationMs?: number;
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

function normalizeTab(t: ProblemCenterTab): { tab: NormalizedTab; forcedStatus?: 'Solved' | 'Attempted' } {
  if (t === 'solved') return { tab: 'all', forcedStatus: 'Solved' };
  if (t === 'attempted') return { tab: 'all', forcedStatus: 'Attempted' };
  return { tab: t };
}

function loadSavedState() {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        query: typeof p.query === 'string' ? p.query : '',
        topic: typeof p.topic === 'string' ? p.topic : 'All',
        difficulty: (p.difficulty || 'All') as 'All' | Difficulty,
        status: (p.status || 'All') as 'All' | 'Never' | 'Attempted' | 'Solved' | 'Unsolved' | 'Revision',
        duration: (p.duration || 'all') as DurationBucket,
        setId: typeof p.setId === 'string' ? p.setId : 'all',
        sortBy: (p.sortBy || 'default') as 'default' | 'easy_first' | 'hard_first' | 'shortest' | 'longest',
        view: (p.view === 'grid' ? 'grid' : 'list') as 'list' | 'grid',
        scrollY: typeof p.scrollY === 'number' ? p.scrollY : 0,
      };
    }
  } catch {
    // ignore
  }
  return {
    query: '',
    topic: 'All',
    difficulty: 'All' as const,
    status: 'All' as const,
    duration: 'all' as DurationBucket,
    setId: 'all',
    sortBy: 'default' as const,
    view: 'list' as const,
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
    assessments: (prefill?: RoomCreationPrefill) => void;
    classroom: (prefill?: RoomCreationPrefill) => void;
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
  const norm = normalizeTab(initialTab);
  const initialSaved = useRef(loadSavedState()).current;
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<NormalizedTab>(norm.tab);
  const [query, setQuery] = useState(initialSaved.query);
  const [topicFilter, setTopicFilter] = useState(initialSaved.topic);
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | Difficulty>(initialSaved.difficulty);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Never' | 'Attempted' | 'Solved' | 'Unsolved' | 'Revision'>(
    norm.forcedStatus ?? initialSaved.status
  );
  const [durationFilter, setDurationFilter] = useState<DurationBucket>(initialSaved.duration);
  const [setFilter, setSetFilter] = useState<string>(initialSaved.setId);
  const [sortBy, setSortBy] = useState(initialSaved.sortBy);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(initialSaved.view);
  const [pageSize, setPageSize] = useState<20 | 50 | 100>(20);
  const [pageIdx, setPageIdx] = useState(0);

  const [showDetailedTopics, setShowDetailedTopics] = useState(false);
  const [showSets, setShowSets] = useState(false);
  const [showRec, setShowRec] = useState(true);
  const [recOffset, setRecOffset] = useState(0);

  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [recentSubs, setRecentSubs] = useState<RecentSubmissionLite[]>([]);
  const [privateItems, setPrivateItems] = useState<CustomProblemItem[]>([]);
  const [createSignal, setCreateSignal] = useState(0);
  const [, setDailyRev] = useState(0);

  const [revisions, setRevisions] = useState<RevisionEntry[]>(() => loadRevisions(user?.id));
  const [notesMap, setNotesMap] = useState<Record<string, string>>(() => loadPersonalNotes(user?.id));
  const [collections, setCollections] = useState<ProblemCollection[]>(() => loadCollections(user?.id));
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [addToColTarget, setAddToColTarget] = useState<CollectionEntry | null>(null);
  const [deleteColTarget, setDeleteColTarget] = useState<ProblemCollection | null>(null);

  const [previewProb, setPreviewProb] = useState<Problem | null>(null);
  const [smartOpen, setSmartOpen] = useState(false);
  const [smartCfg, setSmartCfg] = useState<SmartPracticeConfig>({
    count: 3,
    topic: 'All',
    difficulty: 'All',
    maxMinutes: 60,
    unsolvedOnly: true,
    revisionOnly: false,
    incorrectOnly: false,
  });

  const [builderMode, setBuilderMode] = useState(false);
  const [builderCart, setBuilderCart] = useState<BuilderQuestion[]>(() => loadBuilderCart());
  const [interviewTarget, setInterviewTarget] = useState<{ id: string; title: string; timeLimitMin: number } | null>(null);
  const [interviewTitle, setInterviewTitle] = useState('');
  const [interviewLang, setInterviewLang] = useState<Language>('javascript');
  const [interviewDuration, setInterviewDuration] = useState(30);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const [historyFilter, setHistoryFilter] = useState<'all' | 'accepted' | 'failed'>('all');
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const next = normalizeTab(initialTab);
    setTab(next.tab);
    if (next.forcedStatus) setStatusFilter(next.forcedStatus);
  }, [initialTab]);

  useEffect(() => {
    setCollections(loadCollections(user?.id));
    setRevisions(loadRevisions(user?.id));
    setNotesMap(loadPersonalNotes(user?.id));
  }, [user?.id]);

  // Load real bookmarks, submissions, solved IDs & private questions count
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
      setSolvedIds(Array.from(new Set(guestSubs.filter((s) => s.accepted).map((s) => s.problemId))));
      setRecentSubs(guestSubs);
      setPrivateItems([]);
    }
  }, [user?.id]);

  // Keyboard shortcuts: `/` focuses search, `Escape` closes drawers/modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === '/' && !typing && tab === 'all') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setPreviewProb(null);
        setSmartOpen(false);
        setAddToColTarget(null);
        setInterviewTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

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
            duration: durationFilter,
            setId: setFilter,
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
  }, [query, topicFilter, difficultyFilter, statusFilter, durationFilter, setFilter, sortBy, viewMode]);

  useEffect(() => {
    setPageIdx(0);
  }, [query, topicFilter, difficultyFilter, statusFilter, durationFilter, setFilter, sortBy, pageSize]);

  const switchTab = (next: NormalizedTab) => {
    setTab(next);
    const hash = next === 'all' ? '#/problems' : `#/problems?tab=${next}`;
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    onTabChange?.(next);
  };

  const openProblem = (problemId: string) => {
    onOpenSoloPractice(problemId);
  };

  const handleToggleBookmark = async (e: React.MouseEvent, pid: string) => {
    e.stopPropagation();
    if (!user) {
      showToast('Sign in to bookmark problems.');
      onOpenAuth('login');
      return;
    }
    const res = await fetch(`/api/bookmarks/${pid}`, { method: 'POST', credentials: 'include' });
    if (!res.ok) return;
    const d = await res.json();
    if (Array.isArray(d.bookmarkedIds)) setBookmarkedIds(d.bookmarkedIds);
    else setBookmarkedIds((prev) => (d.bookmarked ? Array.from(new Set([...prev, pid])) : prev.filter((id) => id !== pid)));
    showToast(d.bookmarked ? 'Saved to Bookmarks.' : 'Removed from Bookmarks.');
  };

  const toggleInBuilder = (item: BuilderQuestion) => {
    const exists = builderCart.some((x) => x.id === item.id && x.source === item.source);
    const next = exists
      ? builderCart.filter((x) => !(x.id === item.id && x.source === item.source))
      : [...builderCart, item];
    setBuilderCart(next);
    saveBuilderCart(next);
    showToast(exists ? `Removed "${item.title}" from builder.` : `Added "${item.title}" to Interview Builder.`);
  };

  const moveBuilder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= builderCart.length) return;
    const copy = [...builderCart];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setBuilderCart(copy);
    saveBuilderCart(copy);
  };

  const setRevisionConfidence = (pid: string, conf: ConfidenceLevel) => {
    const next = upsertRevision(revisions, pid, conf);
    setRevisions(next);
    saveRevisions(user?.id, next);
    showToast(`Revision scheduled (${CONFIDENCE_INTERVAL_DAYS[conf]}d interval).`);
  };

  const removeRevision = (pid: string) => {
    const next = revisions.filter((r) => r.problemId !== pid);
    setRevisions(next);
    saveRevisions(user?.id, next);
  };

  const updateNote = (pid: string, text: string) => {
    const next = { ...notesMap, [pid]: text };
    setNotesMap(next);
    savePersonalNotes(user?.id, next);
  };

  const attemptedIds = useMemo(() => Array.from(new Set(recentSubs.map((s) => s.problemId))), [recentSubs]);
  const incorrectIds = useMemo(
    () => Array.from(new Set(recentSubs.filter((s) => !s.accepted).map((s) => s.problemId))).filter((id) => !solvedIds.includes(id)),
    [recentSubs, solvedIds]
  );
  const revisionIds = useMemo(() => revisions.map((r) => r.problemId), [revisions]);

  const diffCounts = useMemo(() => {
    const out = { Easy: { total: 0, solved: 0 }, Medium: { total: 0, solved: 0 }, Hard: { total: 0, solved: 0 } };
    for (const p of PROBLEM_BANK) {
      out[p.difficulty].total += 1;
      if (solvedIds.includes(p.id)) out[p.difficulty].solved += 1;
    }
    return out;
  }, [solvedIds]);

  const parentTopicCounts = useMemo(() => {
    const map: Record<string, { total: number; solved: number }> = {};
    for (const p of PROBLEM_BANK) {
      const pt = getParentTopic(p.category);
      if (!map[pt]) map[pt] = { total: 0, solved: 0 };
      map[pt].total += 1;
      if (solvedIds.includes(p.id)) map[pt].solved += 1;
    }
    return map;
  }, [solvedIds]);

  const activeSetObj = setFilter !== 'all' ? PRACTICE_SETS.find((s) => s.id === setFilter) : null;

  const filteredProblems = useMemo(() => {
    const diffRank: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };
    const q = query.trim().toLowerCase();
    return PROBLEM_BANK.filter((p) => {
      if (activeSetObj && !activeSetObj.problemIds.includes(p.id)) return false;
      if (difficultyFilter !== 'All' && p.difficulty !== difficultyFilter) return false;
      if (topicFilter !== 'All' && getParentTopic(p.category) !== topicFilter) return false;
      if (!matchesDurationBucket(p.timeLimitMin || 30, durationFilter)) return false;
      if (statusFilter === 'Never' && attemptedIds.includes(p.id)) return false;
      if (statusFilter === 'Solved' && !solvedIds.includes(p.id)) return false;
      if (statusFilter === 'Attempted' && !(attemptedIds.includes(p.id) && !solvedIds.includes(p.id))) return false;
      if (statusFilter === 'Unsolved' && solvedIds.includes(p.id)) return false;
      if (statusFilter === 'Revision' && !revisionIds.includes(p.id)) return false;
      if (!q) return true;
      const hay = `${p.id} ${p.title} ${p.category} ${getParentTopic(p.category)} ${p.difficulty}`.toLowerCase();
      return q.split(/\s+/).filter(Boolean).every((tok: string) => hay.includes(tok) || (SEARCH_ALIASES[tok]?.some((a) => hay.includes(a)) ?? false));
    }).sort((a, b) => {
      if (sortBy === 'easy_first') return diffRank[a.difficulty] - diffRank[b.difficulty];
      if (sortBy === 'hard_first') return diffRank[b.difficulty] - diffRank[a.difficulty];
      if (sortBy === 'shortest') return a.timeLimitMin - b.timeLimitMin;
      if (sortBy === 'longest') return b.timeLimitMin - a.timeLimitMin;
      return 0;
    });
  }, [query, difficultyFilter, topicFilter, statusFilter, durationFilter, activeSetObj, sortBy, solvedIds, attemptedIds, revisionIds]);

  const totalPages = Math.max(1, Math.ceil(filteredProblems.length / pageSize));
  const pagedProblems = filteredProblems.slice(pageIdx * pageSize, (pageIdx + 1) * pageSize);

  const bookmarkedProblems = useMemo(() => PROBLEM_BANK.filter((p) => bookmarkedIds.includes(p.id)), [bookmarkedIds]);

  const smartPreview = useMemo(
    () => generateSmartPracticeSession(smartCfg, solvedIds, incorrectIds, revisionIds),
    [smartCfg, solvedIds, incorrectIds, revisionIds]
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
    return null;
  })();

  const recommendedPool = useMemo(() => {
    if (incorrectIds.length > 0) return incorrectIds.map((id) => ({ prob: findProblem(id), reason: 'Previously incorrect — great candidate for another try.' }));
    return PROBLEM_BANK.filter((p) => !solvedIds.includes(p.id) && p.difficulty === 'Easy')
      .slice(0, 6)
      .map((prob) => ({ prob, reason: 'Beginner-friendly diagnostic problem to build momentum.' }));
  }, [incorrectIds, solvedIds]);
  const currentRec = recommendedPool.length > 0 ? recommendedPool[recOffset % recommendedPool.length] : null;

  const isInterviewer = workspaceMode === 'interviewer';
  const totalCount = PROBLEM_BANK.length;
  const solvedCount = solvedIds.filter((id) => PROBLEM_BANK.some((p) => p.id === id)).length;
  const attemptedUnsolvedCount = attemptedIds.filter((id) => !solvedIds.includes(id)).length;
  const completionPct = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

  const hasFilters =
    query.trim() !== '' ||
    topicFilter !== 'All' ||
    difficultyFilter !== 'All' ||
    statusFilter !== 'All' ||
    durationFilter !== 'all' ||
    setFilter !== 'all';

  const clearAllFilters = () => {
    setQuery('');
    setTopicFilter('All');
    setDifficultyFilter('All');
    setStatusFilter('All');
    setDurationFilter('all');
    setSetFilter('all');
  };

  const handoffBuilder = (dest: 'assessment' | 'classroom') => {
    const ids = builderCart.filter((x) => x.source === 'bank').map((x) => x.id);
    const totalMin = builderCart.reduce((s, x) => s + x.timeLimitMin, 0);
    const prefill: RoomCreationPrefill = {
      roomType: dest === 'assessment' ? 'assessment' : 'proctored',
      source: 'direct',
      title: `Custom ${builderCart.length}-Question Session`,
      durationMin: totalMin,
      questionIds: ids.length > 0 ? ids : ['two-sum'],
      appliedNotes: [`${builderCart.length} question(s) selected in Problem Center (${totalMin}m total)`],
    };
    if (dest === 'assessment') onNavigate.assessments(prefill);
    else onNavigate.classroom(prefill);
  };

  const createCollection = (name: string, desc = '') => {
    const clean = name.trim();
    if (!clean) return;
    const next: ProblemCollection[] = [
      { id: `col-${Date.now().toString(36)}`, name: clean, description: desc.trim(), items: [], createdAt: new Date().toISOString() },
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
      if (c.id !== colId || c.items.some((x) => x.kind === entry.kind && x.id === entry.id)) return c;
      return { ...c, items: [entry, ...c.items] };
    });
    setCollections(next);
    saveCollections(user?.id, next);
    setAddToColTarget(null);
    showToast(`Added "${entry.title}" to collection.`);
  };

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'accepted') return recentSubs.filter((s) => s.accepted);
    if (historyFilter === 'failed') return recentSubs.filter((s) => !s.accepted);
    return recentSubs;
  }, [recentSubs, historyFilter]);

  const TABS: Array<{ id: NormalizedTab; label: string; count?: number }> = [
    { id: 'all', label: 'All Problems', count: PROBLEM_BANK.length },
    { id: 'private', label: 'My Question Bank', count: user ? privateItems.length : undefined },
    { id: 'bookmarked', label: 'Bookmarks', count: bookmarkedIds.length },
    { id: 'collections', label: 'My Collections', count: collections.length },
    { id: 'revision', label: 'Revision', count: revisions.length },
    { id: 'history', label: 'Practice History', count: recentSubs.length },
  ];

  const dueRevisions = revisions.filter((r) => Date.parse(r.dueAt) <= nowMs + 86_400_000);
  const upcomingRevisions = revisions.filter((r) => Date.parse(r.dueAt) > nowMs + 86_400_000);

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
        joinRoom: () => { window.location.hash = '#/join'; },
      }}
    >
      <div className="pc-shell">
        {toast && <div className="pc-toast" role="status">{toast}</div>}

        {/* 1. Compact Header */}
        <header className="pc-header">
          <div>
            <h1 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>Problem Center</h1>
            <p className="muted" style={{ margin: '3px 0 0', fontSize: 13.5 }}>
              Find your next challenge, build your skills and prepare for interviews.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {isInterviewer ? (
              <>
                <button
                  type="button"
                  className={`btn sm ${builderMode ? 'primary' : 'primary'}`}
                  onClick={() => setBuilderMode((v) => !v)}
                >
                  <Layers size={14} /> {builderMode ? `Building (${builderCart.length})` : 'Build Interview'}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    if (!user) { onOpenAuth('login'); return; }
                    switchTab('private');
                    setCreateSignal((s) => s + 1);
                  }}
                >
                  <Plus size={14} /> Create Custom Question
                </button>
                <button type="button" className="btn sm" onClick={() => switchTab('private')}>
                  Question Bank
                </button>
                <button type="button" className="btn sm" onClick={() => openProblem(lastSoloId ?? PROBLEM_BANK[0].id)}>
                  Solo Practice
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn sm primary" onClick={() => openProblem(lastSoloId ?? PROBLEM_BANK[0].id)}>
                  <Play size={13} /> {lastSoloId ? 'Continue Practice' : 'Start Practice'}
                </button>
                <button type="button" className="btn sm" onClick={() => setSmartOpen(true)}>
                  <Sparkles size={13} /> Smart Practice
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => openProblem(PROBLEM_BANK[Math.floor(Math.random() * PROBLEM_BANK.length)].id)}
                >
                  <Shuffle size={13} /> Random Problem
                </button>
              </>
            )}
          </div>
        </header>

        {/* 2. Compact Interactive Progress Overview */}
        <section className="pc-compact-progress" aria-label="Progress overview">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', flex: 1 }}>
            <svg width="48" height="48" viewBox="0 0 40 40" aria-label={`Overall completion ${completionPct}%`} style={{ flexShrink: 0 }}>
              <circle cx="20" cy="20" r="15.9" fill="none" stroke="var(--surface-2)" strokeWidth="4" />
              <circle
                cx="20" cy="20" r="15.9" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round"
                strokeDasharray="100" strokeDashoffset={100 - completionPct} transform="rotate(-90 20 20)"
              />
              <text x="20" y="24" textAnchor="middle" fill="var(--text)" fontSize="9.5" fontWeight="700" fontFamily="var(--mono)">{completionPct}%</text>
            </svg>
            <div className="pc-inline-metrics">
              <button type="button" className="pc-metric-btn" onClick={() => { switchTab('all'); clearAllFilters(); }}>
                <strong className="mono">{totalCount}</strong><span>Total</span>
              </button>
              <button type="button" className="pc-metric-btn" onClick={() => { switchTab('all'); setStatusFilter('Solved'); }}>
                <strong className="mono" style={{ color: '#10b981' }}>{solvedCount}</strong><span>Solved</span>
              </button>
              <button type="button" className="pc-metric-btn" onClick={() => { switchTab('all'); setStatusFilter('Attempted'); }}>
                <strong className="mono" style={{ color: '#f59e0b' }}>{attemptedUnsolvedCount}</strong><span>Attempted</span>
              </button>
              <button type="button" className="pc-metric-btn" onClick={() => switchTab('bookmarked')}>
                <strong className="mono" style={{ color: 'var(--accent)' }}>{bookmarkedIds.length}</strong><span>Bookmarked</span>
              </button>
            </div>
          </div>
          <div className="pc-inline-diffs">
            {(['Easy', 'Medium', 'Hard'] as const).map((d) => {
              const { solved, total } = diffCounts[d];
              const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
              const color = d === 'Easy' ? '#10b981' : d === 'Medium' ? '#f59e0b' : '#f43f5e';
              return (
                <button
                  key={d}
                  type="button"
                  className="pc-diff-chip"
                  onClick={() => { switchTab('all'); setDifficultyFilter(d); }}
                  title={`Filter ${d} problems`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, width: '100%' }}>
                    <strong style={{ color }}>{d}</strong>
                    <span className="mono muted">{solved}/{total}</span>
                  </div>
                  <div className="pc-progress-track" style={{ height: 5 }}>
                    <div className="pc-progress-fill" style={{ width: `${pct}%`, background: color }} />
                  </div>
                </button>
              );
            })}
            <button
              type="button"
              className="btn sm"
              onClick={() => setShowDetailedTopics((v) => !v)}
              aria-expanded={showDetailedTopics}
              title="Toggle topic breakdown"
            >
              {showDetailedTopics ? <ChevronUp size={13} /> : <ChevronDown size={13} />} Topics
            </button>
          </div>
        </section>

        {showDetailedTopics && (
          <div className="history-card" style={{ padding: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {PARENT_TOPIC_LIST.filter((t) => parentTopicCounts[t]?.total > 0).map((t) => {
              const c = parentTopicCounts[t];
              return (
                <button
                  key={t}
                  type="button"
                  className={`filter-chip ${topicFilter === t ? 'active' : ''}`}
                  onClick={() => { switchTab('all'); setTopicFilter(t); }}
                >
                  {t} <span className="mono" style={{ opacity: 0.75 }}>{c.solved}/{c.total}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Single Clear Daily Challenge Card + Compact Recommended Row */}
        <div className="p1-dual-grid" style={{ gap: 10 }}>
          <section
            id="daily-challenge"
            className="history-card daily-challenge-card"
            style={{
              padding: '11px 14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              scrollMarginTop: 84,
              ...(dailyDone ? { borderColor: 'rgba(16, 185, 129, 0.45)' } : {}),
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="chip-green">{dailyDone ? 'Completed' : 'Daily Challenge'}</span>
              <strong style={{ fontSize: 14 }}>{daily.title}</strong>
              <span className={`diff-badge ${daily.difficulty.toLowerCase()}`}>{daily.difficulty}</span>
              <span className="muted" style={{ fontSize: 11.5 }}>Next in {nextDailyIn}</span>
            </div>
            <button
              type="button"
              className={dailyDone ? 'btn sm' : 'btn primary sm'}
              onClick={() => { markDailyOpened(dayKey); openProblem(daily.id); }}
            >
              {dailyDone ? 'See the code' : 'Start Challenge'} <ArrowRight size={12} />
            </button>
          </section>

          {showRec && currentRec && (
            <section className="history-card" style={{ padding: '11px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className="lang-pill" style={{ fontSize: 10.5 }}>Recommended for You</span>
                  <strong style={{ fontSize: 13.5 }}>{currentRec.prob.title}</strong>
                </div>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{currentRec.reason}</div>
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                <button type="button" className="btn sm primary" onClick={() => openProblem(currentRec.prob.id)}>Practice</button>
                <button type="button" className="icon-pill" title="Show another" onClick={() => setRecOffset((v) => v + 1)}><RefreshCw size={12} /></button>
                <button type="button" className="icon-pill" title="Hide" onClick={() => setShowRec(false)}><X size={12} /></button>
              </div>
            </section>
          )}
        </div>

        {/* 3. Simplified 6 Tabs */}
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
            {/* Collapsible Guided Practice Sets */}
            <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn sm" onClick={() => setShowSets((v) => !v)}>
                <Layers size={13} /> {showSets ? 'Hide' : 'Explore'} Guided Practice Sets ({PRACTICE_SETS.length})
              </button>
              <span className="muted" style={{ fontSize: 12.5 }}>
                Showing <strong className="mono">{filteredProblems.length}</strong> of <strong className="mono">{PROBLEM_BANK.length}</strong> problems
              </span>
            </div>
            {showSets && (
              <div className="p1-three-grid" style={{ marginBottom: 14 }}>
                {PRACTICE_SETS.map((s) => {
                  const done = s.problemIds.filter((id) => solvedIds.includes(id)).length;
                  return (
                    <div key={s.id} className="p1-card" style={{ padding: 13 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="lang-pill" style={{ fontSize: 10.5 }}>{s.badge}</span>
                        <span className="mono muted" style={{ fontSize: 11.5 }}>{done}/{s.problemIds.length}</span>
                      </div>
                      <strong style={{ fontSize: 14 }}>{s.name}</strong>
                      <span className="muted" style={{ fontSize: 12 }}>{s.desc}</span>
                      <button
                        type="button"
                        className={`btn sm ${setFilter === s.id ? 'primary' : ''}`}
                        onClick={() => setSetFilter(setFilter === s.id ? 'all' : s.id)}
                      >
                        {setFilter === s.id ? 'Active Filter (Clear)' : 'Start Set'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Sticky Search & Filter Toolbar */}
            <div className="pc-sticky-toolbar">
              <div className="problem-filter-row" style={{ marginBottom: 8 }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--dim)' }} />
                  <input
                    ref={searchInputRef}
                    type="text"
                    className="input"
                    style={{ width: '100%', paddingLeft: 30, paddingRight: query ? 30 : undefined }}
                    placeholder="Search problems, topics or patterns... (press /)"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} aria-label="Clear search" style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 16 }}>×</button>
                  )}
                </div>
                <select className="input sm-select" value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)} aria-label="Filter by parent topic" style={{ maxWidth: 185 }}>
                  <option value="All">All Topics</option>
                  {PARENT_TOPIC_LIST.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <select className="input sm-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} aria-label="Filter by status" style={{ maxWidth: 155 }}>
                  <option value="All">All Status</option>
                  <option value="Never">Never Attempted</option>
                  <option value="Attempted">Attempted</option>
                  <option value="Solved">Solved</option>
                  <option value="Unsolved">Unsolved</option>
                  <option value="Revision">Needs Revision</option>
                </select>
                <select className="input sm-select" value={durationFilter} onChange={(e) => setDurationFilter(e.target.value as DurationBucket)} aria-label="Filter by duration" style={{ maxWidth: 145 }}>
                  <option value="all">Any Duration</option>
                  <option value="under15">Under 15m</option>
                  <option value="15to30">15–30m</option>
                  <option value="31to45">31–45m</option>
                  <option value="46to60">46–60m</option>
                  <option value="over60">Over 60m</option>
                </select>
              </div>
              <div className="problem-filter-row" style={{ marginBottom: 0 }}>
                <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
                  {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
                    <button key={lvl} type="button" className={`filter-chip ${difficultyFilter === lvl ? 'active' : ''}`} onClick={() => setDifficultyFilter(lvl)}>
                      {lvl}
                    </button>
                  ))}
                  {hasFilters && (
                    <button type="button" className="btn sm" onClick={clearAllFilters}>Clear All Filters</button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select className="input sm-select" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} style={{ maxWidth: 145 }} aria-label="Sort problems">
                    <option value="default">Sort: Default</option>
                    <option value="easy_first">Easy → Hard</option>
                    <option value="hard_first">Hard → Easy</option>
                    <option value="shortest">Shortest Time</option>
                    <option value="longest">Longest Time</option>
                  </select>
                  <select className="input sm-select" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value) as 20 | 50 | 100)} style={{ maxWidth: 100 }} aria-label="Problems per page">
                    <option value={20}>20 / pg</option>
                    <option value={50}>50 / pg</option>
                    <option value={100}>100 / pg</option>
                  </select>
                  <div className="vz2-mode-pills" role="group" aria-label="Display mode">
                    <button type="button" className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} title="List View"><List size={14} /></button>
                    <button type="button" className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} title="Grid View"><LayoutGrid size={14} /></button>
                  </div>
                </div>
              </div>
            </div>

            {pagedProblems.length === 0 ? (
              <div className="history-card">
                <div className="history-empty">
                  No problems match your active filters.{' '}
                  <button type="button" className="btn sm primary" onClick={clearAllFilters}>Clear Filters</button>
                </div>
              </div>
            ) : viewMode === 'list' ? (
              <div className="v3-prob-table-wrap">
                <table className="v3-prob-table">
                  <thead>
                    <tr>
                      {builderMode && <th style={{ width: 38 }}>Sel</th>}
                      <th style={{ width: 46 }}>Status</th>
                      <th>Problem</th>
                      <th>Difficulty</th>
                      <th>Topics</th>
                      <th>Time</th>
                      <th style={{ width: 42 }}>Save</th>
                      <th style={{ width: 205, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedProblems.map((p) => {
                      const isBm = bookmarkedIds.includes(p.id);
                      const isSolved = solvedIds.includes(p.id);
                      const isTried = !isSolved && attemptedIds.includes(p.id);
                      const inCart = builderCart.some((x) => x.id === p.id && x.source === 'bank');
                      return (
                        <tr key={p.id} onClick={() => openProblem(p.id)}>
                          {builderMode && (
                            <td onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={inCart}
                                onChange={() => toggleInBuilder({ id: p.id, title: p.title, difficulty: p.difficulty, category: p.category, timeLimitMin: p.timeLimitMin || 30, source: 'bank' })}
                                aria-label={`Select ${p.title} for interview`}
                              />
                            </td>
                          )}
                          <td style={{ textAlign: 'center' }}>
                            {isSolved ? <CheckCircle2 size={16} color="#10b981" aria-label="Solved" /> : isTried ? <Clock size={15} color="#f59e0b" aria-label="Attempted" /> : <span style={{ color: 'var(--dim)' }}>—</span>}
                          </td>
                          <td><strong>{p.title}</strong></td>
                          <td><span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span></td>
                          <td className="muted" style={{ fontSize: 12.5 }}>{getProblemTags(p).join(' · ')}</td>
                          <td className="mono muted">{p.timeLimitMin}m</td>
                          <td>
                            <button type="button" className={`bookmark-btn ${isBm ? 'active' : ''}`} onClick={(e) => handleToggleBookmark(e, p.id)} aria-label={isBm ? `Remove bookmark for ${p.title}` : `Bookmark ${p.title}`}>
                              <Bookmark size={14} fill={isBm ? 'currentColor' : 'none'} />
                            </button>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                              <button type="button" className="btn sm" title="Quick preview" onClick={(e) => { e.stopPropagation(); setPreviewProb(p); }}><Eye size={12} /></button>
                              <button type="button" className="btn sm primary" onClick={(e) => { e.stopPropagation(); openProblem(p.id); }}>Practice</button>
                              <button type="button" className="btn sm" title="Add to collection" onClick={(e) => { e.stopPropagation(); setAddToColTarget({ kind: 'bank', id: p.id, title: p.title, difficulty: p.difficulty, category: p.category }); }}><FolderPlus size={12} /></button>
                              {isInterviewer && (
                                <button type="button" className="btn sm" title="Use in live interview" onClick={(e) => { e.stopPropagation(); setInterviewTarget({ id: p.id, title: p.title, timeLimitMin: p.timeLimitMin }); setInterviewTitle(`${p.title} Interview`); setInterviewDuration(p.timeLimitMin); }}><Users size={12} /></button>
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
                {pagedProblems.map((p) => {
                  const isBm = bookmarkedIds.includes(p.id);
                  return (
                    <div key={p.id} className="problem-card" onClick={() => openProblem(p.id)}>
                      <div className="problem-card-top">
                        <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {solvedIds.includes(p.id) && <span className="chip-green" style={{ fontSize: 10 }}>Solved</span>}
                          <span className="problem-time"><Clock size={11} /> {p.timeLimitMin}m</span>
                          <button type="button" className={`bookmark-btn ${isBm ? 'active' : ''}`} onClick={(e) => handleToggleBookmark(e, p.id)}><Bookmark size={13} fill={isBm ? 'currentColor' : 'none'} /></button>
                        </div>
                      </div>
                      <h3>{p.title}</h3>
                      <div className="problem-cat">{getProblemTags(p).join(' · ')}</div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                        <button type="button" className="btn sm primary" onClick={(e) => { e.stopPropagation(); openProblem(p.id); }}>Practice</button>
                        <button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); setPreviewProb(p); }}><Eye size={12} /> Preview</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination + Back to Top */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, flexWrap: 'wrap', gap: 8 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>
                Page {pageIdx + 1} of {totalPages}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn sm" disabled={pageIdx === 0} onClick={() => setPageIdx((v) => Math.max(0, v - 1))}>Previous</button>
                <button type="button" className="btn sm" disabled={pageIdx + 1 >= totalPages} onClick={() => setPageIdx((v) => Math.min(totalPages - 1, v + 1))}>Next</button>
                <button type="button" className="btn sm" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Back to Top</button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: MY QUESTION BANK */}
        {tab === 'private' && (
          <CustomProblemsPanel
            user={user}
            onOpenAuth={onOpenAuth}
            onLaunchRoom={onLaunchCreatedRoom}
            onOpenAssessments={() => onNavigate.assessments()}
            onItemsChange={setPrivateItems}
            openCreateSignal={createSignal}
            onAddToCollection={(entry) => setAddToColTarget(entry)}
            onAddToBuilder={(it) =>
              toggleInBuilder({ id: it.id, title: it.title, difficulty: it.difficulty, category: it.category, timeLimitMin: it.durationMin, source: 'custom' })
            }
          />
        )}

        {/* TAB 3: BOOKMARKS */}
        {tab === 'bookmarked' && (
          <section>
            {!user ? (
              <div className="history-card" style={{ padding: 26, textAlign: 'center' }}>
                <Bookmark size={26} style={{ color: 'var(--accent)', marginBottom: 8 }} />
                <h3 style={{ margin: '4px 0 6px' }}>Sign in to sync your bookmarks</h3>
                <button type="button" className="btn primary" onClick={() => onOpenAuth('login')}>Sign In</button>
              </div>
            ) : bookmarkedProblems.length === 0 ? (
              <div className="history-card"><div className="history-empty">No bookmarked problems yet. Save any challenge from All Problems.</div></div>
            ) : (
              <div className="v3-prob-table-wrap">
                <table className="v3-prob-table">
                  <thead><tr><th>Problem</th><th>Difficulty</th><th>Topic</th><th>Time</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                  <tbody>
                    {bookmarkedProblems.map((p) => (
                      <tr key={p.id} onClick={() => openProblem(p.id)}>
                        <td><strong>{p.title}</strong></td>
                        <td><span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span></td>
                        <td className="muted">{getParentTopic(p.category)}</td>
                        <td className="mono muted">{p.timeLimitMin}m</td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="btn sm primary" onClick={(e) => { e.stopPropagation(); openProblem(p.id); }}>Resume</button>
                            <button type="button" className="btn sm danger" onClick={(e) => handleToggleBookmark(e, p.id)}>Remove</button>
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

        {/* TAB 4: MY COLLECTIONS */}
        {tab === 'collections' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="history-card" style={{ padding: 16 }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
                <Lock size={14} style={{ color: 'var(--accent)' }} /> Create Private Collection
              </strong>
              <div className="field-row" style={{ flexWrap: 'wrap' }}>
                <input className="input" style={{ flex: 2, minWidth: 180 }} placeholder="Collection name (e.g. Campus Placement)" value={newColName} onChange={(e) => setNewColName(e.target.value)} />
                <input className="input" style={{ flex: 2, minWidth: 180 }} placeholder="Short note (optional)" value={newColDesc} onChange={(e) => setNewColDesc(e.target.value)} />
                <button type="button" className="btn primary sm" onClick={() => createCollection(newColName, newColDesc)}><Plus size={13} /> Create</button>
              </div>
              {collections.length === 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  {['Campus Placement', 'Important Questions', 'Revision List', 'Dynamic Programming'].map((preset) => (
                    <button key={preset} type="button" className="btn sm" onClick={() => createCollection(preset)}>+ {preset}</button>
                  ))}
                </div>
              )}
            </div>
            {collections.length === 0 ? (
              <div className="history-card"><div className="history-empty">No collections yet. Create one above or click a quick preset!</div></div>
            ) : (
              <div className="problem-grid">
                {collections.map((c) => (
                  <div key={c.id} className="problem-card" style={{ cursor: 'default' }}>
                    <div className="problem-card-top">
                      <span className="lang-pill">{c.items.length} item{c.items.length === 1 ? '' : 's'}</span>
                      <button type="button" className="icon-pill danger" onClick={() => setDeleteColTarget(c)} title="Delete collection"><Trash2 size={12} /></button>
                    </div>
                    <h3>{c.name}</h3>
                    {c.description && <p className="muted" style={{ fontSize: 12.5, margin: '2px 0 8px' }}>{c.description}</p>}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                      {c.items.map((it) => (
                        <div key={`${it.kind}-${it.id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, padding: '5px 8px', borderRadius: 7, background: 'var(--surface-2)' }}>
                          <button type="button" style={{ border: 'none', background: 'transparent', color: 'var(--text)', cursor: 'pointer', fontWeight: 500, padding: 0 }} onClick={() => (it.kind === 'bank' ? openProblem(it.id) : switchTab('private'))}>{it.title}</button>
                          <button type="button" style={{ border: 'none', background: 'transparent', color: 'var(--muted)', cursor: 'pointer' }} onClick={() => { const next = collections.map((x) => x.id === c.id ? { ...x, items: x.items.filter((i) => i.id !== it.id) } : x); setCollections(next); saveCollections(user?.id, next); }}><X size={12} /></button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 5: REVISION (Spaced Repetition) */}
        {tab === 'revision' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="history-card" style={{ padding: 14 }}>
              <strong>Due Today / Overdue ({dueRevisions.length})</strong>
              {dueRevisions.length === 0 ? (
                <div className="history-empty">No problems due for revision. Open any problem preview to add it with a spaced repetition interval.</div>
              ) : (
                <div className="dash-mini-list" style={{ marginTop: 10 }}>
                  {dueRevisions.map((r) => {
                    const p = findProblem(r.problemId);
                    return (
                      <div key={r.problemId} className="dash-mini-row">
                        <div>
                          <strong style={{ fontSize: 13.5 }}>{p.title}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>Confidence: {r.confidence.replace('_', ' ')} · Due {new Date(r.dueAt).toLocaleDateString()}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button type="button" className="btn sm primary" onClick={() => openProblem(p.id)}>Start Revision</button>
                          <button type="button" className="btn sm" onClick={() => setRevisionConfidence(p.id, 'comfortable')}>Mark Comfortable (+15d)</button>
                          <button type="button" className="icon-pill danger" onClick={() => removeRevision(p.id)} title="Remove"><Trash2 size={12} /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {upcomingRevisions.length > 0 && (
              <div className="history-card" style={{ padding: 14 }}>
                <strong>Upcoming ({upcomingRevisions.length})</strong>
                <div className="dash-mini-list" style={{ marginTop: 8 }}>
                  {upcomingRevisions.map((r) => {
                    const p = findProblem(r.problemId);
                    return (
                      <div key={r.problemId} className="dash-mini-row">
                        <div><strong>{p.title}</strong><div className="muted" style={{ fontSize: 11.5 }}>{r.confidence.replace('_', ' ')} · Next {new Date(r.dueAt).toLocaleDateString()}</div></div>
                        <button type="button" className="btn sm" onClick={() => openProblem(p.id)}>Practice</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 6: PRACTICE HISTORY */}
        {tab === 'history' && (
          <section className="history-card dash-box">
            <div className="dash-box-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span>Practice History ({filteredHistory.length})</span>
              <div className="filter-chips">
                {(['all', 'accepted', 'failed'] as const).map((f) => (
                  <button key={f} type="button" className={`filter-chip ${historyFilter === f ? 'active' : ''}`} onClick={() => setHistoryFilter(f)}>
                    {f === 'all' ? 'All' : f === 'accepted' ? 'Accepted' : 'Needs Retry'}
                  </button>
                ))}
              </div>
            </div>
            {filteredHistory.length === 0 ? (
              <div className="history-empty">No practice submissions match this filter yet.</div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead><tr><th>Problem</th><th>Language</th><th>Result</th><th>When</th><th /></tr></thead>
                  <tbody>
                    {filteredHistory.slice(0, 60).map((s, idx) => {
                      const p = findProblem(s.problemId);
                      return (
                        <tr key={s.id || `${s.problemId}-${idx}`}>
                          <td><strong>{p.title}</strong></td>
                          <td><span className="lang-pill">{s.language || 'js'}</span></td>
                          <td><span className={`test-summary-pill ${s.accepted ? 'pass' : 'fail'}`} style={{ marginLeft: 0 }}>{s.accepted ? 'Accepted' : `${s.passedCount ?? 0}/${s.totalCount ?? 0}`}</span></td>
                          <td className="muted" style={{ fontSize: 12 }}>{s.createdAt ? new Date(s.createdAt).toLocaleString() : '—'}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button type="button" className="btn sm primary" onClick={() => openProblem(p.id)}>{s.accepted ? 'Review' : 'Retry'}</button>
                              <button type="button" className="btn sm" onClick={() => setRevisionConfidence(p.id, 'difficult')}>+ Revision</button>
                            </div>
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
      </div>

      {/* Multi-Question Interview Builder Floating Bar */}
      {builderMode && (
        <aside className="pc-builder-bar" aria-label="Interview Builder selection">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong><Layers size={14} style={{ verticalAlign: -2 }} /> Interview Builder ({builderCart.length} selected · {builderCart.reduce((s, x) => s + x.timeLimitMin, 0)}m total)</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn sm" onClick={() => { setBuilderCart([]); saveBuilderCart([]); }}>Clear</button>
              <button type="button" className="btn sm" onClick={() => setBuilderMode(false)}><X size={13} /></button>
            </div>
          </div>
          {builderCart.length > 0 && (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', maxHeight: 96, overflowY: 'auto' }}>
                {builderCart.map((q, i) => (
                  <div key={`${q.source}-${q.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 8px', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: 12 }}>
                    <span className="mono" style={{ color: 'var(--accent)' }}>Q{i + 1}</span>
                    <span>{q.title}</span>
                    <input
                      type="number" min={5} max={180} value={q.timeLimitMin}
                      onChange={(e) => {
                        const next = builderCart.map((x, idx) => idx === i ? { ...x, timeLimitMin: Math.max(5, Number(e.target.value) || 20) } : x);
                        setBuilderCart(next); saveBuilderCart(next);
                      }}
                      className="input mono" style={{ width: 48, padding: '1px 4px', fontSize: 11 }}
                    />
                    <button type="button" className="icon-pill" onClick={() => moveBuilder(i, -1)} disabled={i === 0}><ArrowUp size={10} /></button>
                    <button type="button" className="icon-pill" onClick={() => moveBuilder(i, 1)} disabled={i === builderCart.length - 1}><ArrowDown size={10} /></button>
                    <button type="button" className="icon-pill danger" onClick={() => toggleInBuilder(q)}><X size={10} /></button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button type="button" className="btn sm" onClick={() => handoffBuilder('classroom')}>Create Classroom Exam</button>
                <button type="button" className="btn sm primary" onClick={() => handoffBuilder('assessment')}>Create Timed Assessment →</button>
              </div>
            </>
          )}
        </aside>
      )}

      {/* Quick Problem Preview Drawer */}
      {previewProb && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Preview ${previewProb.title}`} onClick={() => setPreviewProb(null)}>
          <div className="pc-preview-drawer" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span className={`diff-badge ${previewProb.difficulty.toLowerCase()}`}>{previewProb.difficulty}</span>
                  <span className="lang-pill">{getParentTopic(previewProb.category)}</span>
                  <span className="mono muted" style={{ fontSize: 12 }}>~{previewProb.timeLimitMin}m</span>
                </div>
                <h2 style={{ margin: 0, fontSize: 21 }}>{previewProb.title}</h2>
              </div>
              <button type="button" className="btn sm" onClick={() => setPreviewProb(null)} aria-label="Close preview"><X size={15} /></button>
            </div>

            <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: 0 }}>{previewProb.prompt}</p>
            {previewProb.constraints && previewProb.constraints.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <strong style={{ fontSize: 12.5 }}>Constraints</strong>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--muted)' }}>
                  {previewProb.constraints.slice(0, 5).map((c, i) => <li key={i}>{c}</li>)}
                </ul>
              </div>
            )}

            {previewProb.examples && previewProb.examples.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ fontSize: 12.5 }}>Examples</strong>
                {previewProb.examples.slice(0, 2).map((ex, i) => (
                  <div key={i} style={{ padding: 10, borderRadius: 9, background: 'var(--surface-2)', fontSize: 12, fontFamily: 'var(--mono)' }}>
                    <div><strong>Input:</strong> {ex.input}</div>
                    <div><strong>Output:</strong> {ex.output}</div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 12.5 }}>Add to Spaced Repetition Revision</strong>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {(['need_help', 'difficult', 'moderate', 'comfortable', 'mastered'] as ConfidenceLevel[]).map((lv) => (
                  <button key={lv} type="button" className="btn sm" onClick={() => setRevisionConfidence(previewProb.id, lv)}>
                    {lv.replace('_', ' ')} ({CONFIDENCE_INTERVAL_DAYS[lv]}d)
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span>Private Personal Notes (auto-saved)</span>
              <textarea
                className="input"
                rows={4}
                placeholder="Write observations, edge cases, complexity notes (Markdown supported)..."
                value={notesMap[previewProb.id] ?? ''}
                onChange={(e) => updateNote(previewProb.id, e.target.value)}
              />
            </label>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
              <button type="button" className="btn primary" onClick={() => openProblem(previewProb.id)}>
                {attemptedIds.includes(previewProb.id) ? 'Resume Practice' : 'Start Practice'} <ArrowRight size={13} />
              </button>
              <button type="button" className="btn" onClick={() => setAddToColTarget({ kind: 'bank', id: previewProb.id, title: previewProb.title, difficulty: previewProb.difficulty, category: previewProb.category })}>
                <FolderPlus size={13} /> Add to Collection
              </button>
              {isInterviewer && (
                <button type="button" className="btn" onClick={() => toggleInBuilder({ id: previewProb.id, title: previewProb.title, difficulty: previewProb.difficulty, category: previewProb.category, timeLimitMin: previewProb.timeLimitMin || 30, source: 'bank' })}>
                  + Interview Builder
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Smart Practice Generator Modal */}
      {smartOpen && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSmartOpen(false)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="vz2-modal-head">
              <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Sparkles size={16} style={{ color: 'var(--accent)' }} /> Smart Practice Generator
              </h3>
              <button type="button" className="btn sm" onClick={() => setSmartOpen(false)}><X size={14} /></button>
            </div>
            <div className="vz2-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {([[1, 15, 'Quick 15m'], [2, 30, 'Daily 30m'], [3, 60, 'Interview 60m'], [4, 90, 'Mock 90m']] as const).map(([cnt, mins, label]) => (
                  <button key={label} type="button" className="btn sm" onClick={() => setSmartCfg((c) => ({ ...c, count: cnt, maxMinutes: mins }))}>{label}</button>
                ))}
              </div>
              <div className="field-row">
                <label className="field"><span>Questions</span><input type="number" className="input mono" min={1} max={10} value={smartCfg.count} onChange={(e) => setSmartCfg((c) => ({ ...c, count: Math.max(1, Math.min(10, Number(e.target.value) || 3)) }))} /></label>
                <label className="field"><span>Max Minutes</span><input type="number" className="input mono" min={15} max={240} value={smartCfg.maxMinutes} onChange={(e) => setSmartCfg((c) => ({ ...c, maxMinutes: Number(e.target.value) || 60 }))} /></label>
                <label className="field"><span>Difficulty</span><select className="input" value={smartCfg.difficulty} onChange={(e) => setSmartCfg((c) => ({ ...c, difficulty: e.target.value as 'All' | Difficulty }))}><option value="All">All</option><option value="Easy">Easy</option><option value="Medium">Medium</option><option value="Hard">Hard</option></select></label>
                <label className="field"><span>Topic</span><select className="input" value={smartCfg.topic} onChange={(e) => setSmartCfg((c) => ({ ...c, topic: e.target.value }))}><option value="All">All Topics</option>{PARENT_TOPIC_LIST.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
              </div>
              <div className="cls-toggle-grid">
                <label className="cls-toggle-item"><span>Unsolved only</span><input type="checkbox" checked={smartCfg.unsolvedOnly} onChange={(e) => setSmartCfg((c) => ({ ...c, unsolvedOnly: e.target.checked }))} /></label>
                <label className="cls-toggle-item"><span>Previously incorrect</span><input type="checkbox" checked={smartCfg.incorrectOnly} onChange={(e) => setSmartCfg((c) => ({ ...c, incorrectOnly: e.target.checked }))} /></label>
                <label className="cls-toggle-item"><span>Revision queue only</span><input type="checkbox" checked={smartCfg.revisionOnly} onChange={(e) => setSmartCfg((c) => ({ ...c, revisionOnly: e.target.checked }))} /></label>
              </div>
              {smartPreview.message && <div className="vz2-mycode-alert warn"><span>{smartPreview.message}</span></div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ fontSize: 12.5 }}>Preview ({smartPreview.selected.length} problems · ~{smartPreview.totalMinutes}m)</strong>
                {smartPreview.selected.map(({ problem, timeLimitMin }) => (
                  <div key={problem.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: 8, background: 'var(--surface-2)', fontSize: 13 }}>
                    <span><strong>{problem.title}</strong> · <span className={`diff-badge ${problem.difficulty.toLowerCase()}`}>{problem.difficulty}</span></span>
                    <span className="mono muted">{timeLimitMin}m</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="vz2-modal-foot">
              <button type="button" className="btn sm" onClick={() => setSmartOpen(false)}>Cancel</button>
              <button type="button" className="btn sm primary" disabled={smartPreview.selected.length === 0} onClick={() => { setSmartOpen(false); openProblem(smartPreview.selected[0].problem.id); }}>
                Start Solo Session <ArrowRight size={12} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add to Collection Modal */}
      {addToColTarget && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setAddToColTarget(null)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="vz2-modal-head">
              <div><h3 style={{ margin: 0, fontSize: 16 }}>Add to Collection</h3><div className="muted" style={{ fontSize: 12.5 }}>{addToColTarget.title}</div></div>
              <button type="button" className="btn sm" onClick={() => setAddToColTarget(null)}><X size={14} /></button>
            </div>
            <div className="vz2-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {collections.map((c) => (
                <button key={c.id} type="button" className="btn sm" style={{ justifyContent: 'space-between' }} onClick={() => addEntryToCollection(c.id, addToColTarget)}>
                  <span>{c.name}</span><span className="muted mono">{c.items.length}</span>
                </button>
              ))}
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <input className="input" style={{ flex: 1 }} placeholder="New collection name..." value={newColName} onChange={(e) => setNewColName(e.target.value)} />
                <button type="button" className="btn sm primary" onClick={() => {
                  const clean = newColName.trim(); if (!clean) return;
                  const next = [{ id: `col-${Date.now().toString(36)}`, name: clean, description: '', items: [addToColTarget], createdAt: new Date().toISOString() }, ...collections];
                  setCollections(next); saveCollections(user?.id, next); setNewColName(''); setAddToColTarget(null);
                  showToast(`Created "${clean}" & added problem.`);
                }}>Create &amp; Add</button>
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
            <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>Confirm details to create a live room for <strong>{interviewTarget.title}</strong>.</p>
            <label className="field"><span>Session Title</span><input className="input" value={interviewTitle} onChange={(e) => setInterviewTitle(e.target.value)} /></label>
            <div className="field-row">
              <label className="field"><span>Language</span><select className="input" value={interviewLang} onChange={(e) => setInterviewLang(e.target.value as Language)}><option value="javascript">JavaScript</option><option value="python">Python 3</option><option value="java">Java</option></select></label>
              <label className="field"><span>Duration (min)</span><input type="number" className="input mono" min={5} max={180} value={interviewDuration} onChange={(e) => setInterviewDuration(Number(e.target.value) || 30)} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button type="button" className="btn sm" onClick={() => setInterviewTarget(null)}>Cancel</button>
              <button type="button" className="btn sm primary" disabled={creatingRoom} onClick={async () => {
                setCreatingRoom(true);
                try {
                  await onCreateRoom({ title: interviewTitle.trim() || `${interviewTarget.title} Interview`, candidateName: 'Candidate', interviewerName: user?.name || 'Interviewer', problemId: interviewTarget.id, language: interviewLang, durationMin: interviewDuration });
                  setInterviewTarget(null);
                } finally { setCreatingRoom(false); }
              }}>{creatingRoom ? 'Creating...' : 'Create Room'}</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteColTarget)}
        title="Delete Collection?"
        message={`Delete private collection "${deleteColTarget?.name ?? ''}"? Problems and submissions remain safe.`}
        confirmLabel="Delete Collection"
        danger
        onConfirm={() => {
          if (!deleteColTarget) return;
          const next = collections.filter((c) => c.id !== deleteColTarget.id);
          setCollections(next); saveCollections(user?.id, next); setDeleteColTarget(null);
        }}
        onCancel={() => setDeleteColTarget(null)}
      />
    </AppShell>
  );
};
