import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  FileUp,
  History,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import { MarkdownText } from './MarkdownText';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';
import { clearRoadmapReturn, loadRoadmapReturn } from '../utils/roadmapHelpers';
import {
  INTERVIEWER_PROFILES,
  INTERVIEW_CATEGORIES,
  INTERVIEW_MODES,
  PLACEMENT_SIM_ROUNDS,
  RUBRIC_VERSION,
  VIVA_SUBJECTS,
  allocatePanelBudget,
  analyzeJobDescription,
  buildImprovementPlan,
  canAskNextQuestion,
  computeQuestionCounters,
  deleteInterviewRecord,
  getInterviewerProfile,
  loadFavoriteModes,
  loadInterviewHistory,
  loadRecentModes,
  pickNextPanelSpeaker,
  planCoverageAreas,
  recordRecentMode,
  redactPiiText,
  saveFavoriteModes,
  saveInterviewRecord,
  type CommMode,
  type DifficultyOption,
  type ExperienceLevel,
  type FeedbackPref,
  type InterviewCategory,
  type InterviewStatus,
  type InterviewTurn,
  type SavedInterviewRecord,
} from '../utils/aiInterviewEngine';
import {
  CameraPracticePanel,
  DeviceReadinessPanel,
  LiveCodingPanel,
  LiveSqlPanel,
  SystemDesignWhiteboard,
} from './AiInterviewWorkspaces';

interface ResumeProfile {
  summary: string;
  skills: string[];
  languages: string[];
  frameworks: string[];
  projects: string[];
  experience: string[];
  education: string[];
  certifications: string[];
}

interface AiInterviewViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenCoach?: () => void;
  initialMode?: string;
  onReturnToRoadmap?: (trackId: string) => void;
}

const EMPTY_PROFILE: ResumeProfile = {
  summary: '',
  skills: [],
  languages: [],
  frameworks: [],
  projects: [],
  experience: [],
  education: [],
  certifications: [],
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function splitComma(val: string): string[] {
  return val.split(',').map((s) => s.trim()).filter(Boolean);
}

function splitLines(val: string): string[] {
  return val.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const AiInterviewView: React.FC<AiInterviewViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
  onOpenCoach,
  initialMode,
  onReturnToRoadmap,
}) => {
  const roadmapReturn = useMemo(() => loadRoadmapReturn(), []);

  // Top-level page tab
  const [pageTab, setPageTab] = useState<'setup' | 'history'>('setup');

  // Configuration State
  const [mode, setMode] = useState(() => initialMode || 'Technical DSA');
  const [modeCategory, setModeCategory] = useState<'All' | 'Favorites' | 'Recent' | InterviewCategory>('All');
  const [modeSearch, setModeSearch] = useState('');
  const [favModes, setFavModes] = useState<string[]>(() => loadFavoriteModes());
  const [recentModes, setRecentModes] = useState<string[]>(() => loadRecentModes());

  const [personality, setPersonality] = useState('Professional');
  const [panelRoles, setPanelRoles] = useState<string[]>(['Technical Lead', 'HR Recruiter']);
  const [difficulty, setDifficulty] = useState<DifficultyOption>('Intermediate');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Fresher');
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [interviewLang, setInterviewLang] = useState<'en-US' | 'hi-IN' | 'bn-IN'>('en-US');
  const [targetQuestions, setTargetQuestions] = useState<number>(5);
  const [customQuestions, setCustomQuestions] = useState<string>('5');
  const [durationMin, setDurationMin] = useState<number>(0); // 0 = untimed
  const [commMode, setCommMode] = useState<CommMode>('voice_text');
  const [feedbackPref, setFeedbackPref] = useState<FeedbackPref>('after_completion');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Resume state (strictly in browser memory)
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumeInputMode, setResumeInputMode] = useState<'file' | 'paste'>('file');
  const [resumeFileName, setResumeFileName] = useState<string | null>(null);
  const [resumeRawText, setResumeRawText] = useState('');
  const [resumeProfile, setResumeProfile] = useState<ResumeProfile | null>(null);
  const [redactPii, setRedactPii] = useState(true);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // JD, Project Viva & Semester Viva state
  const [jdText, setJdText] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectAbstract, setProjectAbstract] = useState('');
  const [projectStack, setProjectStack] = useState('');
  const [projectContrib, setProjectContrib] = useState('');
  const [vivaSubject, setVivaSubject] = useState(VIVA_SUBJECTS[4]); // DBMS
  const [simRounds, setSimRounds] = useState<string[]>(['aptitude', 'mcq', 'coding', 'tech', 'hr']);

  // Embedded workspace snapshots (actual evidence!)
  const [codeSnapshot, setCodeSnapshot] = useState('');
  const [sqlSnapshot, setSqlSnapshot] = useState('');
  const [designSummary, setDesignSummary] = useState('');

  // Authoritative Session State Machine
  const [sessionId, setSessionId] = useState<string>(() => `ai-${Date.now().toString(36)}`);
  const [status, setStatus] = useState<InterviewStatus>('configuration');
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingRetryPayload, setPendingRetryPayload] = useState<{
    history: InterviewTurn[];
    isClarification: boolean;
    requestSummary: boolean;
  } | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [modelTag, setModelTag] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [showTranscript, setShowTranscript] = useState(true);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);

  // Report & Export state
  const [exportIncludeTranscript, setExportIncludeTranscript] = useState(false);
  const [exportHidePersonal, setExportHidePersonal] = useState(true);
  const [planDays, setPlanDays] = useState<3 | 7 | 14>(7);
  const [expandedReviewIds, setExpandedReviewIds] = useState<Record<string, boolean>>({});
  const [historyList, setHistoryList] = useState<SavedInterviewRecord[]>(() => loadInterviewHistory());
  const [histFilterMode, setHistFilterMode] = useState('All');
  const [histSearch, setHistSearch] = useState('');

  // Timers (exclude AI processing time!)
  const [elapsedCandidateSec, setElapsedCandidateSec] = useState(0);
  const [turnStartMs, setTurnStartMs] = useState<number>(Date.now());

  // Voice & TTS State
  const [listening, setListening] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [ttsRate, setTtsRate] = useState(1.0);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recogRef = useRef<{ stop: () => void } | null>(null);
  const inFlightRef = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const counters = useMemo(() => computeQuestionCounters(turns, targetQuestions), [turns, targetQuestions]);
  const isPanelMode = mode === 'AI Panel Interview';
  const currentSpeaker = isPanelMode
    ? pickNextPanelSpeaker(panelRoles, Math.max(0, counters.askedCount - 1))
    : personality;
  const activeProfile = getInterviewerProfile(currentSpeaker);
  const lastAiQuestion = useMemo(
    () => [...turns].reverse().find((t) => t.role === 'assistant' && t.kind !== 'clarification') ?? null,
    [turns]
  );

  // Timer tick only while waiting for candidate answer (NEVER penalizes AI wait!)
  useEffect(() => {
    if (status !== 'awaiting_answer') return;
    const t = window.setInterval(() => {
      setElapsedCandidateSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [status]);

  // Stop mic & speech cleanly on unmount or completion
  useEffect(() => {
    if (status === 'completed' || status === 'feedback_ready' || status === 'configuration') {
      recogRef.current?.stop();
      setListening(false);
    }
  }, [status]);

  useEffect(() => {
    return () => {
      recogRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, status, report]);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setAiSpeaking(false);
  };

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceNote('Text-to-speech is not supported in this browser.');
      return;
    }
    // Never listen while AI speaks
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
    }
    window.speechSynthesis.cancel();
    const clean = text.replace(/```[\s\S]*?```/g, ' code snippet ').replace(/[#*`_]/g, '');
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = interviewLang;
    u.rate = ttsRate;
    u.onstart = () => setAiSpeaking(true);
    u.onend = () => setAiSpeaking(false);
    u.onerror = () => setAiSpeaking(false);
    window.speechSynthesis.speak(u);
  };

  const toggleMic = () => {
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    if (aiSpeaking) stopSpeech();
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Recog = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recog) {
      setVoiceNote('Speech-to-text requires Chrome/Edge. Text input remains active.');
      return;
    }
    setVoiceNote(null);
    const r = new Recog();
    r.lang = interviewLang;
    r.interimResults = false;
    r.onresult = (ev) => {
      const idx = ev.results.length - 1;
      const chunk = ev.results[idx]?.[0]?.transcript ?? '';
      if (chunk) setInput((prev) => (prev ? `${prev} ${chunk}` : chunk));
    };
    r.onerror = () => {
      setVoiceNote('Microphone denied or unavailable. Text fallback remains active.');
      setListening(false);
    };
    r.onend = () => setListening(false);
    recogRef.current = r;
    setListening(true);
    r.start();
  };

  // Resume helpers
  const extractStructuredResume = async (textToAnalyze: string) => {
    const cleanText = redactPii ? redactPiiText(textToAnalyze) : textToAnalyze;
    const extRes = await fetch('/api/ai/resume/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText }),
    });
    const extData = await extRes.json();
    if (!extRes.ok || !extData.profile) {
      throw new Error(extData.message || extData.error || 'AI extraction failed.');
    }
    if (extData.provider && extData.model) setModelTag(`${extData.provider} · ${extData.model}`);
    setResumeProfile({ ...EMPTY_PROFILE, ...extData.profile });
    setMode('Resume-Based Interview');
  };

  const handleResumeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResumeError(null);
    if (file.size > 2 * 1024 * 1024) {
      setResumeError('File is larger than 2 MB. Please upload a smaller PDF, DOCX, or TXT file.');
      return;
    }
    setResumeBusy(true);
    try {
      const base64 = await readFileAsBase64(file);
      const parseRes = await fetch('/api/ai/resume/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, base64 }),
      });
      const parseData = await parseRes.json();
      if (!parseRes.ok || !parseData.text) throw new Error(parseData.error || 'Could not extract text from resume.');
      setResumeFileName(file.name);
      setResumeRawText(parseData.text);
      await extractStructuredResume(parseData.text);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Resume upload failed.');
    } finally {
      setResumeBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAnalyzePasted = async () => {
    if (resumeRawText.trim().length < 20) {
      setResumeError('Paste at least 20 characters of your resume to analyze.');
      return;
    }
    setResumeError(null);
    setResumeBusy(true);
    try {
      setResumeFileName('Pasted Resume');
      await extractStructuredResume(resumeRawText);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Resume analysis failed.');
    } finally {
      setResumeBusy(false);
    }
  };

  const handleClearResume = () => {
    setResumeFileName(null);
    setResumeRawText('');
    setResumeProfile(null);
    setResumeError(null);
    if (mode === 'Resume-Based Interview') setMode('Technical DSA');
  };

  const updateProfileField = <K extends keyof ResumeProfile>(key: K, value: ResumeProfile[K]) => {
    setResumeProfile((prev) => ({ ...(prev ?? EMPTY_PROFILE), [key]: value }));
  };

  const jdAnalysis = useMemo(() => {
    if (!jdText.trim()) return null;
    const resumeSkills = resumeProfile
      ? [...resumeProfile.skills, ...resumeProfile.languages, ...resumeProfile.frameworks].join(', ')
      : '';
    return analyzeJobDescription(jdText, resumeSkills);
  }, [jdText, resumeProfile]);

  // Persist completed or interrupted session record
  const persistSessionRecord = useCallback(
    (finalStatus: 'completed' | 'interrupted', finalTurns: InterviewTurn[], finalReport: string | null) => {
      const c = computeQuestionCounters(finalTurns, targetQuestions);
      const rec: SavedInterviewRecord = {
        id: sessionId,
        date: new Date().toISOString(),
        mode,
        targetRole,
        experienceLevel,
        difficulty,
        personality: isPanelMode ? `Panel (${panelRoles.join(', ')})` : personality,
        language: interviewLang,
        questionLimit: targetQuestions,
        questionsAnswered: c.answeredCount,
        questionsSkipped: c.skippedCount,
        durationSec: elapsedCandidateSec,
        status: finalStatus,
        rubricVersion: RUBRIC_VERSION,
        providerTag: modelTag,
        turns: finalTurns,
        report: finalReport,
      };
      setHistoryList(saveInterviewRecord(rec));
    },
    [sessionId, mode, targetRole, experienceLevel, difficulty, isPanelMode, panelRoles, personality, interviewLang, targetQuestions, elapsedCandidateSec, modelTag]
  );

  // Authoritative AI call wrapper with idempotent in-flight lock & hard question limit guard
  const callAi = async (
    historyTurns: InterviewTurn[],
    opts: { requestSummary?: boolean; isClarification?: boolean; limitOverride?: number } = {}
  ) => {
    if (inFlightRef.current) return; // Prevent double-click / race duplicates!
    const activeLimit = opts.limitOverride ?? targetQuestions;
    const c = computeQuestionCounters(historyTurns, activeLimit);

    if (!opts.requestSummary && !opts.isClarification && !canAskNextQuestion(historyTurns, activeLimit, false)) {
      // Never ask Q 4/3! Immediately finish and generate final report!
      setStatus('completed');
      await callAi(historyTurns, { requestSummary: true, limitOverride: activeLimit });
      return;
    }

    inFlightRef.current = true;
    setError(null);
    setPendingRetryPayload(null);
    setStatus(opts.requestSummary ? 'generating_feedback' : historyTurns.length === 0 ? 'preparing' : 'processing');

    const nextQuestionNum = Math.min(activeLimit, c.askedCount + 1);
    const nextSpeaker = isPanelMode ? pickNextPanelSpeaker(panelRoles, c.askedCount) : personality;

    const safeResume = resumeProfile
      ? {
          ...resumeProfile,
          summary: redactPii ? redactPiiText(resumeProfile.summary) : resumeProfile.summary,
        }
      : undefined;

    const projectContext =
      mode === 'Project Viva' && (projectTitle || projectAbstract || projectStack)
        ? `Title: ${projectTitle}\nAbstract: ${projectAbstract}\nTech Stack: ${projectStack}\nIndividual Contribution: ${projectContrib}`
        : undefined;

    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 30_000);
      const res = await fetch('/api/ai/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode,
          personality,
          difficulty,
          targetRole,
          experienceLevel,
          language: interviewLang,
          questionNumber: opts.requestSummary ? c.askedCount : nextQuestionNum,
          questionLimit: activeLimit,
          panelRoles: isPanelMode ? panelRoles : undefined,
          activeSpeaker: nextSpeaker,
          isClarification: Boolean(opts.isClarification),
          history: historyTurns.map((t) => ({ role: t.role, content: t.content })),
          codeContext: commMode === 'coding' ? codeSnapshot : undefined,
          sqlContext: commMode === 'sql' ? sqlSnapshot : undefined,
          designSummary: commMode === 'system_design' ? designSummary : undefined,
          resumeContext: safeResume,
          jobDescription: jdText.trim() || undefined,
          projectContext,
          vivaSubject: mode === 'Semester Viva' ? vivaSubject : undefined,
          requestSummary: Boolean(opts.requestSummary),
        }),
      });
      window.clearTimeout(timeout);
      const data = await res.json();

      if (data?.limitReached) {
        setStatus('completed');
        inFlightRef.current = false;
        await callAi(historyTurns, { requestSummary: true, limitOverride: activeLimit });
        return;
      }

      if (!res.ok || !data.review) {
        setError(data.message || data.error || 'AI service unavailable. Your answer has been preserved — click Retry.');
        setPendingRetryPayload({
          history: historyTurns,
          isClarification: Boolean(opts.isClarification),
          requestSummary: Boolean(opts.requestSummary),
        });
        setStatus('error');
        return;
      }

      if (data.provider && data.model) setModelTag(`${data.provider} · ${data.model}`);

      if (opts.requestSummary) {
        setReport(data.review);
        setStatus('feedback_ready');
        persistSessionRecord('completed', historyTurns, data.review);
      } else {
        const turn: InterviewTurn = {
          id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          questionId: opts.isClarification ? undefined : `q-${nextQuestionNum}`,
          role: 'assistant',
          content: data.review,
          speaker: nextSpeaker,
          kind: opts.isClarification ? 'clarification' : historyTurns.length === 0 ? 'question' : 'follow_up',
          counted: !opts.isClarification,
          timestamp: new Date().toISOString(),
        };
        setTurns([...historyTurns, turn]);
        setTurnStartMs(Date.now());
        setStatus('awaiting_answer');
        if (commMode === 'voice' || commMode === 'voice_text') {
          speakText(data.review);
        }
      }
    } catch {
      setError('Request timed out or network interrupted. Your answer is saved — click Retry.');
      setPendingRetryPayload({
        history: historyTurns,
        isClarification: Boolean(opts.isClarification),
        requestSummary: Boolean(opts.requestSummary),
      });
      setStatus('error');
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleStart = async (quick = false) => {
    if (!quick && mode === 'Resume-Based Interview' && !resumeProfile) {
      setResumeOpen(true);
      setError('Resume-Based Interview requires attaching or pasting your resume first (or switch modes).');
      return;
    }
    const newSessionId = `ai-${Date.now().toString(36)}`;
    setSessionId(newSessionId);
    setRecentModes(recordRecentMode(mode));
    setTurns([]);
    setReport(null);
    setError(null);
    setInput('');
    setElapsedCandidateSec(0);
    setTurnStartMs(Date.now());
    await callAi([], {});
  };

  const handleSendAnswer = async (e?: React.FormEvent, skip = false) => {
    if (e) e.preventDefault();
    if (inFlightRef.current || status === 'completed' || status === 'feedback_ready' || status === 'generating_feedback') return;
    const text = skip ? '[Skipped this question]' : input.trim();
    if (!text) return;

    const answerDuration = Math.max(1, Math.round((Date.now() - turnStartMs) / 1000));
    const userTurn: InterviewTurn = {
      id: `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      role: 'user',
      content: text,
      kind: skip ? 'skipped' : 'answer',
      counted: true,
      timestamp: new Date().toISOString(),
      durationSec: answerDuration,
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setInput('');
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
    }

    // CRITICAL FIX: Check authoritative limit BEFORE calling AI for another question!
    const nextCounters = computeQuestionCounters(nextTurns, targetQuestions);
    if (nextCounters.limitReached) {
      setStatus('completed');
      await callAi(nextTurns, { requestSummary: true });
      return;
    }
    await callAi(nextTurns, {});
  };

  const handleClarify = async () => {
    if (inFlightRef.current || !lastAiQuestion) return;
    const userTurn: InterviewTurn = {
      id: `cl-${Date.now().toString(36)}`,
      role: 'user',
      content: 'Could you please clarify what you are looking for in this question?',
      kind: 'clarification',
      counted: false, // Clarification does NOT burn a question slot!
      timestamp: new Date().toISOString(),
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    await callAi(nextTurns, { isClarification: true });
  };

  const handleExtendRound = async () => {
    const newLimit = targetQuestions + 2;
    setTargetQuestions(newLimit);
    setCustomQuestions(String(newLimit));
    setReport(null);
    await callAi(turns, { limitOverride: newLimit });
  };

  const handleReset = () => {
    stopSpeech();
    setStatus('configuration');
    setTurns([]);
    setReport(null);
    setError(null);
    setPendingRetryPayload(null);
    setInput('');
    setElapsedCandidateSec(0);
    setConfirmEndOpen(false);
  };

  // Filtered mode catalog
  const filteredModes = useMemo(() => {
    const q = modeSearch.trim().toLowerCase();
    return INTERVIEW_MODES.filter((m) => {
      if (modeCategory === 'Favorites' && !favModes.includes(m.id)) return false;
      if (modeCategory === 'Recent' && !recentModes.includes(m.id)) return false;
      if (modeCategory !== 'All' && modeCategory !== 'Favorites' && modeCategory !== 'Recent' && m.category !== modeCategory) return false;
      if (q && !`${m.label} ${m.desc} ${m.skills.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [modeCategory, modeSearch, favModes, recentModes]);

  const toggleFavMode = (id: string) => {
    const next = favModes.includes(id) ? favModes.filter((x) => x !== id) : [...favModes, id];
    setFavModes(next);
    saveFavoriteModes(next);
  };

  const plannedAreas = useMemo(() => planCoverageAreas(mode, targetQuestions), [mode, targetQuestions]);
  const panelAlloc = useMemo(() => allocatePanelBudget(panelRoles, targetQuestions), [panelRoles, targetQuestions]);
  const timeLimitSec = durationMin > 0 ? durationMin * 60 : 0;
  const remainingTimeSec = timeLimitSec > 0 ? Math.max(0, timeLimitSec - elapsedCandidateSec) : 0;

  // Auto-end gracefully if timed limit hits during awaiting_answer
  useEffect(() => {
    if (timeLimitSec > 0 && status === 'awaiting_answer' && remainingTimeSec <= 0 && !inFlightRef.current) {
      setStatus('completed');
      callAi(turns, { requestSummary: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingTimeSec, timeLimitSec, status]);

  const improvementPlan = useMemo(
    () => buildImprovementPlan(mode, planDays, report ?? ''),
    [mode, planDays, report]
  );

  // Pair Q/A for structured review cards
  const qaPairs = useMemo(() => {
    const pairs: Array<{ question: InterviewTurn; answer?: InterviewTurn }> = [];
    let pendingQ: InterviewTurn | null = null;
    for (const t of turns) {
      if (t.role === 'assistant' && t.counted !== false) {
        if (pendingQ) pairs.push({ question: pendingQ });
        pendingQ = t;
      } else if (t.role === 'user' && t.counted !== false && pendingQ) {
        pairs.push({ question: pendingQ, answer: t });
        pendingQ = null;
      }
    }
    if (pendingQ) pairs.push({ question: pendingQ });
    return pairs;
  }, [turns]);

  const isActiveSession = status !== 'configuration';
  const filteredHistory = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return historyList.filter((h) => {
      if (histFilterMode !== 'All' && h.mode !== histFilterMode) return false;
      if (q && !`${h.mode} ${h.targetRole} ${h.difficulty}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [historyList, histFilterMode, histSearch]);

  // ============================================================
  // RENDER: FINAL REPORT & QUESTION-BY-QUESTION REVIEW
  // ============================================================
  if (status === 'feedback_ready' && report) {
    return (
      <div className="home-shell">
        <header className="home-nav">
          <div className="brand">
            <button type="button" className="btn sm" onClick={handleReset}><ArrowLeft size={14} /> New Interview</button>
            <div className="brand-icon"><Code2 size={18} /></div>
            <span className="brand-name">Interview Performance Report</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
            <button type="button" className="btn sm" onClick={() => window.print()}><FileText size={13} /> Print / PDF Report</button>
          </div>
        </header>

        <main className="home-main" style={{ maxWidth: 1020, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="history-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span className="chip-green">Interview Completed</span>
                  <span className="lang-pill">Advisory Only · {RUBRIC_VERSION}</span>
                  {modelTag && <span className="lang-pill">{modelTag}</span>}
                </div>
                <h1 style={{ margin: 0, fontSize: 24 }}>{mode} — {exportHidePersonal ? 'Candidate Report' : targetRole}</h1>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                  {experienceLevel} · {difficulty} · {personality} · {new Date().toLocaleDateString()}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className="btn sm" onClick={handleExtendRound}>+2 Extra Questions</button>
                <button type="button" className="btn primary sm" onClick={() => handleStart()}>Retake Interview</button>
              </div>
            </div>

            <div className="rm-kpi-strip" style={{ marginTop: 14 }}>
              <div className="rm-kpi"><strong>{targetQuestions}</strong><span>Questions Assigned</span></div>
              <div className="rm-kpi"><strong>{counters.answeredCount}</strong><span>Answered</span></div>
              <div className="rm-kpi"><strong>{counters.skippedCount}</strong><span>Skipped</span></div>
              <div className="rm-kpi"><strong>{formatClock(elapsedCandidateSec)}</strong><span>Candidate Time</span></div>
            </div>
          </section>

          <section className="ai-review-box" style={{ margin: 0 }}>
            <div className="ai-review-head">
              <span><Sparkles size={13} /> Structured AI Learning Report (Advisory — Never a Hiring Verdict)</span>
            </div>
            <div className="ai-review-body">
              <MarkdownText text={report} />
            </div>
          </section>

          <section className="history-card" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 18 }}>Question-by-Question Review ({qaPairs.length})</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {qaPairs.map((pair, idx) => {
                const open = expandedReviewIds[pair.question.id] ?? idx === 0;
                return (
                  <div key={pair.question.id} className="rm-module-card">
                    <button
                      type="button"
                      className="rm-module-head"
                      onClick={() => setExpandedReviewIds((p) => ({ ...p, [pair.question.id]: !open }))}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left' }}>
                        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        <strong>Q{idx + 1}: {pair.question.content.slice(0, 88)}{pair.question.content.length > 88 ? '…' : ''}</strong>
                      </div>
                      <span className="lang-pill">{pair.answer?.kind === 'skipped' ? 'Skipped' : pair.answer ? `${pair.answer.durationSec ?? 0}s` : 'Unanswered'}</span>
                    </button>
                    {open && (
                      <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                        <div className="rm-example-card">
                          <strong>Interviewer Question {pair.question.speaker ? `(${pair.question.speaker})` : ''}</strong>
                          <div style={{ marginTop: 4 }}><MarkdownText text={pair.question.content} /></div>
                        </div>
                        <div className="rm-example-card">
                          <strong>Your Original Answer</strong>
                          <p style={{ whiteSpace: 'pre-wrap' }}>{pair.answer ? pair.answer.content : 'No answer recorded.'}</p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="history-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18, display: 'flex', gap: 6, alignItems: 'center' }}><Calendar size={17} /> Personalized Improvement Plan</h2>
              <div className="vz2-mode-pills">
                {([3, 7, 14] as const).map((d) => (
                  <button key={d} type="button" className={planDays === d ? 'active' : ''} onClick={() => setPlanDays(d)}>{d} Days</button>
                ))}
              </div>
            </div>
            <div className="rm-task-list">
              {improvementPlan.map((step) => (
                <div key={step.day} className="rm-task-row">
                  <span className="lang-pill mono">Day {step.day}</span>
                  <div style={{ flex: 1 }}>
                    <strong>{step.title}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>{step.action}</div>
                  </div>
                  <a href={step.href} className="btn sm">Open <ArrowRight size={12} /></a>
                </div>
              ))}
            </div>
          </section>

          <section className="history-card" style={{ padding: 14, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', fontSize: 12.5 }}>
            <strong>PDF Export Privacy:</strong>
            <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={exportIncludeTranscript} onChange={(e) => setExportIncludeTranscript(e.target.checked)} /> Include full transcript
            </label>
            <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={exportHidePersonal} onChange={(e) => setExportHidePersonal(e.target.checked)} /> Hide personal role/resume info
            </label>
          </section>
          {exportIncludeTranscript && (
            <section className="history-card" style={{ padding: 16 }}>
              <h3 style={{ margin: '0 0 8px' }}>Session Transcript</h3>
              {turns.map((t) => (
                <div key={t.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <strong>{t.role === 'assistant' ? (t.speaker || 'AI Interviewer') : 'Candidate'}: </strong>
                  <span>{t.content}</span>
                </div>
              ))}
            </section>
          )}
        </main>
      </div>
    );
  }

  // ============================================================
  // RENDER: ACTIVE INTERVIEW WORKSPACE
  // ============================================================
  if (isActiveSession) {
    return (
      <div className="home-shell">
        <header className="home-nav">
          <div className="brand">
            <div className="brand-icon"><Bot size={18} /></div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{mode} · {difficulty}</div>
              <div className="muted" style={{ fontSize: 11.5 }}>{targetRole} · {activeProfile.displayName}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="nav-pill mono" aria-label={`Question ${counters.displayCurrent} of ${counters.limit}`}>
              Q {counters.displayCurrent}/{counters.limit}
            </span>
            <span className="nav-pill mono" title="Candidate response time (pauses during AI processing)">
              <Clock size={12} /> {timeLimitSec > 0 ? formatClock(remainingTimeSec) : formatClock(elapsedCandidateSec)}
            </span>
            <button type="button" className="btn sm" onClick={() => setFocusMode((v) => !v)} title="Focus Mode">
              {focusMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
            <button type="button" className="btn sm danger-outline" onClick={() => setConfirmEndOpen(true)}>
              End Interview
            </button>
          </div>
        </header>

        <div className="bar-track" style={{ height: 4, borderRadius: 0 }}>
          <div className="bar-fill" style={{ width: `${counters.progressPct}%` }} />
        </div>

        <main className="home-main" style={{ maxWidth: focusMode ? 880 : 1220, display: 'grid', gridTemplateColumns: (!focusMode && showTranscript) ? 'minmax(0, 1.4fr) minmax(260px, 0.6fr)' : '1fr', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Active Interviewer Card & Pinned Current Question */}
            <section className="history-card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 38, height: 38, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: 13, color: '#fff', background: activeProfile.accent,
                      boxShadow: aiSpeaking ? `0 0 0 4px ${activeProfile.accent}44` : undefined,
                    }}
                  >
                    {activeProfile.initials}
                  </div>
                  <div>
                    <strong style={{ fontSize: 14 }}>{activeProfile.displayName}</strong>
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      {status === 'preparing' || status === 'processing'
                        ? 'Preparing next question…'
                        : status === 'generating_feedback'
                          ? 'Generating final learning report…'
                          : aiSpeaking
                            ? 'AI Speaking…'
                            : listening
                              ? 'Listening to candidate…'
                              : status === 'completed'
                                ? 'Interview Completed'
                                : 'Awaiting your answer'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  {lastAiQuestion && (
                    <>
                      <button type="button" className="btn sm" onClick={() => speakText(lastAiQuestion.content)} title="Repeat question aloud">
                        <Volume2 size={13} /> Repeat
                      </button>
                      {aiSpeaking && (
                        <button type="button" className="btn sm" onClick={stopSpeech}><Square size={12} /> Stop</button>
                      )}
                    </>
                  )}
                  <select className="input sm-select" value={ttsRate} onChange={(e) => setTtsRate(Number(e.target.value))} aria-label="Speaking speed">
                    <option value={0.85}>0.85x</option>
                    <option value={1}>1.0x</option>
                    <option value={1.15}>1.15x</option>
                    <option value={1.3}>1.3x</option>
                  </select>
                  <button type="button" className="btn sm" onClick={() => setShowSubtitles((v) => !v)}>
                    {showSubtitles ? 'Hide Captions' : 'Show Captions'}
                  </button>
                </div>
              </div>

              {showSubtitles && lastAiQuestion ? (
                <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <MarkdownText text={lastAiQuestion.content} />
                </div>
              ) : (status === 'preparing' || status === 'generating_feedback') ? (
                <div className="muted" style={{ padding: 12 }}>
                  {status === 'generating_feedback' ? 'Compiling your structured advisory report from the actual transcript…' : 'Starting your personalized interview session…'}
                </div>
              ) : null}
            </section>

            {/* Optional Integrated Workspaces (Real Execution / Real Diagram / Local Cam!) */}
            {commMode === 'coding' && <LiveCodingPanel onSnapshotChange={setCodeSnapshot} />}
            {commMode === 'sql' && <LiveSqlPanel onSnapshotChange={setSqlSnapshot} />}
            {commMode === 'system_design' && <SystemDesignWhiteboard onSummaryChange={setDesignSummary} />}
            {commMode === 'camera' && <CameraPracticePanel />}

            {/* Error Recovery Banner (Preserves Answer + Safe Retry!) */}
            {error && (
              <div className="vz2-mycode-alert warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span><AlertTriangle size={14} style={{ verticalAlign: 'middle' }} /> {error}</span>
                {pendingRetryPayload && (
                  <button
                    type="button"
                    className="btn sm primary"
                    onClick={() =>
                      callAi(pendingRetryPayload.history, {
                        isClarification: pendingRetryPayload.isClarification,
                        requestSummary: pendingRetryPayload.requestSummary,
                      })
                    }
                  >
                    <RotateCcw size={12} /> Retry Without Losing Slot
                  </button>
                )}
              </div>
            )}

            {/* Answer Composer (Disabled automatically after final configured answer!) */}
            <section className="history-card" style={{ padding: 14 }}>
              {voiceNote && <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{voiceNote}</div>}
              <form onSubmit={(e) => handleSendAnswer(e, false)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <textarea
                  className="input"
                  rows={4}
                  placeholder={
                    counters.limitReached
                      ? 'Question limit reached — generating final learning report…'
                      : listening
                        ? 'Listening… speak clearly (you can edit before sending)'
                        : 'Explain your reasoning clearly (Shift+Enter for newline)…'
                  }
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={status === 'processing' || status === 'preparing' || status === 'generating_feedback' || counters.limitReached}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className={`btn sm ${listening ? 'primary' : ''}`} onClick={toggleMic} disabled={counters.limitReached}>
                      {listening ? <MicOff size={14} /> : <Mic size={14} />} {listening ? 'Stop Mic' : 'Speak'}
                    </button>
                    <button type="button" className="btn sm" onClick={handleClarify} disabled={!lastAiQuestion || status !== 'awaiting_answer'}>
                      Ask Clarification
                    </button>
                    <button type="button" className="btn sm" onClick={() => handleSendAnswer(undefined, true)} disabled={status !== 'awaiting_answer'}>
                      Skip Question
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="btn primary"
                    disabled={!input.trim() || status === 'processing' || status === 'preparing' || status === 'generating_feedback' || counters.limitReached}
                  >
                    <Send size={14} /> Send Answer
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Collapsible Transcript Sidebar */}
          {!focusMode && (
            <aside className="history-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', maxHeight: '76vh' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>Transcript ({turns.length})</strong>
                <button type="button" className="btn sm" onClick={() => setShowTranscript(false)}>Hide</button>
              </div>
              <div className="chat-list" style={{ flex: 1, overflowY: 'auto' }}>
                {turns.map((t) => (
                  <div key={t.id} className={`chat-bubble ${t.role === 'assistant' ? 'interviewer' : 'candidate'}`} style={{ fontSize: 12.5 }}>
                    <div className="chat-meta">
                      <strong>{t.role === 'assistant' ? (t.speaker || 'AI') : 'You'}</strong>
                      {t.kind === 'clarification' && <span className="lang-pill" style={{ fontSize: 9.5 }}>Clarification</span>}
                    </div>
                    <div className="chat-text">
                      {t.role === 'assistant' ? <MarkdownText text={t.content} /> : <span style={{ whiteSpace: 'pre-wrap' }}>{t.content}</span>}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
            </aside>
          )}
        </main>

        {confirmEndOpen && (
          <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setConfirmEndOpen(false)}>
            <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
              <div className="vz2-modal-head">
                <h3 style={{ margin: 0, fontSize: 17 }}>End Interview?</h3>
              </div>
              <div className="vz2-modal-body" style={{ fontSize: 13.5 }}>
                You have answered <strong>{counters.answeredCount}</strong> of <strong>{targetQuestions}</strong> questions. Generate your final learning report now or discard this session?
              </div>
              <div className="vz2-modal-foot">
                <button type="button" className="btn sm" onClick={() => setConfirmEndOpen(false)}>Cancel</button>
                <button type="button" className="btn sm danger-outline" onClick={() => { persistSessionRecord('interrupted', turns, null); handleReset(); }}>Discard</button>
                <button type="button" className="btn sm primary" disabled={turns.length < 2} onClick={() => { setConfirmEndOpen(false); callAi(turns, { requestSummary: true }); }}>
                  End &amp; Generate Report
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // RENDER: CONFIGURATION & HISTORY (MODERN 2-COLUMN DESKTOP)
  // ============================================================
  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}><ArrowLeft size={14} /> Home</button>
          {roadmapReturn && onReturnToRoadmap && (
            <button type="button" className="btn sm" onClick={() => { clearRoadmapReturn(); onReturnToRoadmap(roadmapReturn.trackId); }}>
              <ArrowLeft size={13} /> {roadmapReturn.trackTitle}
            </button>
          )}
          <div className="brand-icon"><Code2 size={18} /></div>
          <span className="brand-name">AI Mock Interview</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          {onOpenCoach && (
            <button type="button" className="btn sm" onClick={onOpenCoach}><Sparkles size={13} /> STAR Coach</button>
          )}
          {modelTag && <span className="nav-pill">{modelTag}</span>}
        </div>
      </header>

      <main className="home-main" style={{ maxWidth: 1240 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28 }}>AI Mock Interview</h1>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
              Practice with strict question limits, real voice/text, resume &amp; JD analysis, live coding, SQLite, system design &amp; structured reports.
            </p>
          </div>
          <div className="vz2-mode-pills">
            <button type="button" className={pageTab === 'setup' ? 'active' : ''} onClick={() => setPageTab('setup')}>Configure Interview</button>
            <button type="button" className={pageTab === 'history' ? 'active' : ''} onClick={() => setPageTab('history')}>
              <History size={13} style={{ verticalAlign: 'middle' }} /> History ({historyList.length})
            </button>
          </div>
        </div>

        {pageTab === 'history' ? (
          <section className="history-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Search by role, mode or difficulty…" value={histSearch} onChange={(e) => setHistSearch(e.target.value)} />
              <select className="input" value={histFilterMode} onChange={(e) => setHistFilterMode(e.target.value)}>
                <option value="All">All Modes</option>
                {Array.from(new Set(historyList.map((h) => h.mode))).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            {filteredHistory.length === 0 ? (
              <div className="empty-state">No saved AI mock interviews yet. Complete an interview to review reports and compare progress here.</div>
            ) : (
              <div className="rm-task-list">
                {filteredHistory.map((h) => (
                  <div key={h.id} className="rm-task-row" style={{ flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <strong>{h.mode}</strong> <span className="muted">· {h.targetRole}</span>
                      <div className="muted" style={{ fontSize: 11.5 }}>
                        {new Date(h.date).toLocaleString()} · {h.difficulty} · {h.questionsAnswered}/{h.questionLimit} Qs · {formatClock(h.durationSec)} · Rubric {h.rubricVersion}
                      </div>
                    </div>
                    <span className="lang-pill">{h.status}</span>
                    {h.report && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          setMode(h.mode);
                          setTargetQuestions(h.questionLimit);
                          setTurns(h.turns);
                          setReport(h.report);
                          setStatus('feedback_ready');
                        }}
                      >
                        View Report
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn sm danger-outline"
                      onClick={() => setHistoryList(deleteInterviewRecord(h.id))}
                      aria-label="Delete saved interview"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(290px, 0.65fr)', gap: 16, alignItems: 'start' }}>
            {/* LEFT PANEL: CONFIGURATION */}
            <section className="history-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <strong style={{ fontSize: 14 }}>1. Choose Interview Mode ({INTERVIEW_MODES.length})</strong>
                  <div className="rm-search-box" style={{ maxWidth: 240 }}>
                    <Search size={13} className="muted" />
                    <input className="input" placeholder="Search modes…" value={modeSearch} onChange={(e) => setModeSearch(e.target.value)} />
                  </div>
                </div>
                <div className="filter-chips" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
                  {(['All', 'Favorites', 'Recent', ...INTERVIEW_CATEGORIES] as const).map((cat) => (
                    <button key={cat} type="button" className={`filter-chip ${modeCategory === cat ? 'active' : ''}`} onClick={() => setModeCategory(cat)}>
                      {cat}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8, maxHeight: 230, overflowY: 'auto', paddingRight: 4 }}>
                  {filteredModes.map((m) => {
                    const isSel = mode === m.id;
                    const isFav = favModes.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          border: isSel ? '2px solid var(--accent)' : '1px solid var(--border)',
                          background: isSel ? 'rgba(99,102,241,0.14)' : 'var(--surface-2)',
                          cursor: 'pointer',
                          position: 'relative',
                        }}
                        onClick={() => {
                          setMode(m.id);
                          if (m.recommendedComm) setCommMode(m.recommendedComm);
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          <strong style={{ fontSize: 12.2 }}>{m.label}</strong>
                          <button
                            type="button"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: isFav ? '#f59e0b' : 'var(--muted)', padding: 0 }}
                            onClick={(e) => { e.stopPropagation(); toggleFavMode(m.id); }}
                            aria-label="Toggle favorite mode"
                          >
                            <Star size={12} fill={isFav ? '#f59e0b' : 'none'} />
                          </button>
                        </div>
                        <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{m.desc}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Essential Controls */}
              <div className="field-row">
                <label className="field"><span>Target Role</span><input className="input" value={targetRole} onChange={(e) => setTargetRole(e.target.value)} required /></label>
                <label className="field">
                  <span>Experience Level</span>
                  <select className="input" value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}>
                    {['College Student', 'Fresher', 'Internship Candidate', 'Entry Level', '1–2 Years', '3–5 Years', '5+ Years'].map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Difficulty</span>
                  <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value as DifficultyOption)}>
                    {['Beginner', 'Intermediate', 'Advanced', 'Expert', 'Adaptive'].map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>Question Limit (Strict)</span>
                  <select
                    className="input"
                    value={[3, 5, 8, 10, 15, 20].includes(targetQuestions) ? String(targetQuestions) : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        setTargetQuestions(Number(e.target.value));
                        setCustomQuestions(e.target.value);
                      }
                    }}
                  >
                    {[3, 5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n} Questions</option>)}
                    <option value="custom">Custom Count</option>
                  </select>
                </label>
                <label className="field">
                  <span>Custom Qs</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    className="input mono"
                    value={customQuestions}
                    onChange={(e) => {
                      setCustomQuestions(e.target.value);
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 1 && v <= 30) setTargetQuestions(Math.floor(v));
                    }}
                  />
                </label>
                <label className="field">
                  <span>Time Limit</span>
                  <select className="input" value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))}>
                    <option value={0}>Untimed</option>
                    {[5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} Minutes</option>)}
                  </select>
                </label>
              </div>

              <div className="field-row">
                <label className="field">
                  <span>Communication Mode</span>
                  <select className="input" value={commMode} onChange={(e) => setCommMode(e.target.value as CommMode)}>
                    <option value="text">Text Interview</option>
                    <option value="voice">Voice Interview</option>
                    <option value="voice_text">Voice + Text</option>
                    <option value="coding">Live Coding Interview</option>
                    <option value="sql">Live SQL Interview (SQLite)</option>
                    <option value="system_design">System Design Whiteboard</option>
                    <option value="camera">Optional Camera Practice</option>
                  </select>
                </label>
                <label className="field">
                  <span>Language (AI &amp; Voice)</span>
                  <select className="input" value={interviewLang} onChange={(e) => setInterviewLang(e.target.value as typeof interviewLang)}>
                    <option value="en-US">English (US)</option>
                    <option value="hi-IN">Hindi (हिन्दी)</option>
                    <option value="bn-IN">Bengali (বাংলা)</option>
                  </select>
                </label>
                <label className="field">
                  <span>Interviewer Style</span>
                  <select className="input" value={personality} onChange={(e) => setPersonality(e.target.value)}>
                    {INTERVIEWER_PROFILES.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
                  </select>
                </label>
              </div>

              {/* AI Panel Speaker Selection */}
              {isPanelMode && (
                <div className="vz2-card" style={{ padding: 12 }}>
                  <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 6 }}>AI Panel Interviewers (2–5, shared {targetQuestions}-question budget)</strong>
                  <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
                    {INTERVIEWER_PROFILES.slice(5, 13).map((p) => {
                      const on = panelRoles.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`filter-chip ${on ? 'active' : ''}`}
                          onClick={() =>
                            setPanelRoles((prev) =>
                              on ? (prev.length > 2 ? prev.filter((x) => x !== p.id) : prev) : prev.length < 5 ? [...prev, p.id] : prev
                            )
                          }
                        >
                          {p.displayName}
                        </button>
                      );
                    })}
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                    Allocation: {panelAlloc.map((a) => `${a.role} (${a.count}Q)`).join(' · ')}
                  </div>
                </div>
              )}

              {/* Project Viva & Semester Viva Specific Fields */}
              {mode === 'Project Viva' && (
                <div className="vz2-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Project Viva Details</strong>
                  <input className="input" placeholder="Project Title" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} />
                  <textarea className="input" rows={2} placeholder="Brief Abstract & Problem Statement" value={projectAbstract} onChange={(e) => setProjectAbstract(e.target.value)} />
                  <div className="field-row">
                    <input className="input" placeholder="Tech Stack" value={projectStack} onChange={(e) => setProjectStack(e.target.value)} />
                    <input className="input" placeholder="Your Individual Contribution" value={projectContrib} onChange={(e) => setProjectContrib(e.target.value)} />
                  </div>
                </div>
              )}

              {mode === 'Semester Viva' && (
                <label className="field">
                  <span>Viva Subject (Practice questions — not official exam questions)</span>
                  <select className="input" value={vivaSubject} onChange={(e) => setVivaSubject(e.target.value)}>
                    {VIVA_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              )}

              {/* Resume Upload & PII Redaction */}
              <div className="resume-box" style={{ margin: 0 }}>
                <div className="resume-head">
                  <button type="button" className="btn sm" onClick={() => setResumeOpen((v) => !v)}>
                    <FileUp size={13} /> {resumeProfile ? `Resume Attached (${resumeFileName})` : 'Attach Resume (PDF / DOCX / TXT)'}
                  </button>
                  {resumeProfile && <button type="button" className="btn sm danger-outline" onClick={handleClearResume}><Trash2 size={12} /> Clear</button>}
                </div>
                {(resumeOpen || resumeProfile) && (
                  <div className="resume-body">
                    <div className="resume-privacy">
                      <ShieldCheck size={13} />
                      <span>In memory only — treated strictly as untrusted document data.</span>
                    </div>
                    <label style={{ fontSize: 12, display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" checked={redactPii} onChange={(e) => setRedactPii(e.target.checked)} />
                      Redact emails, phone numbers &amp; profile links before sending to AI
                    </label>
                    {!resumeProfile && (
                      <>
                        <div className="resume-tabs">
                          <button type="button" className={`btn sm ${resumeInputMode === 'file' ? 'primary' : ''}`} onClick={() => setResumeInputMode('file')}>Upload File</button>
                          <button type="button" className={`btn sm ${resumeInputMode === 'paste' ? 'primary' : ''}`} onClick={() => setResumeInputMode('paste')}>Paste Text</button>
                        </div>
                        {resumeInputMode === 'file' ? (
                          <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt,.md" onChange={handleResumeFile} disabled={resumeBusy} />
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <textarea className="input resume-textarea" rows={4} placeholder="Paste resume text…" value={resumeRawText} onChange={(e) => setResumeRawText(e.target.value)} />
                            <button type="button" className="btn sm primary" disabled={resumeBusy} onClick={handleAnalyzePasted}>Extract Resume Details</button>
                          </div>
                        )}
                      </>
                    )}
                    {resumeBusy && <div className="muted" style={{ fontSize: 12 }}>Extracting resume…</div>}
                    {resumeError && <div className="form-error">{resumeError}</div>}
                    {resumeProfile && (
                      <div className="resume-fields">
                        <input className="input" placeholder="Skills (comma-separated)" value={resumeProfile.skills.join(', ')} onChange={(e) => updateProfileField('skills', splitComma(e.target.value))} />
                        <textarea className="input resume-textarea" rows={2} placeholder="Projects (one per line)" value={resumeProfile.projects.join('\n')} onChange={(e) => updateProfileField('projects', splitLines(e.target.value))} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Collapsible Advanced Settings (JD, Feedback Preference, Placement Simulation) */}
              <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShowAdvanced((v) => !v)}>
                {showAdvanced ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Job Description &amp; Advanced Settings
              </button>
              {showAdvanced && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label className="field">
                    <span>Feedback Preference</span>
                    <select className="input" value={feedbackPref} onChange={(e) => setFeedbackPref(e.target.value as FeedbackPref)}>
                      <option value="after_completion">After Interview Completion (Recommended)</option>
                      <option value="after_answer">Brief Note After Each Answer</option>
                      <option value="after_round">After Each Round</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Optional Job Description</span>
                    <textarea className="input" rows={3} placeholder="Paste a target job description to tailor questions…" value={jdText} onChange={(e) => setJdText(e.target.value)} />
                  </label>
                  {jdAnalysis && jdAnalysis.mentionedSkills.length > 0 && (
                    <div className="rm-example-card" style={{ fontSize: 12 }}>
                      <strong>JD Skill Match (Advisory)</strong>
                      <p>In Resume: {jdAnalysis.matchedInResume.join(', ') || 'None detected'} · Worth Practicing: {jdAnalysis.practiceFocus.join(', ') || 'All covered!'}</p>
                      <p className="muted">{jdAnalysis.note}</p>
                    </div>
                  )}
                  <div className="vz2-card" style={{ padding: 10 }}>
                    <strong style={{ fontSize: 12.5 }}>Multi-Round Placement Simulation (Unofficial Practice Plan)</strong>
                    <div className="filter-chips" style={{ flexWrap: 'wrap', marginTop: 6 }}>
                      {PLACEMENT_SIM_ROUNDS.map((r) => {
                        const on = simRounds.includes(r.id);
                        return (
                          <button key={r.id} type="button" className={`filter-chip ${on ? 'active' : ''}`} onClick={() => setSimRounds((prev) => (on ? prev.filter((x) => x !== r.id) : [...prev, r.id]))}>
                            {r.label} ({r.defaultMin}m)
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {error && <div className="form-error">{error}</div>}
            </section>

            {/* RIGHT PANEL: LIVE PREVIEW, COVERAGE & READINESS */}
            <aside style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <section className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 42, height: 42, borderRadius: '50%', background: getInterviewerProfile(personality).accent, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                    {getInterviewerProfile(personality).initials}
                  </div>
                  <div>
                    <strong style={{ fontSize: 14.5 }}>{isPanelMode ? `AI Panel (${panelRoles.length})` : getInterviewerProfile(personality).displayName}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>{getInterviewerProfile(personality).tone}</div>
                  </div>
                </div>
                <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div><strong>Mode:</strong> {mode}</div>
                  <div><strong>Role:</strong> {targetRole} ({experienceLevel})</div>
                  <div><strong>Strict Limit:</strong> {targetQuestions} questions{durationMin > 0 ? ` or ${durationMin} min (whichever comes first)` : ' (untimed)'}</div>
                  <div><strong>Format:</strong> {commMode.replace('_', ' + ')} · {interviewLang}</div>
                </div>
                <div>
                  <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 4 }}>Planned Coverage ({plannedAreas.length} areas for {targetQuestions}Q)</strong>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {plannedAreas.map((a) => <span key={a} className="lang-pill">{a}</span>)}
                  </div>
                </div>
                <button type="button" className="btn primary lg" disabled={resumeBusy} onClick={() => handleStart(false)}>
                  <Sparkles size={15} /> Start AI Mock Interview
                </button>
                <button type="button" className="btn sm" onClick={() => handleStart(true)}>
                  <Play size={13} /> Quick Start (Default Settings)
                </button>
              </section>

              <DeviceReadinessPanel
                requireCamera={commMode === 'camera'}
                voiceLang={interviewLang}
                onContinueText={() => setCommMode('text')}
              />

              <div className="vz2-card" style={{ padding: 12, fontSize: 11.5 }} >
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                  <ShieldCheck size={13} style={{ color: 'var(--ok)' }} />
                  <strong>Privacy &amp; Integrity Guarantee</strong>
                </div>
                <span className="muted">
                  Personal practice never creates a live room. Uploaded resumes stay in memory. Evaluation reports are strictly advisory and grounded in your actual answers.
                </span>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
};
