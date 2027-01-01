import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  Clock,
  Copy,
  Download,
  Hand,
  Lock,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  Send,
  Square,
  Unlock,
  Users,
} from 'lucide-react';
import { findProblem } from '../../shared/problems';
import {
  EXAM_STATUS_META,
  type ClassroomActivityEvent,
  type ClassroomAnnouncement,
  type ClassroomCandidate,
  type ClassroomHelpRequest,
  type ClassroomPrivateMessage,
  type ClassroomPublicInfo,
  type ClassroomSummaryStats,
  type SimilarityPair,
} from '../../shared/classroomTypes';
import type { ThemeMode } from '../App';
import { getClassroomHostKey } from './ClassroomHubView';
import { CodeEditor } from './CodeEditor';
import { ConfirmDialog } from './ConfirmDialog';
import { ThemeToggle } from './ThemeToggle';

interface ClassroomHostViewProps {
  code: string;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
}

type HostTab = 'table' | 'grid' | 'waiting' | 'alerts' | 'announcements' | 'results';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const ClassroomHostView: React.FC<ClassroomHostViewProps> = ({
  code,
  theme,
  onCycleTheme,
  onBack,
}) => {
  const socketRef = useRef<Socket | null>(null);
  const [classroom, setClassroom] = useState<ClassroomPublicInfo | null>(null);
  const [candidates, setCandidates] = useState<ClassroomCandidate[]>([]);
  const [stats, setStats] = useState<ClassroomSummaryStats | null>(null);
  const [events, setEvents] = useState<ClassroomActivityEvent[]>([]);
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [helpRequests, setHelpRequests] = useState<ClassroomHelpRequest[]>([]);
  const [similarity, setSimilarity] = useState<SimilarityPair[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  const [tab, setTab] = useState<HostTab>('table');
  const [gridCols, setGridCols] = useState<2 | 3 | 4>(3);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [nowMs, setNowMs] = useState(Date.now());
  const clockOffsetRef = useRef<number>(0);
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [readinessWarning, setReadinessWarning] = useState<{
    readyCount: number;
    notReadyCount: number;
    waitingCount: number;
    error: string;
  } | null>(null);
  const [exportBusy, setExportBusy] = useState(false);

  const syncServerClock = (cls?: ClassroomPublicInfo | null) => {
    if (cls?.serverNow) {
      clockOffsetRef.current = cls.serverNow - Date.now();
    }
  };

  // Individual Focus View
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [focusChat, setFocusChat] = useState<ClassroomPrivateMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [focusEvalMarks, setFocusEvalMarks] = useState('');
  const [focusEvalNotes, setFocusEvalNotes] = useState('');
  const [focusEvalFeedback, setFocusEvalFeedback] = useState('');
  const [focusEvalStatus, setFocusEvalStatus] = useState<ClassroomCandidate['evaluationStatus']>('pending');

  // Announcements form
  const [annText, setAnnText] = useState('');
  const [annKind, setAnnKind] = useState<ClassroomAnnouncement['kind']>('info');

  const hostKey = getClassroomHostKey(code) ?? '';

  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, []);

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'], withCredentials: true });
    socketRef.current = socket;

    const joinHost = () => {
      socket.emit(
        'cls:join_host',
        { code, hostKey },
        (res: {
          ok: boolean;
          error?: string;
          classroom?: ClassroomPublicInfo;
          candidates?: ClassroomCandidate[];
          stats?: ClassroomSummaryStats;
          events?: ClassroomActivityEvent[];
          announcements?: ClassroomAnnouncement[];
          helpRequests?: ClassroomHelpRequest[];
          similarity?: SimilarityPair[];
        }) => {
          if (!res?.ok) {
            setError(res?.error || 'Unauthorized to host this classroom.');
            return;
          }
          setError(null);
          syncServerClock(res.classroom);
          setClassroom(res.classroom ?? null);
          setCandidates(res.candidates ?? []);
          setStats(res.stats ?? null);
          setEvents(res.events ?? []);
          setAnnouncements(res.announcements ?? []);
          setHelpRequests(res.helpRequests ?? []);
          setSimilarity(res.similarity ?? []);
        }
      );
    };

    socket.on('connect', () => {
      setConnected(true);
      joinHost();
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on(
      'cls:host_state',
      (data: { classroom: ClassroomPublicInfo; candidates: ClassroomCandidate[]; stats: ClassroomSummaryStats }) => {
        syncServerClock(data.classroom);
        setClassroom(data.classroom);
        setCandidates(data.candidates);
        setStats(data.stats);
      }
    );

    socket.on('cls:candidate_preview', (updated: ClassroomCandidate) => {
      setCandidates((prev) => {
        const idx = prev.findIndex((c) => c.id === updated.id);
        if (idx === -1) return [...prev, updated];
        const next = [...prev];
        next[idx] = { ...next[idx], ...updated };
        return next;
      });
    });

    socket.on('cls:timer', (cls: ClassroomPublicInfo) => {
      syncServerClock(cls);
      setClassroom(cls);
    });
    socket.on('cls:event', (evt: ClassroomActivityEvent) => setEvents((prev) => [evt, ...prev].slice(0, 300)));
    socket.on('cls:events_sync', (list: ClassroomActivityEvent[]) => setEvents(list));
    socket.on('cls:help_sync', (list: ClassroomHelpRequest[]) => setHelpRequests(list));
    socket.on('cls:announcement', (ann: ClassroomAnnouncement) => setAnnouncements((prev) => [ann, ...prev]));
    socket.on('cls:private_msg', (msg: ClassroomPrivateMessage) => {
      setFocusChat((prev) => {
        if (prev.length > 0 && prev[0].candidateId !== msg.candidateId) return prev;
        return [...prev, msg];
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [code, hostKey]);

  const focusedCandidate = useMemo(
    () => candidates.find((c) => c.id === focusedId) ?? null,
    [candidates, focusedId]
  );

  const openCandidateFocus = (cand: ClassroomCandidate) => {
    setFocusedId(cand.id);
    setFocusChat([]);
    setFocusEvalMarks(cand.manualMarks !== null ? String(cand.manualMarks) : '');
    setFocusEvalNotes(cand.evaluationNotes);
    setFocusEvalFeedback(cand.candidateFeedback);
    setFocusEvalStatus(cand.evaluationStatus);
    socketRef.current?.emit(
      'cls:host_chat_fetch',
      { candidateId: cand.id },
      (res: { ok?: boolean; messages?: ClassroomPrivateMessage[] }) => {
        if (res?.ok && res.messages) setFocusChat(res.messages);
      }
    );
  };

  const remainingDisplay = useMemo(() => {
    if (!classroom) return 0;
    if (!classroom.timerRunning) return Math.max(0, Math.round(classroom.remainingSec));
    if (classroom.deadlineAt) {
      const serverNowEst = nowMs + clockOffsetRef.current;
      return Math.max(0, Math.round((classroom.deadlineAt - serverNowEst) / 1000));
    }
    return Math.max(0, Math.round(classroom.remainingSec - (nowMs - classroom.timerUpdatedAt) / 1000));
  }, [classroom, nowMs]);

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates
      .filter((c) => c.status !== 'removed')
      .filter((c) => (statusFilter === 'all' ? true : c.status === statusFilter))
      .filter((c) =>
        !q ? true : `${c.displayName} ${c.rollNumber} ${c.registrationId} ${c.language}`.toLowerCase().includes(q)
      );
  }, [candidates, search, statusFilter]);

  const waitingCandidates = useMemo(() => candidates.filter((c) => c.status === 'waiting'), [candidates]);
  const openAlerts = useMemo(
    () => events.filter((e) => !e.resolved && (e.priority === 'attention' || e.priority === 'high')),
    [events]
  );
  const openHelps = useMemo(() => helpRequests.filter((h) => h.status !== 'resolved'), [helpRequests]);

  const hostControl = (action: string, extraSec?: number, forceStart = false) => {
    socketRef.current?.emit(
      'cls:host_control',
      { action, extraSec, forceStart },
      (res?: {
        ok?: boolean;
        needsConfirmation?: boolean;
        readyCount?: number;
        notReadyCount?: number;
        waitingCount?: number;
        error?: string;
      }) => {
        if (res?.needsConfirmation) {
          setReadinessWarning({
            readyCount: res.readyCount ?? 0,
            notReadyCount: res.notReadyCount ?? 0,
            waitingCount: res.waitingCount ?? 0,
            error: res.error || 'Some candidates are not fullscreen-ready yet.',
          });
        }
      }
    );
  };

  const downloadCsvReport = async () => {
    setExportBusy(true);
    try {
      const res = await fetch(`/api/classrooms/${code}/export/csv`, {
        credentials: 'include',
        headers: hostKey ? { 'x-host-key': hostKey } : undefined,
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `classroom-${code}-report.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportBusy(false);
    }
  };

  const candAction = (
    action: 'approve' | 'approve_all' | 'lock' | 'unlock' | 'extra_time' | 'remove',
    candidateId?: string,
    extraSec?: number,
    reason?: string
  ) => {
    socketRef.current?.emit('cls:host_candidate_action', { action, candidateId, extraSec, reason });
  };

  const refreshSimilarity = () => {
    fetch(`/api/classrooms/${code}/host`, {
      credentials: 'include',
      headers: hostKey ? { 'x-host-key': hostKey } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.similarity && setSimilarity(d.similarity))
      .catch(() => {});
  };

  if (error) {
    return (
      <div className="cls-shell">
        <header className="cls-topbar">
          <button type="button" className="btn sm" onClick={onBack}><ArrowLeft size={14} /> Classrooms</button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </header>
        <div className="cls-gate-wrap">
          <div className="cls-gate-card">
            <h2 style={{ margin: 0 }}>Access Restricted</h2>
            <p style={{ margin: 0, color: 'var(--muted)' }}>{error}</p>
            <button type="button" className="btn primary" onClick={onBack}>Back to Classrooms</button>
          </div>
        </div>
      </div>
    );
  }

  const inviteUrl = `${window.location.origin}/#/classroom/${code}`;

  return (
    <div className="cls-shell">
      {/* Master Control Top Navigation */}
      <header className="cls-topbar">
        <div className="cls-topbar-left">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={13} /> Classrooms
          </button>
          <strong>{classroom?.title ?? 'Loading...'}</strong>
          <span className="cls-code-badge">{code}</span>
          <span className={`cls-status-pill ${classroom?.status ?? 'waiting'}`}>{classroom?.status ?? 'waiting'}</span>
          <span className="nav-pill">{connected ? 'Live' : 'Reconnecting...'}</span>
        </div>

        <div className="timer-cluster">
          <Clock size={14} />
          <span className="timer-digits">{formatClock(remainingDisplay)}</span>
          {classroom?.status === 'waiting' || classroom?.status === 'draft' ? (
            <button type="button" className="btn primary sm" onClick={() => hostControl('start')}>
              <Play size={12} /> Start Exam
            </button>
          ) : classroom?.status === 'active' ? (
            <>
              <button type="button" className="btn sm" onClick={() => hostControl('pause')}>
                <Pause size={12} /> Pause
              </button>
              <button type="button" className="btn sm" onClick={() => hostControl('add_time', 300)}>
                +5m All
              </button>
              <button type="button" className="btn sm danger-outline" onClick={() => setConfirmEnd(true)}>
                <Square size={12} /> End
              </button>
            </>
          ) : classroom?.status === 'paused' ? (
            <>
              <button type="button" className="btn primary sm" onClick={() => hostControl('resume')}>
                <Play size={12} /> Resume
              </button>
              <button type="button" className="btn sm danger-outline" onClick={() => setConfirmEnd(true)}>
                <Square size={12} /> End
              </button>
            </>
          ) : null}
        </div>

        <div className="cls-topbar-right">
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              navigator.clipboard?.writeText(inviteUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Invite Link'}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={exportBusy}
            onClick={downloadCsvReport}
            title="Authenticated download — no secrets placed in URL"
          >
            <Download size={13} /> {exportBusy ? 'Exporting...' : 'CSV Report'}
          </button>
          <button type="button" className="btn sm" onClick={() => setTab('alerts')}>
            <Bell size={13} />
            {(openAlerts.length + openHelps.length) > 0 && (
              <span className="cls-badge-count">{openAlerts.length + openHelps.length}</span>
            )}
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className="cls-main" style={{ paddingTop: 18 }}>
        {/* Individual Focus View */}
        {focusedCandidate ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="cls-topbar" style={{ borderRadius: 12, border: '1px solid var(--border)' }}>
              <div className="cls-topbar-left">
                <button type="button" className="btn sm" onClick={() => setFocusedId(null)}>
                  <ArrowLeft size={13} /> All Candidates
                </button>
                <strong>{focusedCandidate.displayName}</strong>
                {focusedCandidate.rollNumber && <span className="lang-pill">Roll: {focusedCandidate.rollNumber}</span>}
                <span
                  className="verdict-pill"
                  style={{
                    color: EXAM_STATUS_META[focusedCandidate.status].color,
                    background: EXAM_STATUS_META[focusedCandidate.status].bg,
                  }}
                >
                  {EXAM_STATUS_META[focusedCandidate.status].label}
                </span>
                <span className="lang-pill">{focusedCandidate.fullscreen ? 'Fullscreen ON' : 'Fullscreen OFF'}</span>
                <span className="lang-pill">{focusedCandidate.language}</span>
              </div>
              <div className="cls-topbar-right">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => candAction('extra_time', focusedCandidate.id, 300)}
                >
                  +5m Extra Time
                </button>
                {focusedCandidate.status === 'locked' ? (
                  <button
                    type="button"
                    className="btn primary sm"
                    onClick={() => candAction('unlock', focusedCandidate.id)}
                  >
                    <Unlock size={13} /> Unlock Workspace
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn sm danger-outline"
                    onClick={() => candAction('lock', focusedCandidate.id, undefined, 'Manual instructor lock')}
                  >
                    <Lock size={13} /> Lock Workspace
                  </button>
                )}
              </div>
            </div>

            <div className="cls-focus-grid" style={{ minHeight: 540 }}>
              {/* Left: Question Status & Timeline */}
              <div className="cls-panel">
                <h4 style={{ margin: 0 }}>Candidate Questions</h4>
                <div className="cls-q-strip">
                  {classroom?.questions.map((q) => {
                    const prob = findProblem(q.problemId);
                    const sub = focusedCandidate.submittedQuestions[q.problemId];
                    const ts = focusedCandidate.testSummaries[q.problemId];
                    return (
                      <div key={q.problemId} className={`cls-q-item ${sub ? 'submitted' : focusedCandidate.currentQuestionId === q.problemId ? 'current' : ''}`}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{prob.title}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                            {sub ? `Submitted ${sub.passedCount}/${sub.totalCount} (${sub.marksAwarded}m)` : ts ? `Tests ${ts.passedCount}/${ts.totalCount}` : `${q.marks} marks`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <h4 style={{ margin: '8px 0 0' }}>Activity Timeline</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                  {events
                    .filter((e) => e.candidateId === focusedCandidate.id)
                    .slice(0, 20)
                    .map((e) => (
                      <div key={e.id} className={`cls-alert-row ${e.priority}`} style={{ padding: '7px 10px', fontSize: 11.5 }}>
                        <div>
                          <div><strong>{e.summary}</strong></div>
                          <div style={{ color: 'var(--muted)' }}>{new Date(e.createdAt).toLocaleTimeString()}</div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Center: Read-Only Live Code Viewer */}
              <div className="cls-panel" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="editor-toolbar">
                  <div className="editor-toolbar-left">
                    <span className="lang-pill">Read-Only Live View</span>
                    <span style={{ fontSize: 12 }}>
                      {findProblem(focusedCandidate.currentQuestionId).title} — {focusedCandidate.language}
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                    Ln {focusedCandidate.cursorLine}, Col {focusedCandidate.cursorCol}
                  </span>
                </div>
                <div style={{ flex: 1, minHeight: 420 }}>
                  <CodeEditor
                    value={
                      focusedCandidate.drafts[`${focusedCandidate.currentQuestionId}:${focusedCandidate.language}`] ??
                      focusedCandidate.submittedQuestions[focusedCandidate.currentQuestionId]?.code ??
                      '// Candidate has not typed code for this question yet.'
                    }
                    language={focusedCandidate.language}
                    readOnly
                    onChange={() => {}}
                  />
                </div>
              </div>

              {/* Right: Private Chat & Manual Evaluation */}
              <div className="cls-panel">
                <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MessageSquare size={14} /> Private Chat (1-to-1)
                </h4>
                <div style={{ flex: 1, minHeight: 150, maxHeight: 210, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {focusChat.length === 0 ? (
                    <div className="notes-empty">No private messages with {focusedCandidate.displayName} yet.</div>
                  ) : (
                    focusChat.map((m) => (
                      <div key={m.id} className={`chat-bubble ${m.senderRole === 'host' ? 'interviewer' : 'candidate'}`}>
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
                    socketRef.current?.emit('cls:private_msg', { candidateId: focusedCandidate.id, text: chatInput });
                    setChatInput('');
                  }}
                >
                  <input className="input" placeholder="Private message..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
                  <button type="submit" className="btn primary sm"><Send size={13} /></button>
                </form>

                <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '6px 0' }} />
                <h4 style={{ margin: 0 }}>Individual Evaluation</h4>
                <div className="field-row">
                  <label className="field">
                    <span>Marks Override (max {focusedCandidate.maxScore})</span>
                    <input type="number" className="input mono" value={focusEvalMarks} onChange={(e) => setFocusEvalMarks(e.target.value)} placeholder={`Auto: ${focusedCandidate.totalScore}`} />
                  </label>
                  <label className="field">
                    <span>Status</span>
                    <select className="input" value={focusEvalStatus} onChange={(e) => setFocusEvalStatus(e.target.value as ClassroomCandidate['evaluationStatus'])}>
                      <option value="pending">Pending</option>
                      <option value="in_review">In Review</option>
                      <option value="completed">Completed</option>
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>Private Instructor Notes</span>
                  <textarea className="input" rows={2} value={focusEvalNotes} onChange={(e) => setFocusEvalNotes(e.target.value)} />
                </label>
                <label className="field">
                  <span>Candidate-Visible Feedback</span>
                  <textarea className="input" rows={2} value={focusEvalFeedback} onChange={(e) => setFocusEvalFeedback(e.target.value)} />
                </label>
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={() => {
                    socketRef.current?.emit('cls:host_evaluate', {
                      candidateId: focusedCandidate.id,
                      manualMarks: focusEvalMarks.trim() === '' ? null : Number(focusEvalMarks),
                      evaluationNotes: focusEvalNotes,
                      candidateFeedback: focusEvalFeedback,
                      evaluationStatus: focusEvalStatus,
                    });
                  }}
                >
                  Save Evaluation
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Live KPI Strip */}
            {stats && (
              <div className="cls-kpi-strip">
                <div className="cls-kpi"><strong>{stats.totalJoined}</strong><span>Joined</span></div>
                <div className="cls-kpi ok"><strong>{stats.online}</strong><span>Online</span></div>
                <div className="cls-kpi warn"><strong>{stats.waiting}</strong><span>Waiting</span></div>
                <div className="cls-kpi ok"><strong>{stats.fullscreenReady}</strong><span>Fullscreen Ready</span></div>
                <div className="cls-kpi danger"><strong>{stats.locked}</strong><span>Locked</span></div>
                <div className="cls-kpi warn"><strong>{stats.alertsOpen}</strong><span>Open Alerts</span></div>
                <div className="cls-kpi warn"><strong>{stats.helpOpen}</strong><span>Help Requests</span></div>
                <div className="cls-kpi"><strong>{stats.submitted}</strong><span>Submitted</span></div>
              </div>
            )}

            {/* Monitoring View Tabs */}
            <div className="cls-tabs">
              <button type="button" className={`cls-tab ${tab === 'table' ? 'active' : ''}`} onClick={() => setTab('table')}>
                <Users size={13} /> Table View ({filteredCandidates.length})
              </button>
              <button type="button" className={`cls-tab ${tab === 'grid' ? 'active' : ''}`} onClick={() => setTab('grid')}>
                Live Grid View
              </button>
              <button type="button" className={`cls-tab ${tab === 'waiting' ? 'active' : ''}`} onClick={() => setTab('waiting')}>
                Waiting Room ({waitingCandidates.length})
              </button>
              <button type="button" className={`cls-tab ${tab === 'alerts' ? 'active' : ''}`} onClick={() => setTab('alerts')}>
                <AlertTriangle size={13} /> Alerts &amp; Help ({openAlerts.length + openHelps.length})
              </button>
              <button type="button" className={`cls-tab ${tab === 'announcements' ? 'active' : ''}`} onClick={() => setTab('announcements')}>
                <Megaphone size={13} /> Announcements
              </button>
              <button type="button" className={`cls-tab ${tab === 'results' ? 'active' : ''}`} onClick={() => { setTab('results'); refreshSimilarity(); }}>
                Results &amp; Similarity
              </button>
            </div>

            {(tab === 'table' || tab === 'grid') && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Search name, roll number, language..." value={search} onChange={(e) => setSearch(e.target.value)} />
                <select className="input sm-select" style={{ maxWidth: 160 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All Statuses</option>
                  <option value="waiting">Waiting</option>
                  <option value="approved">Ready</option>
                  <option value="coding">Coding</option>
                  <option value="locked">Locked</option>
                  <option value="submitted_manual">Submitted</option>
                  <option value="submitted_auto">Auto-Submitted</option>
                </select>
                {tab === 'grid' && (
                  <div className="cls-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                    {([2, 3, 4] as const).map((n) => (
                      <button key={n} type="button" className={`cls-tab ${gridCols === n ? 'active' : ''}`} onClick={() => setGridCols(n)}>
                        {n}×{n}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'table' && (
              <div className="history-card">
                {filteredCandidates.length === 0 ? (
                  <div className="history-empty">No candidates have joined yet. Share code <strong>{code}</strong> or copy the invite link above.</div>
                ) : (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead>
                        <tr>
                          <th>Candidate</th>
                          <th>Roll / ID</th>
                          <th>Question &amp; Lang</th>
                          <th>Tests / Subs</th>
                          <th>Fullscreen</th>
                          <th>Alerts</th>
                          <th>Status</th>
                          <th>Score</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCandidates.map((c) => {
                          const sm = EXAM_STATUS_META[c.status];
                          const ts = c.testSummaries[c.currentQuestionId];
                          return (
                            <tr key={c.id} onClick={() => openCandidateFocus(c)}>
                              <td>
                                <div className="cell-title">
                                  {c.displayName} {c.online ? '🟢' : '⚪'}
                                  {c.unreadFromCandidate > 0 && <span className="cls-badge-count" style={{ marginLeft: 6 }}>{c.unreadFromCandidate}</span>}
                                </div>
                              </td>
                              <td className="mono">{c.rollNumber || c.registrationId || '—'}</td>
                              <td>
                                <div>{findProblem(c.currentQuestionId).title}</div>
                                <div className="cell-sub">{c.language}</div>
                              </td>
                              <td className="mono">
                                {ts ? `${ts.passedCount}/${ts.totalCount}` : '—'} • {Object.keys(c.submittedQuestions).length}/{classroom?.questionCount ?? 0} sub
                              </td>
                              <td>{c.fullscreen ? 'Yes' : 'No'}</td>
                              <td className="mono">{c.alertCount}</td>
                              <td><span className="verdict-pill" style={{ color: sm.color, background: sm.bg }}>{sm.label}</span></td>
                              <td className="mono">{c.totalScore}/{c.maxScore}</td>
                              <td onClick={(e) => e.stopPropagation()}>
                                {c.status === 'locked' ? (
                                  <button type="button" className="btn sm primary" onClick={() => candAction('unlock', c.id)}>Unlock</button>
                                ) : (
                                  <button type="button" className="btn sm" onClick={() => openCandidateFocus(c)}>Monitor</button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'grid' && (
              filteredCandidates.length === 0 ? (
                <div className="history-card"><div className="history-empty">No live candidate previews yet.</div></div>
              ) : (
                <div className={`cls-grid-view cols-${gridCols}`}>
                  {filteredCandidates.map((c) => {
                    const sm = EXAM_STATUS_META[c.status];
                    const codeText = c.drafts[`${c.currentQuestionId}:${c.language}`] ?? '// No code typed yet';
                    return (
                      <button key={c.id} type="button" className={`cls-preview-card ${c.status === 'locked' ? 'locked' : ''}`} onClick={() => openCandidateFocus(c)}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <strong style={{ fontSize: 13 }}>{c.displayName} {c.online ? '🟢' : '⚪'}</strong>
                          <span className="verdict-pill" style={{ color: sm.color, background: sm.bg, fontSize: 10 }}>{sm.label}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>{findProblem(c.currentQuestionId).title}</span>
                          <span className="mono">{c.language}</span>
                        </div>
                        <pre className="cls-code-mini">{codeText}</pre>
                        <div style={{ fontSize: 11, display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                          <span>{c.fullscreen ? 'FS ON' : 'FS OFF'} • Alerts: {c.alertCount}</span>
                          <span className="mono">{c.totalScore}/{c.maxScore}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            )}

            {tab === 'waiting' && (
              <div className="history-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <strong>Waiting Room ({waitingCandidates.length})</strong>
                  {waitingCandidates.length > 0 && (
                    <button type="button" className="btn primary sm" onClick={() => candAction('approve_all')}>
                      Approve All Eligible
                    </button>
                  )}
                </div>
                {waitingCandidates.length === 0 ? (
                  <div className="history-empty">No candidates waiting for approval.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {waitingCandidates.map((c) => (
                      <div key={c.id} className="cls-alert-row info">
                        <div>
                          <strong>{c.displayName}</strong> {c.rollNumber && <span className="lang-pill">Roll: {c.rollNumber}</span>}
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                            Fullscreen: {c.fullscreen ? 'Ready' : 'Not yet'} • Rules Acknowledged: {c.rulesAcknowledged ? 'Yes' : 'No'}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="button" className="btn primary sm" onClick={() => candAction('approve', c.id)}>Approve</button>
                          <button type="button" className="btn sm danger-outline" onClick={() => candAction('remove', c.id)}>Remove</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'alerts' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {openHelps.length > 0 && (
                  <div className="history-card" style={{ padding: 14 }}>
                    <h4 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Hand size={14} /> Raise Hand Queue ({openHelps.length})
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {openHelps.map((h) => (
                        <div key={h.id} className="cls-alert-row attention">
                          <div>
                            <strong>{h.candidateName}</strong> <span className="lang-pill">{h.category}</span>
                            {h.message && <div style={{ fontSize: 12, marginTop: 4 }}>{h.message}</div>}
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn sm" onClick={() => {
                              const c = candidates.find((x) => x.id === h.candidateId);
                              if (c) openCandidateFocus(c);
                            }}>View</button>
                            <button type="button" className="btn primary sm" onClick={() => socketRef.current?.emit('cls:host_help_update', { helpId: h.id, status: 'resolved' })}>Resolve</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="history-card" style={{ padding: 14 }}>
                  <h4 style={{ margin: '0 0 10px' }}>Real Activity &amp; Monitoring Log ({events.length})</h4>
                  {events.length === 0 ? (
                    <div className="history-empty">No examination events recorded yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {events.slice(0, 60).map((e) => (
                        <div key={e.id} className={`cls-alert-row ${e.priority}`}>
                          <div>
                            <strong>{e.summary}</strong>
                            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                              {new Date(e.createdAt).toLocaleTimeString()} • Remaining: {formatClock(e.remainingSec)} {e.resolved ? '• Resolved' : ''}
                            </div>
                            {e.details && <div style={{ fontSize: 12, marginTop: 3 }}>{e.details}</div>}
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn sm" onClick={() => {
                              const c = candidates.find((x) => x.id === e.candidateId);
                              if (c) openCandidateFocus(c);
                            }}>View</button>
                            {!e.resolved && (e.priority === 'attention' || e.priority === 'high') && (
                              <button type="button" className="btn sm primary" onClick={() => socketRef.current?.emit('cls:host_resolve_event', { eventId: e.id, note: 'Reviewed by instructor' })}>
                                Dismiss / Resolve
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'announcements' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <form
                  className="history-card"
                  style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!annText.trim()) return;
                    socketRef.current?.emit('cls:host_announcement', { text: annText, kind: annKind, audience: 'all' });
                    setAnnText('');
                  }}
                >
                  <strong>Broadcast Announcement to All Candidates</strong>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <select className="input sm-select" style={{ maxWidth: 160 }} value={annKind} onChange={(e) => setAnnKind(e.target.value as ClassroomAnnouncement['kind'])}>
                      <option value="info">Info</option>
                      <option value="reminder">Time Reminder</option>
                      <option value="instruction">Instruction</option>
                      <option value="correction">Question Correction</option>
                      <option value="emergency">Emergency</option>
                    </select>
                    <input className="input" style={{ flex: 1 }} placeholder="e.g. Only 15 minutes remaining. Please submit soon." value={annText} onChange={(e) => setAnnText(e.target.value)} />
                    <button type="submit" className="btn primary"><Send size={13} /> Broadcast</button>
                  </div>
                </form>
                <div className="history-card" style={{ padding: 16 }}>
                  {announcements.length === 0 ? (
                    <div className="history-empty">No announcements sent yet.</div>
                  ) : (
                    announcements.map((a) => (
                      <div key={a.id} className="cls-alert-row info" style={{ marginBottom: 8 }}>
                        <div>
                          <span className="lang-pill" style={{ marginRight: 6 }}>{a.kind}</span>
                          <strong>{a.text}</strong>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{a.senderName} • {new Date(a.createdAt).toLocaleTimeString()}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'results' && (
              <div className="history-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong>Code Similarity Review Indicators (Human Review Required)</strong>
                  <button type="button" className="btn sm" onClick={refreshSimilarity}>Refresh Check</button>
                </div>
                {similarity.length === 0 ? (
                  <div className="history-empty">No high-overlap solution pairs detected yet (threshold: 55% Jaccard token overlap).</div>
                ) : (
                  similarity.map((p, i) => (
                    <div key={i} className="cls-alert-row attention">
                      <div>
                        <strong>{p.candidateAName} ↔ {p.candidateBName}</strong>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {findProblem(p.problemId).title} ({p.language}) — {p.similarityPct}% token overlap. {p.note}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      <ConfirmDialog
        open={confirmEnd}
        title="End Examination for Everyone?"
        message="All remaining active candidates will have their latest saved code automatically finalized and submitted. This cannot be undone."
        confirmLabel="End & Auto-Submit All"
        danger
        onConfirm={() => {
          setConfirmEnd(false);
          hostControl('end');
        }}
        onCancel={() => setConfirmEnd(false)}
      />

      {readinessWarning && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setReadinessWarning(null)}>
          <div className="modal-card auth-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Fullscreen Readiness Check</h3>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--muted)' }}>
              {readinessWarning.error}
            </p>
            <div className="cls-kpi-strip" style={{ marginBottom: 14 }}>
              <div className="cls-kpi ok"><strong>{readinessWarning.readyCount}</strong><span>Fullscreen Ready</span></div>
              <div className="cls-kpi warn"><strong>{readinessWarning.notReadyCount}</strong><span>Need Fullscreen</span></div>
              <div className="cls-kpi"><strong>{readinessWarning.waitingCount}</strong><span>Waiting Approval</span></div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  socketRef.current?.emit('cls:host_announcement', {
                    text: 'Please enter Fullscreen mode now so the proctored examination can start.',
                    kind: 'instruction',
                    audience: 'all',
                  });
                  setReadinessWarning(null);
                }}
              >
                Send Fullscreen Reminder
              </button>
              <button type="button" className="btn sm" onClick={() => setReadinessWarning(null)}>
                Wait for Everyone
              </button>
              <button
                type="button"
                className="btn primary sm"
                onClick={() => {
                  setReadinessWarning(null);
                  hostControl('start', undefined, true);
                }}
              >
                Start for Ready Candidates
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
