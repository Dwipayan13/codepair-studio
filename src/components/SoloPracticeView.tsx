import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  History,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  StickyNote,
  Terminal,
  XCircle,
} from 'lucide-react';
import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import type {
  Language,
  PracticeSubmissionRecord,
  RunOutput,
  UserProfile,
  WorkspaceMode,
} from '../../shared/types';
import type { ThemeMode } from '../App';
import { isPyodideLoaded, runPythonInBrowser } from '../utils/pythonRunner';
import { runCodeLocally } from '../utils/sandboxRunner';
import { CodeEditor } from './CodeEditor';
import { ConfirmDialog } from './ConfirmDialog';
import { MarkdownText } from './MarkdownText';
import { ThemeToggle } from './ThemeToggle';
import {
  formatCountdownHuman,
  getDailyProblem,
  getMsUntilNextDaily,
  markDailyCompleted,
  markDailyOpened,
} from '../utils/dailyChallenge';
import { clearRoadmapReturn, loadRoadmapReturn } from '../utils/roadmapHelpers';

interface SoloPracticeViewProps {
  problemId: string;
  user: UserProfile | null;
  workspaceMode?: WorkspaceMode;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onSelectProblem: (nextProblemId: string) => void;
  onUseInInterview?: (problemId: string, title: string, durationMin: number) => Promise<void> | void;
  initialLanguage?: Language;
  onReturnToRoadmap?: (trackId: string) => void;
}

type TimerMode = 'none' | 'stopwatch' | 'countdown';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function getLearningOutcome(passed: number, total: number, aiAssisted: boolean): string {
  if (total === 0) return 'Practice Attempt Recorded';
  if (passed === total) {
    return aiAssisted
      ? 'Good understanding (AI-assisted)'
      : 'Excellent understanding (Solved independently!)';
  }
  const ratio = passed / total;
  if (ratio >= 0.5) return 'Needs revision — close to passing!';
  return 'More practice recommended';
}

export const SoloPracticeView: React.FC<SoloPracticeViewProps> = ({
  problemId,
  user,
  workspaceMode = 'candidate',
  theme,
  onCycleTheme,
  onBack,
  onOpenAuth,
  onSelectProblem,
  onUseInInterview,
  initialLanguage,
  onReturnToRoadmap,
}) => {
  const roadmapReturn = useMemo(() => loadRoadmapReturn(), []);
  const [confirmInterviewOpen, setConfirmInterviewOpen] = useState(false);
  const canUseInInterview = Boolean(
    onUseInInterview &&
      (workspaceMode === 'interviewer' || user?.role === 'interviewer' || user?.role === 'both')
  );
  const problem = useMemo(() => findProblem(problemId), [problemId]);
  const nextProblem = useMemo(() => {
    const idx = PROBLEM_BANK.findIndex((p) => p.id === problem.id);
    return PROBLEM_BANK[(idx + 1) % PROBLEM_BANK.length];
  }, [problem.id]);

  const localStorageKey = `codepair:solo:${problem.id}`;

  const [language, setLanguage] = useState<Language>('javascript');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [bookmarked, setBookmarked] = useState(false);

  // Personal Timer (independent, NEVER deletes code on expiry!)
  const [timerMode, setTimerMode] = useState<TimerMode>('countdown');
  const [timerDurationSec, setTimerDurationSec] = useState(problem.timeLimitMin * 60);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerHidden, setTimerHidden] = useState(false);
  const [timeExpired, setTimeExpired] = useState(false);

  // Editor & Execution
  const [editorFontSize, setEditorFontSize] = useState(13.5);
  const [editorWrap, setEditorWrap] = useState(false);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'local'>(
    user ? 'idle' : 'local'
  );

  // Panels
  const [leftTab, setLeftTab] = useState<'desc' | 'hints' | 'editorial' | 'subs' | 'notes'>('desc');
  const [bottomTab, setBottomTab] = useState<'tests' | 'console' | 'report'>('tests');
  const [mentorOpen, setMentorOpen] = useState(true);

  // Progress & Submissions
  const [submissions, setSubmissions] = useState<PracticeSubmissionRecord[]>([]);
  const [lastReport, setLastReport] = useState<PracticeSubmissionRecord | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [aiAssisted, setAiAssisted] = useState(false);

  // AI Coding Mentor state
  const [mentorLevel, setMentorLevel] = useState<number>(1);
  const [mentorStyle, setMentorStyle] = useState('Friendly Senior Developer');
  const [mentorLang, setMentorLang] = useState('English');
  const [mentorInput, setMentorInput] = useState('');
  const [mentorBusy, setMentorBusy] = useState(false);
  const [mentorMsgs, setMentorMsgs] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [mentorError, setMentorError] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);

  const currentCode = drafts[language] ?? problem.starterCode[language];

  // Mark today's daily challenge opened if the user opens it directly
  useEffect(() => {
    if (problem.id === getDailyProblem().id) {
      markDailyOpened();
    }
  }, [problem.id]);

  // Persist current problem state (server for logged-in users, localStorage for guests)
  const persistSession = useCallback(
    (patch?: Partial<{
      language: Language;
      drafts: Record<string, string>;
      notes: string;
      timerMode: TimerMode;
      timerDurationSec: number;
      elapsedSec: number;
      hintsUsed: number;
      aiAssisted: boolean;
    }>) => {
      const payload = {
        language: patch?.language ?? language,
        drafts: patch?.drafts ?? drafts,
        notes: patch?.notes ?? notes,
        timerMode: patch?.timerMode ?? timerMode,
        timerDurationSec: patch?.timerDurationSec ?? timerDurationSec,
        elapsedSec: patch?.elapsedSec ?? elapsedSec,
        hintsUsed: patch?.hintsUsed ?? hintsUsed,
        aiAssisted: patch?.aiAssisted ?? aiAssisted,
      };
      try {
        localStorage.setItem(localStorageKey, JSON.stringify(payload));
        localStorage.setItem('codepair:lastSoloProblem', problem.id);
      } catch {
        // ignore storage quota errors
      }
      if (!user) {
        setSaveState('local');
        return;
      }
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        fetch(`/api/practice/${problem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(payload),
        })
          .then((r) => setSaveState(r.ok ? 'saved' : 'local'))
          .catch(() => setSaveState('local'));
      }, 450);
    },
    [
      aiAssisted,
      drafts,
      elapsedSec,
      hintsUsed,
      language,
      localStorageKey,
      notes,
      problem.id,
      timerDurationSec,
      timerMode,
      user,
    ]
  );

  // Load saved practice session & submissions when switching problem or user
  useEffect(() => {
    setOutput(null);
    setLastReport(null);
    setTimeExpired(false);
    setTimerRunning(false);
    setMentorMsgs([]);
    setMentorError(null);
    setLeftTab('desc');
    setBottomTab('tests');

    // Load local backup first for instant restore
    let loadedLocal = false;
    try {
      const raw = localStorage.getItem(localStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        setLanguage(initialLanguage ?? parsed.language ?? 'javascript');
        setDrafts(parsed.drafts ?? {});
        setNotes(parsed.notes ?? '');
        setTimerMode(parsed.timerMode ?? 'countdown');
        setTimerDurationSec(parsed.timerDurationSec ?? problem.timeLimitMin * 60);
        setElapsedSec(parsed.elapsedSec ?? 0);
        setHintsUsed(parsed.hintsUsed ?? 0);
        setAiAssisted(Boolean(parsed.aiAssisted));
        loadedLocal = true;
      }
    } catch {
      // ignore parse errors
    }
    if (!loadedLocal) {
      setLanguage(initialLanguage ?? 'javascript');
      setDrafts({});
      setNotes('');
      setTimerMode('countdown');
      setTimerDurationSec(problem.timeLimitMin * 60);
      setElapsedSec(0);
      setHintsUsed(0);
      setAiAssisted(false);
    }

    if (!user) {
      try {
        const rawSubs = localStorage.getItem(`codepair:solo-subs:${problem.id}`);
        setSubmissions(rawSubs ? (JSON.parse(rawSubs) as PracticeSubmissionRecord[]) : []);
      } catch {
        setSubmissions([]);
      }
      setBookmarked(false);
      setSaveState('local');
      return;
    }

    fetch(`/api/practice/${problem.id}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.session) {
          setSaveState('saved');
          return;
        }
        const s = d.session;
        setLanguage(s.language);
        setDrafts(s.drafts ?? {});
        setNotes(s.notes ?? '');
        setTimerMode(s.timerMode ?? 'countdown');
        setTimerDurationSec(s.timerDurationSec ?? problem.timeLimitMin * 60);
        setElapsedSec(s.elapsedSec ?? 0);
        setHintsUsed(s.hintsUsed ?? 0);
        setAiAssisted(Boolean(s.aiAssisted));
        setSaveState('saved');
      })
      .catch(() => {});

    fetch(`/api/practice/${problem.id}/submissions`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setSubmissions(d.submissions ?? []))
      .catch(() => {});

    fetch('/api/bookmarks', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setBookmarked((d.bookmarkedIds ?? []).includes(problem.id)))
      .catch(() => {});
  }, [localStorageKey, problem.id, problem.timeLimitMin, user]);

  // Personal timer ticker
  useEffect(() => {
    if (!timerRunning || timerMode === 'none') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (timerMode === 'countdown' && next >= timerDurationSec) {
          setTimerRunning(false);
          setTimeExpired(true);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerMode, timerDurationSec, timerRunning]);

  const handleCodeChange = (nextCode: string) => {
    const nextDrafts = { ...drafts, [language]: nextCode };
    setDrafts(nextDrafts);
    setOutput(null); // Never show stale test results after editing
    persistSession({ drafts: nextDrafts });
  };

  const handleLanguageChange = (nextLang: Language) => {
    // Save current buffer before switching so returning restores exact code
    const nextDrafts = { ...drafts, [language]: currentCode };
    setDrafts(nextDrafts);
    setLanguage(nextLang);
    setOutput(null);
    persistSession({ language: nextLang, drafts: nextDrafts });
  };

  const handleToggleBookmark = async () => {
    if (!user) {
      onOpenAuth('login');
      return;
    }
    const res = await fetch(`/api/bookmarks/${problem.id}`, {
      method: 'POST',
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      setBookmarked(Boolean(data.bookmarked));
    }
  };

  const executeCode = async (): Promise<RunOutput> => {
    if (language === 'javascript') {
      return runCodeLocally('javascript', currentCode, user?.name || 'You', problem);
    }
    if (language === 'python') {
      return runPythonInBrowser(currentCode, user?.name || 'You', problem);
    }
    return runCodeLocally('java', currentCode, user?.name || 'You', problem);
  };

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setOutput(null);
    setBottomTab('tests');
    try {
      const res = await executeCode();
      setOutput(res);
    } finally {
      setRunning(false);
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setOutput(null);
    try {
      const res = await executeCode();
      setOutput(res);
      const passed = res.passedCount ?? 0;
      const total = res.totalCount ?? 0;
      const statusLabel =
        total > 0
          ? passed === total
            ? 'Accepted'
            : passed > 0
              ? 'Partially Correct'
              : 'Wrong Answer'
          : res.stderr
            ? 'Runtime Error'
            : 'Attempted';

      if (user) {
        const subRes = await fetch(`/api/practice/${problem.id}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            language,
            code: currentCode,
            passedCount: passed,
            totalCount: total,
            statusLabel,
            durationMs: res.durationMs ?? 0,
            activeSec: elapsedSec,
            hintsUsed,
            aiAssisted,
          }),
        });
        if (subRes.ok) {
          const data = await subRes.json();
          setLastReport(data.submission);
          setSubmissions((prev) => [data.submission, ...prev]);
          if (total > 0 && passed === total && problem.id === getDailyProblem().id) {
            markDailyCompleted(problem.id);
          }
          setBottomTab('report');
          persistSession();
          return;
        }
      }

      // Guest local submission history (persisted in this browser via localStorage!)
      const localSub: PracticeSubmissionRecord = {
        id: `local-${Date.now().toString(36)}`,
        problemId: problem.id,
        language,
        code: currentCode,
        passedCount: passed,
        totalCount: total,
        accepted: total > 0 && passed === total,
        statusLabel,
        durationMs: res.durationMs ?? 0,
        activeSec: elapsedSec,
        hintsUsed,
        aiAssisted,
        createdAt: new Date().toISOString(),
      };
      setSubmissions((prev) => {
        const next = [localSub, ...prev].slice(0, 30);
        try {
          localStorage.setItem(`codepair:solo-subs:${problem.id}`, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      setLastReport(localSub);
      if (localSub.accepted && problem.id === getDailyProblem().id) {
        markDailyCompleted(problem.id);
      }
      setBottomTab('report');
    } finally {
      setSubmitting(false);
    }
  };

  const askMentor = async (questionText: string, levelOverride?: number) => {
    const q = questionText.trim();
    if (!q || mentorBusy) return;
    const usedLevel = levelOverride ?? mentorLevel;
    setMentorBusy(true);
    setMentorError(null);
    setMentorMsgs((prev) => [...prev, { role: 'user', text: q }]);
    setMentorInput('');
    setAiAssisted(true);
    persistSession({ aiAssisted: true });

    const failedTests = output?.tests
      ?.filter((t) => !t.passed)
      .slice(0, 3)
      .map((t) => `${t.label}: expected ${t.expectedText}, got ${t.error ?? t.actualText}`)
      .join('\n');

    try {
      const res = await fetch('/api/ai/mentor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemId: problem.id,
          language,
          code: currentCode,
          question: q,
          helpLevel: usedLevel,
          personality: mentorStyle,
          explanationLanguage: mentorLang,
          lastError: output?.stderr || undefined,
          failedTests: failedTests || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.review) {
        setMentorError(data.message || data.error || 'AI mentor unavailable.');
        return;
      }
      setMentorMsgs((prev) => [...prev, { role: 'assistant', text: data.review }]);
    } catch {
      setMentorError('Unable to reach AI mentor endpoint.');
    } finally {
      setMentorBusy(false);
    }
  };

  const downloadLearningReport = () => {
    if (!lastReport) return;
    const md = [
      `# Personal Practice Report — ${problem.title}`,
      `- **Difficulty:** ${problem.difficulty}`,
      `- **Language:** ${lastReport.language}`,
      `- **Learning Outcome:** ${getLearningOutcome(lastReport.passedCount, lastReport.totalCount, lastReport.aiAssisted)}`,
      `- **Tests Passed:** ${lastReport.passedCount}/${lastReport.totalCount}`,
      `- **Active Solving Time:** ${formatClock(lastReport.activeSec)}`,
      `- **Hints Used:** ${lastReport.hintsUsed}`,
      `- **AI Assistance Used:** ${lastReport.aiAssisted ? 'Yes' : 'No (Independent)'}`,
      '',
      '## Submitted Code',
      `\`\`\`${lastReport.language}`,
      lastReport.code,
      '```',
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `practice-report-${problem.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const remainingSec = Math.max(0, timerDurationSec - elapsedSec);

  return (
    <div className="room-shell">
      {/* Dedicated Solo Practice Topbar (ZERO room code / hiring verdict / host controls!) */}
      <header className="room-topbar">
        <div className="room-top-left">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={13} /> Problems
          </button>
          {roadmapReturn && onReturnToRoadmap && (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                clearRoadmapReturn();
                onReturnToRoadmap(roadmapReturn.trackId);
              }}
              title={`Return to ${roadmapReturn.trackTitle}`}
            >
              <ArrowLeft size={13} /> {roadmapReturn.trackTitle}
            </button>
          )}
          <div className="room-identity">
            <span className="room-title">{problem.title}</span>
            <span className={`diff-badge ${problem.difficulty.toLowerCase()}`}>
              {problem.difficulty}
            </span>
            <span className="activity-pill" title="Current activity — completely separate from interview rooms">
              Personal Practice
            </span>
            {(user?.role === 'interviewer' || user?.role === 'both') && (
              <span className="account-role-pill" title="Your account role stays unchanged during personal practice">
                {user.role === 'interviewer' ? 'Interviewer Account' : 'Dual Account'}
              </span>
            )}
          </div>
        </div>

        {/* Personal Timer */}
        <div className="timer-cluster">
          <Clock size={14} />
          {!timerHidden && (
            <span className="timer-digits">
              {timerMode === 'none'
                ? 'No timer'
                : timerMode === 'stopwatch'
                  ? formatClock(elapsedSec)
                  : formatClock(remainingSec)}
            </span>
          )}
          <select
            className="input sm-select"
            style={{ width: 96, padding: '2px 4px', fontSize: 11 }}
            value={timerMode === 'none' ? 'none' : timerMode === 'stopwatch' ? 'sw' : String(Math.round(timerDurationSec / 60))}
            aria-label="Personal timer mode"
            onChange={(e) => {
              const v = e.target.value;
              setTimerRunning(false);
              setTimeExpired(false);
              if (v === 'none') {
                setTimerMode('none');
              } else if (v === 'sw') {
                setTimerMode('stopwatch');
              } else {
                setTimerMode('countdown');
                setTimerDurationSec(Number(v) * 60);
                setElapsedSec(0);
              }
            }}
          >
            <option value="none">No Timer</option>
            <option value="sw">Stopwatch</option>
            <option value={String(problem.timeLimitMin)}>{problem.timeLimitMin}m (Rec)</option>
            <option value="15">15m</option>
            <option value="30">30m</option>
            <option value="45">45m</option>
            <option value="60">60m</option>
          </select>
          {timerMode !== 'none' && (
            <>
              <button
                type="button"
                className="icon-pill"
                onClick={() => setTimerRunning((r) => !r)}
                title={timerRunning ? 'Pause personal timer' : 'Start personal timer'}
              >
                {timerRunning ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <button
                type="button"
                className="icon-pill"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSec(0);
                  setTimeExpired(false);
                }}
                title="Reset personal timer"
              >
                <RotateCcw size={12} />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-pill"
            onClick={() => setTimerHidden((h) => !h)}
            title={timerHidden ? 'Show timer' : 'Hide timer'}
            style={{ fontSize: 10, width: 'auto', padding: '0 6px' }}
          >
            {timerHidden ? 'Show' : 'Hide'}
          </button>
        </div>

        <div className="room-top-right">
          <span className="nav-pill" title="Draft save status">
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'saved'
                ? 'Saved'
                : 'Local only (Guest)'}
          </span>
          <button
            type="button"
            className={`icon-pill ${bookmarked ? 'active' : ''}`}
            onClick={handleToggleBookmark}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark problem'}
          >
            <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className={`btn sm ${mentorOpen ? 'primary' : ''}`}
            onClick={() => setMentorOpen((v) => !v)}
          >
            <Bot size={13} /> AI Mentor
          </button>
          {canUseInInterview && (
            <button
              type="button"
              className="btn sm"
              onClick={() => setConfirmInterviewOpen(true)}
              title="Intentionally create a live interview room using this problem"
            >
              Use in Interview
            </button>
          )}
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <ConfirmDialog
        open={confirmInterviewOpen}
        title="Use This Problem in a Live Interview?"
        message={`This will intentionally create a new live interview room preloaded with "${problem.title}". Your personal practice draft and submissions will stay completely separate.`}
        confirmLabel="Create Interview Room"
        onConfirm={() => {
          setConfirmInterviewOpen(false);
          onUseInInterview?.(problem.id, problem.title, problem.timeLimitMin);
        }}
        onCancel={() => setConfirmInterviewOpen(false)}
      />

      {timeExpired && (
        <div className="guide-strip">
          <span>
            <strong>Time&apos;s up!</strong> Your code is completely safe. Continue practicing, add 5 minutes, or submit your solution.
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="guide-close"
              onClick={() => {
                setTimerDurationSec((s) => s + 300);
                setTimeExpired(false);
                setTimerRunning(true);
              }}
            >
              +5 min
            </button>
            <button type="button" className="guide-close" onClick={() => setTimeExpired(false)}>
              Continue
            </button>
          </div>
        </div>
      )}

      {!user && (
        <div className="guide-strip">
          <span>
            <strong>Guest Solo Practice:</strong> Code is saved locally in this browser. Sign in to sync progress, submissions, and dashboard streaks.
          </span>
          <button type="button" className="guide-close" onClick={() => onOpenAuth('login')}>
            Sign In
          </button>
        </div>
      )}

      <main className={`room-grid ${mentorOpen ? 'with-rubric' : ''}`}>
        {/* Left Panel: Description / Hints / Editorial / Submissions / Notes */}
        <section className="pane left-pane">
          <div className="pane-tabs">
            <button className={`pane-tab ${leftTab === 'desc' ? 'active' : ''}`} onClick={() => setLeftTab('desc')}>
              <BookOpen size={12} /> Desc
            </button>
            <button
              className={`pane-tab ${leftTab === 'hints' ? 'active' : ''}`}
              onClick={() => {
                setLeftTab('hints');
                if (hintsUsed === 0) {
                  setHintsUsed(1);
                  persistSession({ hintsUsed: 1 });
                }
              }}
            >
              <Lightbulb size={12} /> Hints
            </button>
            <button className={`pane-tab ${leftTab === 'editorial' ? 'active' : ''}`} onClick={() => setLeftTab('editorial')}>
              <Code2 size={12} /> Editorial
            </button>
            <button className={`pane-tab ${leftTab === 'subs' ? 'active' : ''}`} onClick={() => setLeftTab('subs')}>
              <History size={12} /> Subs
            </button>
            <button className={`pane-tab ${leftTab === 'notes' ? 'active' : ''}`} onClick={() => setLeftTab('notes')}>
              <StickyNote size={12} /> Notes
            </button>
          </div>

          <div className="problem-view">
            {leftTab === 'desc' && (
              <>
                <h2 className="pv-title">{problem.title}</h2>
                <div className="pv-cat">{problem.category} · Rec: {problem.timeLimitMin}m</div>
                <p className="pv-prompt">{problem.prompt}</p>
                <div className="pv-section">
                  <div className="section-label">Examples</div>
                  {problem.examples.map((ex, i) => (
                    <div key={i} className="example-box">
                      <div><strong>Input:</strong> <code>{ex.input}</code></div>
                      <div><strong>Output:</strong> <code>{ex.output}</code></div>
                      {ex.explanation && <div className="ex-exp">{ex.explanation}</div>}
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
              </>
            )}

            {leftTab === 'hints' && (
              <div className="pv-section">
                <div className="section-label">Progressive Hints</div>
                <ul className="hints-box">
                  {problem.hints.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            )}

            {leftTab === 'editorial' && (
              <div className="pv-section">
                <div className="section-label">Reference Approach ({language})</div>
                <pre className="solution-box">{problem.referenceSolution[language]}</pre>
              </div>
            )}

            {leftTab === 'subs' && (
              <div className="pv-section">
                <div className="section-label">Your Submissions ({submissions.length})</div>
                {submissions.length === 0 ? (
                  <div className="notes-empty">
                    {user
                      ? 'No submissions yet for this problem. Click Submit Solution to record your first attempt.'
                      : 'Sign in to view saved submission history across sessions.'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {submissions.map((sub) => (
                      <div key={sub.id} className="example-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className={`diff-badge ${sub.accepted ? 'easy' : 'hard'}`}>
                            {sub.statusLabel} ({sub.passedCount}/{sub.totalCount})
                          </span>
                          <span className="mono" style={{ fontSize: 11 }}>{sub.language}</span>
                        </div>
                        <div className="resume-hint" style={{ marginTop: 4 }}>
                          {new Date(sub.createdAt).toLocaleString()} · {sub.aiAssisted ? 'AI-assisted' : 'Independent'}
                        </div>
                        <button
                          type="button"
                          className="btn sm"
                          style={{ marginTop: 6 }}
                          onClick={() => {
                            const nextDrafts = { ...drafts, [sub.language]: sub.code };
                            setDrafts(nextDrafts);
                            setLanguage(sub.language);
                            setOutput(null);
                            persistSession({ language: sub.language, drafts: nextDrafts });
                          }}
                        >
                          Restore Code
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'notes' && (
              <div className="pv-section">
                <div className="section-label">Personal Notes (Private)</div>
                <textarea
                  className="rubric-textarea"
                  rows={12}
                  placeholder="Write intuition, edge cases, complexity notes, or mistakes to remember..."
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    persistSession({ notes: e.target.value });
                  }}
                />
              </div>
            )}
          </div>
        </section>

        {/* Center Panel: Editor + Bottom Test/Console/Report Panel */}
        <section className="pane editor-pane">
          <div className="editor-toolbar">
            <div className="editor-toolbar-left">
              <select
                className="input sm-select"
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as Language)}
              >
                <option value="javascript">JavaScript (Live Run)</option>
                <option value="python">Python 3 (Live Run)</option>
                <option value="java">Java (Basic Structure Check)</option>
              </select>
              <button type="button" className="icon-pill" onClick={() => setEditorFontSize((s) => Math.max(11, s - 1.5))} style={{ fontSize: 11 }}>A-</button>
              <button type="button" className="icon-pill" onClick={() => setEditorFontSize((s) => Math.min(20, s + 1.5))} style={{ fontSize: 11 }}>A+</button>
              <button type="button" className={`icon-pill ${editorWrap ? 'active' : ''}`} onClick={() => setEditorWrap((w) => !w)} style={{ fontSize: 10, width: 'auto', padding: '0 6px' }}>Wrap</button>
              <button type="button" className="icon-pill" onClick={() => setConfirmResetOpen(true)} title="Reset to starter code">
                <RotateCcw size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn sm" onClick={handleRun} disabled={running || submitting}>
                <Play size={12} />
                {running
                  ? language === 'python' && !isPyodideLoaded()
                    ? 'Loading Python...'
                    : 'Running...'
                  : language === 'java'
                    ? 'Check Structure'
                    : 'Run Tests'}
              </button>
              <button type="button" className="btn primary sm" onClick={handleSubmit} disabled={running || submitting}>
                <CheckCircle2 size={12} /> {submitting ? 'Submitting...' : 'Submit Solution'}
              </button>
            </div>
          </div>

          <div className="editor-body">
            <CodeEditor
              value={currentCode}
              language={language}
              fontSize={editorFontSize}
              wordWrap={editorWrap}
              onChange={handleCodeChange}
              onRunShortcut={handleRun}
            />
          </div>

          <div className="console-pane">
            <div className="console-head">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button type="button" className={`pane-tab ${bottomTab === 'tests' ? 'active' : ''}`} onClick={() => setBottomTab('tests')}>
                  <Terminal size={12} /> Tests
                  {output?.tests && (
                    <span className={`test-summary-pill ${output.passedCount === output.totalCount ? 'pass' : 'fail'}`}>
                      {output.passedCount}/{output.totalCount}
                    </span>
                  )}
                </button>
                <button type="button" className={`pane-tab ${bottomTab === 'console' ? 'active' : ''}`} onClick={() => setBottomTab('console')}>
                  Console
                </button>
                {lastReport && (
                  <button type="button" className={`pane-tab ${bottomTab === 'report' ? 'active' : ''}`} onClick={() => setBottomTab('report')}>
                    Learning Report
                  </button>
                )}
              </div>
              {output?.durationMs ? <span className="mono" style={{ fontSize: 11 }}>{output.durationMs}ms</span> : null}
            </div>

            <div className="console-scroll">
              {bottomTab === 'tests' && (
                output?.tests && output.tests.length > 0 ? (
                  <div className="test-grid">
                    {output.tests.map((tc, i) => (
                      <div key={i} className={`test-card ${tc.passed ? 'pass' : 'fail'}`}>
                        <div className="test-card-head">
                          {tc.passed ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                          <strong>{tc.label}</strong>
                          <span className="test-ms">{tc.durationMs}ms</span>
                        </div>
                        <div className="test-kv"><span>In:</span> <code>{tc.argsText}</code></div>
                        <div className="test-kv"><span>Exp:</span> <code>{tc.expectedText}</code></div>
                        {!tc.passed && <div className="test-kv"><span>Got:</span> <code>{tc.error ?? tc.actualText}</code></div>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <pre className="console-body">
                    {output
                      ? [output.stdout, output.stderr].filter(Boolean).join('\n')
                      : language === 'java'
                        ? 'Use "Check Structure" for a basic Java bracket check (does not compile Java).'
                        : 'Press "Run Tests" to test your solution, or "Submit Solution" to save your attempt and generate a Personal Learning Report.'}
                  </pre>
                )
              )}

              {bottomTab === 'console' && (
                <pre className={`console-body ${output?.status ?? ''}`}>
                  {output ? [output.stdout, output.stderr].filter(Boolean).join('\n') || '(no output)' : 'Console output appears here after running.'}
                </pre>
              )}

              {bottomTab === 'report' && lastReport && (
                <div className="ai-review-box">
                  <div className="ai-review-head">
                    <span><Sparkles size={12} /> Personal Learning Report</span>
                    <button type="button" className="btn sm" onClick={downloadLearningReport}>
                      <Download size={12} /> Report (.md)
                    </button>
                  </div>
                  <p style={{ margin: '4px 0', fontSize: 13 }}>
                    <strong>Learning Outcome:</strong> {getLearningOutcome(lastReport.passedCount, lastReport.totalCount, lastReport.aiAssisted)}
                  </p>
                  <div className="resume-hint">
                    Passed: {lastReport.passedCount}/{lastReport.totalCount} · Time: {formatClock(lastReport.activeSec)} · Hints: {lastReport.hintsUsed} · {lastReport.aiAssisted ? 'AI-assisted' : 'Solved Independently'}
                  </div>
                  {problem.id === getDailyProblem().id ? (
                    <>
                      {lastReport.totalCount > 0 && lastReport.passedCount === lastReport.totalCount && (
                        <div style={{ marginTop: 8, fontSize: 12.5, color: '#10b981', fontWeight: 600 }}>
                          Daily Challenge completed! New daily challenge refreshes in {formatCountdownHuman(getMsUntilNextDaily())}.
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                        <button type="button" className="btn sm primary" onClick={onBack}>
                          Back to Home
                        </button>
                        <button type="button" className="btn sm" onClick={() => setBottomTab('tests')}>
                          Retry Problem
                        </button>
                      </div>
                    </>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <button type="button" className="btn sm primary" onClick={() => onSelectProblem(nextProblem.id)}>
                        Next: {nextProblem.title} <ArrowRight size={12} />
                      </button>
                      <button type="button" className="btn sm" onClick={() => setBottomTab('tests')}>
                        Retry Problem
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right Panel: Optional AI Coding Mentor */}
        {mentorOpen && (
          <aside className="pane rubric-pane">
            <div className="rubric-header">
              <div>
                <div className="rubric-title"><Bot size={14} /> AI Coding Mentor</div>
                <div className="rubric-sub">Guided practice — never auto-overwrites your code</div>
              </div>
            </div>
            <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0, overflowY: 'auto' }}>
              <div className="field-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                <select className="input sm-select" style={{ flex: 1, minWidth: 128 }} value={mentorLevel} onChange={(e) => setMentorLevel(Number(e.target.value))} aria-label="AI help level">
                  <option value={1}>Level 1: Small Hint</option>
                  <option value={2}>Level 2: Guided Thinking</option>
                  <option value={3}>Level 3: Algorithm</option>
                  <option value={4}>Level 4: Pseudocode</option>
                  <option value={5}>Level 5: Full Solution</option>
                </select>
                <select className="input sm-select" value={mentorLang} onChange={(e) => setMentorLang(e.target.value)} aria-label="Explanation language">
                  <option>English</option>
                  <option>Hinglish</option>
                  <option>Hindi</option>
                  <option>Bengali</option>
                  <option>Bengali + English</option>
                </select>
              </div>
              <select className="input sm-select" value={mentorStyle} onChange={(e) => setMentorStyle(e.target.value)} aria-label="Mentor teaching style">
                <option>Friendly Senior Developer</option>
                <option>Beginner-Friendly Tutor</option>
                <option>Socratic Tutor</option>
                <option>Placement Preparation Mentor</option>
                <option>Strict Coding Mentor</option>
              </select>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askMentor('Give me a small conceptual hint.', 1)}>Hint</button>
                <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askMentor('Explain my mistake or why my test is failing.', 2)}>Explain Error</button>
                <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askMentor('Explain time and space complexity of my current approach.', 3)}>Complexity</button>
                <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askMentor('Show pseudocode for the optimal approach.', 4)}>Pseudocode</button>
                <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askMentor('Show the complete optimal solution with explanation.', 5)}>Solution</button>
              </div>

              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
                {mentorMsgs.length === 0 ? (
                  <div className="notes-empty">
                    Pick a quick action or ask any question in English, Hinglish, Hindi, or Bengali.
                  </div>
                ) : (
                  mentorMsgs.map((m, i) => (
                    <div key={i} className={`chat-bubble ${m.role === 'assistant' ? 'interviewer' : 'candidate'}`}>
                      <div className="chat-meta"><strong>{m.role === 'assistant' ? 'AI Mentor' : 'You'}</strong></div>
                      <div className="chat-text">
                        {m.role === 'assistant' ? <MarkdownText text={m.text} /> : m.text}
                      </div>
                    </div>
                  ))
                )}
                {mentorBusy && <div className="resume-hint">Thinking...</div>}
                {mentorError && <div className="form-error">{mentorError}</div>}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  askMentor(mentorInput);
                }}
                className="chat-form"
                style={{ padding: 0, background: 'transparent', border: 'none' }}
              >
                <input
                  type="text"
                  className="input"
                  placeholder="Ask your AI mentor..."
                  value={mentorInput}
                  onChange={(e) => setMentorInput(e.target.value)}
                  disabled={mentorBusy}
                />
                <button type="submit" className="btn primary sm" disabled={mentorBusy || !mentorInput.trim()}>
                  <Send size={13} />
                </button>
              </form>
            </div>
          </aside>
        )}
      </main>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Starter Code?"
        message={`This replaces your current ${language} code for "${problem.title}" with the default starter template.`}
        confirmLabel="Reset Code"
        danger
        onConfirm={() => {
          setConfirmResetOpen(false);
          handleCodeChange(problem.starterCode[language]);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
