import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Clock,
  Code2,
  FileText,
  Monitor,
  Moon,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User,
  Users,
} from 'lucide-react';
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
import { CustomProblemsPanel } from './CustomProblemsPanel';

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
  onOpenSoloPractice: (problemId: string) => void;
  onOpenSchedule: () => void;
  onOpenSql: () => void;
  onOpenAiInterview: () => void;
  onOpenClassroom?: () => void;
  onOpenClassroomCode?: (code: string) => void;
  onOpenAssessments?: () => void;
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
  onCreateRoom,
  onJoinRoom,
  onOpenRoom,
  onLaunchCreatedRoom,
}) => {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [execStatus, setExecStatus] = useState<{ configured: boolean; provider: string | null } | null>(null);

  // Create room form (no hardcoded personal names!)
  const [title, setTitle] = useState('Technical Interview');
  const [interviewerName, setInterviewerName] = useState(() => {
    try {
      return localStorage.getItem('codepair:hostName') || '';
    } catch {
      return '';
    }
  });
  const [candidateName, setCandidateName] = useState('');
  const [problemId, setProblemId] = useState(PROBLEM_BANK[0].id);
  const [language, setLanguage] = useState<Language>('javascript');
  const [durationMin, setDurationMin] = useState<number>(PROBLEM_BANK[0].timeLimitMin);
  const [roomPassword, setRoomPassword] = useState('');
  const [expiresInHours, setExpiresInHours] = useState<number>(0);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const createLockRef = useRef(false);

  // Join room form
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');

  // Problem bank search & filter
  const [problemQuery, setProblemQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [topicFilter, setTopicFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Solved' | 'Attempted' | 'Unsolved' | 'Bookmarked'>('All');
  const [sortBy, setSortBy] = useState<'default' | 'easy_first' | 'hard_first' | 'shortest' | 'longest'>('default');
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [attemptedIds, setAttemptedIds] = useState<string[]>([]);

  // Confirmation modal for deletion
  const [deleteTarget, setDeleteTarget] = useState<RoomSummary | null>(null);
  const [interviewTarget, setInterviewTarget] = useState<{ id: string; title: string; timeLimitMin: number } | null>(null);
  const [interviewTitle, setInterviewTitle] = useState('');
  const [interviewLang, setInterviewLang] = useState<Language>('javascript');
  const [interviewDuration, setInterviewDuration] = useState<number>(30);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    if (user?.name) {
      setInterviewerName(user.name);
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
    fetch('/api/execute/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setExecStatus(d))
      .catch(() => {});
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
            const att = Array.from(new Set<string>((d.stats.recentSubmissions ?? []).map((s: { problemId: string }) => s.problemId)));
            setAttemptedIds(att);
          }
        })
        .catch(() => {});
    } else {
      setBookmarkedIds([]);
      setSolvedIds([]);
      setAttemptedIds([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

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
    if (res.ok) {
      const data = await res.json();
      setBookmarkedIds(data.bookmarkedIds ?? []);
      showToast(data.bookmarked ? 'Added to bookmarks' : 'Removed from bookmarks');
    }
  };

  // Auto-sync recommended duration when user changes problem
  const handleSelectProblem = (nextId: string) => {
    setProblemId(nextId);
    const prob = findProblem(nextId);
    setDurationMin(prob.timeLimitMin);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createLockRef.current) return;
    createLockRef.current = true;
    setCreating(true);
    setCreateError(null);
    try {
      await onCreateRoom({
        title: title.trim() || 'Technical Interview',
        candidateName: candidateName.trim() || 'Candidate',
        interviewerName: user?.name || interviewerName.trim() || 'Interviewer',
        problemId,
        language,
        durationMin: Math.max(5, Math.min(180, Number(durationMin) || 30)),
        roomPassword: roomPassword.trim() || undefined,
        expiresInHours: expiresInHours > 0 ? expiresInHours : undefined,
      });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setCreating(false);
      createLockRef.current = false;
    }
  };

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

  const topics = Array.from(
    new Set(PROBLEM_BANK.map((p) => p.category.split('&')[0].trim()))
  ).sort();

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

  const diffRank: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };
  const filteredProblems = PROBLEM_BANK.filter((p) => {
    const matchDiff = difficultyFilter === 'All' || p.difficulty === difficultyFilter;
    const matchTopic =
      topicFilter === 'All' || p.category.toLowerCase().includes(topicFilter.toLowerCase());
    const matchStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Solved' && solvedIds.includes(p.id)) ||
      (statusFilter === 'Attempted' && attemptedIds.includes(p.id) && !solvedIds.includes(p.id)) ||
      (statusFilter === 'Unsolved' && !solvedIds.includes(p.id)) ||
      (statusFilter === 'Bookmarked' && bookmarkedIds.includes(p.id));
    if (!matchDiff || !matchTopic || !matchStatus) return false;
    const q = problemQuery.trim().toLowerCase();
    if (!q) return true;
    const haystack = `${p.title} ${p.category} ${p.difficulty}`.toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    return tokens.every((tok) => {
      if (haystack.includes(tok)) return true;
      const expanded = SEARCH_ALIASES[tok];
      return expanded ? expanded.some((alias) => haystack.includes(alias)) : false;
    });
  }).sort((a, b) => {
    if (sortBy === 'easy_first') return diffRank[a.difficulty] - diffRank[b.difficulty];
    if (sortBy === 'hard_first') return diffRank[b.difficulty] - diffRank[a.difficulty];
    if (sortBy === 'shortest') return a.timeLimitMin - b.timeLimitMin;
    if (sortBy === 'longest') return b.timeLimitMin - a.timeLimitMin;
    return 0;
  });

  const sampleRooms = rooms.filter((r) => r.isSample);
  const myRooms = rooms.filter((r) => !r.isSample);
  const selectedProblem = findProblem(problemId);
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

  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;

  return (
    <div className="home-shell">
      {/* Header */}
      <header className="home-nav">
        <div className="brand">
          <div className="brand-icon">
            <Code2 size={18} />
          </div>
          <div>
            <span className="brand-name">CodePair</span>
            <span className="brand-tag">Studio</span>
          </div>
        </div>

        <nav className="home-nav-links" aria-label="Primary navigation">
          <button
            type="button"
            className="nav-link-btn nav-highlight"
            onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}
          >
            Personal Practice
          </button>
          <a href="#problems" className="nav-link">Problems</a>
          <button type="button" className="nav-link-btn" onClick={onOpenAiInterview}>AI Interview</button>
          <button type="button" className="nav-link-btn" onClick={onOpenSql}>SQL Lab</button>
          <button type="button" className="nav-link-btn" onClick={onOpenPractice}>Quiz</button>
          <button type="button" className="nav-link-btn" onClick={onOpenVisualizer}>Visualizer</button>
          <button type="button" className="nav-link-btn" onClick={onOpenSchedule}>Schedule</button>
          <button type="button" className="nav-link-btn" onClick={onOpenDashboard}>Dashboard</button>
        </nav>

        <div className="nav-actions">
          <div className="workspace-switcher" role="group" aria-label="Active workspace">
            <button
              type="button"
              className={`ws-switch-btn ${isCandidateMode ? 'active' : ''}`}
              onClick={() => onSwitchWorkspace('candidate')}
              title="Practice coding privately without creating interview rooms"
            >
              Candidate
            </button>
            <button
              type="button"
              className={`ws-switch-btn ${!isCandidateMode ? 'active' : ''}`}
              onClick={() => onSwitchWorkspace('interviewer')}
              title="Create live interview rooms and manage evaluations"
            >
              Interviewer
            </button>
          </div>
          <button
            type="button"
            className="icon-pill"
            onClick={onCycleTheme}
            title={`Theme: ${theme} (click to switch)`}
            aria-label={`Switch theme (current: ${theme})`}
          >
            <ThemeIcon size={16} />
          </button>
          {user ? (
            <button type="button" className="btn sm" onClick={() => onOpenAuth('login')}>
              <User size={13} />
              {user.name}
            </button>
          ) : (
            <>
              <button type="button" className="btn sm" onClick={() => onOpenAuth('login')}>
                Login
              </button>
              <button type="button" className="btn primary sm" onClick={() => onOpenAuth('register')}>
                Get Started
              </button>
            </>
          )}
        </div>
      </header>

      <main className="home-main">
        {/* Hero + Workspace Card */}
        <section className="hero-grid">
          <div className="hero-copy">
            <div className="hero-badge">
              <Sparkles size={13} />
              {isCandidateMode
                ? 'Candidate Workspace — Private Solo Practice'
                : 'Interviewer Workspace — Live Technical Rooms'}
            </div>
            <h1>
              {isCandidateMode ? (
                <>
                  Practice coding.
                  <br />
                  Improve your skills.
                  <br />
                  <span className="grad-text">Get interview-ready.</span>
                </>
              ) : (
                <>
                  Practice smarter.
                  <br />
                  Interview better.
                  <br />
                  <span className="grad-text">Get hired.</span>
                </>
              )}
            </h1>
            <p className="hero-sub">
              {isCandidateMode
                ? 'Solve coding problems privately, run automated tests in JavaScript & Python, get guided hints from an AI mentor, and track your real progress — no interview room required.'
                : 'Run real-time coding interviews with isolated candidate workspaces, collaborative whiteboards, room chat, automated JavaScript & Python test grading, and private interview scorecards.'}
            </p>

            <div className="hero-cta-row">
              {isCandidateMode ? (
                <>
                  <button
                    type="button"
                    className="btn primary lg"
                    onClick={() => onOpenSoloPractice(PROBLEM_BANK[0].id)}
                  >
                    <Code2 size={15} /> Solo Practice
                  </button>
                  {lastSoloProblem && (
                    <button
                      type="button"
                      className="btn lg"
                      title={`Continue ${lastSoloProblem.title}`}
                      onClick={() => onOpenSoloPractice(lastSoloProblem.id)}
                    >
                      <ArrowRight size={15} /> Continue
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn lg"
                    onClick={onOpenAiInterview}
                  >
                    <Sparkles size={15} /> AI Interview
                  </button>
                  <button
                    type="button"
                    className="btn lg"
                    onClick={() => document.getElementById('join-room-code')?.focus()}
                  >
                    <Users size={15} /> Join Room
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn primary lg"
                    onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}
                  >
                    <Code2 size={15} /> Personal Practice
                  </button>
                  <button
                    type="button"
                    className="btn lg"
                    onClick={() => document.getElementById('create-room-form')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    <Plus size={15} /> Create Interview
                  </button>
                  <button
                    type="button"
                    className="btn lg"
                    onClick={onOpenSchedule}
                  >
                    Schedule
                  </button>
                  {sampleRooms[0] && (
                    <button
                      type="button"
                      className="btn lg"
                      onClick={() => onOpenRoom(sampleRooms[0].id)}
                    >
                      Try Live Demo
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Join Existing Room */}
            <form onSubmit={handleJoin} className="join-card">
              <div className="join-title">
                <Users size={14} /> Have a room code?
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

          {/* Right Column: Candidate Solo Practice Hub OR Interviewer Room Creator */}
          {isCandidateMode ? (
            <div className="create-card solo-launch-card">
              <div className="create-head">
                <h2>{user ? `Welcome, ${user.name.split(' ')[0]}` : 'Solo Practice Workspace'}</h2>
                <span className="chip-green">Private &amp; Room-Free</span>
              </div>
              <p className="solo-launch-desc">
                Jump directly into any of our <strong>{PROBLEM_BANK.length}</strong> coding challenges.
                No room codes, no second participant, and no hiring verdicts — just focused learning.
              </p>

              <div className="solo-quick-grid">
                <button
                  type="button"
                  className="solo-quick-btn"
                  onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}
                >
                  <strong>{lastSoloProblem ? 'Continue Practice' : 'Start First Problem'}</strong>
                  <span>{lastSoloProblem ? lastSoloProblem.title : PROBLEM_BANK[0].title}</span>
                </button>
                <button
                  type="button"
                  className="solo-quick-btn"
                  onClick={() => onOpenSoloPractice(PROBLEM_BANK[Math.floor(Math.random() * PROBLEM_BANK.length)].id)}
                >
                  <strong>Random Challenge</strong>
                  <span>Pick a surprise DSA problem</span>
                </button>
                <button type="button" className="solo-quick-btn" onClick={onOpenSql}>
                  <strong>SQL Practice Lab</strong>
                  <span>In-browser SQLite challenges</span>
                </button>
                <button type="button" className="solo-quick-btn" onClick={onOpenPractice}>
                  <strong>Placement Quiz</strong>
                  <span>80 timed CS &amp; aptitude MCQs</span>
                </button>
                <button type="button" className="solo-quick-btn" onClick={onOpenVisualizer}>
                  <strong>Algorithm Visualizer</strong>
                  <span>DSA, Pathfinding, OS/DBMS/Net &amp; My Code</span>
                </button>
                <button type="button" className="solo-quick-btn" onClick={onOpenDashboard}>
                  <strong>Progress Dashboard</strong>
                  <span>Real streaks, submissions &amp; notes</span>
                </button>
              </div>

              <div className="create-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={13} /> Need to conduct a live interview?
                </span>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => onSwitchWorkspace('interviewer')}
                >
                  Switch to Interviewer
                </button>
              </div>
            </div>
          ) : (
            <form id="create-room-form" onSubmit={handleCreate} className="create-card">
            <div className="create-head">
              <h2>Create Interview Room</h2>
              <span className="chip-green">Private Host</span>
            </div>

            <label className="field">
              <span>Session Title</span>
              <input
                type="text"
                className="input"
                placeholder="e.g. Backend Technical Screen"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>

            <div className="field-row">
              <label className="field">
                <span>Your Name (Interviewer)</span>
                <input
                  type="text"
                  className="input"
                  placeholder="Enter your name"
                  value={user ? user.name : interviewerName}
                  onChange={(e) => setInterviewerName(e.target.value)}
                  readOnly={Boolean(user)}
                  required
                />
              </label>
              <label className="field">
                <span>Candidate Name (optional)</span>
                <input
                  type="text"
                  className="input"
                  placeholder="Guests enter on join"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span>Initial Problem ({selectedProblem.timeLimitMin}m recommended)</span>
              <select
                className="input"
                value={problemId}
                onChange={(e) => handleSelectProblem(e.target.value)}
              >
                {PROBLEM_BANK.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.difficulty}] {p.title} ({p.timeLimitMin}m)
                  </option>
                ))}
              </select>
            </label>

            <div className="field-row">
              <label className="field">
                <span>Language</span>
                <select
                  className="input"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as Language)}
                >
                  <option value="javascript">JavaScript (Live Tests)</option>
                  <option value="python">Python 3 (Live Tests)</option>
                  <option value="java">
                    {execStatus?.configured ? 'Java (Remote Run)' : 'Java (Basic Structure Check)'}
                  </option>
                </select>
              </label>
              <label className="field">
                <span>Duration (minutes)</span>
                <input
                  type="number"
                  className="input mono"
                  min={5}
                  max={180}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  required
                />
              </label>
            </div>

            <div className="field-row">
              <label className="field">
                <span>Room Password (optional)</span>
                <input
                  type="password"
                  className="input"
                  placeholder="Leave blank for open invite"
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Invite Link Expiry</span>
                <select
                  className="input"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(Number(e.target.value))}
                >
                  <option value={0}>Never expires</option>
                  <option value={24}>24 hours</option>
                  <option value={72}>72 hours</option>
                  <option value={168}>7 days</option>
                </select>
              </label>
            </div>

            {language === 'java' && !execStatus?.configured && (
              <div className="form-hint">
                JavaScript and Python 3 execute live in-browser with full automated tests. Live Java compilation activates when a remote execution API (or self-hosted Piston/Judge0) is configured on the server.
              </div>
            )}

            {createError && <div className="form-error">{createError}</div>}

            <button type="submit" className="btn primary lg" disabled={creating}>
              <Plus size={16} />
              {creating ? 'Creating room...' : 'Create Shareable Room'}
            </button>

            <div className="create-foot">
              <ShieldCheck size={13} />
              Every candidate gets an isolated workspace. Only you can change problems, control the timer, or view private scorecards.
            </div>
          </form>
          )}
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
                  Join Assessment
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
                  Progress Roadmap
                </button>
                <button type="button" className="btn sm" onClick={onOpenDashboard}>
                  Learning Progress
                </button>
                <button type="button" className="btn sm" onClick={() => onOpenSoloPractice(lastSoloProblem?.id ?? PROBLEM_BANK[0].id)}>
                  Personal Practice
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
                  {lastSoloProblem ? `Continue: ${lastSoloProblem.title}` : 'Start Solo Practice'}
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
                <button type="button" className="btn sm" onClick={() => document.getElementById('custom-questions')?.scrollIntoView({ behavior: 'smooth' })}>
                  Question Preparation
                </button>
                <button type="button" className="btn sm" onClick={() => document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' })}>
                  Interview Reports
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Problem Bank */}
        <section id="problems" className="home-section">
          {(() => {
            const dayIdx = Math.floor(Date.now() / 86400_000) % PROBLEM_BANK.length;
            const daily = PROBLEM_BANK[dayIdx];
            return (
              <div className="history-card" style={{ padding: 14, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span className="chip-green">Daily Challenge</span>
                  <strong>{daily.title}</strong>
                  <span className={`diff-badge ${daily.difficulty.toLowerCase()}`}>{daily.difficulty}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{daily.category} • ~{daily.timeLimitMin}m</span>
                </div>
                <button type="button" className="btn primary sm" onClick={() => onOpenSoloPractice(daily.id)}>
                  Solve Daily Challenge <ArrowRight size={13} />
                </button>
              </div>
            );
          })()}
          <div className="section-head">
            <div>
              <h2>Coding Challenge Library ({PROBLEM_BANK.length} Problems)</h2>
              <p>
                {isCandidateMode
                  ? 'Click any challenge to open Personal Solo Practice — no interview room is ever created.'
                  : 'Click any challenge to open Personal Solo Practice (no room created). Use "Use in Interview" only when you intentionally want a live room.'}
              </p>
            </div>
          </div>
          <div className="problem-filter-row">
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <input
                type="text"
                className="input"
                style={{ width: '100%', paddingRight: problemQuery ? 30 : undefined }}
                placeholder="Search title or pattern (e.g. DP, BFS, Binary Search, Stack)..."
                value={problemQuery}
                onChange={(e) => setProblemQuery(e.target.value)}
              />
              {problemQuery && (
                <button
                  type="button"
                  onClick={() => setProblemQuery('')}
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
          <div className="problem-filter-row" style={{ marginTop: -4, marginBottom: 14 }}>
            <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
              {(['All', 'Solved', 'Attempted', 'Unsolved', 'Bookmarked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`filter-chip ${statusFilter === st ? 'active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st}
                  {st === 'Solved' && solvedIds.length > 0 ? ` (${solvedIds.length})` : ''}
                  {st === 'Bookmarked' && bookmarkedIds.length > 0 ? ` (${bookmarkedIds.length})` : ''}
                </button>
              ))}
            </div>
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
          </div>
          {filteredProblems.length === 0 ? (
            <div className="history-card">
              <div className="history-empty">No problems match your search filter.</div>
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
                    onClick={() => onOpenSoloPractice(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenSoloPractice(p.id);
                      }
                    }}
                  >
                    <div className="problem-card-top">
                      <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>
                        {p.difficulty}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {solvedIds.includes(p.id) && <span className="chip-green" style={{ fontSize: 10 }}>Solved</span>}
                        {!solvedIds.includes(p.id) && attemptedIds.includes(p.id) && <span className="lang-pill" style={{ fontSize: 10 }}>Tried</span>}
                        <span className="problem-time">
                          <Clock size={11} /> {p.timeLimitMin}m
                        </span>
                        <button
                          type="button"
                          className={`bookmark-btn ${isBm ? 'active' : ''}`}
                          onClick={(e) => handleToggleBookmark(e, p.id)}
                          aria-label={isBm ? `Remove bookmark for ${p.title}` : `Bookmark ${p.title}`}
                          title={isBm ? 'Bookmarked' : 'Bookmark problem'}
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
                            setInterviewLang(language);
                            setInterviewDuration(p.timeLimitMin);
                          }}
                          title="Intentionally create a live interview room with this problem"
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

        {/* Private Custom Question Bank (Owner-scoped — Question Preparation Mode) */}
        {!isCandidateMode && (
          <div id="custom-questions">
            <CustomProblemsPanel
              user={user}
              onOpenAuth={onOpenAuth}
              onLaunchRoom={onLaunchCreatedRoom}
            />
          </div>
        )}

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
          <span>CodePair Studio — Code Together. Practice Smarter. Interview Better.</span>
        </footer>
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Interview Room?"
        message={`This will permanently delete room ${deleteTarget?.id ?? ''} and all saved candidate workspaces, chat messages, and scorecards inside it.`}
        confirmLabel="Delete Room"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {interviewTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInterviewTarget(null)}>
          <div className="modal-card auth-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Create Interview Room</h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>
              Confirm details to intentionally create a live room for <strong>{interviewTarget.title}</strong>.
              Personal practice drafts and stats remain separate.
            </p>
            <label className="field">
              <span>Session Title</span>
              <input
                type="text"
                className="input"
                value={interviewTitle}
                onChange={(e) => setInterviewTitle(e.target.value)}
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span>Language</span>
                <select
                  className="input"
                  value={interviewLang}
                  onChange={(e) => setInterviewLang(e.target.value as Language)}
                >
                  <option value="javascript">JavaScript</option>
                  <option value="python">Python 3</option>
                  <option value="java">Java</option>
                </select>
              </label>
              <label className="field">
                <span>Duration (min)</span>
                <input
                  type="number"
                  className="input mono"
                  min={5}
                  max={180}
                  value={interviewDuration}
                  onChange={(e) => setInterviewDuration(Number(e.target.value) || interviewTarget.timeLimitMin)}
                />
              </label>
            </div>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button type="button" className="btn" onClick={() => setInterviewTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={creating}
                onClick={async () => {
                  const target = interviewTarget;
                  setInterviewTarget(null);
                  await handleCreateProblemRoom(
                    target.id,
                    interviewTitle.trim() || `${target.title} Interview`,
                    interviewDuration,
                    interviewLang
                  );
                }}
              >
                {creating ? 'Creating...' : 'Confirm & Create Room'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );

  async function handleCreateProblemRoom(pId: string, pTitle: string, pMin: number, pLang: Language = language) {
    if (createLockRef.current) return;
    createLockRef.current = true;
    setCreating(true);
    setCreateError(null);
    try {
      await onCreateRoom({
        title: pTitle,
        candidateName: candidateName.trim() || 'Candidate',
        interviewerName: user?.name || interviewerName.trim() || 'Interviewer',
        problemId: pId,
        language: pLang,
        durationMin: pMin,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setCreating(false);
      createLockRef.current = false;
    }
  }
};
