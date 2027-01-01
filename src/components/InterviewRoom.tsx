import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  Edit3,
  Eye,
  History,
  Lightbulb,
  Lock,
  MessageSquare,
  Monitor,
  Moon,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Sun,
  Terminal,
  Video,
  XCircle,
} from 'lucide-react';
import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import type { ThemeMode } from '../App';
import { ConfirmDialog } from './ConfirmDialog';
import { ReplayModal } from './ReplayModal';
import type {
  CandidateSummary,
  CandidateWorkspace,
  ChatMessage,
  EvaluationState,
  Language,
  Participant,
  Role,
  RoomPublicState,
  RunOutput,
  TimerState,
  WhiteboardStroke,
} from '../../shared/types';
import { runCodeLocally } from '../utils/sandboxRunner';
import { isPyodideLoaded, runPythonInBrowser } from '../utils/pythonRunner';
import { CodeEditor, type RemoteCursorInfo } from './CodeEditor';
import { MarkdownText } from './MarkdownText';
import { RubricPanel } from './RubricPanel';
import { VideoPanel } from './VideoPanel';
import { Whiteboard } from './Whiteboard';

interface InterviewRoomProps {
  roomId: string;
  userName: string;
  interviewerKey: string | null;
  candidateId: string | null;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onExit: () => void;
}

function computeDisplaySeconds(timer: TimerState): number {
  if (!timer.running) return Math.max(0, Math.round(timer.remainingSec));
  return Math.max(0, Math.round(timer.remainingSec - (Date.now() - timer.updatedAt) / 1000));
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const InterviewRoom: React.FC<InterviewRoomProps> = ({
  roomId,
  userName,
  interviewerKey,
  candidateId,
  theme,
  onCycleTheme,
  onExit,
}) => {
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [socketState, setSocketState] = useState<Socket | null>(null);
  const [editorFontSize, setEditorFontSize] = useState<number>(13.5);
  const [editorWrap, setEditorWrap] = useState<boolean>(false);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(candidateId);
  const [isInterviewer, setIsInterviewer] = useState<boolean>(false);
  const [isDemoShowcase, setIsDemoShowcase] = useState<boolean>(false);
  const [evaluation, setEvaluation] = useState<EvaluationState | null>(null);
  const [evalSavedAt, setEvalSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passwordRequired, setPasswordRequired] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [connected, setConnected] = useState<boolean>(false);

  // UI tabs
  const [leftTab, setLeftTab] = useState<'problem' | 'whiteboard' | 'chat'>('problem');
  const [mobilePane, setMobilePane] = useState<'left' | 'editor' | 'rubric'>('editor');
  const [codeTyper, setCodeTyper] = useState<string | null>(null);
  const [chatTyper, setChatTyper] = useState<string | null>(null);
  const [remoteCursors, setRemoteCursors] = useState<RemoteCursorInfo[]>([]);
  const [extraFiles, setExtraFiles] = useState<Array<{ id: string; name: string; content: string }>>(() => {
    try {
      const raw = localStorage.getItem(`codepair:files:${roomId.toUpperCase()}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [activeFileId, setActiveFileId] = useState<string>('main');
  const [deleteFileId, setDeleteFileId] = useState<string | null>(null);
  const lastCursorEmitRef = useRef<number>(0);
  const codeTyperTimerRef = useRef<number | null>(null);
  const chatTyperTimerRef = useRef<number | null>(null);
  const lastCodeTypingEmitRef = useRef<number>(0);
  const lastChatTypingEmitRef = useRef<number>(0);
  const [showHints, setShowHints] = useState<boolean>(false);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [editingPrompt, setEditingPrompt] = useState<boolean>(false);
  const [promptDraft, setPromptDraft] = useState<string>('');
  const [chatInput, setChatInput] = useState<string>('');
  const [unreadChat, setUnreadChat] = useState<number>(0);
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [runningCode, setRunningCode] = useState<boolean>(false);
  const [reviewingAi, setReviewingAi] = useState<boolean>(false);
  const [aiReviewText, setAiReviewText] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);
  const [displaySec, setDisplaySec] = useState<number>(2700);
  const [toast, setToast] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const codeEmitTimerRef = useRef<number | null>(null);
  const evalEmitTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const leftTabRef = useRef<'problem' | 'whiteboard' | 'chat'>('problem');
  const activeCidRef = useRef<string | null>(activeCandidateId);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  leftTabRef.current = leftTab;
  activeCidRef.current = activeCandidateId;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Connect Socket.IO to live room
  useEffect(() => {
    const socket = io('/', { transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    setSocketState(socket);

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('room:join', {
        roomId,
        name: userName,
        role: (interviewerKey ? 'interviewer' : 'candidate') as Role,
        interviewerKey: interviewerKey ?? undefined,
        candidateId: candidateId ?? undefined,
      });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('room:error', (payload: { message: string; code?: string }) => {
      setError(payload.message);
      setPasswordRequired(payload.code === 'password_required');
    });

    socket.on(
      'room:state',
      (payload: {
        room: RoomPublicState;
        isInterviewer: boolean;
        isDemoShowcase?: boolean;
        candidateId?: string | null;
        activeCandidateId?: string | null;
        candidates?: CandidateSummary[];
        evaluation: EvaluationState | null;
      }) => {
        setRoom({
          ...payload.room,
          messages: payload.room.messages ?? [],
        });
        setParticipants(payload.room.participants ?? []);
        setIsInterviewer(payload.isInterviewer);
        setIsDemoShowcase(Boolean(payload.isDemoShowcase));
        if (payload.isInterviewer) {
          setCandidates(payload.candidates ?? []);
          setActiveCandidateId(payload.activeCandidateId ?? null);
        } else {
          setActiveCandidateId(payload.candidateId ?? candidateId);
        }
        setEvaluation(payload.evaluation);
        setDisplaySec(computeDisplaySeconds(payload.room.timer));
      }
    );

    socket.on('candidate:list', (list: CandidateSummary[]) => {
      setCandidates(list);
      // Auto-focus first candidate when one joins if none is selected yet
      if (!activeCidRef.current && list.length > 0) {
        const firstId = list[0].candidateId;
        setActiveCandidateId(firstId);
        socket.emit('interviewer:focus', { candidateId: firstId });
      }
    });

    socket.on(
      'workspace:sync',
      (payload: {
        workspace: CandidateWorkspace | null;
        evaluation: EvaluationState | null;
        fallbackRoom?: RoomPublicState;
      }) => {
        if (payload.workspace) {
          const ws = payload.workspace;
          setActiveCandidateId(ws.candidateId);
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  language: ws.language,
                  code: ws.code,
                  strokes: ws.strokes,
                  lastOutput: ws.lastOutput,
                }
              : prev
          );
          setEvaluation(payload.evaluation);
        } else if (payload.fallbackRoom) {
          setActiveCandidateId(null);
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  language: payload.fallbackRoom!.language,
                  code: payload.fallbackRoom!.code,
                  strokes: payload.fallbackRoom!.strokes,
                  lastOutput: payload.fallbackRoom!.lastOutput,
                }
              : prev
          );
          setEvaluation(payload.evaluation);
        }
      }
    );

    socket.on('room:participants', (list: Participant[]) => {
      setParticipants(list);
      const onlineIds = new Set(list.map((p) => p.socketId));
      setRemoteCursors((prev) => prev.filter((c) => onlineIds.has(c.socketId)));
    });

    socket.on('code:sync', (payload: { code: string; candidateId?: string }) => {
      if (payload.candidateId && activeCidRef.current && payload.candidateId !== activeCidRef.current) {
        return;
      }
      // BUG-006: Clear stale test results when code changes remotely
      setRoom((prev) => (prev ? { ...prev, code: payload.code, lastOutput: null } : prev));
    });

    socket.on('language:sync', (payload: { language: Language; code: string; candidateId?: string }) => {
      if (payload.candidateId && activeCidRef.current && payload.candidateId !== activeCidRef.current) {
        return;
      }
      // BUG-006: Clear stale test results when language changes
      setRoom((prev) =>
        prev ? { ...prev, language: payload.language, code: payload.code, lastOutput: null } : prev
      );
    });

    socket.on(
      'problem:sync',
      (payload: { problemId: string; customPrompt: string | null; code: string; resetAll?: boolean }) => {
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                problemId: payload.problemId,
                customPrompt: payload.customPrompt,
                code: payload.resetAll ? payload.code : prev.code,
                lastOutput: payload.resetAll ? null : prev.lastOutput,
              }
            : prev
        );
      }
    );

    socket.on('timer:sync', (timer: TimerState) => {
      setRoom((prev) => (prev ? { ...prev, timer } : prev));
      setDisplaySec(computeDisplaySeconds(timer));
    });

    socket.on('whiteboard:stroke', (payload: WhiteboardStroke | { stroke: WhiteboardStroke; candidateId?: string }) => {
      const wrapped = 'stroke' in payload;
      const cid = wrapped ? payload.candidateId : undefined;
      if (cid && activeCidRef.current && cid !== activeCidRef.current) return;
      const stroke = wrapped ? payload.stroke : payload;
      setRoom((prev) =>
        prev ? { ...prev, strokes: [...prev.strokes, stroke] } : prev
      );
    });

    socket.on('whiteboard:replace', (payload: WhiteboardStroke[] | { strokes: WhiteboardStroke[]; candidateId?: string }) => {
      const isArr = Array.isArray(payload);
      const cid = isArr ? undefined : payload.candidateId;
      if (cid && activeCidRef.current && cid !== activeCidRef.current) return;
      const strokes = isArr ? payload : payload.strokes;
      setRoom((prev) => (prev ? { ...prev, strokes } : prev));
    });

    socket.on('output:sync', (payload: RunOutput | { output: RunOutput; candidateId?: string }) => {
      const wrapped = 'output' in payload;
      const cid = wrapped ? payload.candidateId : undefined;
      if (cid && activeCidRef.current && cid !== activeCidRef.current) return;
      const output = wrapped ? payload.output : payload;
      setRoom((prev) => (prev ? { ...prev, lastOutput: output } : prev));
    });

    socket.on('room:status', (payload: { status: 'active' | 'completed'; timer: TimerState }) => {
      setRoom((prev) =>
        prev ? { ...prev, status: payload.status, timer: payload.timer } : prev
      );
      setDisplaySec(computeDisplaySeconds(payload.timer));
      flash(payload.status === 'completed' ? 'Interview marked completed' : 'Status updated');
    });

    socket.on('evaluation:saved', (payload: { updatedAt: string }) => {
      setEvalSavedAt(payload.updatedAt);
    });

    socket.on('action:denied', (payload: { message: string }) => {
      flash(payload.message);
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      setRoom((prev) =>
        prev ? { ...prev, messages: [...(prev.messages ?? []), msg] } : prev
      );
      if (leftTabRef.current !== 'chat') {
        setUnreadChat((c) => c + 1);
      }
    });

    socket.on('typing:code', (payload: { author: string; candidateId?: string }) => {
      if (payload.candidateId && activeCidRef.current && payload.candidateId !== activeCidRef.current) {
        return;
      }
      setCodeTyper(payload.author);
      if (codeTyperTimerRef.current) window.clearTimeout(codeTyperTimerRef.current);
      codeTyperTimerRef.current = window.setTimeout(() => setCodeTyper(null), 1800);
    });

    socket.on('typing:chat', (payload: { author: string }) => {
      setChatTyper(payload.author);
      if (chatTyperTimerRef.current) window.clearTimeout(chatTyperTimerRef.current);
      chatTyperTimerRef.current = window.setTimeout(() => setChatTyper(null), 1800);
    });

    socket.on(
      'cursor:sync',
      (payload: {
        socketId: string;
        author: string;
        role: Role;
        line: number;
        col: number;
        offset: number;
        candidateId?: string;
      }) => {
        if (payload.candidateId && activeCidRef.current && payload.candidateId !== activeCidRef.current) {
          return;
        }
        const color = payload.role === 'interviewer' ? '#38bdf8' : '#a78bfa';
        setRemoteCursors((prev) => {
          const rest = prev.filter((c) => c.socketId !== payload.socketId);
          return [
            ...rest,
            {
              socketId: payload.socketId,
              author: payload.author,
              color,
              line: payload.line,
              col: payload.col,
              offset: payload.offset,
            },
          ];
        });
      }
    );

    return () => {
      socket.disconnect();
      if (codeEmitTimerRef.current) window.clearTimeout(codeEmitTimerRef.current);
      if (evalEmitTimerRef.current) window.clearTimeout(evalEmitTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (codeTyperTimerRef.current) window.clearTimeout(codeTyperTimerRef.current);
      if (chatTyperTimerRef.current) window.clearTimeout(chatTyperTimerRef.current);
    };
  }, [flash, interviewerKey, roomId, userName]);

  // Smooth local countdown ticker anchored to server timestamp
  useEffect(() => {
    if (!room) return;
    const id = window.setInterval(() => {
      setDisplaySec(computeDisplaySeconds(room.timer));
    }, 250);
    return () => window.clearInterval(id);
  }, [room?.timer]);

  const problem = useMemo(
    () => findProblem(room?.problemId ?? 'two-sum'),
    [room?.problemId]
  );

  // Deduplicate presence badges across multiple tabs (must stay BEFORE early returns!)
  const uniqueParticipants = useMemo(() => {
    const map = new Map<string, Participant & { tabs: number }>();
    for (const p of participants) {
      const k = `${p.name}|${p.role}`;
      const existing = map.get(k);
      if (existing) existing.tabs += 1;
      else map.set(k, { ...p, tabs: 1 });
    }
    return Array.from(map.values());
  }, [participants]);

  const handleCodeChange = useCallback((nextCode: string) => {
    // BUG-006: Editing code invalidates prior test results immediately
    setRoom((prev) =>
      prev && prev.status !== 'completed' ? { ...prev, code: nextCode, lastOutput: null } : prev
    );
    const now = Date.now();
    if (now - lastCodeTypingEmitRef.current > 900) {
      lastCodeTypingEmitRef.current = now;
      socketRef.current?.emit('typing:code');
    }
    if (codeEmitTimerRef.current) window.clearTimeout(codeEmitTimerRef.current);
    codeEmitTimerRef.current = window.setTimeout(() => {
      socketRef.current?.emit('code:update', { code: nextCode });
    }, 60);
  }, []);

  const handleLanguageChange = (nextLang: Language) => {
    if (!room || room.status === 'completed') return;
    // BUG-002: Flush current buffer before switching so server restores saved draft for nextLang
    if (codeEmitTimerRef.current) {
      window.clearTimeout(codeEmitTimerRef.current);
      codeEmitTimerRef.current = null;
      socketRef.current?.emit('code:update', { code: room.code });
    }
    setRoom((prev) => (prev ? { ...prev, lastOutput: null } : prev));
    socketRef.current?.emit('language:change', { language: nextLang, loadStarter: false });
    flash(`Switched to ${nextLang === 'python' ? 'Python 3' : nextLang === 'java' ? 'Java' : 'JavaScript'}`);
  };

  const handleProblemChange = (nextId: string) => {
    if (!room || room.status === 'completed') return;
    setRoom((prev) =>
      prev ? { ...prev, problemId: nextId, customPrompt: null, lastOutput: null } : prev
    );
    socketRef.current?.emit('problem:change', { problemId: nextId, resetCode: true });
    setShowHints(false);
    setShowSolution(false);
    flash('Problem updated for everyone');
  };

  const handleTimer = (action: 'start' | 'pause' | 'reset', durationSec?: number) => {
    socketRef.current?.emit('timer:update', { action, durationSec });
  };

  // Auto-scroll chat when new messages arrive
  useEffect(() => {
    if (leftTab === 'chat') {
      setUnreadChat(0);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [leftTab, room?.messages?.length]);

  const handleRunCode = async () => {
    if (!room || runningCode || room.status === 'completed') return;
    setRunningCode(true);
    // BUG-006 & BUG-008: Clear previous language's stale results before running
    setRoom((prev) => (prev ? { ...prev, lastOutput: null } : prev));
    try {
      let output: RunOutput;
      if (room.language === 'javascript') {
        output = await runCodeLocally(room.language, room.code, userName, problem);
      } else if (room.language === 'python') {
        if (!isPyodideLoaded()) {
          flash('Loading Python 3 (Pyodide WASM) — one-time download...');
        }
        output = await runPythonInBrowser(room.code, userName, problem);
      } else {
        // Attempt real isolated remote execution (Judge0 / Piston) first
        const resp = await fetch('/api/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ language: room.language, code: room.code }),
        });
        const data = await resp.json();
        if (resp.ok && data.configured) {
          output = {
            language: room.language,
            stdout: `[${data.verdict}]\n${data.stdout || '(no output)'}`,
            stderr: data.stderr || '',
            durationMs: data.durationMs ?? 0,
            ranBy: userName,
            ranAt: new Date().toISOString(),
            status: data.verdict === 'Accepted' ? 'ok' : 'error',
          };
        } else {
          // Honest static check + clear note when no remote runner is configured
          const staticCheck = await runCodeLocally(room.language, room.code, userName, problem);
          output = {
            ...staticCheck,
            stdout:
              (data.message ? `[Execution Service Unavailable]\n${data.message}\n\n` : '') +
              staticCheck.stdout,
          };
        }
      }
      setRoom((prev) => (prev ? { ...prev, lastOutput: output } : prev));
      socketRef.current?.emit('output:share', output);
      // Record real test-run progress for authenticated users
      if (typeof output.totalCount === 'number' && output.totalCount > 0) {
        fetch('/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            problemId: room.problemId,
            language: room.language,
            passedCount: output.passedCount ?? 0,
            totalCount: output.totalCount,
            durationMs: output.durationMs ?? 0,
          }),
        }).catch(() => {});
      }
    } finally {
      setRunningCode(false);
    }
  };

  const handleAiReview = async () => {
    if (!room || reviewingAi) return;
    setReviewingAi(true);
    setAiReviewText(null);
    try {
      const res = await fetch('/api/ai/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          problemId: room.problemId,
          language: room.language,
          code: room.code,
          passedCount: room.lastOutput?.passedCount,
          totalCount: room.lastOutput?.totalCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiReviewText(data.message || data.error || 'AI review unavailable.');
      } else {
        setAiReviewText(
          `[${data.provider?.toUpperCase()} · ${data.model}]\n\n${data.review || data.message || 'No feedback returned.'}`
        );
      }
    } catch {
      setAiReviewText('Unable to reach AI review endpoint.');
    } finally {
      setReviewingAi(false);
    }
  };

  const handleSavePrompt = () => {
    if (!room) return;
    const trimmed = promptDraft.trim();
    const nextPrompt = trimmed && trimmed !== problem.prompt ? trimmed : null;
    setRoom((prev) => (prev ? { ...prev, customPrompt: nextPrompt } : prev));
    socketRef.current?.emit('problem:change', {
      problemId: room.problemId,
      customPrompt: nextPrompt,
      resetCode: false,
    });
    setEditingPrompt(false);
    flash('Prompt updated for everyone');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    socketRef.current?.emit('chat:send', { text: trimmed });
    setChatInput('');
  };

  const handleAddStroke = (stroke: WhiteboardStroke) => {
    setRoom((prev) => (prev ? { ...prev, strokes: [...prev.strokes, stroke] } : prev));
    socketRef.current?.emit('whiteboard:stroke', stroke);
  };

  const handleEvaluationChange = (next: EvaluationState) => {
    setEvaluation(next);
    if (evalEmitTimerRef.current) window.clearTimeout(evalEmitTimerRef.current);
    evalEmitTimerRef.current = window.setTimeout(() => {
      socketRef.current?.emit('evaluation:update', next);
    }, 200);
  };

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}#/room/${roomId}?as=candidate`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      flash('Candidate invite link copied!');
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      flash(`Share room code: ${roomId}`);
    }
  };

  const handlePreviewCandidate = () => {
    const url = `${window.location.origin}${window.location.pathname}#/room/${roomId}?as=candidate`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadReport = async () => {
    if (!interviewerKey) return;
    const cidParam = activeCandidateId ? `&candidateId=${encodeURIComponent(activeCandidateId)}` : '';
    const res = await fetch(`/api/rooms/${roomId}/report?key=${encodeURIComponent(interviewerKey)}${cidParam}`);
    if (!res.ok) {
      flash('Could not export report');
      return;
    }
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codepair-scorecard-${roomId}.md`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Markdown scorecard downloaded!');
  };

  const handleSelectCandidate = (cid: string) => {
    setActiveCandidateId(cid);
    socketRef.current?.emit('interviewer:focus', { candidateId: cid });
    const target = candidates.find((c) => c.candidateId === cid);
    if (target) flash(`Viewing ${target.name}'s workspace`);
  };

  const handleDownloadSource = () => {
    if (!room) return;
    const ext = room.language === 'python' ? 'py' : room.language === 'java' ? 'java' : 'js';
    const blob = new Blob([room.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${room.problemId}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    flash(`Downloaded ${room.problemId}.${ext}`);
  };

  const handleConfirmResetCode = () => {
    setConfirmResetOpen(false);
    const starter = problem.starterCode[room?.language ?? 'javascript'];
    handleCodeChange(starter);
    flash('Reset to starter code');
  };

  const handleAddExtraFile = () => {
    const ext = room?.language === 'python' ? 'py' : room?.language === 'java' ? 'java' : 'js';
    const nextFile = {
      id: `f-${Date.now().toString(36)}`,
      name: `notes-${extraFiles.length + 1}.${ext}`,
      content: `// Scratchpad (${extraFiles.length + 1}) — local to this browser\n`,
    };
    const next = [...extraFiles, nextFile];
    setExtraFiles(next);
    setActiveFileId(nextFile.id);
    try {
      localStorage.setItem(`codepair:files:${roomId.toUpperCase()}`, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const handleExtraFileChange = (nextContent: string) => {
    setExtraFiles((prev) => {
      const updated = prev.map((f) => (f.id === activeFileId ? { ...f, content: nextContent } : f));
      try {
        localStorage.setItem(`codepair:files:${roomId.toUpperCase()}`, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleConfirmDeleteFile = () => {
    if (!deleteFileId) return;
    setExtraFiles((prev) => {
      const updated = prev.filter((f) => f.id !== deleteFileId);
      try {
        localStorage.setItem(`codepair:files:${roomId.toUpperCase()}`, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
    if (activeFileId === deleteFileId) setActiveFileId('main');
    setDeleteFileId(null);
  };

  const handleCursorMove = useCallback(
    (pos: { line: number; col: number; offset: number }) => {
      if (activeFileId !== 'main') return;
      const now = Date.now();
      if (now - lastCursorEmitRef.current < 120) return;
      lastCursorEmitRef.current = now;
      socketRef.current?.emit('cursor:update', pos);
    },
    [activeFileId]
  );

  const handleCompleteRoom = async () => {
    setConfirmEndOpen(false);
    const headers: Record<string, string> = {};
    if (interviewerKey) headers['x-interviewer-key'] = interviewerKey;
    const res = await fetch(`/api/rooms/${roomId}/complete`, {
      method: 'PATCH',
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      flash('Failed to end round');
    }
  };

  const handleUnlockRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim() || !socketRef.current) return;
    setError(null);
    setPasswordRequired(false);
    socketRef.current.emit('room:join', {
      roomId,
      name: userName,
      role: (interviewerKey ? 'interviewer' : 'candidate') as Role,
      interviewerKey: interviewerKey ?? undefined,
      candidateId: candidateId ?? undefined,
      roomPassword: passwordInput.trim(),
    });
  };

  if (passwordRequired) {
    return (
      <div className="room-error">
        <Lock size={28} style={{ color: 'var(--accent)', marginBottom: 6 }} />
        <h2>Password Required</h2>
        <p>{error || 'Enter the interview room password to join.'}</p>
        <form onSubmit={handleUnlockRoom} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <input
            type="password"
            className="input"
            placeholder="Room password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            autoFocus
            required
          />
          <button type="submit" className="btn primary">
            Unlock
          </button>
        </form>
        <button className="btn sm" onClick={onExit} style={{ marginTop: 8 }}>
          <ArrowLeft size={14} /> Back to Home
        </button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="room-error">
        <h2>Room unavailable</h2>
        <p>{error}</p>
        <button className="btn primary" onClick={onExit}>
          <ArrowLeft size={14} /> Back to Dashboard
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="room-error">
        <div className="spinner" />
        <p>Connecting to room <strong>{roomId}</strong>...</p>
      </div>
    );
  }

  const timerLow = displaySec <= 300;
  const elapsedSec = Math.max(0, room.timer.durationSec - displaySec);

  return (
    <div className="room-shell">
      {/* Top IDE Bar */}
      <header className="room-topbar">
        <div className="room-top-left">
          <button className="btn sm" onClick={onExit}>
            <ArrowLeft size={13} />
            Lobby
          </button>
          <div className="room-identity">
            <span className="room-title">{room.title}</span>
            <span className="room-code">{room.id}</span>
            <span className={`conn-dot ${connected ? 'on' : ''}`} title={connected ? 'Live WebSocket connected' : 'Reconnecting...'} />
          </div>
        </div>

        {/* Synced Countdown Timer (shows actual elapsed duration when completed) */}
        <div
          className={`timer-cluster ${timerLow && room.status !== 'completed' ? 'low' : ''}`}
          title={
            room.status === 'completed'
              ? 'Actual completed interview duration'
              : isInterviewer
                ? 'Synced timer controls'
                : 'Controlled by interviewer'
          }
        >
          <Clock size={14} />
          <span className="timer-digits">
            {room.status === 'completed'
              ? `Done · ${formatClock(elapsedSec)}`
              : formatClock(displaySec)}
          </span>
          {isInterviewer && room.status !== 'completed' && (
            <>
              <button
                className="icon-pill"
                onClick={() => handleTimer(room.timer.running ? 'pause' : 'start')}
                title={room.timer.running ? 'Pause timer' : 'Start timer'}
              >
                {room.timer.running ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <button
                className="icon-pill"
                onClick={() => handleTimer('reset')}
                title="Reset timer"
              >
                <RotateCcw size={12} />
              </button>
            </>
          )}
        </div>

        <div className="room-top-right">
          {/* Live Presence Avatars (grouped per user/role) */}
          <div className="presence-row">
            {uniqueParticipants.map((p) => (
              <span
                key={`${p.name}-${p.role}`}
                className="presence-chip"
                title={`${p.name} (${p.role})${p.tabs > 1 ? ` · ${p.tabs} tabs open` : ''}`}
              >
                <span className="presence-dot" style={{ background: p.color }} />
                {p.name}
                {p.tabs > 1 && <span className="tab-count">{p.tabs}</span>}
                {p.role === 'interviewer' && <Lock size={10} />}
              </span>
            ))}
          </div>

          <span className={`role-badge ${isInterviewer ? 'host' : 'cand'}`}>
            {isInterviewer ? 'Interviewer' : 'Candidate'}
          </span>

          <button
            className={`btn sm ${callActive ? 'primary' : ''}`}
            onClick={() => setVideoOpen((v) => !v)}
            title="Open peer-to-peer WebRTC video/audio call"
          >
            <Video size={13} />
            {callActive ? 'In Call' : 'Call'}
          </button>

          {(isInterviewer || isDemoShowcase) && (
            <button
              className="btn sm"
              onClick={() => setReplayOpen(true)}
              title="Open Interview Time Machine replay"
            >
              <History size={13} />
              Replay
            </button>
          )}

          {isInterviewer && (
            <button
              className="btn sm"
              onClick={handlePreviewCandidate}
              title="Open a genuine Candidate tab right in this browser"
            >
              <Eye size={13} />
              Preview
            </button>
          )}

          <button
            type="button"
            className="icon-pill"
            onClick={onCycleTheme}
            title={`Theme: ${theme}`}
            aria-label={`Switch theme (current: ${theme})`}
          >
            {theme === 'light' ? <Sun size={15} /> : theme === 'dark' ? <Moon size={15} /> : <Monitor size={15} />}
          </button>

          <button className="btn sm" onClick={handleCopyInvite} title="Copy Candidate invite link">
            {copiedInvite ? <Check size={13} /> : <Copy size={13} />}
            {copiedInvite ? 'Copied' : 'Invite'}
          </button>
        </div>
      </header>

      {showGuide && (
        <div className="guide-strip">
          <span>
            {room.status === 'completed' ? (
              <>
                <strong>Completed Submission (Read-Only):</strong> Final code, language, test results, and scorecard are locked and preserved.
              </>
            ) : isInterviewer ? (
              <>
                <strong>Interviewer View:</strong> You control the problem, timer, whiteboard clear, private rubric, and reference solution. Click <em>Preview</em> to open a Candidate tab in this browser.
              </>
            ) : (
              <>
                <strong>Candidate View:</strong> Problem &amp; timer are controlled by your interviewer.{' '}
                {room.language === 'javascript'
                  ? 'Press "Run Tests" to execute JavaScript live with automated grading.'
                  : room.language === 'python'
                    ? 'Press "Run Tests" to execute Python 3 live in your browser (Pyodide).'
                    : 'Use "Check Structure" for a basic Java bracket check (does not compile Java).'}
              </>
            )}
          </span>
          <button className="guide-close" onClick={() => setShowGuide(false)}>
            Got it
          </button>
        </div>
      )}

      {room.status === 'completed' && (
        <div className="completed-strip">
          <CheckCircle2 size={14} />
          <span>
            <strong>Interview Completed</strong>
            {isDemoShowcase
              ? ' — Read-only sample scorecard loaded so you can inspect a finished evaluation.'
              : ' — Timer stopped and final code snapshot saved.'}
          </span>
        </div>
      )}

      {/* Mobile / Tablet Workspace Tab Bar (hidden on desktop) */}
      <nav className="mobile-workspace-tabs" aria-label="Workspace panels">
        <button
          type="button"
          className={`mobile-ws-tab ${mobilePane === 'left' && leftTab === 'problem' ? 'active' : ''}`}
          onClick={() => {
            setLeftTab('problem');
            setMobilePane('left');
          }}
        >
          <BookOpen size={13} /> Problem
        </button>
        <button
          type="button"
          className={`mobile-ws-tab ${mobilePane === 'editor' ? 'active' : ''}`}
          onClick={() => setMobilePane('editor')}
        >
          <Code2 size={13} /> Editor
        </button>
        <button
          type="button"
          className={`mobile-ws-tab ${mobilePane === 'left' && leftTab === 'whiteboard' ? 'active' : ''}`}
          onClick={() => {
            setLeftTab('whiteboard');
            setMobilePane('left');
          }}
        >
          <PenTool size={13} /> Board
        </button>
        <button
          type="button"
          className={`mobile-ws-tab ${mobilePane === 'left' && leftTab === 'chat' ? 'active' : ''}`}
          onClick={() => {
            setLeftTab('chat');
            setUnreadChat(0);
            setMobilePane('left');
          }}
        >
          <MessageSquare size={13} /> Chat
          {unreadChat > 0 && <span className="tab-count unread">{unreadChat}</span>}
        </button>
        {(isInterviewer || isDemoShowcase) && evaluation && (
          <button
            type="button"
            className={`mobile-ws-tab ${mobilePane === 'rubric' ? 'active' : ''}`}
            onClick={() => setMobilePane('rubric')}
          >
            <CheckCircle2 size={13} /> Rubric
          </button>
        )}
      </nav>

      {/* Main Split IDE Workspace */}
      <main
        className={`room-grid ${(isInterviewer || isDemoShowcase) && evaluation ? 'with-rubric' : ''} mobile-active-${mobilePane}`}
      >
        {/* Left Pane: Problem / Whiteboard / Chat */}
        <section className="pane left-pane">
          <div className="pane-tabs">
            <button
              className={`pane-tab ${leftTab === 'problem' ? 'active' : ''}`}
              onClick={() => setLeftTab('problem')}
            >
              <BookOpen size={13} /> Problem
            </button>
            <button
              className={`pane-tab ${leftTab === 'whiteboard' ? 'active' : ''}`}
              onClick={() => setLeftTab('whiteboard')}
            >
              <PenTool size={13} /> Board
              {room.strokes.length > 0 && (
                <span className="tab-count">{room.strokes.length}</span>
              )}
            </button>
            <button
              className={`pane-tab ${leftTab === 'chat' ? 'active' : ''}`}
              onClick={() => {
                setLeftTab('chat');
                setUnreadChat(0);
              }}
            >
              <MessageSquare size={13} /> Chat
              {unreadChat > 0 && <span className="tab-count unread">{unreadChat}</span>}
            </button>
          </div>

          {leftTab === 'problem' ? (
            <div className="problem-view">
              <div className="problem-picker-row">
                {isInterviewer ? (
                  <select
                    className="input sm-select"
                    value={room.problemId}
                    disabled={room.status === 'completed'}
                    onChange={(e) => handleProblemChange(e.target.value)}
                  >
                    {PROBLEM_BANK.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.difficulty}] {p.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="section-label" style={{ marginBottom: 0 }}>
                    Assigned Problem
                  </span>
                )}
                <span className={`diff-badge ${problem.difficulty.toLowerCase()}`}>
                  {problem.difficulty}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h2 className="pv-title">{problem.title}</h2>
                {isInterviewer && !editingPrompt && (
                  <button
                    className="icon-pill"
                    title="Edit custom prompt or add follow-up question"
                    onClick={() => {
                      setPromptDraft(room.customPrompt ?? problem.prompt);
                      setEditingPrompt(true);
                    }}
                  >
                    <Edit3 size={13} />
                  </button>
                )}
              </div>
              <div className="pv-cat">{problem.category}</div>
              {editingPrompt ? (
                <div className="prompt-editor">
                  <textarea
                    className="rubric-textarea"
                    rows={5}
                    value={promptDraft}
                    onChange={(e) => setPromptDraft(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <button className="btn primary sm" onClick={handleSavePrompt}>
                      Save &amp; Sync
                    </button>
                    <button className="btn sm" onClick={() => setEditingPrompt(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p className="pv-prompt">{room.customPrompt ?? problem.prompt}</p>
              )}

              <div className="pv-section">
                <div className="section-label">Examples</div>
                {problem.examples.map((ex, i) => (
                  <div key={i} className="example-box">
                    <div>
                      <strong>Input:</strong> <code>{ex.input}</code>
                    </div>
                    <div>
                      <strong>Output:</strong> <code>{ex.output}</code>
                    </div>
                    {ex.explanation && (
                      <div className="ex-exp">{ex.explanation}</div>
                    )}
                  </div>
                ))}
              </div>

              <div className="pv-section">
                <div className="section-label">Constraints</div>
                <ul className="pv-list">
                  {problem.constraints.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="pv-section">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    className="btn sm"
                    onClick={() => setShowHints((h) => !h)}
                  >
                    <Lightbulb size={13} />
                    {showHints ? 'Hide Hints' : `Show Hints (${problem.hints.length})`}
                  </button>
                  {isInterviewer && (
                    <button
                      className="btn sm"
                      onClick={() => setShowSolution((s) => !s)}
                    >
                      <Lock size={12} />
                      {showSolution ? 'Hide Solution' : 'Reference Solution'}
                    </button>
                  )}
                </div>
                {showHints && (
                  <ul className="hints-box">
                    {problem.hints.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}
                {isInterviewer && showSolution && (
                  <pre className="solution-box">
                    {problem.referenceSolution[room.language]}
                  </pre>
                )}
              </div>
            </div>
          ) : leftTab === 'whiteboard' ? (
            <Whiteboard
              strokes={room.strokes}
              authorName={userName}
              canClear={isInterviewer && room.status !== 'completed'}
              onAddStroke={handleAddStroke}
              onUndo={() => socketRef.current?.emit('whiteboard:undo')}
              onClear={() => socketRef.current?.emit('whiteboard:clear')}
            />
          ) : (
            <div className="chat-wrap">
              <div className="chat-list">
                {(room.messages ?? []).length === 0 ? (
                  <div className="notes-empty">
                    No messages yet — send a hint, follow-up question, or edge case!
                  </div>
                ) : (
                  (room.messages ?? []).map((m) => (
                    <div key={m.id} className={`chat-bubble ${m.role}`}>
                      <div className="chat-meta">
                        <strong>{m.author}</strong>
                        <span className="chat-role">{m.role}</span>
                        <span className="chat-time">
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="chat-text">{m.text}</div>
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>
              {chatTyper && <div className="typing-hint">{chatTyper} is typing...</div>}
              <form onSubmit={handleSendChat} className="chat-form">
                <input
                  type="text"
                  className="input"
                  placeholder="Send message to room..."
                  value={chatInput}
                  onChange={(e) => {
                    setChatInput(e.target.value);
                    const now = Date.now();
                    if (now - lastChatTypingEmitRef.current > 900) {
                      lastChatTypingEmitRef.current = now;
                      socketRef.current?.emit('typing:chat');
                    }
                  }}
                />
                <button type="submit" className="btn primary sm" title="Send message">
                  <Send size={13} />
                </button>
              </form>
            </div>
          )}
        </section>

        {/* Center Pane: Candidate Switcher (Interviewer) + Code Editor + Output Console */}
        <section className="pane editor-pane">
          {isInterviewer && candidates.length > 0 && (
            <div className="cand-switcher">
              <span className="cand-switcher-label">
                Candidates ({candidates.length}):
              </span>
              {candidates.map((c) => (
                <button
                  key={c.candidateId}
                  className={`cand-pill ${activeCandidateId === c.candidateId ? 'active' : ''}`}
                  onClick={() => handleSelectCandidate(c.candidateId)}
                >
                  <span className={`cand-online-dot ${c.online ? 'on' : ''}`} />
                  <strong>{c.name}</strong>
                  {c.totalCount !== null && c.passedCount !== null && (
                    <span className="cand-score">
                      {c.passedCount}/{c.totalCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          <div className="editor-toolbar">
            <div className="editor-toolbar-left">
              <Code2 size={14} className="muted-icon" />
              <select
                className="input sm-select"
                value={room.language}
                disabled={room.status === 'completed'}
                onChange={(e) => handleLanguageChange(e.target.value as Language)}
              >
                <option value="javascript">JavaScript (Live Run)</option>
                <option value="python">Python 3 (Live Run)</option>
                <option value="java">Java (Basic Structure Check)</option>
              </select>
              <button
                type="button"
                className="icon-pill"
                onClick={() => setEditorFontSize((s) => Math.max(11, s - 1.5))}
                title="Decrease font size"
                style={{ fontSize: 11, fontFamily: 'var(--mono)' }}
              >
                A-
              </button>
              <button
                type="button"
                className="icon-pill"
                onClick={() => setEditorFontSize((s) => Math.min(20, s + 1.5))}
                title="Increase font size"
                style={{ fontSize: 11, fontFamily: 'var(--mono)' }}
              >
                A+
              </button>
              <button
                type="button"
                className={`icon-pill ${editorWrap ? 'active' : ''}`}
                onClick={() => setEditorWrap((w) => !w)}
                title="Toggle word wrap"
                style={{ fontSize: 10, fontFamily: 'var(--mono)', width: 'auto', padding: '0 6px' }}
              >
                Wrap
              </button>
              <button
                type="button"
                className="icon-pill"
                onClick={handleDownloadSource}
                title="Download source code"
              >
                <Download size={13} />
              </button>
              {codeTyper && <span className="typing-pill">{codeTyper} typing...</span>}
              <button
                type="button"
                className="icon-pill"
                disabled={room.status === 'completed'}
                onClick={() => setConfirmResetOpen(true)}
                title="Reset starter code"
              >
                <RotateCcw size={13} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn sm"
                onClick={handleAiReview}
                disabled={reviewingAi}
                title="Request advisory AI code review"
              >
                <Sparkles size={12} />
                {reviewingAi ? 'Reviewing...' : 'AI Review'}
              </button>
              <button
                className="btn primary sm"
                onClick={handleRunCode}
                disabled={runningCode || room.status === 'completed'}
              >
                <Play size={12} />
                {room.status === 'completed'
                  ? 'Locked'
                  : runningCode
                    ? room.language === 'python' && !isPyodideLoaded()
                      ? 'Loading Python...'
                      : 'Running...'
                    : room.language === 'javascript' || room.language === 'python'
                      ? 'Run Tests'
                      : 'Check Structure'}
              </button>
            </div>
          </div>

          <div className="file-tab-bar" role="tablist" aria-label="Editor files">
            <button
              type="button"
              role="tab"
              aria-selected={activeFileId === 'main'}
              className={`file-tab ${activeFileId === 'main' ? 'active' : ''}`}
              onClick={() => setActiveFileId('main')}
            >
              solution.{room.language === 'python' ? 'py' : room.language === 'java' ? 'java' : 'js'}
            </button>
            {extraFiles.map((f) => (
              <div
                key={f.id}
                className={`file-tab ${activeFileId === f.id ? 'active' : ''}`}
                onClick={() => setActiveFileId(f.id)}
              >
                <span>{f.name}</span>
                <button
                  type="button"
                  className="file-tab-close"
                  aria-label={`Close ${f.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteFileId(f.id);
                  }}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="file-tab"
              disabled={room.status === 'completed'}
              onClick={handleAddExtraFile}
              title="Add local scratchpad file"
            >
              + File
            </button>
            {room.status === 'completed' && (
              <span className="cursor-pill" style={{ color: '#86efac', borderColor: 'rgba(16,185,129,0.4)', background: 'rgba(16,185,129,0.12)' }}>
                Read-Only Final Submission
              </span>
            )}
            {activeFileId === 'main' &&
              remoteCursors.map((c) => (
                <span key={c.socketId} className="cursor-pill" title={`${c.author}'s live cursor`}>
                  {c.author} · Ln {c.line}, Col {c.col}
                </span>
              ))}
          </div>

          <div className="editor-body">
            <CodeEditor
              value={
                activeFileId === 'main'
                  ? room.code
                  : extraFiles.find((f) => f.id === activeFileId)?.content ?? ''
              }
              language={room.language}
              fontSize={editorFontSize}
              wordWrap={editorWrap}
              readOnly={room.status === 'completed'}
              remoteCursors={activeFileId === 'main' ? remoteCursors : []}
              onChange={activeFileId === 'main' ? handleCodeChange : handleExtraFileChange}
              onCursorMove={handleCursorMove}
              onRunShortcut={handleRunCode}
            />
          </div>

          <div className="console-pane">
            <div className="console-head">
              <span className="console-title">
                <Terminal size={12} /> Output &amp; Test Results
                {room.lastOutput?.tests && (
                  <span
                    className={`test-summary-pill ${
                      room.lastOutput.passedCount === room.lastOutput.totalCount ? 'pass' : 'fail'
                    }`}
                  >
                    {room.lastOutput.passedCount}/{room.lastOutput.totalCount} Passed
                  </span>
                )}
              </span>
              {room.lastOutput && (
                <span className={`console-meta ${room.lastOutput.status}`}>
                  {room.lastOutput.language.toUpperCase()} • {room.lastOutput.ranBy}
                  {room.lastOutput.durationMs > 0 && ` • ${room.lastOutput.durationMs}ms`}
                </span>
              )}
            </div>
            <div className="console-scroll">
              {aiReviewText && (
                <div className="ai-review-box">
                  <div className="ai-review-head">
                    <span><Sparkles size={12} /> AI Code Review (Advisory)</span>
                    <button
                      type="button"
                      className="note-del"
                      onClick={() => setAiReviewText(null)}
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="ai-review-body">
                    <MarkdownText text={aiReviewText} />
                  </div>
                </div>
              )}
              {room.lastOutput?.tests && room.lastOutput.tests.length > 0 && (
                <div className="test-grid">
                  {room.lastOutput.tests.map((tc, i) => (
                    <div key={i} className={`test-card ${tc.passed ? 'pass' : 'fail'}`}>
                      <div className="test-card-head">
                        {tc.passed ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                        <strong>{tc.label}</strong>
                        <span className="test-ms">{tc.durationMs}ms</span>
                      </div>
                      <div className="test-kv">
                        <span>In:</span> <code>{tc.argsText}</code>
                      </div>
                      <div className="test-kv">
                        <span>Exp:</span> <code>{tc.expectedText}</code>
                      </div>
                      {!tc.passed && (
                        <div className="test-kv">
                          <span>Got:</span> <code>{tc.error ?? tc.actualText}</code>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {(room.lastOutput?.stdout || room.lastOutput?.stderr || !room.lastOutput) && (
                <pre className={`console-body ${room.lastOutput?.status ?? ''}`}>
                  {room.lastOutput
                    ? [room.lastOutput.stdout, room.lastOutput.stderr].filter(Boolean).join('\n')
                    : room.status === 'completed'
                      ? 'Interview completed — final snapshot locked.'
                      : room.language === 'javascript'
                        ? 'Code modified or not run yet — press "Run Tests" to run JavaScript automated test cases.'
                        : room.language === 'python'
                          ? 'Code modified or not run yet — press "Run Tests" to run Python 3 (Pyodide WASM) automated test cases.'
                          : 'Press "Check Structure" for a basic Java bracket check (does not compile Java).'}
                </pre>
              )}
            </div>
          </div>
        </section>

        {/* Right Pane: Private Interviewer Rubric (or read-only demo showcase scorecard) */}
        {(isInterviewer || isDemoShowcase) && evaluation && (
          <aside className="pane rubric-pane">
            <RubricPanel
              evaluation={evaluation}
              elapsedSec={elapsedSec}
              savedAt={evalSavedAt}
              roomStatus={room.status}
              readOnly={isDemoShowcase && !isInterviewer}
              onChange={handleEvaluationChange}
              onDownloadReport={handleDownloadReport}
              onCompleteRoom={() => setConfirmEndOpen(true)}
            />
          </aside>
        )}
      </main>

      <ConfirmDialog
        open={confirmEndOpen}
        title="End Interview Round?"
        message="This stops the shared timer for all participants and marks this session as completed. You can still review and export the scorecard afterward."
        confirmLabel="End Round"
        onConfirm={handleCompleteRoom}
        onCancel={() => setConfirmEndOpen(false)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Starter Code?"
        message="This replaces the current code in this workspace with the default starter template."
        confirmLabel="Reset Code"
        danger
        onConfirm={handleConfirmResetCode}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteFileId)}
        title="Delete Scratchpad File?"
        message="This removes the local scratchpad tab from this browser. Your synced solution file is unaffected."
        confirmLabel="Delete File"
        danger
        onConfirm={handleConfirmDeleteFile}
        onCancel={() => setDeleteFileId(null)}
      />

      <ReplayModal
        open={replayOpen}
        roomId={roomId}
        interviewerKey={interviewerKey}
        candidateId={activeCandidateId}
        onClose={() => setReplayOpen(false)}
      />

      <VideoPanel
        open={videoOpen}
        socket={socketState}
        userName={userName}
        onClose={() => setVideoOpen(false)}
        onCallStateChange={setCallActive}
      />

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
};
