import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Hand,
  Lock,
  Maximize2,
  MessageSquare,
  Play,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { findProblem } from '../../shared/problems';
import type {
  ClassroomAnnouncement,
  ClassroomCandidate,
  ClassroomHelpRequest,
  ClassroomPrivateMessage,
  ClassroomPublicInfo,
} from '../../shared/classroomTypes';
import type { Language, RunOutput } from '../../shared/types';
import type { ThemeMode } from '../App';
import { isPyodideLoaded, runPythonInBrowser } from '../utils/pythonRunner';
import { runCodeLocally } from '../utils/sandboxRunner';
import { CodeEditor } from './CodeEditor';
import { ConfirmDialog } from './ConfirmDialog';
import { ThemeToggle } from './ThemeToggle';

function getCandToken(code: string): string | null {
  try {
    return sessionStorage.getItem(`codepair:cls-tok:${code.toUpperCase()}`);
  } catch {
    return null;
  }
}

function setCandToken(code: string, token: string): void {
  try {
    sessionStorage.setItem(`codepair:cls-tok:${code.toUpperCase()}`, token);
  } catch {
    // ignore
  }
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

interface ClassroomCandidateViewProps {
  code: string;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onExit: () => void;
}

export const ClassroomCandidateView: React.FC<ClassroomCandidateViewProps> = ({
  code,
  theme,
  onCycleTheme,
  onExit,
}) => {
  const socketRef = useRef<Socket | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [meta, setMeta] = useState<ClassroomPublicInfo | null>(null);
  const [candidate, setCandidate] = useState<ClassroomCandidate | null>(null);
  const [token, setToken] = useState<string | null>(() => getCandToken(code));
  const [loadError, setLoadError] = useState<string | null>(null);

  // Join form
  const [displayName, setDisplayName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [rulesAck, setRulesAck] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  // Live exam state
  const [connected, setConnected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [fullscreenSupported] = useState(Boolean(document.documentElement?.requestFullscreen));
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [messages, setMessages] = useState<ClassroomPrivateMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [rightOpen, setRightOpen] = useState(true);
  const [unlockNote, setUnlockNote] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpCategory, setHelpCategory] = useState<ClassroomHelpRequest['category']>('question');
  const [helpMsg, setHelpMsg] = useState('');
  const [confirmSubmitExam, setConfirmSubmitExam] = useState(false);

  // Editor & Execution state
  const [activeQ, setActiveQ] = useState<string>('');
  const [lang, setLang] = useState<Language>('javascript');
  const [localCode, setLocalCode] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const clockOffsetRef = useRef<number>(0);
  const fetchGenRef = useRef<number>(0);
  const [removedReason, setRemovedReason] = useState<string | null>(null);

  const syncServerClock = (cls?: ClassroomPublicInfo | null) => {
    if (cls?.serverNow) {
      clockOffsetRef.current = cls.serverNow - Date.now();
    }
  };

  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, []);

  // Load classroom public info strictly for this code (reset state & cancel stale responses on switch!)
  useEffect(() => {
    const gen = ++fetchGenRef.current;
    setMeta(null);
    setCandidate(null);
    setLoadError(null);
    setJoinErr(null);
    setRemovedReason(null);
    setAnnouncements([]);
    setMessages([]);
    setOutput(null);
    setActiveQ('');
    setLocalCode('');
    setToken(getCandToken(code));

    fetch(`/api/classrooms/${code}`)
      .then(async (r) => {
        const d = await r.json();
        if (gen !== fetchGenRef.current) return;
        if (!r.ok) throw new Error(d.error || 'Classroom not found.');
        syncServerClock(d.classroom);
        setMeta(d.classroom);
      })
      .catch((e) => {
        if (gen !== fetchGenRef.current) return;
        setLoadError(e instanceof Error ? e.message : 'Unable to load classroom.');
      });
  }, [code]);

  // Connect Socket.IO when candidate token exists
  useEffect(() => {
    if (!token) return;
    const socket = io({ transports: ['websocket', 'polling'], withCredentials: true });
    socketRef.current = socket;

    const joinCand = () => {
      socket.emit(
        'cls:join_candidate',
        { code, candidateToken: token },
        (res: {
          ok: boolean;
          error?: string;
          classroom?: ClassroomPublicInfo;
          candidate?: ClassroomCandidate;
          announcements?: ClassroomAnnouncement[];
          messages?: ClassroomPrivateMessage[];
        }) => {
          if (!res?.ok || !res.candidate || !res.classroom) {
            setJoinErr(res?.error || 'Session expired — please re-enter.');
            setToken(null);
            return;
          }
          syncServerClock(res.classroom);
          setMeta(res.classroom);
          setCandidate(res.candidate);
          setAnnouncements(res.announcements ?? []);
          setMessages(res.messages ?? []);
          const qId = res.candidate.currentQuestionId || res.classroom.questions[0]?.problemId || 'two-sum';
          const initialLang = res.candidate.language;
          setActiveQ(qId);
          setLang(initialLang);
          const draft = res.candidate.drafts[`${qId}:${initialLang}`];
          setLocalCode(draft ?? findProblem(qId).starterCode[initialLang]);
        }
      );
    };

    socket.on('connect', () => {
      setConnected(true);
      joinCand();
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('cls:timer', (cls: ClassroomPublicInfo) => {
      syncServerClock(cls);
      setMeta(cls);
    });
    socket.on('cls:candidate_state', (data: { candidate: ClassroomCandidate; classroom: ClassroomPublicInfo }) => {
      syncServerClock(data.classroom);
      setCandidate(data.candidate);
      setMeta(data.classroom);
    });
    socket.on('cls:announcement', (ann: ClassroomAnnouncement) => setAnnouncements((prev) => [ann, ...prev]));
    socket.on('cls:private_msg', (msg: ClassroomPrivateMessage) => setMessages((prev) => [...prev, msg]));
    socket.on('cls:removed', (p: { reason?: string }) => setRemovedReason(p?.reason || 'Removed from classroom.'));

    return () => {
      socket.disconnect();
    };
  }, [code, token]);

  // Real transparent browser Fullscreen, Visibility & Focus monitoring
  useEffect(() => {
    if (!candidate || !meta) return;
    const sendEvt = (eventType: string, details?: string) => {
      socketRef.current?.emit('cls:cand_activity', { eventType, details });
    };

    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      sendEvt(active ? 'fullscreen_entered' : 'fullscreen_exited');
    };
    const onVisChange = () => {
      if (!document.hidden) {
        socketRef.current?.emit('cls:sync_time', {}, (r?: { classroom?: ClassroomPublicInfo }) => {
          if (r?.classroom) {
            syncServerClock(r.classroom);
            setMeta(r.classroom);
          }
        });
      }
      if (!meta.rules.monitorVisibility) return;
      sendEvt(document.hidden ? 'page_hidden' : 'page_visible');
    };
    const onBlur = () => {
      if (!meta.rules.monitorVisibility) return;
      sendEvt('focus_lost');
    };
    const onFocus = () => {
      socketRef.current?.emit('cls:sync_time', {}, (r?: { classroom?: ClassroomPublicInfo }) => {
        if (r?.classroom) {
          syncServerClock(r.classroom);
          setMeta(r.classroom);
        }
      });
      if (!meta.rules.monitorVisibility) return;
      sendEvt('focus_restored');
    };

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [candidate?.id, meta?.rules.monitorVisibility]);

  const enterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
      setIsFullscreen(Boolean(document.fullscreenElement));
      socketRef.current?.emit('cls:cand_activity', { eventType: 'fullscreen_entered' });
    } catch {
      // Browser blocked or unsupported — handled honestly in UI
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setJoining(true);
    setJoinErr(null);
    try {
      const res = await fetch(`/api/classrooms/${code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          displayName: displayName.trim(),
          rollNumber: rollNumber.trim(),
          password: password || undefined,
          rulesAcknowledged: rulesAck,
          compatibilityOk: fullscreenSupported,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not join classroom.');
      setCandToken(code, data.candidateToken);
      setToken(data.candidateToken);
    } catch (err) {
      setJoinErr(err instanceof Error ? err.message : 'Unable to join.');
    } finally {
      setJoining(false);
    }
  };

  const syncDraft = (qId: string, nextLang: Language, nextCode: string) => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      socketRef.current?.emit('cls:cand_update', { problemId: qId, language: nextLang, code: nextCode });
    }, 350);
  };

  const switchQuestion = (qId: string) => {
    if (!candidate) return;
    setActiveQ(qId);
    setOutput(null);
    const saved = candidate.drafts[`${qId}:${lang}`];
    setLocalCode(saved ?? findProblem(qId).starterCode[lang]);
    socketRef.current?.emit('cls:cand_update', { problemId: qId, language: lang });
  };

  const switchLanguage = (nextLang: Language) => {
    if (!candidate) return;
    const saved = candidate.drafts[`${activeQ}:${nextLang}`];
    setLang(nextLang);
    setOutput(null);
    const codeForLang = saved ?? findProblem(activeQ).starterCode[nextLang];
    setLocalCode(codeForLang);
    socketRef.current?.emit('cls:cand_update', { problemId: activeQ, language: nextLang, code: codeForLang });
  };

  const runTests = async () => {
    if (!activeQ) return;
    setRunning(true);
    setOutput(null);
    const problem = findProblem(activeQ);
    const runnerName = candidate?.displayName ?? 'Candidate';
    try {
      let result: RunOutput;
      if (lang === 'javascript') {
        result = await runCodeLocally('javascript', localCode, runnerName, problem);
      } else if (lang === 'python') {
        if (!isPyodideLoaded()) {
          // Pyodide lazy-loads on first run
        }
        result = await runPythonInBrowser(localCode, runnerName, problem);
      } else {
        result = {
          language: lang,
          status: 'info',
          stdout: 'Java execution runs on remote execution provider when configured.',
          stderr: '',
          durationMs: 0,
          ranBy: runnerName,
          passedCount: 0,
          totalCount: 0,
          tests: [],
          ranAt: new Date().toISOString(),
        };
      }
      setOutput(result);
      const passedCount = result.passedCount ?? 0;
      const totalCount = result.totalCount ?? 0;
      socketRef.current?.emit('cls:cand_test_result', {
        problemId: activeQ,
        passedCount,
        totalCount,
        runtimeMs: result.durationMs,
        status:
          result.status === 'error'
            ? 'error'
            : totalCount > 0 && passedCount === totalCount
              ? 'passed'
              : 'failed',
        errorMessage: result.stderr,
      });
    } finally {
      setRunning(false);
    }
  };

  const submitQuestion = () => {
    socketRef.current?.emit('cls:cand_submit_question', {
      problemId: activeQ,
      language: lang,
      code: localCode,
      passedCount: output?.passedCount ?? 0,
      totalCount: output?.totalCount ?? 0,
    }, (res: { ok?: boolean; candidate?: ClassroomCandidate }) => {
      if (res?.ok && res.candidate) setCandidate(res.candidate);
    });
  };

  const remainingDisplay = useMemo(() => {
    if (!meta || !candidate) return 0;
    let base = Math.max(0, Math.round(meta.remainingSec));
    if (meta.timerRunning) {
      if (meta.deadlineAt) {
        base = Math.max(0, Math.round((meta.deadlineAt - (nowMs + clockOffsetRef.current)) / 1000));
      } else {
        base = Math.max(0, Math.round(meta.remainingSec - (nowMs - meta.timerUpdatedAt) / 1000));
      }
    }
    return base + candidate.extraTimeSec;
  }, [meta, candidate, nowMs]);

  if (loadError) {
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <button type="button" className="btn sm" onClick={onExit}><ArrowLeft size={14} /> Home</button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <div className="cls-gate-wrap">
          <div className="cls-gate-card">
            <h2 style={{ margin: 0 }}>Classroom Unavailable</h2>
            <p style={{ margin: 0, color: 'var(--muted)' }}>{loadError}</p>
            <button type="button" className="btn primary" onClick={onExit}>Back to Home</button>
          </div>
        </div>
      </div>
    );
  }

  if (removedReason) {
    return (
      <div className="cls-shell">
        <div className="cls-gate-wrap">
          <div className="cls-gate-card locked">
            <h2 style={{ margin: 0 }}>Session Ended</h2>
            <p style={{ margin: 0, color: 'var(--muted)' }}>{removedReason}</p>
            <button type="button" className="btn primary" onClick={onExit}>Return Home</button>
          </div>
        </div>
      </div>
    );
  }

  // Step 1: Join Classroom Form
  if (!candidate || !meta) {
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <div className="cls-topbar-left">
            <button type="button" className="btn sm" onClick={onExit}><ArrowLeft size={14} /> Home</button>
            <strong>CodePair Classroom</strong>
            <span className="cls-code-badge">{code}</span>
          </div>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <div className="cls-gate-wrap">
          <form className="cls-gate-card" onSubmit={handleJoinSubmit}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={22} style={{ color: 'var(--accent)' }} />
              <div>
                <h2 style={{ margin: 0 }}>{meta?.title ?? 'Joining Classroom...'}</h2>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {meta ? `${meta.instructorName} • ${meta.durationMin}m • ${meta.questionCount} questions` : ''}
                </div>
              </div>
            </div>
            {meta?.instructions && (
              <div style={{ fontSize: 12.5, padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                {meta.instructions}
              </div>
            )}
            <label className="field">
              <span>Your Full Name</span>
              <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required placeholder="Enter your name" />
            </label>
            <label className="field">
              <span>Roll / Registration Number (optional)</span>
              <input className="input mono" value={rollNumber} onChange={(e) => setRollNumber(e.target.value)} placeholder="e.g. CS2027-042" />
            </label>
            {meta?.hasPassword && (
              <label className="field">
                <span>Classroom Password</span>
                <input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </label>
            )}
            {meta?.rules.requireFullscreen && (
              <label className="cls-toggle-item" style={{ cursor: 'pointer' }}>
                <span style={{ fontSize: 12 }}>
                  I understand this proctored exam uses fullscreen &amp; visibility monitoring. Leaving fullscreen may temporarily lock my workspace and notify the instructor.
                </span>
                <input type="checkbox" checked={rulesAck} onChange={(e) => setRulesAck(e.target.checked)} required />
              </label>
            )}
            {joinErr && <div className="form-error">{joinErr}</div>}
            <button type="submit" className="btn primary lg" disabled={joining}>
              {joining ? 'Joining...' : 'Enter Waiting Room'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Final Submitted Confirmation Screen — accurate messaging per actual event!
  if (candidate.status === 'submitted_manual' || candidate.status === 'submitted_auto') {
    const examEndedForAll = meta.status === 'ended';
    const heading = examEndedForAll
      ? 'Examination Ended by Instructor'
      : candidate.status === 'submitted_auto'
        ? 'Examination Auto-Submitted'
        : 'Examination Submitted!';
    const desc = examEndedForAll
      ? 'The instructor has ended the examination for everyone. Your latest saved answers and test results have been safely preserved.'
      : candidate.status === 'submitted_auto'
        ? 'Your time expired and your latest saved work was submitted automatically.'
        : 'Your final code and test results have been safely preserved and locked. Other participants may continue until the timer expires.';
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <strong>{meta.title}</strong>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <div className="cls-gate-wrap">
          <div className="cls-gate-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={24} style={{ color: '#34d399' }} />
              <h2 style={{ margin: 0 }}>{heading}</h2>
            </div>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>
              Thank you, <strong>{candidate.displayName}</strong>. {desc}
            </p>
            <div className="cls-kpi-strip">
              <div className="cls-kpi"><strong>{Object.keys(candidate.submittedQuestions).length}/{meta.questionCount}</strong><span>Questions Submitted</span></div>
              <div className="cls-kpi"><strong>{candidate.totalScore}/{candidate.maxScore}</strong><span>Auto-Graded Score</span></div>
            </div>
            <button type="button" className="btn primary" onClick={onExit}>Return to Home</button>
          </div>
        </div>
      </div>
    );
  }

  // Waiting Room Gate
  if (candidate.status === 'waiting' || meta.status === 'waiting' || meta.status === 'draft') {
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <div className="cls-topbar-left">
            <strong>{meta.title}</strong>
            <span className="cls-code-badge">{code}</span>
            <span className="nav-pill">{connected ? 'Connected' : 'Reconnecting...'}</span>
          </div>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <div className="cls-gate-wrap">
          <div className="cls-gate-card">
            <h2 style={{ margin: 0 }}>Waiting Room</h2>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>
              Welcome, <strong>{candidate.displayName}</strong>.{' '}
              {candidate.status === 'waiting'
                ? 'Waiting for the instructor to approve your entry.'
                : 'You are approved! Waiting for the instructor to start the examination timer.'}
            </p>
            {meta.rules.requireFullscreen && (
              <div className="cls-alert-row attention">
                <div>
                  <strong>Secure Fullscreen Required</strong>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {fullscreenSupported
                      ? isFullscreen ? 'Fullscreen is active.' : 'Click below to enter fullscreen before starting.'
                      : 'Your browser does not support mandatory Fullscreen API — please inform the instructor.'}
                  </div>
                </div>
                {fullscreenSupported && !isFullscreen && (
                  <button type="button" className="btn primary sm" onClick={enterFullscreen}>
                    <Maximize2 size={13} /> Enter Fullscreen
                  </button>
                )}
              </div>
            )}
            <button type="button" className="btn sm" onClick={onExit}>Leave Waiting Room</button>
          </div>
        </div>
      </div>
    );
  }

  // Server-Enforced Workspace Lock Screen (code preserved 100%!)
  if (candidate.status === 'locked') {
    return (
      <div className="cls-shell">
        <div className="cls-gate-wrap">
          <div className="cls-gate-card locked">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Lock size={24} style={{ color: '#f87171' }} />
              <h2 style={{ margin: 0 }}>Examination Temporarily Locked</h2>
            </div>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>
              {candidate.lockReason || 'Your workspace was temporarily locked by examination rules.'} Your instructor has been notified and <strong>all of your code is safely preserved</strong>.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {fullscreenSupported && !isFullscreen && (
                <button type="button" className="btn primary" onClick={enterFullscreen}>
                  <Maximize2 size={14} /> Re-enter Fullscreen
                </button>
              )}
            </div>
            <label className="field">
              <span>Explain What Happened / Request Unlock</span>
              <textarea className="input" rows={2} value={unlockNote} onChange={(e) => setUnlockNote(e.target.value)} placeholder="e.g. Accidental Escape key press or network popup..." />
            </label>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                socketRef.current?.emit('cls:cand_activity', { eventType: 'unlock_requested', details: unlockNote || 'Requesting permission to resume.' });
                setUnlockNote('');
              }}
            >
              Request Unlock from Instructor
            </button>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Remaining time: <strong className="mono">{formatClock(remainingDisplay)}</strong>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Mandatory Fullscreen Gate during active proctored exam
  if (meta.rules.requireFullscreen && fullscreenSupported && !isFullscreen) {
    return (
      <div className="cls-shell">
        <div className="cls-gate-wrap">
          <div className="cls-gate-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldAlert size={24} style={{ color: '#fbbf24' }} />
              <h2 style={{ margin: 0 }}>Enter Fullscreen to Continue</h2>
            </div>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>
              This proctored examination requires fullscreen mode. Your code is saved automatically and cannot be lost during fullscreen transitions.
            </p>
            <button type="button" className="btn primary lg" onClick={enterFullscreen}>
              <Maximize2 size={15} /> Enter Fullscreen &amp; Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  const problem = findProblem(activeQ || meta.questions[0]?.problemId || 'two-sum');
  const isPaused = meta.status === 'paused';

  return (
    <div className="room-shell">
      {announcements[0] && (
        <div className="cls-ann-banner">
          <span><strong>Announcement ({announcements[0].kind}):</strong> {announcements[0].text}</span>
          <span style={{ fontSize: 11 }}>{new Date(announcements[0].createdAt).toLocaleTimeString()}</span>
        </div>
      )}

      {isPaused && (
        <div className="cls-ann-banner" style={{ background: 'rgba(251, 191, 36, 0.22)', borderBottomColor: 'rgba(251, 191, 36, 0.5)' }}>
          <span>
            <strong>Examination Paused by Instructor</strong> — Your work has been saved. Editing, execution, and submissions are paused until the instructor resumes. Private chat remains available.
          </span>
        </div>
      )}

      <header className="room-topbar">
        <div className="room-top-left">
          <span className="room-title">{meta.title}</span>
          <span className="activity-pill">{candidate.displayName}</span>
          <span className="nav-pill">{connected ? 'Live' : 'Reconnecting'}</span>
        </div>
        <div className="timer-cluster">
          <Clock size={14} />
          <span className="timer-digits">{formatClock(remainingDisplay)}</span>
          {meta.status === 'paused' && <span className="lang-pill">Paused</span>}
        </div>
        <div className="room-top-right">
          <button type="button" className="btn sm" onClick={() => setHelpOpen((v) => !v)}>
            <Hand size={13} /> Help
          </button>
          <button type="button" className={`btn sm ${rightOpen ? 'primary' : ''}`} onClick={() => setRightOpen((v) => !v)}>
            <MessageSquare size={13} /> Chat
          </button>
          <button type="button" className="btn sm primary" disabled={isPaused} onClick={() => setConfirmSubmitExam(true)}>
            Submit Exam
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className={`room-grid ${rightOpen ? 'with-rubric' : ''}`}>
        {/* Left: Question Navigation & Description */}
        <section className="pane left-pane">
          <div style={{ padding: 12, borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>QUESTIONS</div>
            <div className="cls-q-strip">
              {(candidate.questionOrder.length > 0 ? candidate.questionOrder : meta.questions.map((q) => q.problemId)).map((qid, idx) => {
                const p = findProblem(qid);
                const submitted = Boolean(candidate.submittedQuestions[qid]);
                return (
                  <button
                    key={qid}
                    type="button"
                    className={`cls-q-item ${activeQ === qid ? 'current' : submitted ? 'submitted' : ''}`}
                    onClick={() => switchQuestion(qid)}
                  >
                    <span>{idx + 1}. {p.title}</span>
                    {submitted && <CheckCircle2 size={13} style={{ color: '#34d399' }} />}
                  </button>
                );
              })}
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

        {/* Center: Independent Code Editor + Output */}
        <section className="pane editor-pane">
          <div className="editor-toolbar">
            <div className="editor-toolbar-left">
              <select className="input sm-select" disabled={isPaused} value={lang} onChange={(e) => switchLanguage(e.target.value as Language)}>
                {meta.rules.allowedLanguages.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <span className="lang-pill">{isPaused ? 'Paused (Read-Only)' : 'Private Workspace'}</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn sm" disabled={running || isPaused} onClick={runTests}>
                <Play size={12} /> {running ? 'Running...' : 'Run Tests'}
              </button>
              <button type="button" className="btn primary sm" disabled={isPaused} onClick={submitQuestion}>
                Submit Question
              </button>
            </div>
          </div>
          <div className="editor-body">
            <CodeEditor
              value={localCode}
              language={lang}
              readOnly={isPaused}
              onChange={(next) => {
                if (isPaused) return;
                setLocalCode(next);
                setCandidate((prev) =>
                  prev ? { ...prev, drafts: { ...prev.drafts, [`${activeQ}:${lang}`]: next } } : prev
                );
                syncDraft(activeQ, lang, next);
              }}
            />
          </div>
          <div className="console-pane">
            <div className="console-head">
              <strong>Test Output</strong>
              {output && (output.totalCount ?? 0) > 0 && (
                <span className={`test-summary-pill ${(output.passedCount ?? 0) === (output.totalCount ?? 0) ? 'pass' : 'fail'}`}>
                  {output.passedCount ?? 0}/{output.totalCount ?? 0} Passed
                </span>
              )}
            </div>
            <div className="console-scroll">
              {output && output.tests && output.tests.length > 0 ? (
                <div className="test-grid">
                  {output.tests.map((tc, i) => (
                    <div key={i} className={`test-card ${tc.passed ? 'pass' : 'fail'}`}>
                      <div className="test-card-head">
                        <span>Test {i + 1}</span>
                        <span>{tc.passed ? 'PASS' : 'FAIL'}</span>
                      </div>
                      <div className="test-kv"><strong>Exp:</strong> {tc.expectedText}</div>
                      <div className="test-kv"><strong>Got:</strong> {tc.actualText}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="console-body">
                  {output ? (output.stderr || output.stdout || 'Completed.') : 'Run tests to validate your solution before submitting.'}
                </pre>
              )}
            </div>
          </div>
        </section>

        {/* Right: Private Instructor Chat & Help */}
        {rightOpen && (
          <aside className="pane rubric-pane">
            <div className="rubric-header">
              <div className="rubric-title">Private Instructor Chat</div>
              <div className="rubric-sub">Only your instructor can read these messages.</div>
            </div>
            {helpOpen && (
              <div style={{ padding: 10, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', marginBottom: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Raise Hand / Help Request</div>
                <select className="input sm-select" value={helpCategory} onChange={(e) => setHelpCategory(e.target.value as ClassroomHelpRequest['category'])}>
                  <option value="question">I have a question</option>
                  <option value="clarification">Need clarification</option>
                  <option value="execution">Code not executing</option>
                  <option value="technical">Technical assistance</option>
                  <option value="accessibility">Accessibility assistance</option>
                </select>
                <input className="input" style={{ marginTop: 6 }} placeholder="Short note..." value={helpMsg} onChange={(e) => setHelpMsg(e.target.value)} />
                <button
                  type="button"
                  className="btn primary sm"
                  style={{ marginTop: 6, width: '100%' }}
                  onClick={() => {
                    socketRef.current?.emit('cls:cand_help', { category: helpCategory, message: helpMsg });
                    setHelpMsg('');
                    setHelpOpen(false);
                  }}
                >
                  Send Help Request
                </button>
              </div>
            )}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {messages.length === 0 ? (
                <div className="notes-empty">Need help or clarification? Message your instructor privately here.</div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`chat-bubble ${m.senderRole === 'candidate' ? 'candidate' : 'interviewer'}`}>
                    <div className="chat-meta">
                      <strong>{m.senderName}</strong>
                      <span>{new Date(m.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <div className="chat-text">{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <form
              className="chat-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatInput.trim()) return;
                socketRef.current?.emit('cls:private_msg', { text: chatInput });
                setChatInput('');
              }}
            >
              <input className="input" placeholder="Message instructor..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
              <button type="submit" className="btn primary sm"><Send size={13} /></button>
            </form>
          </aside>
        )}
      </main>

      <ConfirmDialog
        open={confirmSubmitExam}
        title="Submit Entire Examination?"
        message={`Submitted questions: ${Object.keys(candidate.submittedQuestions).length}/${meta.questionCount}. Remaining time: ${formatClock(remainingDisplay)}. Once submitted, your answers are locked and final.`}
        confirmLabel="Submit Final Exam"
        onConfirm={() => {
          setConfirmSubmitExam(false);
          socketRef.current?.emit('cls:cand_submit_exam', {});
        }}
        onCancel={() => setConfirmSubmitExam(false)}
      />
    </div>
  );
};
