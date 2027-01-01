import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  RotateCcw,
  Send,
  SkipForward,
  Trophy,
} from 'lucide-react';
import { findProblem } from '../../shared/problems';
import type {
  AssessmentParticipantPublic,
  AssessmentPrivateMessage,
  AssessmentPublicInfo,
  LeaderboardEntry,
  LobbyEntry,
} from '../../shared/assessmentTypes';
import type { Language, RunOutput } from '../../shared/types';
import type { ThemeMode } from '../App';
import { runPythonInBrowser } from '../utils/pythonRunner';
import { runCodeLocally } from '../utils/sandboxRunner';
import { CodeEditor } from './CodeEditor';
import { ConfirmDialog } from './ConfirmDialog';
import { MarkdownText } from './MarkdownText';
import { ThemeToggle } from './ThemeToggle';

function getTok(code: string): string | null {
  try {
    return sessionStorage.getItem(`codepair:asmt-tok:${code.toUpperCase()}`);
  } catch {
    return null;
  }
}

function setTok(code: string, tok: string): void {
  try {
    sessionStorage.setItem(`codepair:asmt-tok:${code.toUpperCase()}`, tok);
  } catch {
    // ignore
  }
}

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

interface AssessmentCandidateViewProps {
  code: string;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onExit: () => void;
}

export const AssessmentCandidateView: React.FC<AssessmentCandidateViewProps> = ({
  code,
  theme,
  onCycleTheme,
  onExit,
}) => {
  const sockRef = useRef<Socket | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const clockOffsetRef = useRef(0);
  const genRef = useRef(0);
  const activeQIdRef = useRef<string>('');

  const [asmt, setAsmt] = useState<AssessmentPublicInfo | null>(null);
  const [participant, setParticipant] = useState<AssessmentParticipantPublic | null>(null);
  const [lobby, setLobby] = useState<LobbyEntry[]>([]);
  const [token, setToken] = useState<string | null>(() => getTok(code));
  const [completedAll, setCompletedAll] = useState(0);
  const [totalAll, setTotalAll] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  // Join form
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  // Live workspace
  const [connected, setConnected] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [localCode, setLocalCode] = useState('');
  const [lang, setLang] = useState<Language>('javascript');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [outputFromCode, setOutputFromCode] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'connected' | 'saving' | 'saved' | 'offline'>('connected');
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<AssessmentPrivateMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [announcement, setAnnouncement] = useState<{ text: string; senderName: string; createdAt: string } | null>(null);
  const [removedMsg, setRemovedMsg] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [editorFontSize, setEditorFontSize] = useState<number>(13.5);
  const [wordWrap, setWordWrap] = useState<boolean>(false);
  const [editorFullscreen, setEditorFullscreen] = useState<boolean>(false);
  const [consoleTab, setConsoleTab] = useState<'tests' | 'custom' | 'console' | 'history'>('tests');
  const [customArgsInput, setCustomArgsInput] = useState<string>('');
  const [customExpectedInput, setCustomExpectedInput] = useState<string>('');
  const [customErr, setCustomErr] = useState<string | null>(null);
  const [customResult, setCustomResult] = useState<RunOutput | null>(null);
  const [savedCases, setSavedCases] = useState<Array<{ id: string; argsJson: string; expectedJson: string }>>([]);
  const [execHistory, setExecHistory] = useState<Array<{ id: string; mode: string; lang: Language; passed: number; total: number; durationMs: number; at: string }>>([]);

  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(iv);
  }, []);

  // Reset cleanly on room code switch (prevents cross-room contamination!)
  useEffect(() => {
    const g = ++genRef.current;
    setAsmt(null);
    setParticipant(null);
    setLobby([]);
    setLeaderboard(null);
    setOutput(null);
    setLoadErr(null);
    setJoinErr(null);
    setToken(getTok(code));

    fetch(`/api/assessments/${code}`)
      .then(async (r) => {
        const d = await r.json();
        if (g !== genRef.current) return;
        if (!r.ok) throw new Error(d.error || 'Assessment not found.');
        clockOffsetRef.current = d.assessment.serverNow - Date.now();
        setAsmt(d.assessment);
        setLobby(d.lobby ?? []);
      })
      .catch((e) => {
        if (g === genRef.current) setLoadErr(e instanceof Error ? e.message : 'Unable to load.');
      });
  }, [code]);

  // Connect Socket.IO when candidate token exists
  useEffect(() => {
    if (!token) return;
    const socket = io({ transports: ['websocket', 'polling'], withCredentials: true });
    sockRef.current = socket;

    const applyParticipant = (nextAsmt: AssessmentPublicInfo, nextP: AssessmentParticipantPublic) => {
      clockOffsetRef.current = nextAsmt.serverNow - Date.now();
      setAsmt(nextAsmt);
      setParticipant(nextP);
      const cur = nextP.attempts?.[nextP.currentQuestionIndex];
      if (cur && cur.questionId !== activeQIdRef.current) {
        activeQIdRef.current = cur.questionId;
        setLang(cur.language);
        setLocalCode(cur.code);
        if (cur.lastOutput) {
          setOutput(cur.lastOutput);
          setOutputFromCode(cur.lastOutputCode ?? cur.code);
        } else {
          setOutput(null);
          setOutputFromCode(null);
        }
      } else if (cur && cur.lastOutput && !output) {
        setOutput(cur.lastOutput);
        setOutputFromCode(cur.lastOutputCode ?? cur.code);
      }
    };

    const join = () => {
      socket.emit(
        'asmt:join_candidate',
        { code, candidateToken: token },
        (res: {
          ok: boolean;
          error?: string;
          assessment?: AssessmentPublicInfo;
          participant?: AssessmentParticipantPublic;
          lobby?: LobbyEntry[];
          messages?: AssessmentPrivateMessage[];
          completedCountAll?: number;
          totalCountAll?: number;
          leaderboard?: LeaderboardEntry[] | null;
        }) => {
          if (!res?.ok || !res.assessment || !res.participant) {
            setJoinErr(res?.error || 'Session expired.');
            setToken(null);
            return;
          }
          setLobby(res.lobby ?? []);
          setMessages(res.messages ?? []);
          setCompletedAll(res.completedCountAll ?? 0);
          setTotalAll(res.totalCountAll ?? 0);
          setLeaderboard(res.leaderboard ?? null);
          applyParticipant(res.assessment, res.participant);
        }
      );
    };

    socket.on('connect', () => {
      setConnected(true);
      setSaveStatus('connected');
      join();
    });
    socket.on('disconnect', () => {
      setConnected(false);
      setSaveStatus('offline');
    });
    socket.on('asmt:lobby_update', (d: { assessment: AssessmentPublicInfo; lobby: LobbyEntry[]; completedCountAll: number; totalCountAll: number }) => {
      clockOffsetRef.current = d.assessment.serverNow - Date.now();
      setLobby(d.lobby);
      setCompletedAll(d.completedCountAll);
      setTotalAll(d.totalCountAll);
      if (d.assessment.status === 'ended') {
        fetch(`/api/assessments/${code}/me`, { headers: { 'x-candidate-token': token } })
          .then((r) => (r.ok ? r.json() : null))
          .then((x) => {
            if (x?.leaderboard) setLeaderboard(x.leaderboard);
            if (x?.assessment) setAsmt(x.assessment);
            if (x?.participant) setParticipant(x.participant);
          })
          .catch(() => {});
      }
    });
    socket.on('asmt:countdown', (d: { assessment: AssessmentPublicInfo }) => {
      clockOffsetRef.current = d.assessment.serverNow - Date.now();
      setAsmt(d.assessment);
    });
    socket.on('asmt:started', (d: { assessment: AssessmentPublicInfo; participant: AssessmentParticipantPublic }) => {
      applyParticipant(d.assessment, d.participant);
    });
    socket.on('asmt:candidate_state', (d: { assessment: AssessmentPublicInfo; participant: AssessmentParticipantPublic; completedCountAll?: number; totalCountAll?: number }) => {
      if (typeof d.completedCountAll === 'number') setCompletedAll(d.completedCountAll);
      if (typeof d.totalCountAll === 'number') setTotalAll(d.totalCountAll);
      applyParticipant(d.assessment, d.participant);
    });
    socket.on('asmt:assessment_ended', () => {
      fetch(`/api/assessments/${code}/me`, { headers: { 'x-candidate-token': token } })
        .then((r) => (r.ok ? r.json() : null))
        .then((x) => {
          if (x?.assessment) setAsmt(x.assessment);
          if (x?.participant) setParticipant(x.participant);
          if (x?.leaderboard) setLeaderboard(x.leaderboard);
        })
        .catch(() => {});
    });
    socket.on('asmt:results_released', () => {
      fetch(`/api/assessments/${code}/me`, { headers: { 'x-candidate-token': token } })
        .then((r) => (r.ok ? r.json() : null))
        .then((x) => x?.leaderboard && setLeaderboard(x.leaderboard))
        .catch(() => {});
    });
    socket.on('asmt:private_msg', (m: AssessmentPrivateMessage) => setMessages((prev) => [...prev, m]));
    socket.on('asmt:announcement', (a: { text: string; senderName: string; createdAt: string }) => setAnnouncement(a));
    socket.on('asmt:removed', (r: { reason?: string }) => setRemovedMsg(r?.reason || 'Removed by interviewer.'));

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, token]);

  const currentAttempt = participant?.attempts?.[participant.currentQuestionIndex] ?? null;

  const qRemainingSec = useMemo(() => {
    if (!currentAttempt?.deadlineAt) return 0;
    return Math.max(0, Math.round((currentAttempt.deadlineAt - (nowMs + clockOffsetRef.current)) / 1000));
  }, [currentAttempt?.deadlineAt, nowMs]);

  const countdownSec = useMemo(() => {
    if (asmt?.status !== 'starting' || !asmt.countdownEndsAt) return 0;
    return Math.max(0, Math.ceil((asmt.countdownEndsAt - (nowMs + clockOffsetRef.current)) / 1000));
  }, [asmt?.status, asmt?.countdownEndsAt, nowMs]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setJoining(true);
    setJoinErr(null);
    try {
      const res = await fetch(`/api/assessments/${code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ displayName: name.trim(), password: password || undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not join.');
      setTok(code, d.candidateToken);
      setToken(d.candidateToken);
    } catch (err) {
      setJoinErr(err instanceof Error ? err.message : 'Unable to join.');
    } finally {
      setJoining(false);
    }
  };

  const syncCode = (nextLang: Language, nextCode: string) => {
    setSaveStatus('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      sockRef.current?.emit('asmt:cand_code', { language: nextLang, code: nextCode });
      setSaveStatus(connected ? 'saved' : 'offline');
    }, 300);
  };

  const currentProblemId = currentAttempt?.problemId ?? '';
  useEffect(() => {
    if (!currentProblemId) return;
    const p = findProblem(currentProblemId);
    const seed = p.testCases[0]?.args ?? [];
    setCustomArgsInput(JSON.stringify(seed));
    setCustomExpectedInput(p.testCases[0]?.expected !== undefined ? JSON.stringify(p.testCases[0].expected) : '');
    setCustomErr(null);
    setCustomResult(null);
    try {
      const raw = localStorage.getItem(`codepair:asmt-cases:${currentProblemId}`);
      setSavedCases(raw ? JSON.parse(raw) : []);
    } catch {
      setSavedCases([]);
    }
  }, [currentProblemId]);

  const executeCustomCase = async () => {
    if (!currentAttempt) return;
    setCustomErr(null);
    let parsedArgs: unknown[];
    try {
      const val = JSON.parse(customArgsInput || '[]');
      if (!Array.isArray(val)) throw new Error('Arguments must be a JSON array, e.g. [[2,7,11,15], 9].');
      parsedArgs = val;
    } catch (e) {
      setCustomErr(e instanceof Error ? e.message : 'Invalid JSON arguments.');
      return;
    }
    let hasExpected = false;
    let parsedExpected: unknown = undefined;
    if (customExpectedInput.trim()) {
      try {
        parsedExpected = JSON.parse(customExpectedInput);
        hasExpected = true;
      } catch {
        setCustomErr('Expected output must be valid JSON (or leave blank to inspect output).');
        return;
      }
    }
    const baseProb = findProblem(currentAttempt.problemId);
    const customProb = {
      ...baseProb,
      testCases: [{ label: 'Custom', args: parsedArgs, expected: hasExpected ? parsedExpected : null }],
    };
    setRunning(true);
    try {
      const res =
        lang === 'javascript'
          ? await runCodeLocally('javascript', localCode, participant?.displayName ?? 'Candidate', customProb)
          : lang === 'python'
            ? await runPythonInBrowser(localCode, participant?.displayName ?? 'Candidate', customProb)
            : {
                language: lang,
                status: 'info' as const,
                stdout: 'Remote Java execution runs when configured on the server.',
                stderr: '',
                durationMs: 0,
                ranBy: participant?.displayName ?? 'Candidate',
                ranAt: new Date().toISOString(),
                passedCount: 0,
                totalCount: 0,
                tests: [],
              };
      setCustomResult(res);
      setExecHistory((prev) => [
        {
          id: `${Date.now()}`,
          mode: 'Custom',
          lang,
          passed: hasExpected ? (res.passedCount ?? 0) : 0,
          total: hasExpected ? 1 : 0,
          durationMs: Math.round((res.durationMs ?? 0) * 10) / 10,
          at: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 19),
      ]);
    } finally {
      setRunning(false);
    }
  };

  const executeCandidate = async (mode: 'run' | 'tests') => {
    if (!currentAttempt) return;
    setRunning(true);
    setOutput(null);
    setConsoleTab(mode === 'run' ? 'console' : 'tests');
    const problem = mode === 'tests' ? findProblem(currentAttempt.problemId) : undefined;
    const codeSnapshot = localCode;
    try {
      const res =
        lang === 'javascript'
          ? await runCodeLocally('javascript', codeSnapshot, participant?.displayName ?? 'Candidate', problem)
          : lang === 'python'
            ? await runPythonInBrowser(codeSnapshot, participant?.displayName ?? 'Candidate', problem)
            : {
                language: lang,
                status: 'info' as const,
                stdout: 'Remote Java execution runs when configured on the server.',
                stderr: '',
                durationMs: 0,
                ranBy: participant?.displayName ?? 'Candidate',
                ranAt: new Date().toISOString(),
                passedCount: 0,
                totalCount: 0,
                tests: [],
              };
      setOutput(res);
      setOutputFromCode(codeSnapshot);
      setExecHistory((prev) => [
        {
          id: `${Date.now()}`,
          mode: mode === 'tests' ? 'Tests' : 'Run',
          lang,
          passed: res.passedCount ?? 0,
          total: res.totalCount ?? 0,
          durationMs: Math.round((res.durationMs ?? 0) * 10) / 10,
          at: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 19),
      ]);
      if (mode === 'tests') {
        sockRef.current?.emit('asmt:cand_code', {
          language: lang,
          code: codeSnapshot,
          runCountDelta: 1,
          passedCount: res.passedCount ?? 0,
          totalCount: res.totalCount ?? 0,
          lastOutput: res,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  const doSubmitOrSkip = (kind: 'submit' | 'skip') => {
    sockRef.current?.emit(kind === 'submit' ? 'asmt:cand_submit_next' : 'asmt:cand_skip', {
      code: localCode,
      language: lang,
      passedCount: output?.passedCount ?? 0,
      totalCount: output?.totalCount ?? 0,
    });
  };

  if (removedMsg) {
    return (
      <div className="cls-shell">
        <div className="cls-gate-wrap">
          <div className="cls-gate-card locked">
            <h2 style={{ margin: 0 }}>Removed from Assessment</h2>
            <p style={{ margin: 0, color: 'var(--muted)' }}>{removedMsg}</p>
            <button type="button" className="btn primary" onClick={onExit}>Return Home</button>
          </div>
        </div>
      </div>
    );
  }

  if (loadErr) {
    return (
      <div className="cls-shell">
        <header className="cls-topbar"><button type="button" className="btn sm" onClick={onExit}><ArrowLeft size={14} /> Home</button></header>
        <div className="cls-gate-wrap"><div className="cls-gate-card"><h2>Assessment Unavailable</h2><p>{loadErr}</p></div></div>
      </div>
    );
  }

  // Step 1: Join Form
  if (!participant || !asmt) {
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <div className="cls-topbar-left">
            <button type="button" className="btn sm" onClick={onExit}><ArrowLeft size={14} /> Home</button>
            <strong>CodePair Assessment</strong>
            <span className="cls-code-badge">{code}</span>
          </div>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <div className="cls-gate-wrap">
          <form className="cls-gate-card" onSubmit={handleJoin}>
            <h2 style={{ margin: 0 }}>{asmt?.title ?? 'Joining Assessment...'}</h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              {asmt ? `${asmt.instructorName} • ${asmt.questionCount} questions • ${asmt.totalMaxDurationMin}m max • ${asmt.totalMarks} marks` : ''}
            </p>
            <label className="field"><span>Your Full Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Enter your name" /></label>
            {asmt?.settings.hasPassword && (
              <label className="field"><span>Room Password</span><input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
            )}
            {joinErr && <div className="form-error">{joinErr}</div>}
            <button type="submit" className="btn primary lg" disabled={joining}>{joining ? 'Entering Lobby...' : 'Enter Waiting Lobby'}</button>
          </form>
        </div>
      </div>
    );
  }

  // Synchronized 3-2-1 START CODING Countdown Overlay
  if (asmt.status === 'starting') {
    return (
      <div className="asmt-countdown-overlay">
        <div style={{ fontSize: 18, color: '#94a3b8' }}>{asmt.title} is starting...</div>
        <div className="asmt-countdown-num">{countdownSec > 0 ? countdownSec : 'GO!'}</div>
        <div style={{ fontSize: 14, color: '#cbd5e1' }}>START CODING</div>
      </div>
    );
  }

  // Waiting Lobby (ZERO questions leaked before Start Round!)
  if (asmt.status === 'lobby') {
    const readyCount = lobby.filter((x) => x.ready).length;
    const isMeReady = lobby.find((x) => x.id === participant.id)?.ready ?? participant.ready;
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <div className="cls-topbar-left">
            <Trophy size={16} style={{ color: 'var(--accent)' }} />
            <strong>{asmt.title}</strong>
            <span className="cls-code-badge">{code}</span>
            <span className="nav-pill">{connected ? 'Live' : 'Connecting...'}</span>
          </div>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <main className="cls-main">
          <div className="asmt-lobby-grid">
            <div className="history-card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0 }}>Waiting Lobby</h3>
                <span className="lang-pill">Joined: {lobby.length}/{asmt.settings.maxCandidates} • Ready: {readyCount}/{lobby.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {lobby.map((entry, idx) => (
                  <div key={entry.id} className="asmt-roster-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="asmt-avatar">{entry.displayName.slice(0, 2).toUpperCase()}</span>
                      <strong>{String(idx + 1).padStart(2, '0')}. {entry.displayName} {entry.id === participant.id ? '(You)' : ''}</strong>
                    </div>
                    <span className={`cls-status-pill ${entry.ready ? 'active' : ''}`}>
                      {entry.ready ? 'Ready' : entry.online ? 'Waiting' : 'Disconnected'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0 }}>Host: {asmt.instructorName}</h3>
              <div className="cls-kpi-strip">
                <div className="cls-kpi"><strong>{asmt.questionCount}</strong><span>Questions</span></div>
                <div className="cls-kpi"><strong>{asmt.totalMaxDurationMin} min</strong><span>Max Time</span></div>
                <div className="cls-kpi"><strong>{asmt.totalMarks} marks</strong><span>Total Marks</span></div>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>{asmt.instructions}</p>
              <button
                type="button"
                className={`btn lg ${isMeReady ? '' : 'primary'}`}
                onClick={() => {
                  const next = !isMeReady;
                  setParticipant((prev) => (prev ? { ...prev, ready: next } : prev));
                  setLobby((prev) => prev.map((e) => (e.id === participant.id ? { ...e, ready: next } : e)));
                  sockRef.current?.emit('asmt:cand_ready', { ready: next });
                }}
              >
                {isMeReady ? '✓ You are Ready — Click to Unready' : 'Mark Myself Ready'}
              </button>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                Waiting for the interviewer to start the assessment. Questions stay hidden until Start Round.
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Results Waiting Lobby OR Final Leaderboard (auto-returns here on completion!)
  if (participant.status === 'completed' || asmt.status === 'ended') {
    const meLb = leaderboard?.find((x) => x.isCurrentUser);
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <div className="cls-topbar-left">
            <CheckCircle2 size={18} style={{ color: '#34d399' }} />
            <strong>{asmt.title} — Results Lobby</strong>
          </div>
          <div className="cls-topbar-right">
            <button type="button" className="btn sm" onClick={() => window.print()}>Download PDF Report</button>
            <button type="button" className="btn sm" onClick={onExit}>Return Home</button>
            <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          </div>
        </header>
        <main className="cls-main">
          <div className="history-card" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 6px' }}>Interview completed successfully!</h2>
            <p style={{ margin: '0 0 14px', color: 'var(--muted)' }}>
              Your answers have been safely submitted and frozen.{' '}
              {asmt.status === 'ended'
                ? 'All candidates have finished — final results are below.'
                : `Waiting for remaining candidates (${completedAll}/${totalAll} finished).`}
            </p>
            <div className="cls-kpi-strip">
              <div className="cls-kpi ok"><strong>{participant.manuallySubmittedCount}</strong><span>Manually Submitted</span></div>
              <div className="cls-kpi warn"><strong>{participant.timedOutCount}</strong><span>Timed Out (Auto)</span></div>
              <div className="cls-kpi"><strong>{participant.skippedCount}</strong><span>Skipped</span></div>
              <div className="cls-kpi ok"><strong>{participant.solvedCount}/{asmt.questionCount}</strong><span>Fully Solved</span></div>
              {participant.pendingEvalCount > 0 && (
                <div className="cls-kpi warn"><strong>{participant.pendingEvalCount}</strong><span>Eval Pending</span></div>
              )}
              <div className="cls-kpi"><strong>{completedAll}/{totalAll}</strong><span>Candidates Done</span></div>
              {meLb && <div className="cls-kpi ok"><strong>#{meLb.rank}</strong><span>Your Rank</span></div>}
              <div className="cls-kpi ok"><strong>{participant.totalScore}/{participant.maxScore}</strong><span>Your Score</span></div>
            </div>
          </div>

          {leaderboard && leaderboard.length > 0 && (
            <div className="history-card" style={{ padding: 18 }}>
              <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trophy size={16} style={{ color: '#facc15' }} /> Final Results Leaderboard
              </h3>
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr><th>Rank</th><th>Candidate</th>{(asmt.questions ?? []).map((q, i) => <th key={q.id}>Q{i + 1}</th>)}<th>Total</th><th>%</th></tr>
                  </thead>
                  <tbody>
                    {leaderboard.map((e) => (
                      <tr key={e.participantId} className={e.isCurrentUser ? 'asmt-lb-row me' : ''}>
                        <td><span className={`asmt-rank-badge r${e.rank}`}>{e.rank}</span></td>
                        <td><strong>{e.displayName} {e.isCurrentUser ? '(You)' : ''}</strong></td>
                        {e.questionMarks.map((m, i) => <td key={i} className="mono">{m}</td>)}
                        <td className="mono"><strong>{e.totalScore}/{e.maxScore}</strong></td>
                        <td className="mono">{e.percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Personal Question-by-Question Summary & Approved AI Feedback */}
          {participant.attempts && participant.attempts.length > 0 && (
            <div className="history-card" style={{ padding: 18 }}>
              <h3 style={{ margin: '0 0 12px' }}>Your Personal Report</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {participant.attempts.map((at, i) => (
                  <div key={at.questionId} className="asmt-roster-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: 6 }}>
                      <strong>Q{i + 1}: {at.title} ({at.language})</strong>
                      <span className="mono">{at.status} • {at.manualOverrideMarks ?? at.marksAwarded}/{at.marks} marks • {at.passedCount}/{at.totalCount} tests • {at.runCount} run(s)</span>
                    </div>
                    <details style={{ marginTop: 2 }}>
                      <summary style={{ cursor: 'pointer', fontSize: 12, color: 'var(--accent)' }}>View Submitted Code</summary>
                      <pre className="console-body" style={{ marginTop: 6, maxHeight: 260, overflow: 'auto', fontSize: 12 }}>
                        {at.code || '// (no code submitted)'}
                      </pre>
                    </details>
                    {at.hostFeedback && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}><strong>Interviewer:</strong> {at.hostFeedback}</div>}
                    {at.aiApproved && at.aiFeedback && <MarkdownText text={at.aiFeedback} />}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  // Locked overlay
  if (participant.status === 'locked') {
    return (
      <div className="cls-shell">
        <div className="cls-gate-wrap">
          <div className="cls-gate-card locked">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Lock size={22} style={{ color: '#f87171' }} />
              <h2 style={{ margin: 0 }}>Assessment Locked</h2>
            </div>
            <p style={{ margin: 0, color: 'var(--muted)' }}>{participant.lockReason || 'Locked by instructor.'} Your code is preserved.</p>
          </div>
        </div>
      </div>
    );
  }

  if (!currentAttempt) return null;
  const problem = findProblem(currentAttempt.problemId);
  const timerClass = qRemainingSec <= 60 ? 'asmt-timer-danger' : qRemainingSec <= 300 ? 'asmt-timer-warn' : '';
  const isLastQ = participant.currentQuestionIndex >= (participant.attempts?.length ?? 1) - 1;

  return (
    <div className="room-shell">
      {announcement && (
        <div className="cls-ann-banner">
          <span><strong>Announcement ({announcement.senderName}):</strong> {announcement.text}</span>
          <button type="button" className="guide-close" onClick={() => setAnnouncement(null)}>Dismiss</button>
        </div>
      )}
      {qRemainingSec > 0 && (qRemainingSec === 600 || qRemainingSec <= 300) && (
        <div className="cls-ann-banner" style={{ background: qRemainingSec <= 60 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(251, 191, 36, 0.16)' }}>
          <span><strong>Timer Warning:</strong> {qRemainingSec <= 10 ? '10 seconds or less' : qRemainingSec <= 30 ? 'Less than 30 seconds' : qRemainingSec <= 60 ? 'Less than 1 minute' : 'Less than 5 minutes'} remaining on Question {participant.currentQuestionIndex + 1}. It will auto-submit at 00:00.</span>
        </div>
      )}
      <header className="room-topbar">
        <div className="room-top-left">
          <span className="room-title">{asmt.title}</span>
          <span className="cls-code-badge">Q{participant.currentQuestionIndex + 1}/{asmt.questionCount}</span>
          <span className="activity-pill">{participant.displayName}</span>
          <span className="nav-pill">
            {saveStatus === 'offline' ? 'Offline' : saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Connected'}
          </span>
        </div>
        <div className={`timer-cluster ${timerClass}`}>
          <Clock size={14} />
          <span className="timer-digits">{fmt(qRemainingSec)}</span>
        </div>
        <div className="room-top-right">
          <button type="button" className="btn sm" onClick={() => sockRef.current?.emit('asmt:cand_help', { text: `Need help on Q${participant.currentQuestionIndex + 1}` })}>Raise Hand</button>
          <button type="button" className="btn sm" onClick={() => setChatOpen((v) => !v)}><MessageSquare size={13} /> Chat</button>
          {asmt.settings.allowSkip && (
            <button type="button" className="btn sm" onClick={() => setConfirmSkip(true)}>
              <SkipForward size={13} /> Skip
            </button>
          )}
          <button type="button" className="btn primary sm" onClick={() => setConfirmSubmit(true)}>
            {isLastQ ? 'Submit & Finish' : 'Submit & Next'} <ArrowRight size={13} />
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className={`room-grid ${chatOpen ? 'with-rubric' : ''}`}>
        <section className="pane left-pane">
          <div style={{ padding: 12, borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>SEQUENTIAL PROGRESS</div>
            <div className="cls-q-strip">
              {(participant.attempts ?? []).map((at, idx) => (
                <div key={at.questionId} className={`cls-q-item ${idx === participant.currentQuestionIndex ? 'current' : at.status === 'submitted' ? 'submitted' : ''}`}>
                  <span>Q{idx + 1}. {at.title}</span>
                  <span className="mono" style={{ fontSize: 11 }}>{at.marks} marks • {Math.round(at.timeLimitSec / 60)} min • {at.status}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="problem-view">
            <h2 className="pv-title">{problem.title}</h2>
            <p className="pv-prompt">{problem.prompt}</p>
            <div className="pv-section">
              <div className="section-label">Examples</div>
              {problem.examples.map((ex, i) => (
                <div key={i} className="example-box">
                  <div><strong>Input:</strong> <span className="mono">{ex.input}</span></div>
                  <div><strong>Output:</strong> <span className="mono">{ex.output}</span></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={`pane editor-pane ${editorFullscreen ? 'editor-fullscreen' : ''}`}>
          <div className="editor-toolbar" style={{ flexWrap: 'wrap', gap: 6 }}>
            <div className="editor-toolbar-left" style={{ flexWrap: 'wrap', gap: 6 }}>
              <select
                className="input sm-select"
                value={lang}
                onChange={(e) => {
                  const nl = e.target.value as Language;
                  setLang(nl);
                  const nextCode = currentAttempt.drafts[nl] ?? problem.starterCode[nl] ?? '';
                  setLocalCode(nextCode);
                  setOutput(null);
                  syncCode(nl, nextCode);
                }}
              >
                {asmt.settings.allowedLanguages.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <span className="lang-pill" title="Execution engine mode">
                {lang === 'javascript' ? 'Live JS' : lang === 'python' ? 'Live Pyodide' : 'Remote Exec'}
              </span>
              <span className="lang-pill">{currentAttempt.marks} Marks</span>
              <select
                className="input sm-select"
                value={editorFontSize}
                onChange={(e) => setEditorFontSize(Number(e.target.value))}
                aria-label="Editor font size"
                title="Font size"
              >
                {[12, 13.5, 15, 17, 19].map((sz) => <option key={sz} value={sz}>{sz}px</option>)}
              </select>
              <button
                type="button"
                className={`btn sm ${wordWrap ? 'primary' : ''}`}
                onClick={() => setWordWrap((v) => !v)}
                title="Toggle word wrap"
              >
                Wrap
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  const starter = problem.starterCode[lang] ?? '';
                  setLocalCode(starter);
                  syncCode(lang, starter);
                }}
                title="Reset current language starter code"
              >
                <RotateCcw size={12} />
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => setEditorFullscreen((v) => !v)}
                title={editorFullscreen ? 'Exit editor fullscreen' : 'Expand editor'}
              >
                {editorFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn sm" disabled={running} onClick={() => executeCandidate('run')}>
                <Play size={12} /> Run Code
              </button>
              <button type="button" className="btn sm primary" disabled={running} onClick={() => executeCandidate('tests')}>
                <Play size={12} /> {running ? 'Running...' : 'Run Tests'}
              </button>
            </div>
          </div>
          <div className="editor-body">
            <CodeEditor
              value={localCode}
              language={lang}
              fontSize={editorFontSize}
              wordWrap={wordWrap}
              onRunShortcut={() => executeCandidate('tests')}
              onChange={(next) => {
                setLocalCode(next);
                syncCode(lang, next);
              }}
            />
          </div>
          <div className="console-pane">
            <div className="console-head" style={{ gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={`btn sm ${consoleTab === 'tests' ? 'primary' : ''}`} onClick={() => setConsoleTab('tests')}>
                  Tests
                </button>
                <button type="button" className={`btn sm ${consoleTab === 'custom' ? 'primary' : ''}`} onClick={() => setConsoleTab('custom')}>
                  Custom Input
                </button>
                <button type="button" className={`btn sm ${consoleTab === 'console' ? 'primary' : ''}`} onClick={() => setConsoleTab('console')}>
                  Console
                </button>
                <button type="button" className={`btn sm ${consoleTab === 'history' ? 'primary' : ''}`} onClick={() => setConsoleTab('history')}>
                  History ({execHistory.length})
                </button>
              </div>
              {output && (output.totalCount ?? 0) > 0 && consoleTab === 'tests' && (
                <span className={`test-summary-pill ${(output.passedCount ?? 0) === (output.totalCount ?? 0) ? 'pass' : 'fail'}`}>
                  {output.passedCount ?? 0}/{output.totalCount ?? 0} Passed • {Math.round(output.durationMs)}ms
                </span>
              )}
            </div>
            <div className="console-scroll">
              {consoleTab === 'tests' && (
                <>
                  {output && outputFromCode !== null && outputFromCode !== localCode && (
                    <div className="form-hint" style={{ marginBottom: 8 }}>
                      Code modified since last test run — results below are from an earlier version.
                    </div>
                  )}
                  {output && output.tests && output.tests.length > 0 ? (
                    <>
                      {(output.passedCount ?? 0) === (output.totalCount ?? 0) && (
                        <div className="form-hint" style={{ marginBottom: 8 }}>
                          All sample test cases passed! You can submit your solution or continue improving it.
                        </div>
                      )}
                      <div className="test-grid">
                        {output.tests.map((tc, i) => (
                          <div key={i} className={`test-card ${tc.passed ? 'pass' : 'fail'}`}>
                            <div className="test-card-head"><span>Test {i + 1}</span><span>{tc.passed ? 'PASS' : 'FAIL'}</span></div>
                            <div className="test-kv"><strong>Exp:</strong> <span className={!tc.passed ? 'diff-exp' : ''}>{tc.expectedText}</span></div>
                            <div className="test-kv"><strong>Got:</strong> <span className={!tc.passed ? 'diff-got' : ''}>{tc.actualText}</span></div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <pre className="console-body">{output ? (output.stderr || output.stdout) : 'Run Tests as many times as you like before submitting.'}</pre>
                  )}
                </>
              )}

              {consoleTab === 'custom' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="field-row">
                    <label className="field" style={{ flex: 2 }}>
                      <span>Arguments JSON (array passed to {problem.entryFunction})</span>
                      <input className="input mono" value={customArgsInput} onChange={(e) => setCustomArgsInput(e.target.value)} placeholder="[[2,7,11,15], 9]" />
                    </label>
                    <label className="field" style={{ flex: 1 }}>
                      <span>Expected JSON (optional)</span>
                      <input className="input mono" value={customExpectedInput} onChange={(e) => setCustomExpectedInput(e.target.value)} placeholder="[0,1]" />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn primary sm" disabled={running} onClick={executeCustomCase}>
                      <Play size={12} /> Run Custom Case
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        const next = [{ id: `${Date.now()}`, argsJson: customArgsInput, expectedJson: customExpectedInput }, ...savedCases.slice(0, 7)];
                        setSavedCases(next);
                        try { localStorage.setItem(`codepair:asmt-cases:${currentAttempt.problemId}`, JSON.stringify(next)); } catch { /* ignore */ }
                      }}
                    >
                      Save Case Locally
                    </button>
                  </div>
                  {customErr && <div className="form-error">{customErr}</div>}
                  {customResult && (
                    <div className={`test-card ${customExpectedInput.trim() ? ((customResult.passedCount ?? 0) === 1 ? 'pass' : 'fail') : ''}`}>
                      <div className="test-card-head">
                        <span>Custom Output ({Math.round(customResult.durationMs)}ms)</span>
                        {customExpectedInput.trim() && <span>{(customResult.passedCount ?? 0) === 1 ? 'PASS' : 'FAIL'}</span>}
                      </div>
                      {customResult.tests?.[0] && (
                        <>
                          {customExpectedInput.trim() && <div className="test-kv"><strong>Exp:</strong> <span className={(customResult.passedCount ?? 0) === 0 ? 'diff-exp' : ''}>{customResult.tests[0].expectedText}</span></div>}
                          <div className="test-kv"><strong>Got:</strong> <span className={customExpectedInput.trim() && (customResult.passedCount ?? 0) === 0 ? 'diff-got' : ''}>{customResult.tests[0].actualText}</span></div>
                        </>
                      )}
                      {customResult.stderr && <pre className="console-body" style={{ color: 'var(--bad)', marginTop: 6 }}>{customResult.stderr}</pre>}
                    </div>
                  )}
                  {savedCases.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Saved Personal Test Cases (private to your browser):</div>
                      {savedCases.map((sc) => (
                        <div key={sc.id} className="dash-mini-row">
                          <span className="mono" style={{ fontSize: 11.5 }}>{sc.argsJson}{sc.expectedJson ? ` -> ${sc.expectedJson}` : ''}</span>
                          <button type="button" className="btn sm" onClick={() => { setCustomArgsInput(sc.argsJson); setCustomExpectedInput(sc.expectedJson); }}>Load</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {consoleTab === 'console' && (
                <pre className="console-body">
                  {output ? (output.stderr ? `STDERR:\n${output.stderr}\n\n${output.stdout}` : output.stdout || '(no console output)') : 'Press Run Code to inspect stdout / stderr.'}
                </pre>
              )}

              {consoleTab === 'history' && (
                execHistory.length === 0 ? (
                  <div className="notes-empty">No runs yet in this session.</div>
                ) : (
                  <div className="dash-mini-list">
                    {execHistory.map((h) => (
                      <div key={h.id} className="dash-mini-row">
                        <span className="mono" style={{ fontSize: 12 }}>
                          <strong>{h.mode}</strong> • {h.lang} • {h.total > 0 ? `${h.passed}/${h.total}` : 'console'} • {h.durationMs}ms
                        </span>
                        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{h.at}</span>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
        </section>

        {chatOpen && (
          <aside className="pane rubric-pane">
            <div className="rubric-header"><div className="rubric-title">Private Interviewer Chat</div></div>
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {messages.map((m) => (
                <div key={m.id} className={`chat-bubble ${m.senderRole === 'candidate' ? 'candidate' : 'interviewer'}`}>
                  <div className="chat-meta"><strong>{m.senderName}</strong><span>{new Date(m.createdAt).toLocaleTimeString()}</span></div>
                  <div className="chat-text">{m.text}</div>
                </div>
              ))}
            </div>
            <form className="chat-form" onSubmit={(e) => { e.preventDefault(); if (!chatInput.trim()) return; sockRef.current?.emit('asmt:private_msg', { text: chatInput }); setChatInput(''); }}>
              <input className="input" placeholder="Message interviewer..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
              <button type="submit" className="btn primary sm"><Send size={13} /></button>
            </form>
          </aside>
        )}
      </main>

      <ConfirmDialog
        open={confirmSubmit}
        title={isLastQ ? 'Submit Final Question?' : `Submit Question ${participant.currentQuestionIndex + 1}?`}
        message={isLastQ ? 'You cannot modify this answer after submission. You will return to the results lobby.' : `You cannot modify this answer after submission. Question ${participant.currentQuestionIndex + 2} will begin immediately with its full timer.`}
        confirmLabel="Confirm Submission"
        onConfirm={() => { setConfirmSubmit(false); doSubmitOrSkip('submit'); }}
        onCancel={() => setConfirmSubmit(false)}
      />

      <ConfirmDialog
        open={confirmSkip}
        title={isLastQ ? 'Skip Final Question?' : `Skip Question ${participant.currentQuestionIndex + 1}?`}
        message={
          isLastQ
            ? 'Skip this question and finish the assessment?'
            : 'Skipping will lock your current answer and immediately start the next question. You will not be able to return.'
        }
        confirmLabel={isLastQ ? 'Skip & Finish' : 'Skip & Next'}
        danger
        onConfirm={() => { setConfirmSkip(false); doSubmitOrSkip('skip'); }}
        onCancel={() => setConfirmSkip(false)}
      />
    </div>
  );
};
