import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Lock,
  Play,
  Plus,
  QrCode,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Unlock,
  Upload,
} from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';
import type {
  AssessmentParticipantPublic,
  AssessmentPrivateMessage,
  AssessmentPublicInfo,
  LeaderboardEntry,
} from '../../shared/assessmentTypes';
import type { ThemeMode } from '../App';
import { getAsmtHostKey } from './AssessmentHubView';
import { CodeEditor } from './CodeEditor';
import { ConfirmDialog } from './ConfirmDialog';
import { MarkdownText } from './MarkdownText';
import { ThemeToggle } from './ThemeToggle';

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

interface AssessmentHostViewProps {
  code: string;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
}

export const AssessmentHostView: React.FC<AssessmentHostViewProps> = ({
  code,
  theme,
  onCycleTheme,
  onBack,
}) => {
  const sockRef = useRef<Socket | null>(null);
  const clockOffsetRef = useRef(0);
  const [asmt, setAsmt] = useState<AssessmentPublicInfo | null>(null);
  const [participants, setParticipants] = useState<AssessmentParticipantPublic[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'lobby' | 'monitor' | 'grid' | 'leaderboard' | 'analytics' | 'invites' | 'similarity'>('lobby');
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [invites, setInvites] = useState<Array<{ id: string; displayName: string; email: string; rollNo: string; createdAt: string; joined: boolean }>>([]);
  const [csvInput, setCsvInput] = useState('');
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);
  const [simPairs, setSimPairs] = useState<Array<{ questionId: string; questionTitle: string; aName: string; bName: string; aLang: string; bLang: string; aCode: string; bCode: string; similarityPct: number }>>([]);
  const [simBusy, setSimBusy] = useState(false);
  const [diffPair, setDiffPair] = useState<{ questionTitle: string; aName: string; bName: string; aLang: string; bLang: string; aCode: string; bCode: string; similarityPct: number } | null>(null);
  const [lobbyAddPid, setLobbyAddPid] = useState(PROBLEM_BANK[0].id);
  const [nowMs, setNowMs] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed' | 'locked'>('all');

  // Focused candidate review
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusQIdx, setFocusQIdx] = useState(0);
  const [chat, setChat] = useState<AssessmentPrivateMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [batchAiBusy, setBatchAiBusy] = useState(false);
  const [batchAiMsg, setBatchAiMsg] = useState<string | null>(null);
  const [overrideMarks, setOverrideMarks] = useState('');
  const [overrideNote, setOverrideNote] = useState('');
  const [annText, setAnnText] = useState('');
  const [helpAlerts, setHelpAlerts] = useState<Array<{ participantId: string; displayName: string; text: string; createdAt: string }>>([]);
  const hostKey = getAsmtHostKey(code) ?? '';

  const [lobbyMsg, setLobbyMsg] = useState<string | null>(null);
  const [schedInput, setSchedInput] = useState('');
  const [schedAutoStart, setSchedAutoStart] = useState(false);
  const [schedBusy, setSchedBusy] = useState(false);

  const toLocalDateTimeInput = (iso: string | null | undefined) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  useEffect(() => {
    if (!asmt) return;
    setSchedInput(toLocalDateTimeInput(asmt.scheduledStartAt));
    setSchedAutoStart(Boolean(asmt.settings?.autoStart));
  }, [asmt?.scheduledStartAt, asmt?.settings?.autoStart]);

  const patchSchedule = async (payload: Record<string, unknown>, successMsg: string) => {
    setSchedBusy(true);
    setLobbyMsg(null);
    try {
      const res = await fetch(`/api/assessments/${code}/schedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(hostKey ? { 'x-host-key': hostKey } : {}) },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not update schedule.');
      setAsmt(d.assessment);
      setLobbyMsg(successMsg);
    } catch (e) {
      setLobbyMsg(e instanceof Error ? e.message : 'Schedule update failed.');
    } finally {
      setSchedBusy(false);
    }
  };

  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, []);

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'], withCredentials: true });
    sockRef.current = socket;

    const join = () => {
      socket.emit(
        'asmt:join_host',
        { code, hostKey },
        (res: {
          ok: boolean;
          error?: string;
          assessment?: AssessmentPublicInfo;
          participants?: AssessmentParticipantPublic[];
          leaderboard?: LeaderboardEntry[];
        }) => {
          if (!res?.ok || !res.assessment) {
            setErr(res?.error || 'Unauthorized host access.');
            return;
          }
          clockOffsetRef.current = res.assessment.serverNow - Date.now();
          setAsmt(res.assessment);
          setParticipants(res.participants ?? []);
          setLeaderboard(res.leaderboard ?? []);
          if (res.assessment.status === 'active') setTab('monitor');
          if (res.assessment.status === 'ended') setTab('leaderboard');
        }
      );
    };

    socket.on('connect', join);
    socket.on('asmt:host_state', (d: { assessment: AssessmentPublicInfo; participants: AssessmentParticipantPublic[]; leaderboard: LeaderboardEntry[] }) => {
      clockOffsetRef.current = d.assessment.serverNow - Date.now();
      setAsmt(d.assessment);
      setParticipants(d.participants);
      setLeaderboard(d.leaderboard);
    });
    socket.on('asmt:host_part_update', (p: AssessmentParticipantPublic) => {
      setParticipants((prev) => prev.map((x) => (x.id === p.id ? p : x)));
    });
    socket.on('asmt:countdown', (d: { assessment: AssessmentPublicInfo }) => {
      clockOffsetRef.current = d.assessment.serverNow - Date.now();
      setAsmt(d.assessment);
    });
    socket.on('asmt:assessment_ended', (d: { assessment: AssessmentPublicInfo }) => {
      setAsmt(d.assessment);
      setTab('leaderboard');
    });
    socket.on('asmt:private_msg', (m: AssessmentPrivateMessage) => {
      setChat((prev) => (prev.length > 0 && prev[0].participantId !== m.participantId ? prev : [...prev, m]));
    });
    socket.on('asmt:help', (h: { participantId: string; displayName: string; text: string; createdAt: string }) => {
      setHelpAlerts((prev) => [h, ...prev].slice(0, 20));
    });

    return () => {
      socket.disconnect();
    };
  }, [code, hostKey]);

  const focused = useMemo(() => participants.find((p) => p.id === focusId) ?? null, [participants, focusId]);
  const focusedAttempt = focused?.attempts?.[focusQIdx] ?? focused?.attempts?.[0] ?? null;

  const openFocus = (p: AssessmentParticipantPublic) => {
    setFocusId(p.id);
    setFocusQIdx(Math.min(p.currentQuestionIndex, Math.max(0, (p.attempts?.length ?? 1) - 1)));
    setAiErr(null);
    setChat([]);
    sockRef.current?.emit('asmt:host_chat_fetch', { participantId: p.id }, (r: { ok?: boolean; messages?: AssessmentPrivateMessage[] }) => {
      if (r?.ok && r.messages) setChat(r.messages);
    });
  };

  const runAiEval = async () => {
    if (!focused || !focusedAttempt) return;
    setAiBusy(true);
    setAiErr(null);
    try {
      const res = await fetch(`/api/assessments/${code}/participants/${focused.id}/ai-eval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(hostKey ? { 'x-host-key': hostKey } : {}) },
        credentials: 'include',
        body: JSON.stringify({ questionId: focusedAttempt.questionId }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'AI evaluation unavailable.');
    } catch (e) {
      setAiErr(e instanceof Error ? e.message : 'AI evaluation failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const downloadCsv = async () => {
    const res = await fetch(`/api/assessments/${code}/export/csv`, {
      credentials: 'include',
      headers: hostKey ? { 'x-host-key': hostKey } : undefined,
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assessment-${code}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (err) {
    return (
      <div className="cls-shell">
        <header className="cls-topbar"><button type="button" className="btn sm" onClick={onBack}><ArrowLeft size={14} /> Assessments</button></header>
        <div className="cls-gate-wrap"><div className="cls-gate-card"><h2>Access Denied</h2><p>{err}</p></div></div>
      </div>
    );
  }

  const inviteUrl = `${window.location.origin}/#/assessments/${code}`;
  const readyCount = participants.filter((p) => p.ready).length;
  const filteredParts = participants.filter((p) => (filter === 'all' ? true : p.status === filter));

  return (
    <div className="cls-shell">
      <header className="cls-topbar">
        <div className="cls-topbar-left">
          <button type="button" className="btn sm" onClick={onBack}><ArrowLeft size={13} /> Assessments</button>
          <strong>{asmt?.title ?? 'Loading...'}</strong>
          <span className="cls-code-badge">{code}</span>
          <span className={`cls-status-pill ${asmt?.status === 'active' ? 'active' : asmt?.status === 'ended' ? 'ended' : ''}`}>{asmt?.status ?? 'lobby'}</span>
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
            onClick={async () => {
              setQrOpen(true);
              try {
                const url = await QRCode.toDataURL(inviteUrl, { width: 260, margin: 2 });
                setQrDataUrl(url);
              } catch {
                setQrDataUrl('');
              }
            }}
          >
            <QrCode size={13} /> QR
          </button>
          {(asmt?.status === 'lobby' || asmt?.status === 'draft') && (
            <>
              <button
                type="button"
                className="btn sm danger-outline"
                onClick={async () => {
                  const res = await fetch(`/api/assessments/${code}/schedule`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', ...(hostKey ? { 'x-host-key': hostKey } : {}) },
                    credentials: 'include',
                    body: JSON.stringify({ status: 'cancelled' }),
                  });
                  if (res.ok) {
                    const d = await res.json();
                    setAsmt(d.assessment);
                  }
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn primary sm"
                onClick={() => sockRef.current?.emit('asmt:host_start', {})}
              >
                <Play size={12} /> Start Round (3-2-1)
              </button>
            </>
          )}
          {asmt?.status === 'active' && (
            <button type="button" className="btn sm danger-outline" onClick={() => setConfirmEnd(true)}>
              <Square size={12} /> End Assessment
            </button>
          )}
          <button type="button" className="btn sm" onClick={downloadCsv}><Download size={13} /> CSV</button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className="cls-main" style={{ paddingTop: 18 }}>
        {focused ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="cls-topbar" style={{ borderRadius: 12, border: '1px solid var(--border)' }}>
              <div className="cls-topbar-left">
                <button type="button" className="btn sm" onClick={() => setFocusId(null)}><ArrowLeft size={13} /> All Candidates</button>
                <strong>{focused.displayName}</strong>
                <span className="lang-pill">{focused.status}</span>
                <span className="mono">{focused.totalScore}/{focused.maxScore} marks</span>
              </div>
              <div className="cls-topbar-right">
                {focused.status === 'locked' ? (
                  <button type="button" className="btn primary sm" onClick={() => sockRef.current?.emit('asmt:host_action', { action: 'unlock', participantId: focused.id })}><Unlock size={13} /> Unlock</button>
                ) : focused.status === 'active' ? (
                  <button type="button" className="btn sm danger-outline" onClick={() => sockRef.current?.emit('asmt:host_action', { action: 'lock', participantId: focused.id })}><Lock size={13} /> Lock</button>
                ) : null}
              </div>
            </div>

            <div className="cls-focus-grid" style={{ minHeight: 540 }}>
              <div className="cls-panel">
                <h4 style={{ margin: 0 }}>Questions</h4>
                <div className="cls-q-strip">
                  {(focused.attempts ?? []).map((at, idx) => (
                    <button key={at.questionId} type="button" className={`cls-q-item ${focusQIdx === idx ? 'current' : at.status === 'submitted' ? 'submitted' : ''}`} onClick={() => setFocusQIdx(idx)}>
                      <div>
                        <strong>Q{idx + 1}: {at.title}</strong>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>{at.status} • {at.manualOverrideMarks ?? at.marksAwarded}/{at.marks}m</div>
                      </div>
                    </button>
                  ))}
                </div>
                {focusedAttempt && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                    <h4 style={{ margin: 0 }}>Score Override &amp; Feedback</h4>
                    <input type="number" className="input mono" placeholder={`Marks (max ${focusedAttempt.marks})`} value={overrideMarks} onChange={(e) => setOverrideMarks(e.target.value)} />
                    <textarea className="input" rows={2} placeholder="Feedback for candidate..." value={overrideNote} onChange={(e) => setOverrideNote(e.target.value)} />
                    <button
                      type="button"
                      className="btn primary sm"
                      onClick={() => {
                        sockRef.current?.emit('asmt:host_action', {
                          action: 'override_marks',
                          participantId: focused.id,
                          questionId: focusedAttempt.questionId,
                          marks: overrideMarks === '' ? undefined : Number(overrideMarks),
                          feedback: overrideNote,
                        });
                      }}
                    >
                      Save Score / Feedback
                    </button>
                  </div>
                )}
              </div>

              <div className="cls-panel" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="editor-toolbar">
                  <div className="editor-toolbar-left">
                    <span className="lang-pill">Read-Only Code</span>
                    <span style={{ fontSize: 12 }}>{focusedAttempt?.title} ({focusedAttempt?.language})</span>
                  </div>
                  <span className="mono" style={{ fontSize: 11 }}>
                    Tests: {focusedAttempt?.passedCount ?? 0}/{focusedAttempt?.totalCount ?? 0} • Runs: {focusedAttempt?.runCount ?? 0}
                  </span>
                </div>
                <div style={{ flex: 1, minHeight: 320 }}>
                  <CodeEditor value={focusedAttempt?.code || '// No code submitted'} language={focusedAttempt?.language ?? 'javascript'} readOnly onChange={() => {}} />
                </div>
                <div style={{ padding: 12, borderTop: '1px solid var(--border)', maxHeight: 220, overflowY: 'auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong>AI Code Evaluation</strong>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        fetch(`/api/assessments/${code}/participants/${focused.id}/reeval`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', ...(hostKey ? { 'x-host-key': hostKey } : {}) },
                          credentials: 'include',
                          body: JSON.stringify({ questionId: focusedAttempt?.questionId }),
                        }).catch(() => {});
                      }}
                    >
                      Re-evaluate
                    </button>
                    <button type="button" className="btn sm primary" disabled={aiBusy} onClick={runAiEval}>
                      <Sparkles size={12} /> {aiBusy ? 'Analyzing...' : 'Run AI Review'}
                    </button>
                      {focusedAttempt?.aiFeedback && !focusedAttempt.aiApproved && (
                        <button type="button" className="btn sm" onClick={() => sockRef.current?.emit('asmt:host_action', { action: 'approve_ai', participantId: focused.id, questionId: focusedAttempt.questionId })}>
                          Approve for Candidate
                        </button>
                      )}
                    </div>
                  </div>
                  {aiErr && <div className="form-error">{aiErr}</div>}
                  {focusedAttempt?.aiFeedback ? (
                    <MarkdownText text={focusedAttempt.aiFeedback} />
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>Click Run AI Review to evaluate this frozen submission independently.</div>
                  )}
                </div>
              </div>

              <div className="cls-panel">
                <h4 style={{ margin: 0 }}>Private Chat (1-to-1)</h4>
                <div style={{ flex: 1, minHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {chat.length === 0 ? (
                    <div className="notes-empty">No messages with {focused.displayName} yet.</div>
                  ) : (
                    chat.map((m) => (
                      <div key={m.id} className={`chat-bubble ${m.senderRole === 'host' ? 'interviewer' : 'candidate'}`}>
                        <div className="chat-meta"><strong>{m.senderName}</strong><span>{new Date(m.createdAt).toLocaleTimeString()}</span></div>
                        <div className="chat-text">{m.text}</div>
                      </div>
                    ))
                  )}
                </div>
                <form className="chat-form" onSubmit={(e) => { e.preventDefault(); if (!chatInput.trim()) return; sockRef.current?.emit('asmt:private_msg', { participantId: focused.id, text: chatInput }); setChatInput(''); }}>
                  <input className="input" placeholder="Private message..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
                  <button type="submit" className="btn primary sm"><Send size={13} /></button>
                </form>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="cls-kpi-strip">
              <div className="cls-kpi"><strong>{asmt ? `${participants.length}/${asmt.settings.maxCandidates}` : '—'}</strong><span>Joined</span></div>
              <div className="cls-kpi ok"><strong>{asmt ? `${readyCount}/${participants.length}` : '—'}</strong><span>Ready</span></div>
              <div className="cls-kpi"><strong>{asmt ? asmt.questionCount : '—'}</strong><span>Questions</span></div>
              <div className="cls-kpi"><strong>{asmt ? `${asmt.totalMaxDurationMin} min` : '—'}</strong><span>Max Duration</span></div>
              <div className="cls-kpi"><strong>{asmt ? `${asmt.totalMarks} marks` : '—'}</strong><span>Total Marks</span></div>
              <div className="cls-kpi ok"><strong>{asmt ? participants.filter((p) => p.status === 'completed').length : '—'}</strong><span>Completed</span></div>
            </div>

            <div className="cls-tabs">
              <button type="button" className={`cls-tab ${tab === 'lobby' ? 'active' : ''}`} onClick={() => setTab('lobby')}>Waiting Lobby ({participants.length})</button>
              <button type="button" className={`cls-tab ${tab === 'monitor' ? 'active' : ''}`} onClick={() => setTab('monitor')}>Live Monitor</button>
              <button type="button" className={`cls-tab ${tab === 'grid' ? 'active' : ''}`} onClick={() => setTab('grid')}>Grid View</button>
              <button type="button" className={`cls-tab ${tab === 'leaderboard' ? 'active' : ''}`} onClick={() => setTab('leaderboard')}><Trophy size={13} /> Leaderboard</button>
              <button type="button" className={`cls-tab ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>Analytics</button>
              <button
                type="button"
                className={`cls-tab ${tab === 'invites' ? 'active' : ''}`}
                onClick={async () => {
                  setTab('invites');
                  const res = await fetch(`/api/assessments/${code}/invites`, {
                    credentials: 'include',
                    headers: hostKey ? { 'x-host-key': hostKey } : undefined,
                  });
                  if (res.ok) {
                    const d = await res.json();
                    setInvites(d.invites ?? []);
                  }
                }}
              >
                <Upload size={13} /> Invites CSV
              </button>
              <button
                type="button"
                className={`cls-tab ${tab === 'similarity' ? 'active' : ''}`}
                onClick={async () => {
                  setTab('similarity');
                  setSimBusy(true);
                  try {
                    const res = await fetch(`/api/assessments/${code}/similarity`, {
                      credentials: 'include',
                      headers: hostKey ? { 'x-host-key': hostKey } : undefined,
                    });
                    if (res.ok) {
                      const d = await res.json();
                      setSimPairs(d.pairs ?? []);
                    }
                  } finally {
                    setSimBusy(false);
                  }
                }}
              >
                <ShieldAlert size={13} /> Similarity
              </button>
            </div>

            {tab === 'lobby' && (
              <>
              {(asmt?.status === 'draft' || asmt?.status === 'lobby') && (
                <div className="history-card" style={{ padding: 14, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="cls-status-pill">{asmt.status === 'draft' ? 'DRAFT' : asmt.scheduledStartAt ? 'SCHEDULED' : 'LOBBY OPEN'}</span>
                    <input
                      type="datetime-local"
                      className="input"
                      style={{ width: 'auto' }}
                      value={schedInput}
                      onChange={(e) => setSchedInput(e.target.value)}
                      aria-label="Scheduled start date and time"
                    />
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                      <input
                        type="checkbox"
                        checked={schedAutoStart}
                        onChange={(e) => setSchedAutoStart(e.target.checked)}
                      />
                      Auto-start
                    </label>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={schedBusy}
                      onClick={() =>
                        patchSchedule(
                          {
                            scheduledStartAt: schedInput ? new Date(schedInput).toISOString() : null,
                            autoStart: schedAutoStart,
                            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
                          },
                          schedInput ? 'Schedule updated.' : 'Schedule cleared (manual start).'
                        )
                      }
                    >
                      Save Schedule
                    </button>
                    {asmt.status === 'draft' && (
                      <button
                        type="button"
                        className="btn primary sm"
                        disabled={schedBusy}
                        onClick={() => patchSchedule({ publish: true }, 'Draft published to Waiting Lobby.')}
                      >
                        Publish Draft
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="asmt-lobby-grid">
                <div className="history-card" style={{ padding: 16 }}>
                  <h3 style={{ margin: '0 0 10px' }}>Joined Candidates ({participants.length})</h3>
                  {participants.length === 0 ? (
                    <div className="history-empty">Share invite link or code <strong>{code}</strong> to gather candidates here before starting.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {participants.map((p, i) => (
                        <div key={p.id} className="asmt-roster-row">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="asmt-avatar">{p.displayName.slice(0, 2).toUpperCase()}</span>
                            <div>
                              <strong>{String(i + 1).padStart(2, '0')}. {p.displayName}</strong>
                              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.online ? 'Connected' : 'Disconnected'} • {p.fullscreen ? 'Fullscreen ON' : 'FS OFF'}</div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className={`cls-status-pill ${p.ready ? 'active' : ''}`}>{p.ready ? 'Ready' : 'Waiting'}</span>
                            {!p.approved && (
                              <button type="button" className="btn sm primary" onClick={() => sockRef.current?.emit('asmt:host_action', { action: 'approve', participantId: p.id })}>Approve</button>
                            )}
                            <button type="button" className="btn sm danger-outline" onClick={() => sockRef.current?.emit('asmt:host_action', { action: 'remove', participantId: p.id })}>Remove</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="history-card" style={{ padding: 16 }}>
                  <h3 style={{ margin: '0 0 10px' }}>Assessment Questions ({asmt?.questionCount ?? 0})</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {(asmt?.questions ?? []).map((q, idx) => (
                      <div key={q.id} className="asmt-roster-row" style={{ flexWrap: 'wrap' }}>
                        <div><strong>Q{idx + 1}. {q.title}</strong><div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{q.difficulty}</div></div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="number"
                            className="input mono"
                            style={{ width: 56, padding: '2px 5px', fontSize: 12 }}
                            min={1}
                            max={180}
                            value={q.timeLimitMin}
                            title="Minutes"
                            onChange={(e) => {
                              const nextQs = (asmt?.questions ?? []).map((x, i) => (i === idx ? { ...x, timeLimitMin: Math.max(1, Number(e.target.value) || 20) } : x));
                              sockRef.current?.emit('asmt:host_update_config', { questions: nextQs }, () => setLobbyMsg('Updated question timer in lobby.'));
                            }}
                          />
                          <span style={{ fontSize: 11 }}>m</span>
                          <input
                            type="number"
                            className="input mono"
                            style={{ width: 56, padding: '2px 5px', fontSize: 12 }}
                            min={1}
                            max={200}
                            value={q.marks}
                            title="Marks"
                            onChange={(e) => {
                              const nextQs = (asmt?.questions ?? []).map((x, i) => (i === idx ? { ...x, marks: Math.max(1, Number(e.target.value) || 20) } : x));
                              sockRef.current?.emit('asmt:host_update_config', { questions: nextQs }, () => setLobbyMsg('Updated question marks in lobby.'));
                            }}
                          />
                          <span style={{ fontSize: 11 }}>pts</span>
                          {asmt?.status === 'lobby' && (asmt.questions?.length ?? 0) > 1 && (
                            <button
                              type="button"
                              className="icon-pill danger"
                              title="Remove question from lobby"
                              onClick={() => {
                                const nextQs = (asmt.questions ?? []).filter((_, i) => i !== idx);
                                sockRef.current?.emit('asmt:host_update_config', { questions: nextQs }, () => setLobbyMsg('Removed question from assessment.'));
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {asmt?.status === 'lobby' && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                      <select className="input sm-select" style={{ flex: 1 }} value={lobbyAddPid} onChange={(e) => setLobbyAddPid(e.target.value)}>
                        {PROBLEM_BANK.map((p) => (
                          <option key={p.id} value={p.id}>[{p.difficulty}] {p.title}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          const p = PROBLEM_BANK.find((x) => x.id === lobbyAddPid);
                          if (!p) return;
                          const nextQs = [
                            ...(asmt.questions ?? []),
                            { id: `q-${Date.now().toString(36)}`, problemId: p.id, title: p.title, difficulty: p.difficulty, timeLimitMin: p.timeLimitMin, marks: 20 },
                          ];
                          sockRef.current?.emit('asmt:host_update_config', { questions: nextQs }, () => setLobbyMsg(`Added "${p.title}" to assessment.`));
                        }}
                      >
                        <Plus size={12} /> Add
                      </button>
                    </div>
                  )}
                  {lobbyMsg && <div className="form-hint" style={{ marginTop: 8 }}>{lobbyMsg}</div>}
                  <form
                    style={{ display: 'flex', gap: 6, marginTop: 12 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!annText.trim()) return;
                      sockRef.current?.emit('asmt:host_announcement', { text: annText });
                      setAnnText('');
                      setLobbyMsg('Announcement broadcast to all candidates.');
                    }}
                  >
                    <input className="input" style={{ flex: 1 }} placeholder="Send lobby announcement..." value={annText} onChange={(e) => setAnnText(e.target.value)} />
                    <button type="submit" className="btn sm primary"><Send size={12} /> Broadcast</button>
                  </form>
                </div>
              </div>
              </>
            )}

            {tab === 'monitor' && (
              <>
                {helpAlerts.length > 0 && (
                  <div className="cls-alert-row attention">
                    <strong>Raise Hand ({helpAlerts.length}):</strong>{' '}
                    <span>{helpAlerts[0].displayName} — {helpAlerts[0].text}</span>
                    <button type="button" className="btn sm" onClick={() => setHelpAlerts([])}>Clear</button>
                  </div>
                )}
                <div className="cls-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                  {(['all', 'active', 'completed', 'locked'] as const).map((f) => (
                    <button key={f} type="button" className={`cls-tab ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)} style={{ textTransform: 'capitalize' }}>{f}</button>
                  ))}
                </div>
                <div className="history-card">
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead><tr><th>Candidate</th><th>Question</th><th>Remaining</th><th>Done / Skip / T.O.</th><th>Alerts</th><th>Score</th><th>Status</th></tr></thead>
                      <tbody>
                        {filteredParts.map((p) => {
                          const rem = p.currentQuestionDeadlineAt
                            ? Math.max(0, Math.round((p.currentQuestionDeadlineAt - (nowMs + clockOffsetRef.current)) / 1000))
                            : 0;
                          return (
                            <tr key={p.id} onClick={() => openFocus(p)}>
                              <td><div className="cell-title">{p.displayName} {p.online ? '🟢' : '⚪'} {p.unreadFromCandidate > 0 && <span className="cls-badge-count">{p.unreadFromCandidate}</span>}</div></td>
                              <td>{p.status === 'completed' ? 'Finished' : `Q${p.currentQuestionIndex + 1}/${asmt?.questionCount ?? 0}: ${p.currentQuestionTitle}`}</td>
                              <td className="mono">{p.status === 'active' ? fmt(rem) : '—'}</td>
                              <td className="mono">{p.completedCount} / {p.skippedCount} / {p.timedOutCount}</td>
                              <td className="mono">{p.alertCount}</td>
                              <td className="mono">{p.totalScore}/{p.maxScore}</td>
                              <td><span className={`cls-status-pill ${p.status === 'active' ? 'active' : p.status === 'locked' ? 'ended' : ''}`}>{p.status}</span></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {tab === 'grid' && (
              participants.length === 0 ? (
                <div className="history-card"><div className="history-empty">No candidates joined yet.</div></div>
              ) : (
                <div className="cls-grid-view cols-3">
                  {participants.map((p) => {
                    const curAt = p.attempts?.[p.currentQuestionIndex];
                    const rem = p.currentQuestionDeadlineAt
                      ? Math.max(0, Math.round((p.currentQuestionDeadlineAt - (nowMs + clockOffsetRef.current)) / 1000))
                      : 0;
                    return (
                      <button key={p.id} type="button" className={`cls-preview-card ${p.status === 'locked' ? 'locked' : ''}`} onClick={() => openFocus(p)}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: 13 }}>{p.displayName} {p.online ? '🟢' : '⚪'}</strong>
                          <span className="lang-pill">{p.status}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>{p.status === 'completed' ? 'Finished' : `Q${p.currentQuestionIndex + 1}/${asmt?.questionCount ?? 0}: ${p.currentQuestionTitle}`}</span>
                          <span className="mono">{p.status === 'active' ? fmt(rem) : '—'}</span>
                        </div>
                        <pre className="cls-code-mini">{curAt?.code || '// No code typed yet'}</pre>
                        <div style={{ fontSize: 11, color: 'var(--muted)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>Done: {p.completedCount} • Skip: {p.skippedCount}</span>
                          <span className="mono">{p.totalScore}/{p.maxScore}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            )}

            {tab === 'analytics' && (() => {
              const scores = participants.map((p) => p.totalScore).sort((a, b) => a - b);
              const avg = scores.length ? Math.round((scores.reduce((s, x) => s + x, 0) / scores.length) * 100) / 100 : 0;
              const hi = scores.length ? scores[scores.length - 1] : 0;
              const lo = scores.length ? scores[0] : 0;
              const mid = scores.length
                ? scores.length % 2 === 1
                  ? scores[(scores.length - 1) / 2]
                  : Math.round(((scores[scores.length / 2 - 1] + scores[scores.length / 2]) / 2) * 100) / 100
                : 0;
              const compPct = participants.length
                ? Math.round((participants.filter((p) => p.status === 'completed').length / participants.length) * 100)
                : 0;
              const buckets = [0, 0, 0, 0];
              for (const p of participants) {
                const pct = p.maxScore > 0 ? (p.totalScore / p.maxScore) * 100 : 0;
                const idx = pct >= 75 ? 3 : pct >= 50 ? 2 : pct >= 25 ? 1 : 0;
                buckets[idx]++;
              }
              const maxBucket = Math.max(1, ...buckets);
              const bucketLabels = ['0–25%', '25–50%', '50–75%', '75–100%'];
              const bucketColors = ['#f87171', '#fbbf24', '#38bdf8', '#34d399'];
              const statusCounts = {
                manual: participants.reduce((s, p) => s + p.manuallySubmittedCount, 0),
                timedOut: participants.reduce((s, p) => s + p.timedOutCount, 0),
                skipped: participants.reduce((s, p) => s + p.skippedCount, 0),
              };
              const statusTotal = Math.max(1, statusCounts.manual + statusCounts.timedOut + statusCounts.skipped);
              return (
                <div className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <h3 style={{ margin: 0 }}>Real Assessment Analytics</h3>
                  <div className="cls-kpi-strip">
                    <div className="cls-kpi"><strong>{participants.length}</strong><span>Participants</span></div>
                    <div className="cls-kpi ok"><strong>{compPct}%</strong><span>Completion Rate</span></div>
                    <div className="cls-kpi"><strong>{avg}</strong><span>Average Score</span></div>
                    <div className="cls-kpi ok"><strong>{hi}</strong><span>Highest Score</span></div>
                    <div className="cls-kpi warn"><strong>{lo}</strong><span>Lowest Score</span></div>
                    <div className="cls-kpi"><strong>{mid}</strong><span>Median Score</span></div>
                  </div>
                  <div className="dash-two-col">
                    <div style={{ padding: 14, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                      <h4 style={{ margin: '0 0 10px' }}>Score Distribution (%)</h4>
                      <svg viewBox="0 0 320 140" style={{ width: '100%', height: 140 }} role="img" aria-label="Score distribution bar chart">
                        {buckets.map((count, i) => {
                          const h = Math.round((count / maxBucket) * 90);
                          const x = 18 + i * 74;
                          const y = 108 - h;
                          return (
                            <g key={i}>
                              <rect x={x} y={y} width={52} height={Math.max(4, h)} rx={6} fill={bucketColors[i]} opacity={0.88} />
                              <text x={x + 26} y={y - 6} textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="600">{count}</text>
                              <text x={x + 26} y={128} textAnchor="middle" fill="var(--muted)" fontSize="10.5">{bucketLabels[i]}</text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                    <div style={{ padding: 14, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                      <h4 style={{ margin: 0 }}>Submission Outcomes Breakdown</h4>
                      <div style={{ display: 'flex', height: 26, borderRadius: 8, overflow: 'hidden', background: 'var(--surface-3, rgba(148,163,184,0.16))' }}>
                        {statusCounts.manual > 0 && <div style={{ width: `${(statusCounts.manual / statusTotal) * 100}%`, background: '#34d399' }} title={`Manual: ${statusCounts.manual}`} />}
                        {statusCounts.timedOut > 0 && <div style={{ width: `${(statusCounts.timedOut / statusTotal) * 100}%`, background: '#fbbf24' }} title={`Timed Out: ${statusCounts.timedOut}`} />}
                        {statusCounts.skipped > 0 && <div style={{ width: `${(statusCounts.skipped / statusTotal) * 100}%`, background: '#94a3b8' }} title={`Skipped: ${statusCounts.skipped}`} />}
                      </div>
                      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
                        <span><strong style={{ color: '#34d399' }}>●</strong> Manual Submit: <strong>{statusCounts.manual}</strong></span>
                        <span><strong style={{ color: '#fbbf24' }}>●</strong> Auto-Submit (Timeout): <strong>{statusCounts.timedOut}</strong></span>
                        <span><strong style={{ color: '#94a3b8' }}>●</strong> Skipped: <strong>{statusCounts.skipped}</strong></span>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <h4 style={{ margin: 0 }}>Question-wise Completion</h4>
                    {(asmt?.questions ?? []).map((q, idx) => {
                      const attempted = participants.filter((p) => {
                        const at = p.attempts?.[idx];
                        return at && (at.status === 'submitted' || at.status === 'timed_out');
                      }).length;
                      const pct = participants.length ? Math.round((attempted / participants.length) * 100) : 0;
                      return (
                        <div key={q.id} className="bar-row">
                          <div className="bar-meta">
                            <span>Q{idx + 1}: {q.title}</span>
                            <span className="mono">{attempted}/{participants.length} ({pct}%)</span>
                          </div>
                          <div className="bar-track"><div className="bar-fill" style={{ width: `${pct}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {tab === 'leaderboard' && (() => {
              const isPublished =
                asmt?.settings.resultsReleased ||
                (asmt?.status === 'ended' &&
                  asmt?.settings.resultsVisibility !== 'hidden' &&
                  asmt?.settings.autoReleaseResults !== false);
              return (
              <div className="history-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                  <strong>
                    Results Leaderboard ({isPublished ? 'Published to Candidates' : asmt?.status === 'ended' ? 'Hidden — Manual Release Pending' : 'Waiting for Completion'})
                  </strong>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={batchAiBusy}
                      onClick={async () => {
                        setBatchAiBusy(true);
                        setBatchAiMsg(null);
                        try {
                          const res = await fetch(`/api/assessments/${code}/ai-eval-all`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', ...(hostKey ? { 'x-host-key': hostKey } : {}) },
                            credentials: 'include',
                          });
                          const d = await res.json();
                          if (!res.ok) throw new Error(d.error || 'Batch AI review unavailable.');
                          setBatchAiMsg(
                            d.evaluated === 0
                              ? (d.message || 'No unreviewed submitted attempts remaining.')
                              : `Evaluated ${d.evaluated} attempt(s)${d.failed ? `, ${d.failed} failed` : ''}${d.remaining ? `, ${d.remaining} remaining` : ''}.`
                          );
                        } catch (e) {
                          setBatchAiMsg(e instanceof Error ? e.message : 'Batch AI review failed.');
                        } finally {
                          setBatchAiBusy(false);
                        }
                      }}
                    >
                      <Sparkles size={12} /> {batchAiBusy ? 'Evaluating...' : 'Evaluate All Unreviewed (AI)'}
                    </button>
                    <button type="button" className="btn sm" onClick={() => window.print()}>Print / Save PDF</button>
                    {!isPublished && (
                      <button type="button" className="btn primary sm" onClick={() => sockRef.current?.emit('asmt:host_action', { action: 'release_results' })}>
                        Release Results to Candidates
                      </button>
                    )}
                  </div>
                </div>
                {batchAiMsg && <div className="form-hint" style={{ marginBottom: 10 }}>{batchAiMsg}</div>}
                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Candidate</th>
                        {(asmt?.questions ?? []).map((q, i) => <th key={q.id}>Q{i + 1} (/{q.marks})</th>)}
                        <th>Total</th>
                        <th>%</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.map((e) => (
                        <tr key={e.participantId} onClick={() => { const p = participants.find((x) => x.id === e.participantId); if (p) openFocus(p); }}>
                          <td><span className={`asmt-rank-badge r${e.rank}`}>{e.rank}</span></td>
                          <td><strong>{e.displayName}</strong></td>
                          {e.questionMarks.map((m, i) => <td key={i} className="mono">{m}</td>)}
                          <td className="mono"><strong>{e.totalScore}/{e.maxScore}</strong></td>
                          <td className="mono">{e.percentage}%</td>
                          <td className="mono">{fmt(e.totalTimeSpentSec)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              );
            })()}

            {tab === 'invites' && (
              <div className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <h3 style={{ margin: '0 0 4px' }}>Bulk Candidate Invite List (CSV)</h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                    Paste or upload CSV rows formatted as <code>name,email,rollNo</code>. Track who has joined the room live.
                  </p>
                </div>
                <textarea
                  className="input mono"
                  rows={4}
                  placeholder={`name,email,rollNo\nAarav Sharma,aarav@example.com,CS101\nPriya Nair,priya@example.com,CS102`}
                  value={csvInput}
                  onChange={(e) => setCsvInput(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="btn sm" style={{ cursor: 'pointer' }}>
                    <Upload size={12} /> Upload .csv
                    <input
                      type="file"
                      accept=".csv,text/csv,text/plain"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setCsvInput(await f.text());
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn primary sm"
                    onClick={async () => {
                      setInviteMsg(null);
                      const res = await fetch(`/api/assessments/${code}/invites/import`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...(hostKey ? { 'x-host-key': hostKey } : {}) },
                        credentials: 'include',
                        body: JSON.stringify({ csvText: csvInput }),
                      });
                      const d = await res.json();
                      if (!res.ok) { setInviteMsg(d.error || 'Import failed.'); return; }
                      setInviteMsg(`Imported ${d.added} new invite(s).`);
                      setCsvInput('');
                      const listRes = await fetch(`/api/assessments/${code}/invites`, {
                        credentials: 'include',
                        headers: hostKey ? { 'x-host-key': hostKey } : undefined,
                      });
                      if (listRes.ok) setInvites((await listRes.json()).invites ?? []);
                    }}
                  >
                    Import Candidates
                  </button>
                  {inviteMsg && <span style={{ fontSize: 12.5, color: 'var(--accent)' }}>{inviteMsg}</span>}
                </div>
                {invites.length === 0 ? (
                  <div className="history-empty">No invited candidates imported yet.</div>
                ) : (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead><tr><th>Name</th><th>Email</th><th>Roll No</th><th>Status</th><th /></tr></thead>
                      <tbody>
                        {invites.map((inv) => (
                          <tr key={inv.id}>
                            <td><strong>{inv.displayName}</strong></td>
                            <td className="mono">{inv.email || '—'}</td>
                            <td className="mono">{inv.rollNo || '—'}</td>
                            <td><span className={`cls-status-pill ${inv.joined ? 'active' : ''}`}>{inv.joined ? 'Joined' : 'Pending'}</span></td>
                            <td>
                              <button
                                type="button"
                                className="icon-pill danger"
                                onClick={async () => {
                                  await fetch(`/api/assessments/${code}/invites/${inv.id}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                    headers: hostKey ? { 'x-host-key': hostKey } : undefined,
                                  });
                                  setInvites((prev) => prev.filter((x) => x.id !== inv.id));
                                }}
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'similarity' && (
              <div className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <h3 style={{ margin: '0 0 4px' }}>Code Similarity Check (Jaccard Token Overlap)</h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                    Human review indicator only — standard algorithms naturally share syntax. Never auto-penalizes candidates.
                  </p>
                </div>
                {simBusy ? (
                  <div className="history-empty">Scanning candidate code snapshots...</div>
                ) : simPairs.length === 0 ? (
                  <div className="history-empty">No candidate pairs above 40% token overlap found yet.</div>
                ) : (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead><tr><th>Question</th><th>Candidate A</th><th>Candidate B</th><th>Overlap</th><th /></tr></thead>
                      <tbody>
                        {simPairs.map((pair, idx) => (
                          <tr key={idx}>
                            <td><strong>{pair.questionTitle}</strong></td>
                            <td>{pair.aName} ({pair.aLang})</td>
                            <td>{pair.bName} ({pair.bLang})</td>
                            <td className="mono"><strong>{pair.similarityPct}%</strong></td>
                            <td>
                              <button type="button" className="btn sm" onClick={() => setDiffPair(pair)}>
                                Compare Side-by-Side
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {qrOpen && (
        <div className="modal-backdrop" onClick={() => setQrOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 380, textAlign: 'center', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0 }}>Scan to Join {code}</h3>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>{asmt?.title}</p>
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={`QR code for ${code}`} style={{ width: 220, height: 220, margin: '8px auto', borderRadius: 10, background: '#fff', padding: 6 }} />
            ) : (
              <div className="history-empty">Generating QR code...</div>
            )}
            <div className="mono" style={{ fontSize: 11.5, wordBreak: 'break-all', color: 'var(--muted)' }}>{inviteUrl}</div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => { navigator.clipboard?.writeText(inviteUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>
                <Copy size={12} /> Copy Link
              </button>
              {qrDataUrl && (
                <a className="btn primary sm" href={qrDataUrl} download={`codepair-${code}-qr.png`}>
                  <Download size={12} /> Download PNG
                </a>
              )}
              <button type="button" className="btn sm" onClick={() => setQrOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {diffPair && (() => {
        const bLinesSet = new Set(diffPair.bCode.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 2));
        const aLinesSet = new Set(diffPair.aCode.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 2));
        return (
          <div className="modal-backdrop" onClick={() => setDiffPair(null)}>
            <div className="modal-card" style={{ maxWidth: 960, width: '94vw', gap: 12 }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <strong>{diffPair.questionTitle} — {diffPair.similarityPct}% Token Overlap</strong>
                <button type="button" className="btn sm" onClick={() => setDiffPair(null)}>Close</button>
              </div>
              <div className="dash-two-col">
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>{diffPair.aName} ({diffPair.aLang})</div>
                  <pre className="console-body" style={{ maxHeight: 380, overflow: 'auto', fontSize: 12 }}>
                    {diffPair.aCode.split(/\r?\n/).map((line, i) => (
                      <div key={i} style={{ background: bLinesSet.has(line.trim()) && line.trim().length > 2 ? 'rgba(250, 204, 21, 0.16)' : undefined, padding: '0 4px' }}>
                        {String(i + 1).padStart(2, '0')} | {line}
                      </div>
                    ))}
                  </pre>
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>{diffPair.bName} ({diffPair.bLang})</div>
                  <pre className="console-body" style={{ maxHeight: 380, overflow: 'auto', fontSize: 12 }}>
                    {diffPair.bCode.split(/\r?\n/).map((line, i) => (
                      <div key={i} style={{ background: aLinesSet.has(line.trim()) && line.trim().length > 2 ? 'rgba(250, 204, 21, 0.16)' : undefined, padding: '0 4px' }}>
                        {String(i + 1).padStart(2, '0')} | {line}
                      </div>
                    ))}
                  </pre>
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                Highlighted lines appear verbatim in both submissions. Use human judgment — boilerplate and textbook solutions often overlap.
              </div>
            </div>
          </div>
        );
      })()}

      <ConfirmDialog
        open={confirmEnd}
        title="End Assessment & Publish Leaderboard?"
        message="All active candidates will have their current answers finalized immediately and the final leaderboard will be released."
        confirmLabel="End & Release Results"
        danger
        onConfirm={() => {
          setConfirmEnd(false);
          sockRef.current?.emit('asmt:host_action', { action: 'end_all' });
        }}
        onCancel={() => setConfirmEnd(false)}
      />
    </div>
  );
};
