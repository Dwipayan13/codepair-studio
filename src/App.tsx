import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Code2, Users } from 'lucide-react';
import type { Language, UserProfile, WorkspaceMode } from '../shared/types';
import type { McqTopic } from '../shared/mcqs';
import type { RoomCreationPrefill } from './data/roomCapabilities';
import type { ProblemCenterTab } from './components/ProblemCenterView';
import { AuthModal } from './components/AuthModal';
import { ChunkErrorBoundary } from './components/ChunkErrorBoundary';
import { CommandPalette } from './components/CommandPalette';
import { HomeView } from './components/HomeView';

const AiInterviewView = lazy(() => import('./components/AiInterviewView').then((m) => ({ default: m.AiInterviewView })));
const AssessmentCandidateView = lazy(() => import('./components/AssessmentCandidateView').then((m) => ({ default: m.AssessmentCandidateView })));
const AssessmentHostView = lazy(() => import('./components/AssessmentHostView').then((m) => ({ default: m.AssessmentHostView })));
const AssessmentHubView = lazy(() => import('./components/AssessmentHubView').then((m) => ({ default: m.AssessmentHubView })));
const ClassroomCandidateView = lazy(() => import('./components/ClassroomCandidateView').then((m) => ({ default: m.ClassroomCandidateView })));
const ClassroomHostView = lazy(() => import('./components/ClassroomHostView').then((m) => ({ default: m.ClassroomHostView })));
const ClassroomHubView = lazy(() => import('./components/ClassroomHubView').then((m) => ({ default: m.ClassroomHubView })));
const CreateRoomHubView = lazy(() => import('./components/CreateRoomHubView').then((m) => ({ default: m.CreateRoomHubView })));
const CommunicationCoachView = lazy(() => import('./components/CommunicationCoachView').then((m) => ({ default: m.CommunicationCoachView })));
const DashboardView = lazy(() => import('./components/DashboardView').then((m) => ({ default: m.DashboardView })));
const InterviewRoom = lazy(() => import('./components/InterviewRoom').then((m) => ({ default: m.InterviewRoom })));
const JoinInterviewView = lazy(() => import('./components/JoinInterviewView').then((m) => ({ default: m.JoinInterviewView })));
const PlacementView = lazy(() => import('./components/PlacementView').then((m) => ({ default: m.PlacementView })));
const ProblemCenterView = lazy(() => import('./components/ProblemCenterView').then((m) => ({ default: m.ProblemCenterView })));
const RoadmapView = lazy(() => import('./components/RoadmapView').then((m) => ({ default: m.RoadmapView })));
const ScheduleView = lazy(() => import('./components/ScheduleView').then((m) => ({ default: m.ScheduleView })));
const SoloPracticeView = lazy(() => import('./components/SoloPracticeView').then((m) => ({ default: m.SoloPracticeView })));
const SqlLabView = lazy(() => import('./components/SqlLabView').then((m) => ({ default: m.SqlLabView })));
const VisualizerView = lazy(() => import('./components/VisualizerView').then((m) => ({ default: m.VisualizerView })));

const PAGE_FALLBACK = (
  <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontFamily: 'var(--sans)', fontSize: 14 }}>
    Loading workspace…
  </div>
);

export type ThemeMode = 'dark' | 'light' | 'system';

type AppRoute =
  | { page: 'home' }
  | { page: 'dashboard' }
  | { page: 'roadmap'; trackId?: string }
  | { page: 'visualizer'; algo?: string; viewMode?: 'core' | 'labs' | 'advanced' | 'pathfinding' | 'cs' | 'code'; csTopic?: string }
  | { page: 'practice'; topic?: McqTopic | 'All' }
  | { page: 'problems'; tab: ProblemCenterTab }
  | { page: 'solo-practice'; problemId: string; lang?: Language }
  | { page: 'schedule' }
  | { page: 'sql' }
  | { page: 'coach' }
  | { page: 'ai-interview'; mode?: string }
  | { page: 'classroom-hub' }
  | { page: 'classroom-host'; code: string }
  | { page: 'classroom-cand'; code: string }
  | { page: 'assessment-hub' }
  | { page: 'assessment-host'; code: string }
  | { page: 'assessment-cand'; code: string }
  | { page: 'create-hub'; action?: 'decide' | 'compare' | 'templates' }
  | { page: 'join'; code?: string }
  | { page: 'room'; roomId: string; forceCandidate: boolean };

function parseProblemTab(raw: string | null): ProblemCenterTab {
  if (
    raw === 'all' ||
    raw === 'private' ||
    raw === 'bookmarked' ||
    raw === 'solved' ||
    raw === 'attempted' ||
    raw === 'collections' ||
    raw === 'revision' ||
    raw === 'history'
  ) {
    return raw;
  }
  return 'all';
}

function parseRouteFromHash(hash: string): AppRoute {
  if (hash === '#problems' || hash === '#/#problems') return { page: 'problems', tab: 'all' };
  if (hash === '#custom-questions' || hash === '#/#custom-questions') return { page: 'problems', tab: 'private' };
  const prb = hash.match(/^#\/problems(?:\?(.*))?$/);
  if (prb) {
    const params = new URLSearchParams(prb[1] ?? '');
    return { page: 'problems', tab: parseProblemTab(params.get('tab')) };
  }
  if (hash.startsWith('#/dashboard')) return { page: 'dashboard' };
  const jm = hash.match(/^#\/join(?:\?(.*))?$/);
  if (jm) {
    const params = new URLSearchParams(jm[1] ?? '');
    return { page: 'join', code: params.get('code') ?? undefined };
  }
  const rdm = hash.match(/^#\/roadmap(?:\?(.*))?$/);
  if (rdm) {
    const params = new URLSearchParams(rdm[1] ?? '');
    return { page: 'roadmap', trackId: params.get('track') ?? undefined };
  }
  const vzm = hash.match(/^#\/visualizer(?:\?(.*))?$/);
  if (vzm) {
    const params = new URLSearchParams(vzm[1] ?? '');
    const rawView = params.get('view');
    const viewMode =
      rawView === 'core' || rawView === 'labs' || rawView === 'advanced' || rawView === 'pathfinding' || rawView === 'cs' || rawView === 'code'
        ? rawView
        : undefined;
    return {
      page: 'visualizer',
      algo: params.get('algo') ?? undefined,
      viewMode,
      csTopic: params.get('csTopic') ?? undefined,
    };
  }
  const crh = hash.match(/^#\/create(?:\?(.*))?$/);
  if (crh) {
    const params = new URLSearchParams(crh[1] ?? '');
    const raw = params.get('action');
    const action = raw === 'decide' || raw === 'compare' || raw === 'templates' ? raw : undefined;
    return { page: 'create-hub', action };
  }
  const ah = hash.match(/^#\/assessments\/([A-Za-z0-9_-]+)\/host/);
  if (ah) return { page: 'assessment-host', code: ah[1].toUpperCase() };
  const ac = hash.match(/^#\/assessments\/([A-Za-z0-9_-]+)/);
  if (ac) return { page: 'assessment-cand', code: ac[1].toUpperCase() };
  if (hash.startsWith('#/assessments')) return { page: 'assessment-hub' };
  const ch = hash.match(/^#\/classroom\/([A-Za-z0-9_-]+)\/host/);
  if (ch) return { page: 'classroom-host', code: ch[1].toUpperCase() };
  const cc = hash.match(/^#\/classroom\/([A-Za-z0-9_-]+)/);
  if (cc) return { page: 'classroom-cand', code: cc[1].toUpperCase() };
  if (hash.startsWith('#/classroom')) return { page: 'classroom-hub' };
  const pm = hash.match(/^#\/practice\/([A-Za-z0-9_-]+)(?:\?(.*))?$/);
  if (pm) {
    const params = new URLSearchParams(pm[2] ?? '');
    const rawLang = params.get('lang');
    const lang = rawLang === 'javascript' || rawLang === 'python' || rawLang === 'java' ? rawLang : undefined;
    return { page: 'solo-practice', problemId: decodeURIComponent(pm[1]), lang };
  }
  const qzm = hash.match(/^#\/(?:quiz|practice)(?:\?(.*))?$/);
  if (qzm) {
    const params = new URLSearchParams(qzm[1] ?? '');
    const rawTopic = params.get('topic') ?? undefined;
    return { page: 'practice', topic: rawTopic as McqTopic | 'All' | undefined };
  }
  if (hash.startsWith('#/schedule')) return { page: 'schedule' };
  if (hash.startsWith('#/sql')) return { page: 'sql' };
  if (hash.startsWith('#/coach')) return { page: 'coach' };
  const aim = hash.match(/^#\/ai-interview(?:\?(.*))?$/);
  if (aim) {
    const params = new URLSearchParams(aim[1] ?? '');
    return { page: 'ai-interview', mode: params.get('mode') ?? undefined };
  }
  const m = hash.match(/^#\/room\/([A-Za-z0-9_-]+)(?:\?(.*))?/);
  if (m) {
    const params = new URLSearchParams(m[2] ?? '');
    return {
      page: 'room',
      roomId: m[1].toUpperCase(),
      forceCandidate: params.get('as') === 'candidate',
    };
  }
  return { page: 'home' };
}

function getStoredWorkspace(): WorkspaceMode {
  try {
    const v = localStorage.getItem('codepair:workspace');
    if (v === 'interviewer' || v === 'candidate') return v;
  } catch {
    // ignore
  }
  return 'candidate';
}

function setStoredWorkspace(mode: WorkspaceMode): void {
  try {
    localStorage.setItem('codepair:workspace', mode);
  } catch {
    // ignore
  }
}

function getOrCreateCandidateId(roomId: string): string {
  const storageKey = `codepair:cid:${roomId.toUpperCase()}`;
  try {
    const existing = sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const generated = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    sessionStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return `c-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function getStoredKey(roomId: string): string | null {
  try {
    return localStorage.getItem(`codepair:key:${roomId.toUpperCase()}`);
  } catch {
    return null;
  }
}

export function getAllStoredKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('codepair:key:')) {
        const val = localStorage.getItem(k);
        if (val) out[k.slice('codepair:key:'.length)] = val;
      }
    }
  } catch {
    // ignore storage errors
  }
  return out;
}

function setStoredKey(roomId: string, key: string): void {
  try {
    localStorage.setItem(`codepair:key:${roomId.toUpperCase()}`, key);
  } catch {
    // ignore storage quota errors
  }
}

function getStoredHostName(): string {
  try {
    return localStorage.getItem('codepair:hostName') || localStorage.getItem('codepair:name') || '';
  } catch {
    return '';
  }
}

function setStoredHostName(name: string): void {
  try {
    localStorage.setItem('codepair:hostName', name);
  } catch {
    // ignore
  }
}

function getRoomHostName(roomId: string): string {
  try {
    return localStorage.getItem(`codepair:hname:${roomId.toUpperCase()}`) || '';
  } catch {
    return '';
  }
}

function setRoomHostName(roomId: string, name: string): void {
  try {
    localStorage.setItem(`codepair:hname:${roomId.toUpperCase()}`, name);
  } catch {
    // ignore
  }
}

function getTabCandidateName(roomId: string): string {
  try {
    return sessionStorage.getItem(`codepair:cname:${roomId.toUpperCase()}`) || '';
  } catch {
    return '';
  }
}

function setTabCandidateName(roomId: string, name: string): void {
  try {
    sessionStorage.setItem(`codepair:cname:${roomId.toUpperCase()}`, name);
  } catch {
    // ignore
  }
}

function getStoredTheme(): ThemeMode {
  try {
    const t = localStorage.getItem('codepair:theme');
    if (t === 'light' || t === 'dark' || t === 'system') return t;
  } catch {
    // ignore
  }
  return 'system';
}

function applyTheme(mode: ThemeMode): void {
  const prefersLight =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: light)').matches;
  const effective = mode === 'system' ? (prefersLight ? 'light' : 'dark') : mode;
  document.documentElement.setAttribute('data-theme', effective);
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRouteFromHash(window.location.hash)
  );
  const roomId = route.page === 'room' ? route.roomId : null;
  const forceCandidate = route.page === 'room' ? route.forceCandidate : false;

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(() => getStoredWorkspace());
  const [userName, setUserName] = useState<string>(() => getStoredHostName());
  const [pendingRoomId, setPendingRoomId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string>('');
  const [roomPrefill, setRoomPrefill] = useState<RoomCreationPrefill | null>(null);

  const switchWorkspace = (mode: WorkspaceMode) => {
    setWorkspaceMode(mode);
    setStoredWorkspace(mode);
  };

  const handleAuthChange = (next: UserProfile | null) => {
    setUser(next);
    if (next) {
      setUserName(next.name);
      if (next.role === 'interviewer') {
        switchWorkspace('interviewer');
      } else if (next.role === 'candidate') {
        switchWorkspace('candidate');
      }
    }
  };

  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem('codepair:theme', theme);
    } catch {
      // ignore
    }
    if (theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      const onChange = () => applyTheme('system');
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    }
  }, [theme]);

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => {
        if (d.user) {
          setUser(d.user);
          setUserName(d.user.name);
          try {
            if (!localStorage.getItem('codepair:workspace')) {
              const preferred: WorkspaceMode = d.user.role === 'interviewer' ? 'interviewer' : 'candidate';
              setWorkspaceMode(preferred);
              setStoredWorkspace(preferred);
            }
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const checkRoomGate = (next: AppRoute) => {
      if (next.page !== 'room') return;
      const isHostTab = !next.forceCandidate && Boolean(getStoredKey(next.roomId));
      if (isHostTab) {
        const savedHost = getRoomHostName(next.roomId) || getStoredHostName();
        if (savedHost) setUserName(savedHost);
        setPendingRoomId(null);
        return;
      }
      // BUG-010: Candidate refresh keeps tab-scoped identity seamlessly without re-asking!
      const savedCand = getTabCandidateName(next.roomId);
      if (savedCand) {
        setNameInput(savedCand);
        setPendingRoomId(null);
      } else {
        setPendingRoomId(next.roomId);
        setNameInput('');
      }
    };
    const onHash = () => {
      const next = parseRouteFromHash(window.location.hash);
      setRoute(next);
      checkRoomGate(next);
    };
    window.addEventListener('hashchange', onHash);
    checkRoomGate(route);
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cycleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : prev === 'light' ? 'system' : 'dark'));
  };

  const openAuth = (mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setAuthOpen(true);
  };

  const navigateRoom = (id: string) => {
    window.location.hash = `#/room/${id}`;
    setRoute({ page: 'room', roomId: id, forceCandidate: false });
  };

  const navigateHome = () => {
    window.location.hash = '';
    setRoute({ page: 'home' });
    setPendingRoomId(null);
  };

  const navigateJoin = (code?: string) => {
    window.location.hash = code ? `#/join?code=${encodeURIComponent(code)}` : '#/join';
    setRoute({ page: 'join', code });
  };

  const navigateDashboard = () => {
    window.location.hash = '#/dashboard';
    setRoute({ page: 'dashboard' });
  };

  const navigateVisualizer = (opts?: { algo?: string; viewMode?: 'core' | 'labs' | 'advanced' | 'pathfinding' | 'cs' | 'code'; csTopic?: string }) => {
    const p = new URLSearchParams();
    if (opts?.viewMode) p.set('view', opts.viewMode);
    if (opts?.algo) p.set('algo', opts.algo);
    if (opts?.csTopic) p.set('csTopic', opts.csTopic);
    const qs = p.toString();
    window.location.hash = qs ? `#/visualizer?${qs}` : '#/visualizer';
    setRoute({ page: 'visualizer', algo: opts?.algo, viewMode: opts?.viewMode, csTopic: opts?.csTopic });
  };

  const navigatePractice = (topic?: McqTopic | 'All') => {
    window.location.hash = topic && topic !== 'All' ? `#/quiz?topic=${encodeURIComponent(topic)}` : '#/quiz';
    setRoute({ page: 'practice', topic });
  };

  const navigateRoadmap = (trackId?: string) => {
    window.location.hash = trackId ? `#/roadmap?track=${encodeURIComponent(trackId)}` : '#/roadmap';
    setRoute({ page: 'roadmap', trackId });
  };

  const navigateProblems = (tab: ProblemCenterTab = 'all') => {
    window.location.hash = tab === 'all' ? '#/problems' : `#/problems?tab=${tab}`;
    setRoute({ page: 'problems', tab });
  };

  const navigateSoloPractice = (problemId: string, lang?: Language) => {
    try {
      localStorage.setItem('codepair:lastSoloProblem', problemId);
    } catch {
      // ignore
    }
    window.location.hash = lang
      ? `#/practice/${encodeURIComponent(problemId)}?lang=${encodeURIComponent(lang)}`
      : `#/practice/${encodeURIComponent(problemId)}`;
    setRoute({ page: 'solo-practice', problemId, lang });
  };

  const navigateSchedule = () => {
    window.location.hash = '#/schedule';
    setRoute({ page: 'schedule' });
  };

  const navigateSql = () => {
    window.location.hash = '#/sql';
    setRoute({ page: 'sql' });
  };

  const navigateCoach = () => {
    window.location.hash = '#/coach';
    setRoute({ page: 'coach' });
  };

  const navigateAiInterview = (mode?: string) => {
    window.location.hash = mode ? `#/ai-interview?mode=${encodeURIComponent(mode)}` : '#/ai-interview';
    setRoute({ page: 'ai-interview', mode });
  };

  const navigateClassroomHub = (prefill?: RoomCreationPrefill) => {
    setRoomPrefill(prefill ?? null);
    window.location.hash = '#/classroom';
    setRoute({ page: 'classroom-hub' });
  };

  const navigateClassroomHost = (code: string) => {
    const clean = code.toUpperCase();
    window.location.hash = `#/classroom/${clean}/host`;
    setRoute({ page: 'classroom-host', code: clean });
  };

  const navigateClassroomCand = (code: string) => {
    const clean = code.toUpperCase();
    window.location.hash = `#/classroom/${clean}`;
    setRoute({ page: 'classroom-cand', code: clean });
  };

  const navigateAssessmentHub = (prefill?: RoomCreationPrefill) => {
    setRoomPrefill(prefill ?? null);
    window.location.hash = '#/assessments';
    setRoute({ page: 'assessment-hub' });
  };

  const navigateAssessmentHost = (code: string) => {
    const clean = code.toUpperCase();
    window.location.hash = `#/assessments/${clean}/host`;
    setRoute({ page: 'assessment-host', code: clean });
  };

  const navigateAssessmentCand = (code: string) => {
    const clean = code.toUpperCase();
    window.location.hash = `#/assessments/${clean}`;
    setRoute({ page: 'assessment-cand', code: clean });
  };

  const handleCreateRoom = async (payload: {
    title: string;
    candidateName: string;
    interviewerName: string;
    problemId: string;
    language: Language;
    durationMin: number;
    roomPassword?: string;
    expiresInHours?: number;
  }) => {
    const hostName = user?.name || payload.interviewerName.trim() || 'Interviewer';
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ ...payload, interviewerName: hostName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not create interview room.');
    }
    const data = await res.json();
    const id = data.room.id as string;
    setStoredKey(id, data.interviewerKey);
    setStoredHostName(hostName);
    setRoomHostName(id, hostName);
    setUserName(hostName);
    setPendingRoomId(null);
    navigateRoom(id);
  };

  const handleJoinRoom = (code: string, name: string) => {
    const cleanName = name.trim() || 'Guest';
    setTabCandidateName(code, cleanName);
    setNameInput(cleanName);
    setPendingRoomId(null);
    navigateRoom(code);
  };

  const handleOpenRoom = (id: string) => {
    const isHost = Boolean(getStoredKey(id));
    if (isHost) {
      const host = getRoomHostName(id) || user?.name || getStoredHostName() || 'Interviewer';
      setRoomHostName(id, host);
      setUserName(host);
    }
    setPendingRoomId(null);
    navigateRoom(id);
  };

  const confirmJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingRoomId) return;
    const clean = nameInput.trim() || 'Candidate';
    setTabCandidateName(pendingRoomId, clean);
    setNameInput(clean);
    setPendingRoomId(null);
  };

  if (roomId && pendingRoomId === roomId) {
    return (
      <div className="join-gate">
        <form onSubmit={confirmJoin} className="join-gate-card">
          <div className="brand" style={{ justifyContent: 'center', marginBottom: 14 }}>
            <div className="brand-icon">
              <Code2 size={18} />
            </div>
            <span className="brand-name">CodePair</span>
            <span className="brand-tag">Studio</span>
          </div>
          <h2>Join Interview Room</h2>
          <p>
            Room code <span className="room-code">{roomId}</span>. Enter your display name to join.
          </p>
          <label className="field">
            <span>Display Name</span>
            <input
              type="text"
              className="input"
              placeholder="Enter your name"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              autoFocus
              required
            />
          </label>
          <button type="submit" className="btn primary lg" style={{ width: '100%' }}>
            <Users size={15} />
            Enter Room
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ width: '100%', marginTop: 8 }}
            onClick={navigateHome}
          >
            Back to Home
          </button>
        </form>
      </div>
    );
  }

  if (roomId) {
    const effectiveKey = forceCandidate ? null : getStoredKey(roomId);
    const candidateId = effectiveKey ? null : getOrCreateCandidateId(roomId);
    const effectiveDisplayName = effectiveKey
      ? (getRoomHostName(roomId) || user?.name || getStoredHostName() || 'Interviewer')
      : (getTabCandidateName(roomId) || nameInput.trim() || 'Candidate');
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <InterviewRoom
          roomId={roomId}
          userName={effectiveDisplayName}
          interviewerKey={effectiveKey}
          candidateId={candidateId}
          theme={theme}
          onCycleTheme={cycleTheme}
          onExit={navigateHome}
        />
        <AuthModal
          open={authOpen}
          initialMode={authMode}
          user={user}
          onClose={() => setAuthOpen(false)}
          onAuthChange={handleAuthChange}
        />
      </Suspense>
    );
  }

  if (route.page === 'dashboard') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <DashboardView
          user={user}
          workspaceMode={workspaceMode}
          onSwitchWorkspace={switchWorkspace}
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          onOpenAuth={openAuth}
          onPracticeProblem={(pId) => navigateSoloPractice(pId)}
          onOpenRoadmap={() => {
            window.location.hash = '#/roadmap';
            setRoute({ page: 'roadmap' });
          }}
          onOpenAssessments={navigateAssessmentHub}
          onOpenAssessmentCode={navigateAssessmentCand}
          onOpenSchedule={navigateSchedule}
          onOpenProblems={(t) => navigateProblems(t ?? 'all')}
          onOpenCreateHub={(action) => {
            window.location.hash = action ? `#/create?action=${action}` : '#/create';
            setRoute({ page: 'create-hub', action });
          }}
          onLaunchCreatedRoom={(id, key) => {
            setStoredKey(id, key);
            if (user?.name) setUserName(user.name);
            navigateRoom(id);
          }}
          onNavigate={{
            home: navigateHome,
            visualizer: navigateVisualizer,
            sql: navigateSql,
            quiz: navigatePractice,
            aiInterview: navigateAiInterview,
            coach: navigateCoach,
            classroom: () => navigateClassroomHub(),
          }}
        />
        <AuthModal
          open={authOpen}
          initialMode={authMode}
          user={user}
          onClose={() => setAuthOpen(false)}
          onAuthChange={handleAuthChange}
        />
      </Suspense>
    );
  }

  if (route.page === 'roadmap') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <RoadmapView
          user={user}
          theme={theme}
          workspaceMode={workspaceMode}
          onSwitchWorkspace={switchWorkspace}
          onCycleTheme={cycleTheme}
          onOpenAuth={openAuth}
          onOpenCommandPalette={() => setCmdOpen(true)}
          initialTrackId={route.trackId}
          onOpenProblem={(pId, lang) => navigateSoloPractice(pId, lang)}
          onOpenSql={navigateSql}
          onOpenQuiz={(topic) => navigatePractice(topic)}
          onOpenVisualizer={(opts) => navigateVisualizer(opts)}
          onOpenAiInterview={(mode) => navigateAiInterview(mode)}
          onNavigate={{
            home: navigateHome,
            dashboard: navigateDashboard,
            problems: () => navigateProblems('all'),
            visualizer: () => navigateVisualizer(),
            sql: navigateSql,
            quiz: () => navigatePractice(),
            roadmap: () => navigateRoadmap(),
            aiInterview: () => navigateAiInterview(),
            coach: navigateCoach,
            assessments: () => navigateAssessmentHub(),
            classroom: () => navigateClassroomHub(),
            createHub: () => {
              window.location.hash = '#/create';
              setRoute({ page: 'create-hub' });
            },
            schedule: navigateSchedule,
            joinRoom: () => navigateJoin(),
          }}
        />
        <AuthModal
          open={authOpen}
          initialMode={authMode}
          user={user}
          onClose={() => setAuthOpen(false)}
          onAuthChange={handleAuthChange}
        />
        <CommandPalette
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          onNavigate={(page) => {
            if (page === 'home') navigateHome();
            else if (page === 'problems') navigateProblems('all');
            else if (page === 'private-bank') navigateProblems('private');
            else if (page === 'ai-interview') navigateAiInterview();
            else if (page === 'coach') navigateCoach();
            else if (page === 'sql') navigateSql();
            else if (page === 'dashboard') navigateDashboard();
            else if (page === 'visualizer') navigateVisualizer();
            else if (page === 'practice') navigatePractice();
            else if (page === 'roadmap') navigateRoadmap();
            else if (page === 'assessments') navigateAssessmentHub();
            else if (page === 'classroom') navigateClassroomHub();
            else if (page === 'create-hub') {
              window.location.hash = '#/create';
              setRoute({ page: 'create-hub' });
            } else navigateSchedule();
          }}
          onCycleTheme={cycleTheme}
          onLaunchProblem={(pId) => navigateSoloPractice(pId)}
        />
      </Suspense>
    );
  }

  if (route.page === 'visualizer') {
    return (
      <ChunkErrorBoundary label="Algorithm Visualizer" onGoHome={navigateHome}>
        <Suspense fallback={PAGE_FALLBACK}>
          <VisualizerView
            key={`${route.viewMode ?? 'core'}:${route.algo ?? ''}:${route.csTopic ?? ''}`}
            theme={theme}
            onCycleTheme={cycleTheme}
            onBack={navigateHome}
            onOpenProblem={navigateSoloPractice}
            initialAlgo={route.algo}
            initialViewMode={route.viewMode}
            initialCsTopic={route.csTopic}
            onReturnToRoadmap={(trackId) => navigateRoadmap(trackId)}
          />
        </Suspense>
      </ChunkErrorBoundary>
    );
  }

  if (route.page === 'solo-practice') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <SoloPracticeView
          problemId={route.problemId}
          initialLanguage={route.lang}
          user={user}
          workspaceMode={workspaceMode}
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={() => navigateProblems('all')}
          onReturnToRoadmap={(trackId) => navigateRoadmap(trackId)}
          onOpenAuth={openAuth}
          onSelectProblem={navigateSoloPractice}
          onUseInInterview={(pId, pTitle, durationMin) =>
            handleCreateRoom({
              title: `${pTitle} Interview`,
              candidateName: 'Candidate',
              interviewerName: user?.name || userName || 'Interviewer',
              problemId: pId,
              language: 'javascript',
              durationMin,
            })
          }
        />
        <AuthModal
          open={authOpen}
          initialMode={authMode}
          user={user}
          onClose={() => setAuthOpen(false)}
          onAuthChange={handleAuthChange}
        />
      </Suspense>
    );
  }

  if (route.page === 'problems') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <ProblemCenterView
          initialTab={route.tab}
          user={user}
          theme={theme}
          workspaceMode={workspaceMode}
          onSwitchWorkspace={switchWorkspace}
          onCycleTheme={cycleTheme}
          onOpenAuth={openAuth}
          onOpenSoloPractice={navigateSoloPractice}
          onCreateRoom={handleCreateRoom}
          onLaunchCreatedRoom={(id, key) => {
            setStoredKey(id, key);
            if (user?.name) setUserName(user.name);
            navigateRoom(id);
          }}
          onTabChange={(t) => setRoute({ page: 'problems', tab: t })}
          onNavigate={{
            home: navigateHome,
            dashboard: navigateDashboard,
            visualizer: navigateVisualizer,
            sql: navigateSql,
            quiz: navigatePractice,
            roadmap: () => {
              window.location.hash = '#/roadmap';
              setRoute({ page: 'roadmap' });
            },
            aiInterview: navigateAiInterview,
            coach: navigateCoach,
            assessments: (prefill?: RoomCreationPrefill) => navigateAssessmentHub(prefill),
            classroom: (prefill?: RoomCreationPrefill) => navigateClassroomHub(prefill),
            createHub: () => {
              window.location.hash = '#/create';
              setRoute({ page: 'create-hub' });
            },
            schedule: navigateSchedule,
          }}
        />
        <AuthModal
          open={authOpen}
          initialMode={authMode}
          user={user}
          onClose={() => setAuthOpen(false)}
          onAuthChange={handleAuthChange}
        />
        <CommandPalette
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          onNavigate={(page) => {
            if (page === 'home') navigateHome();
            else if (page === 'problems') navigateProblems('all');
            else if (page === 'private-bank') navigateProblems('private');
            else if (page === 'ai-interview') navigateAiInterview();
            else if (page === 'coach') navigateCoach();
            else if (page === 'sql') navigateSql();
            else if (page === 'dashboard') navigateDashboard();
            else if (page === 'visualizer') navigateVisualizer();
            else if (page === 'practice') navigatePractice();
            else if (page === 'roadmap') {
              window.location.hash = '#/roadmap';
              setRoute({ page: 'roadmap' });
            } else if (page === 'assessments') navigateAssessmentHub();
            else if (page === 'classroom') navigateClassroomHub();
            else if (page === 'create-hub') {
              window.location.hash = '#/create';
              setRoute({ page: 'create-hub' });
            } else navigateSchedule();
          }}
          onCycleTheme={cycleTheme}
          onLaunchProblem={(pId) => navigateSoloPractice(pId)}
        />
      </Suspense>
    );
  }

  if (route.page === 'practice') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <PlacementView
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          initialTopic={route.topic}
          onReturnToRoadmap={(trackId) => navigateRoadmap(trackId)}
        />
      </Suspense>
    );
  }

  if (route.page === 'schedule') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <ScheduleView
          user={user}
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          onOpenAuth={openAuth}
          onLaunchRoom={(id, key) => {
            setStoredKey(id, key);
            if (user?.name) setUserName(user.name);
            navigateRoom(id);
          }}
        />
        <AuthModal
          open={authOpen}
          initialMode={authMode}
          user={user}
          onClose={() => setAuthOpen(false)}
          onAuthChange={handleAuthChange}
        />
      </Suspense>
    );
  }

  if (route.page === 'sql') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <SqlLabView
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          onReturnToRoadmap={(trackId) => navigateRoadmap(trackId)}
        />
      </Suspense>
    );
  }

  if (route.page === 'coach') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <CommunicationCoachView theme={theme} onCycleTheme={cycleTheme} onBack={navigateHome} />
      </Suspense>
    );
  }

  if (route.page === 'join') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <JoinInterviewView
          user={user}
          theme={theme}
          workspaceMode={workspaceMode}
          initialCode={route.code}
          onSwitchWorkspace={switchWorkspace}
          onCycleTheme={cycleTheme}
          onOpenAuth={openAuth}
          onOpenCommandPalette={() => setCmdOpen(true)}
          onJoinRoom={handleJoinRoom}
          onOpenAssessmentCode={navigateAssessmentCand}
          onOpenClassroomCode={navigateClassroomCand}
          onNavigate={{
            home: navigateHome,
            dashboard: navigateDashboard,
            problems: () => navigateProblems('all'),
            visualizer: () => navigateVisualizer(),
            sql: navigateSql,
            quiz: () => navigatePractice(),
            roadmap: () => navigateRoadmap(),
            aiInterview: () => navigateAiInterview(),
            coach: navigateCoach,
            assessments: () => navigateAssessmentHub(),
            classroom: () => navigateClassroomHub(),
            createHub: () => {
              window.location.hash = '#/create';
              setRoute({ page: 'create-hub' });
            },
            schedule: navigateSchedule,
            joinRoom: () => navigateJoin(),
          }}
        />
        <AuthModal
          open={authOpen}
          initialMode={authMode}
          user={user}
          onClose={() => setAuthOpen(false)}
          onAuthChange={handleAuthChange}
        />
      </Suspense>
    );
  }

  if (route.page === 'create-hub') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <CreateRoomHubView
          user={user}
          theme={theme}
          initialAction={route.action ?? null}
          onClearInitialAction={() => setRoute({ page: 'create-hub' })}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          onSelectOneToOne={() => {
            switchWorkspace('interviewer');
            navigateHome();
          }}
          onSelectClassroom={navigateClassroomHub}
          onSelectAssessment={navigateAssessmentHub}
          onCreateQuickRoom={handleCreateRoom}
        />
      </Suspense>
    );
  }

  if (route.page === 'assessment-hub') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <AssessmentHubView
          user={user}
          theme={theme}
          prefill={roomPrefill}
          onClearPrefill={() => setRoomPrefill(null)}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          onOpenHost={navigateAssessmentHost}
          onOpenCandidate={navigateAssessmentCand}
        />
      </Suspense>
    );
  }

  if (route.page === 'assessment-host') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <AssessmentHostView
          key={route.code}
          code={route.code}
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={navigateAssessmentHub}
        />
      </Suspense>
    );
  }

  if (route.page === 'assessment-cand') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <AssessmentCandidateView
          key={route.code}
          code={route.code}
          theme={theme}
          onCycleTheme={cycleTheme}
          onExit={navigateHome}
        />
      </Suspense>
    );
  }

  if (route.page === 'classroom-hub') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <ClassroomHubView
          user={user}
          theme={theme}
          prefill={roomPrefill}
          onClearPrefill={() => setRoomPrefill(null)}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          onOpenHost={navigateClassroomHost}
          onOpenCandidate={navigateClassroomCand}
        />
      </Suspense>
    );
  }

  if (route.page === 'classroom-host') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <ClassroomHostView
          key={route.code}
          code={route.code}
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={navigateClassroomHub}
        />
      </Suspense>
    );
  }

  if (route.page === 'classroom-cand') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <ClassroomCandidateView
          key={route.code}
          code={route.code}
          theme={theme}
          onCycleTheme={cycleTheme}
          onExit={navigateHome}
        />
      </Suspense>
    );
  }

  if (route.page === 'ai-interview') {
    return (
      <Suspense fallback={PAGE_FALLBACK}>
        <AiInterviewView
          key={route.mode ?? 'default'}
          theme={theme}
          onCycleTheme={cycleTheme}
          onBack={navigateHome}
          onOpenCoach={navigateCoach}
          initialMode={route.mode}
          onReturnToRoadmap={(trackId) => navigateRoadmap(trackId)}
        />
      </Suspense>
    );
  }

  return (
    <>
      <HomeView
        user={user}
        theme={theme}
        workspaceMode={workspaceMode}
        onSwitchWorkspace={switchWorkspace}
        onCycleTheme={cycleTheme}
        onOpenAuth={openAuth}
        onOpenDashboard={navigateDashboard}
        onOpenVisualizer={navigateVisualizer}
        onOpenPractice={navigatePractice}
        onOpenProblems={navigateProblems}
        onOpenSoloPractice={navigateSoloPractice}
        onOpenSchedule={navigateSchedule}
        onOpenSql={navigateSql}
        onOpenAiInterview={navigateAiInterview}
        onOpenClassroom={navigateClassroomHub}
        onOpenClassroomCode={navigateClassroomCand}
        onOpenAssessments={navigateAssessmentHub}
        onOpenAssessmentCode={navigateAssessmentCand}
        onOpenCreateHub={(action?: 'decide' | 'compare' | 'templates') => {
          window.location.hash = action ? `#/create?action=${action}` : '#/create';
          setRoute({ page: 'create-hub', action });
        }}
        onOpenRoadmap={() => {
          window.location.hash = '#/roadmap';
          setRoute({ page: 'roadmap' });
        }}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onOpenRoom={handleOpenRoom}
        onLaunchCreatedRoom={(id, key) => {
          setStoredKey(id, key);
          if (user?.name) setUserName(user.name);
          navigateRoom(id);
        }}
      />
      <AuthModal
        open={authOpen}
        initialMode={authMode}
        user={user}
        onClose={() => setAuthOpen(false)}
        onAuthChange={handleAuthChange}
      />
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNavigate={(page) => {
          if (page === 'home') navigateHome();
          else if (page === 'problems') navigateProblems('all');
          else if (page === 'private-bank') navigateProblems('private');
          else if (page === 'ai-interview') navigateAiInterview();
          else if (page === 'coach') navigateCoach();
          else if (page === 'sql') navigateSql();
          else if (page === 'dashboard') navigateDashboard();
          else if (page === 'visualizer') navigateVisualizer();
          else if (page === 'practice') navigatePractice();
          else if (page === 'roadmap') {
            window.location.hash = '#/roadmap';
            setRoute({ page: 'roadmap' });
          } else if (page === 'assessments') navigateAssessmentHub();
          else if (page === 'classroom') navigateClassroomHub();
          else if (page === 'create-hub') {
            window.location.hash = '#/create';
            setRoute({ page: 'create-hub' });
          } else navigateSchedule();
        }}
        onCycleTheme={cycleTheme}
        onLaunchProblem={(pId) => {
          navigateSoloPractice(pId);
        }}
      />
    </>
  );
}
