import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Code2,
  Copy,
  Download,
  History,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { MarkdownText } from './MarkdownText';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';
import {
  COACH_CATEGORIES,
  COACH_MODES,
  COACH_QUESTION_LIBRARY,
  COMM_LEARNING_PATHS,
  FRESHER_DISCOVERY_PROMPTS,
  FRESHER_EXPERIENCE_SOURCES,
  appendCoachHistory,
  buildSelfIntroDraft,
  combineStarFields,
  consumeCoachHandoff,
  detectPotentialInventions,
  diffWords,
  getFrameworkForMode,
  isReportStale,
  loadCoachBookmarks,
  loadCoachDrafts,
  loadCoachHistory,
  loadStories,
  makeDraftKey,
  saveCoachBookmarks,
  saveCoachDrafts,
  saveStories,
  type BoundFeedbackReport,
  type CoachCategory,
  type CoachDraft,
  type CoachHistoryItem,
  type CoachTab,
  type PersonalStory,
  type StarFields,
} from '../utils/starCoachEngine';

interface CommunicationCoachViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
}

type SpeechRecCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor;
    webkitSpeechRecognition?: SpeechRecCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const CommunicationCoachView: React.FC<CommunicationCoachViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
}) => {
  const [tab, setTab] = useState<CoachTab>('practice');
  const [focusMode, setFocusMode] = useState(false);

  // Independent draft store keyed by `${mode}::${questionId}`
  const [drafts, setDrafts] = useState<Record<string, CoachDraft>>(() => loadCoachDrafts());
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadCoachBookmarks());
  const [history, setHistory] = useState<CoachHistoryItem[]>(() => loadCoachHistory());
  const [stories, setStories] = useState<PersonalStory[]>(() => loadStories());

  // Active mode & question selection
  const [mode, setMode] = useState<string>('Behavioral (STAR Method)');
  const [catFilter, setCatFilter] = useState<'All' | CoachCategory>('All');
  const [questionId, setQuestionId] = useState<string>('q-star-orig');
  const [questionText, setQuestionText] = useState<string>(COACH_QUESTION_LIBRARY[0].text);
  const [editingQuestion, setEditingQuestion] = useState(false);

  // Active draft fields (ALWAYS synchronized independently per mode+question!)
  const [answer, setAnswer] = useState<string>('');
  const [star, setStar] = useState<StarFields>({ situation: '', task: '', action: '', result: '' });
  const [version, setVersion] = useState<number>(1);
  const [lastReport, setLastReport] = useState<BoundFeedbackReport | null>(null);
  const [dismissedFillers, setDismissedFillers] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Consent & Language Settings
  const [consent, setConsent] = useState(false);
  const [speechLang, setSpeechLang] = useState<'en-US' | 'hi-IN' | 'bn-IN'>('en-US');
  const [explainLang, setExplainLang] = useState<'English' | 'Hindi' | 'Bengali'>('English');
  const [targetLang, setTargetLang] = useState<'English' | 'Hindi' | 'Bengali'>('English');

  // AI & Voice state
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelTag, setModelTag] = useState<string | null>(null);
  const [extraAiOutput, setExtraAiOutput] = useState<{ title: string; text: string; flags: string[] } | null>(null);
  const requestSeqRef = useRef(0);

  // Speaking / Recording state (local audio recording NEVER auto-uploaded!)
  const [recordingSpeech, setRecordingSpeech] = useState(false);
  const [measuredSpeechSec, setMeasuredSpeechSec] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [targetSpeakSec, setTargetSpeakSec] = useState<number>(90);
  const [timerPaused, setTimerPaused] = useState(false);
  const [audioConsent, setAudioConsent] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const recRef = useRef<InstanceType<SpeechRecCtor> | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // Self-Introduction Builder state
  const [introName, setIntroName] = useState('');
  const [introEdu, setIntroEdu] = useState('');
  const [introSkills, setIntroSkills] = useState('');
  const [introProj, setIntroProj] = useState('');
  const [introGoal, setIntroGoal] = useState('');
  const [introLen, setIntroLen] = useState<30 | 60 | 90 | 120>(60);
  const [introTone, setIntroTone] = useState<'simple' | 'professional' | 'conversational'>('professional');

  // Story Bank CRUD state
  const [storyTitle, setStoryTitle] = useState('');
  const [storyCat] = useState('Problem Solving');
  const [storySearch, setStorySearch] = useState('');

  // Library & History filters
  const [libSearch, setLibSearch] = useState('');
  const [libDiff, setLibDiff] = useState<'All' | 'Beginner' | 'Intermediate' | 'Advanced'>('All');
  const [histRange, setHistRange] = useState<'7d' | '30d' | 'all'>('all');

  // Load any handoff from AI Mock Interview
  useEffect(() => {
    const h = consumeCoachHandoff();
    if (h) {
      const m = h.mode && COACH_MODES.some((x) => x.id === h.mode) ? h.mode : 'Behavioral (STAR Method)';
      setMode(m);
      setQuestionId(`handoff-${Date.now().toString(36)}`);
      setQuestionText(h.question);
      setAnswer(h.answer);
      setLastReport(null);
    }
  }, []);

  // Stop all mics & audio cleanly on unmount
  useEffect(() => {
    return () => {
      try { recRef.current?.stop(); } catch { /* ignore */ }
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') mediaRecRef.current.stop();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentDraftKey = makeDraftKey(mode, questionId);

  // Persist current draft continuously under its OWN independent key!
  const persistCurrentDraft = useCallback(
    (patch?: Partial<CoachDraft>) => {
      const nextDraft: CoachDraft = {
        key: currentDraftKey,
        mode,
        questionId,
        questionText,
        answer,
        star,
        notes: '',
        version,
        updatedAt: new Date().toISOString(),
        lastReport,
        ...patch,
      };
      setDrafts((prev) => {
        const updated = { ...prev, [nextDraft.key]: nextDraft };
        saveCoachDrafts(updated);
        return updated;
      });
    },
    [currentDraftKey, mode, questionId, questionText, answer, star, version, lastReport]
  );

  // Save draft whenever active answer/star changes
  useEffect(() => {
    if (!answer && !star.situation && !star.task && !star.action && !star.result && !lastReport) return;
    persistCurrentDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answer, star, lastReport, questionText]);

  // Switch mode or question cleanly — NEVER leaks an unrelated answer across questions!
  const switchContext = (nextMode: string, nextQId: string, nextQText: string) => {
    // Save current before leaving
    if (answer || star.situation || star.task || star.action || star.result || lastReport) {
      persistCurrentDraft();
    }
    const targetKey = makeDraftKey(nextMode, nextQId);
    const existing = drafts[targetKey];
    setMode(nextMode);
    setQuestionId(nextQId);
    setQuestionText(existing?.questionText || nextQText);
    setAnswer(existing?.answer ?? '');
    setStar(existing?.star ?? { situation: '', task: '', action: '', result: '' });
    setVersion(existing?.version ?? 1);
    setLastReport(existing?.lastReport ?? null);
    setExtraAiOutput(null);
    setError(null);
    setCompareOpen(false);
    setEditingQuestion(false);
    setMeasuredSpeechSec(0);
    setDismissedFillers([]);
  };

  const handleModeChange = (nextMode: string) => {
    const defaultQ =
      COACH_QUESTION_LIBRARY.find((q) => q.modeId === nextMode) ??
      COACH_QUESTION_LIBRARY[0];
    switchContext(nextMode, defaultQ.id, defaultQ.text);
  };

  const framework = useMemo(() => getFrameworkForMode(mode), [mode]);
  const stale = useMemo(
    () => isReportStale(lastReport, mode, questionText, answer),
    [lastReport, mode, questionText, answer]
  );

  // Import lazily to keep metrics deterministic & pure
  const metrics = useMemo(() => {
    const trimmed = answer.trim();
    const tokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
    const words = tokens.length;
    const rawSents = trimmed ? trimmed.split(/[.!?।]+/).map((s) => s.trim()).filter(Boolean) : [];
    const sentences = rawSents.length;
    const avgSentenceLen = sentences > 0 ? Math.round(words / sentences) : 0;
    const longSentences = rawSents.filter((s) => s.split(/\s+/).length >= 28).length;
    const fillerPatterns = [
      { id: 'um', label: 'um', regex: /\bum+\b/gi, tip: 'Replace with a short silent pause.' },
      { id: 'uh', label: 'uh', regex: /\buh+\b/gi, tip: 'Take a breath instead of filling silence.' },
      { id: 'basically', label: 'basically', regex: /\bbasically\b/gi, tip: 'Often removable without losing meaning.' },
      { id: 'actually', label: 'actually', regex: /\bactually\b/gi, tip: 'Keep only when marking real contrast.' },
      { id: 'you_know', label: 'you know', regex: /\byou know\b/gi, tip: 'Pause briefly to let the point land.' },
      { id: 'i_mean', label: 'i mean', regex: /\bi mean\b/gi, tip: 'State the clearer phrasing directly.' },
      { id: 'like', label: 'like', regex: /\blike\b/gi, tip: 'Keep when comparing or meaning "such as".' },
      { id: 'kind_of', label: 'kind of', regex: /\bkind of\b/gi, tip: 'Use a more specific verb.' },
      { id: 'sort_of', label: 'sort of', regex: /\bsort of\b/gi, tip: 'Be explicit where possible.' },
    ];
    const dismissed = new Set(dismissedFillers);
    const fillers: Array<{ id: string; label: string; count: number; tip: string }> = [];
    let fillerTotal = 0;
    for (const f of fillerPatterns) {
      if (dismissed.has(f.id)) continue;
      const m = trimmed.match(f.regex);
      if (m && m.length > 0) {
        fillers.push({ id: f.id, label: f.label, count: m.length, tip: f.tip });
        fillerTotal += m.length;
      }
    }
    const low = trimmed.toLowerCase();
    const starPresence = {
      situation: /\b(during|when|while|project|internship|semester|college|team|problem|issue|faced)\b/.test(low) && words >= 10,
      task: /\b(responsible|responsibility|goal|task|asked|assigned|needed to|expected|my role|objective)\b/.test(low),
      action: /\b(i implemented|i built|i fixed|i wrote|i added|i changed|i checked|i tested|i decided|i debugged|i used|i updated|i created)\b/.test(low),
      result: /\b(result|outcome|afterwards|after that|improved|reduced|resolved|fixed the|passed|learned|verified|completed)\b/.test(low),
    };
    const wpm = measuredSpeechSec >= 5 && words > 0 ? Math.round((words / measuredSpeechSec) * 60) : null;
    return { words, sentences, avgSentenceLen, longSentences, fillers, fillerTotal, starPresence, wpm };
  }, [answer, measuredSpeechSec, dismissedFillers]);

  // Voice Dictation (discloses browser-vendor speech service honestly!)
  const startDictation = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError('Speech recognition is unavailable in this browser (try Chrome or Edge). Text practice remains active.');
      return;
    }
    setSpeechError(null);
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = speechLang;
    rec.onresult = (ev) => {
      let chunk = '';
      for (let i = 0; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) chunk += `${ev.results[i][0].transcript} `;
      }
      if (chunk.trim()) setAnswer((prev) => `${prev ? `${prev.trimEnd()} ` : ''}${chunk.trim()}`);
    };
    rec.onerror = (ev) => {
      setSpeechError(`Microphone error: ${ev.error || 'permission denied'}. Text input still works.`);
      setRecordingSpeech(false);
    };
    rec.onend = () => {
      setRecordingSpeech(false);
      if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
    };
    recRef.current = rec;
    setRecordingSpeech(true);
    setTimerPaused(false);
    timerRef.current = window.setInterval(() => {
      setMeasuredSpeechSec((s) => s + 1);
    }, 1000);
    rec.start();
  };

  const stopDictation = () => {
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setRecordingSpeech(false);
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
  };

  const togglePauseTimer = () => {
    if (!recordingSpeech) return;
    if (timerPaused) {
      setTimerPaused(false);
      timerRef.current = window.setInterval(() => setMeasuredSpeechSec((s) => s + 1), 1000);
    } else {
      setTimerPaused(true);
      if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
    }
  };

  const startLocalAudioRecording = async () => {
    if (!audioConsent || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunksRef.current.push(ev.data); };
      mr.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        setRecordingAudio(false);
      };
      mediaRecRef.current = mr;
      mr.start();
      setRecordingAudio(true);
    } catch {
      setSpeechError('Audio recording permission denied.');
    }
  };

  const readQuestionAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (recordingSpeech) stopDictation(); // Prevent TTS from being transcribed!
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(questionText);
    u.lang = speechLang;
    window.speechSynthesis.speak(u);
  };

  // Authoritative AI Coach call with request sequence protection against stale overwrites!
  const callCoachAi = async (opts: {
    actionType: 'analyze' | 'rewrite' | 'translate' | 'follow_up';
    rewriteStyle?: string;
    title?: string;
  }) => {
    if (!consent) {
      setError('Check the transcript consent box before sending your answer to the AI provider. (Local metrics above already work without consent.)');
      return;
    }
    if (answer.trim().length < 20) {
      setError('Write or dictate at least 20 characters for useful feedback.');
      return;
    }
    const seq = ++requestSeqRef.current;
    const snapMode = mode;
    const snapQId = questionId;
    const snapQText = questionText;
    const snapAnswer = answer;
    const nextVersion = version + (opts.actionType === 'analyze' ? 1 : 0);

    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: snapMode,
          question: snapQText,
          answer: snapAnswer,
          durationSec: measuredSpeechSec >= 5 ? measuredSpeechSec : undefined,
          fillerCount: metrics.fillerTotal,
          wordCount: metrics.words,
          consent: true,
          actionType: opts.actionType,
          rewriteStyle: opts.rewriteStyle,
          explanationLanguage: explainLang,
          targetLanguage: targetLang,
        }),
      });
      const data = await res.json();
      if (seq !== requestSeqRef.current) return; // Discard delayed stale response!
      if (!res.ok || !data.review) {
        setError(data.message || data.error || 'AI Communication Coach unavailable.');
        return;
      }
      if (data.provider && data.model) setModelTag(`${data.provider} · ${data.model}`);

      const flags = detectPotentialInventions(snapAnswer, data.review);

      if (opts.actionType === 'analyze') {
        const bound: BoundFeedbackReport = {
          id: `rep-${Date.now().toString(36)}`,
          mode: snapMode,
          questionId: snapQId,
          submittedQuestion: snapQText,
          submittedAnswer: snapAnswer,
          answerVersion: nextVersion,
          analyzedAt: new Date().toISOString(),
          providerTag: data.provider && data.model ? `${data.provider} · ${data.model}` : null,
          reportText: data.review,
          potentialInventions: flags,
          confirmedAccurate: false,
        };
        setVersion(nextVersion);
        setLastReport(bound);
        setExtraAiOutput(null);
        setHistory(
          appendCoachHistory({
            id: bound.id,
            date: bound.analyzedAt,
            mode: snapMode,
            questionId: snapQId,
            questionText: snapQText,
            answer: snapAnswer,
            version: nextVersion,
            inputType: measuredSpeechSec >= 5 ? 'spoken' : 'text',
            durationSec: measuredSpeechSec,
            words: metrics.words,
            fillers: metrics.fillerTotal,
            wpm: metrics.wpm,
            reportText: data.review,
          })
        );
      } else {
        setExtraAiOutput({
          title: opts.title || (opts.actionType === 'rewrite' ? `Suggested Rewrite (${opts.rewriteStyle})` : opts.actionType === 'translate' ? `Translated (${targetLang})` : 'Follow-Up Question'),
          text: data.review,
          flags,
        });
      }
    } catch {
      if (seq === requestSeqRef.current) setError('Unable to reach AI Communication Coach. Your draft is preserved.');
    } finally {
      if (seq === requestSeqRef.current) setBusy(false);
    }
  };

  const toggleBookmark = (qId: string) => {
    const next = bookmarks.includes(qId) ? bookmarks.filter((x) => x !== qId) : [...bookmarks, qId];
    setBookmarks(next);
    saveCoachBookmarks(next);
  };

  const handleCombineStar = () => {
    const combined = combineStarFields(star);
    setAnswer(combined.text);
    setTab('practice');
  };

  const handleSaveStory = () => {
    const title = storyTitle.trim() || questionText.slice(0, 48);
    const story: PersonalStory = {
      id: `st-${Date.now().toString(36)}`,
      title,
      category: storyCat,
      project: '',
      situation: star.situation,
      task: star.task,
      action: star.action,
      result: star.result,
      lessons: '',
      tags: [storyCat],
      bookmarked: false,
      archived: false,
      updatedAt: new Date().toISOString(),
    };
    const next = [story, ...stories];
    setStories(next);
    saveStories(next);
    setStoryTitle('');
  };

  const deleteStory = (id: string) => {
    const next = stories.filter((s) => s.id !== id);
    setStories(next);
    saveStories(next);
  };

  const filteredModes = useMemo(
    () => (catFilter === 'All' ? COACH_MODES : COACH_MODES.filter((m) => m.category === catFilter)),
    [catFilter]
  );

  const filteredLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return COACH_QUESTION_LIBRARY.filter((item) => {
      if (libDiff !== 'All' && item.difficulty !== libDiff) return false;
      if (q && !`${item.text} ${item.category} ${item.objective}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [libSearch, libDiff]);

  const filteredHistory = useMemo(() => {
    const now = Date.now();
    return history.filter((h) => {
      if (histRange === '7d' && now - Date.parse(h.date) > 7 * 86_400_000) return false;
      if (histRange === '30d' && now - Date.parse(h.date) > 30 * 86_400_000) return false;
      return true;
    });
  }, [history, histRange]);

  const currentIdx = COACH_QUESTION_LIBRARY.findIndex((q) => q.id === questionId);
  const diffTokens = useMemo(
    () => (lastReport && compareOpen ? diffWords(lastReport.submittedAnswer, answer) : []),
    [lastReport, answer, compareOpen]
  );

  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}><ArrowLeft size={14} /> Home</button>
          <div className="brand-icon"><Code2 size={18} /></div>
          <span className="brand-name">Communication &amp; STAR Coach</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <a href="#/ai-interview?mode=Behavioral%20%2F%20HR" className="btn sm">
            Start Behavioral Mock <ArrowRight size={12} />
          </a>
          <button type="button" className="btn sm" onClick={() => setFocusMode((v) => !v)} title="Focus Mode">
            {focusMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          {modelTag && <span className="nav-pill"><Sparkles size={11} /> {modelTag}</span>}
        </div>
      </header>

      <main className="home-main" style={{ maxWidth: 1320 }}>
        {/* Compact Header + Tabs */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 27 }}>AI Communication &amp; STAR Coach</h1>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 13.5 }}>
              Fact-preserving answer coaching with independent drafts, stale-feedback detection, Speaking Studio &amp; private Story Bank.
            </p>
          </div>
          <span className="chip-green">Advisory Only</span>
        </div>

        {/* Accurate 3-Tier Privacy Disclosure */}
        <div className="resume-privacy" style={{ marginBottom: 12, fontSize: 12 }}>
          <ShieldCheck size={14} />
          <span>
            <strong>Privacy:</strong> Local text metrics run purely in your browser. Optional microphone dictation uses your <em>browser vendor&apos;s speech service</em> (e.g. Chrome/Edge), NOT CodePair Studio&apos;s server. Transcripts are sent to the configured AI provider <strong>only when you check consent</strong>. Audio recordings stay strictly local.
          </span>
        </div>

        <nav className="pc-tabs" role="tablist" aria-label="STAR Coach sections" style={{ marginBottom: 14 }}>
          {([
            ['practice', 'Practice'],
            ['builder', 'Guided STAR Builder'],
            ['speaking', 'Speaking Studio'],
            ['stories', `My Stories (${stories.length})`],
            ['library', `Question Library (${COACH_QUESTION_LIBRARY.length})`],
            ['history', `History & Progress (${history.length})`],
          ] as Array<[CoachTab, string]>).map(([id, lbl]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`pc-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
              {lbl}
            </button>
          ))}
        </nav>

        {/* ==================== TAB: PRACTICE ==================== */}
        {tab === 'practice' && (
          <div style={{ display: 'grid', gridTemplateColumns: focusMode ? '1fr' : 'minmax(220px, 0.25fr) minmax(0, 1fr) minmax(240px, 0.28fr)', gap: 14, alignItems: 'start' }}>
            {/* LEFT PANEL: Modes & Quick Questions */}
            {!focusMode && (
              <aside className="history-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 13 }}>Practice Modes ({COACH_MODES.length})</strong>
                <select className="input sm-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value as typeof catFilter)}>
                  <option value="All">All Categories</option>
                  {COACH_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 360, overflowY: 'auto' }}>
                  {filteredModes.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`roadmap-track-card ${mode === m.id ? 'active' : ''}`}
                      style={{ padding: '8px 10px', fontSize: 12.2 }}
                      onClick={() => handleModeChange(m.id)}
                    >
                      <strong>{m.label}</strong>
                      <span className="muted" style={{ fontSize: 10.5 }}>{m.category}</span>
                    </button>
                  ))}
                </div>
              </aside>
            )}

            {/* CENTER PANEL: Expandable Question Card + Answer Editor + Feedback */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Multiline Expandable Question Card (Fixes Truncated Input!) */}
              <div className="history-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className="lang-pill">{mode}</span>
                    <span className="lang-pill">{framework.title}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <button type="button" className="btn sm" onClick={readQuestionAloud} title="Read aloud"><Volume2 size={13} /></button>
                    <button type="button" className="btn sm" onClick={() => toggleBookmark(questionId)} title="Bookmark">
                      <Bookmark size={13} fill={bookmarks.includes(questionId) ? 'currentColor' : 'none'} />
                    </button>
                    <button type="button" className="btn sm" onClick={() => navigator.clipboard?.writeText(questionText)} title="Copy"><Copy size={13} /></button>
                    <button type="button" className="btn sm" onClick={() => setEditingQuestion((v) => !v)}>{editingQuestion ? 'Done' : 'Edit Q'}</button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        const prevIdx = (currentIdx - 1 + COACH_QUESTION_LIBRARY.length) % COACH_QUESTION_LIBRARY.length;
                        const q = COACH_QUESTION_LIBRARY[prevIdx];
                        switchContext(q.modeId, q.id, q.text);
                      }}
                    >Prev</button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        const nextIdx = (currentIdx + 1) % COACH_QUESTION_LIBRARY.length;
                        const q = COACH_QUESTION_LIBRARY[nextIdx];
                        switchContext(q.modeId, q.id, q.text);
                      }}
                    >Next</button>
                  </div>
                </div>
                {editingQuestion ? (
                  <textarea className="input" rows={3} value={questionText} onChange={(e) => setQuestionText(e.target.value)} style={{ fontSize: 15, fontWeight: 600 }} />
                ) : (
                  <div style={{ fontSize: 16.5, fontWeight: 600, lineHeight: 1.45, color: 'var(--text)' }}>{questionText}</div>
                )}
                <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                  Draft is stored independently for this mode &amp; question ({version > 1 ? `v${version}` : 'v1'}). Switching modes never leaks unrelated answers.
                </div>
              </div>

              {/* Answer Editor */}
              <div className="history-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <strong style={{ fontSize: 13.5 }}>Your Answer (Real Facts Only)</strong>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select className="input sm-select" value={speechLang} onChange={(e) => setSpeechLang(e.target.value as typeof speechLang)} aria-label="Speech language">
                      <option value="en-US">Dictation: EN</option>
                      <option value="hi-IN">Dictation: HI</option>
                      <option value="bn-IN">Dictation: BN</option>
                    </select>
                    {recordingSpeech ? (
                      <button type="button" className="btn sm danger-outline" onClick={stopDictation}><MicOff size={13} /> Stop ({formatClock(measuredSpeechSec)})</button>
                    ) : (
                      <button type="button" className="btn sm" disabled={!speechSupported} onClick={startDictation}><Mic size={13} /> Dictate</button>
                    )}
                    <button type="button" className="btn sm" onClick={() => setAnswer('')}><Trash2 size={13} /> Clear</button>
                  </div>
                </div>
                <textarea
                  className="input resume-textarea"
                  rows={7}
                  placeholder={`Write or dictate your genuine experience using the ${framework.title}. Leave unknown outcomes blank — we will ask or keep [placeholders] instead of inventing details.`}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                />
                {speechError && <div className="form-error">{speechError}</div>}

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--muted)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  I consent to sending this transcript to the configured AI provider solely for advisory, fact-preserving feedback.
                </label>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="button" className="btn primary" disabled={busy || answer.trim().length < 20} onClick={() => callCoachAi({ actionType: 'analyze' })}>
                    <Sparkles size={14} /> {busy ? 'Analyzing…' : stale ? 'Analyze Updated Answer' : 'Analyze My Answer'}
                  </button>
                  <button type="button" className="btn sm" disabled={busy || answer.trim().length < 20} onClick={() => callCoachAi({ actionType: 'follow_up', title: 'Targeted Follow-Up Question' })}>
                    Ask Follow-Up
                  </button>
                  <button type="button" className="btn sm" disabled={busy || answer.trim().length < 20} onClick={() => callCoachAi({ actionType: 'rewrite', rewriteStyle: 'concise and natural', title: 'Concise Fact-Preserving Rewrite' })}>
                    Make Concise
                  </button>
                  <button type="button" className="btn sm" disabled={busy || answer.trim().length < 20} onClick={() => callCoachAi({ actionType: 'rewrite', rewriteStyle: 'simple clear English', title: 'Simple English Rewrite' })}>
                    Simple English
                  </button>
                  <select className="input sm-select" value={targetLang} onChange={(e) => setTargetLang(e.target.value as typeof targetLang)}>
                    <option value="English">To English</option>
                    <option value="Hindi">To Hindi</option>
                    <option value="Bengali">To Bengali</option>
                  </select>
                  <button type="button" className="btn sm" disabled={busy || answer.trim().length < 20} onClick={() => callCoachAi({ actionType: 'translate', title: `Faithful Translation (${targetLang})` })}>
                    Translate
                  </button>
                </div>
                {error && <div className="form-error">{error}</div>}
              </div>

              {/* STALE FEEDBACK WARNING BANNER (CRITICAL FIX!) */}
              {stale && lastReport && (
                <div className="vz2-mycode-alert warn" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <span>
                    <AlertTriangle size={14} style={{ verticalAlign: 'middle' }} /> <strong>Your answer has changed since the last analysis</strong> (report below is for v{lastReport.answerVersion}).
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn sm primary" onClick={() => callCoachAi({ actionType: 'analyze' })}>Analyze Updated Answer</button>
                    <button type="button" className="btn sm" onClick={() => setCompareOpen((v) => !v)}>{compareOpen ? 'Hide Diff' : 'Compare Before & After'}</button>
                    <button type="button" className="btn sm" onClick={() => setAnswer(lastReport.submittedAnswer)}>Restore Previous Draft</button>
                  </div>
                </div>
              )}

              {/* Before / After Word Diff */}
              {compareOpen && lastReport && (
                <div className="history-card" style={{ padding: 14, fontSize: 13 }}>
                  <strong style={{ display: 'block', marginBottom: 6 }}>Changes Since Last Analyzed Answer (v{lastReport.answerVersion})</strong>
                  <div style={{ lineHeight: 1.7 }}>
                    {diffTokens.map((tok, i) => (
                      <span
                        key={i}
                        style={{
                          marginRight: 4,
                          padding: tok.kind === 'same' ? 0 : '1px 4px',
                          borderRadius: 4,
                          textDecoration: tok.kind === 'removed' ? 'line-through' : undefined,
                          background: tok.kind === 'added' ? 'rgba(16,185,129,0.22)' : tok.kind === 'removed' ? 'rgba(244,63,94,0.20)' : undefined,
                        }}
                      >
                        {tok.text}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Extra Rewrite / Follow-Up / Translation Box */}
              {extraAiOutput && (
                <div className="ai-review-box" style={{ margin: 0 }}>
                  <div className="ai-review-head"><span><Sparkles size={12} /> {extraAiOutput.title} (Fact-Preserving)</span></div>
                  {extraAiOutput.flags.length > 0 && (
                    <div className="vz2-mycode-alert warn" style={{ margin: '8px 12px 0', fontSize: 12 }}>
                      <AlertTriangle size={13} /> <strong>Fact Check Needed:</strong> {extraAiOutput.flags.join(' · ')} — verify before using!
                    </div>
                  )}
                  <div className="ai-review-body"><MarkdownText text={extraAiOutput.text} /></div>
                </div>
              )}

              {/* Bound Coaching Report */}
              {lastReport && (
                <div className="ai-review-box" style={{ margin: 0, opacity: stale ? 0.72 : 1 }}>
                  <div className="ai-review-head" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <span><Sparkles size={12} /> Coaching Report v{lastReport.answerVersion} {stale ? '(Outdated — Re-analyze to update)' : '(Advisory)'}</span>
                    <span className="mono" style={{ fontSize: 10.5 }}>{new Date(lastReport.analyzedAt).toLocaleTimeString()}</span>
                  </div>
                  {lastReport.potentialInventions.length > 0 && (
                    <div className="vz2-mycode-alert warn" style={{ margin: '8px 12px 0', fontSize: 12 }}>
                      <AlertTriangle size={13} /> <strong>Unconfirmed details flagged:</strong> {lastReport.potentialInventions.join(' · ')}. Never accept claims you did not actually do!
                    </div>
                  )}
                  <div className="ai-review-body"><MarkdownText text={lastReport.reportText} /></div>
                  <div style={{ padding: '0 14px 12px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12 }}>
                    <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={lastReport.confirmedAccurate}
                        onChange={(e) => setLastReport((prev) => (prev ? { ...prev, confirmedAccurate: e.target.checked } : prev))}
                      />
                      I confirm any suggested wording accurately matches my real experience
                    </label>
                    <select className="input sm-select" value={explainLang} onChange={(e) => setExplainLang(e.target.value as typeof explainLang)}>
                      <option value="English">Feedback: English</option>
                      <option value="Hindi">Feedback: Hindi</option>
                      <option value="Bengali">Feedback: Bengali</option>
                    </select>
                  </div>
                </div>
              )}
            </section>

            {/* RIGHT PANEL: Live Metrics & Contextual Framework Coverage */}
            {!focusMode && (
              <aside className="history-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <strong style={{ fontSize: 13 }}>Live Communication Metrics</strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div className="rm-kpi"><strong>{metrics.words}</strong><span>Words</span></div>
                  <div className="rm-kpi"><strong>{metrics.sentences}</strong><span>Sentences</span></div>
                  <div className="rm-kpi"><strong>{metrics.wpm ?? '—'}</strong><span>Speech WPM</span></div>
                  <div className="rm-kpi"><strong>{metrics.fillerTotal}</strong><span>Possible Fillers</span></div>
                </div>
                {metrics.wpm === null && (
                  <div className="muted" style={{ fontSize: 11 }}>Speaking speed calculates only from measured microphone/recording duration (never typing).</div>
                )}
                {metrics.longSentences > 0 && (
                  <div className="muted" style={{ fontSize: 11.5 }}>{metrics.longSentences} long sentence(s) (28+ words) — consider splitting for spoken clarity.</div>
                )}
                {metrics.fillers.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <strong style={{ fontSize: 12 }}>Possible Fillers (click × if intentional)</strong>
                    {metrics.fillers.map((f) => (
                      <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, padding: '4px 6px', borderRadius: 6, background: 'var(--surface-2)' }}>
                        <span>&ldquo;{f.label}&rdquo; ({f.count})</span>
                        <button type="button" style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer' }} onClick={() => setDismissedFillers((p) => [...p, f.id])}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: 12 }}>{framework.title}</strong>
                  {framework.sections.map((sec) => {
                    const hit = framework.title.startsWith('STAR')
                      ? metrics.starPresence[sec.key as keyof typeof metrics.starPresence]
                      : null;
                    return (
                      <div key={sec.key} style={{ padding: '7px 9px', borderRadius: 8, background: 'var(--surface-2)', border: `1px solid ${hit === true ? 'rgba(16,185,129,0.4)' : 'var(--border)'}`, fontSize: 11.5 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <strong>{sec.label}</strong>
                          {hit !== null && <span style={{ color: hit ? 'var(--ok)' : '#f59e0b' }}>{hit ? 'Detected' : 'Check'}</span>}
                        </div>
                        <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>{sec.hint}</div>
                      </div>
                    );
                  })}
                </div>
              </aside>
            )}
          </div>
        )}

        {/* ==================== TAB: GUIDED STAR BUILDER + FRESHER + INTRO ==================== */}
        {tab === 'builder' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
            <section className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Guided STAR Answer Builder</h2>
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                Leave unknown fields blank — <strong>Combine into Natural Answer</strong> keeps editable <code>[placeholders]</code> instead of inventing outcomes.
              </p>
              {([
                ['situation', 'S — Situation', 'Where/when did it happen and what problem existed?'],
                ['task', 'T — Task', 'What was your specific responsibility?'],
                ['action', 'A — Action', 'What did YOU personally do or implement?'],
                ['result', 'R — Result', 'What actually happened afterwards? (Leave blank if unknown)'],
              ] as Array<[keyof StarFields, string, string]>).map(([key, label, hint]) => (
                <label key={key} className="field">
                  <span>{label}</span>
                  <textarea className="input" rows={2} placeholder={hint} value={star[key]} onChange={(e) => setStar((p) => ({ ...p, [key]: e.target.value }))} />
                </label>
              ))}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn primary sm" onClick={handleCombineStar}>Combine into Natural Answer <ArrowRight size={12} /></button>
                <input className="input" style={{ flex: 1, minWidth: 140 }} placeholder="Story title to save…" value={storyTitle} onChange={(e) => setStoryTitle(e.target.value)} />
                <button type="button" className="btn sm" onClick={handleSaveStory}><Plus size={13} /> Save Story</button>
              </div>
            </section>

            <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="history-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>Self-Introduction Builder</h2>
                <div className="field-row">
                  <input className="input" placeholder="Preferred name" value={introName} onChange={(e) => setIntroName(e.target.value)} />
                  <input className="input" placeholder="Degree / Dept" value={introEdu} onChange={(e) => setIntroEdu(e.target.value)} />
                </div>
                <input className="input" placeholder="Core skills (e.g. Java, SQL, React)" value={introSkills} onChange={(e) => setIntroSkills(e.target.value)} />
                <input className="input" placeholder="1–2 genuine projects / assignments" value={introProj} onChange={(e) => setIntroProj(e.target.value)} />
                <div className="field-row">
                  <input className="input" placeholder="Target role" value={introGoal} onChange={(e) => setIntroGoal(e.target.value)} />
                  <select className="input" value={introLen} onChange={(e) => setIntroLen(Number(e.target.value) as typeof introLen)}>
                    <option value={30}>30 seconds</option>
                    <option value={60}>60 seconds</option>
                    <option value={90}>90 seconds</option>
                    <option value={120}>2 minutes</option>
                  </select>
                  <select className="input" value={introTone} onChange={(e) => setIntroTone(e.target.value as typeof introTone)}>
                    <option value="simple">Simple English</option>
                    <option value="professional">Professional</option>
                    <option value="conversational">Conversational</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={() => {
                    switchContext('Self Introduction', 'q-intro-1', 'Tell me about yourself.');
                    setAnswer(buildSelfIntroDraft({ name: introName, education: introEdu, skills: introSkills, projects: introProj, goal: introGoal, lengthSec: introLen, tone: introTone }));
                    setTab('practice');
                  }}
                >
                  Generate Intro Draft (Facts Only)
                </button>
              </div>

              <div className="history-card" style={{ padding: 18 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Fresher Discovery Prompts</h3>
                <p className="muted" style={{ margin: '0 0 8px', fontSize: 12 }}>No job experience needed — pick any genuine student experience:</p>
                <div className="filter-chips" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
                  {FRESHER_EXPERIENCE_SOURCES.map((s) => <span key={s} className="lang-pill">{s}</span>)}
                </div>
                <ul className="rm-lesson-list" style={{ fontSize: 12.5 }}>
                  {FRESHER_DISCOVERY_PROMPTS.map((p, i) => <li key={i}>{p}</li>)}
                </ul>
              </div>
            </section>
          </div>
        )}

        {/* ==================== TAB: SPEAKING STUDIO ==================== */}
        {tab === 'speaking' && (
          <section className="history-card" style={{ padding: 20, maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 19 }}>Speaking Practice Studio</h2>
              <select className="input sm-select" value={targetSpeakSec} onChange={(e) => setTargetSpeakSec(Number(e.target.value))}>
                <option value={0}>Untimed</option>
                {[30, 60, 90, 120, 180, 300].map((s) => <option key={s} value={s}>Target {s}s</option>)}
              </select>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-2)', fontSize: 15, fontWeight: 600 }}>{questionText}</div>
            <div className="rm-kpi-strip">
              <div className="rm-kpi"><strong>{formatClock(measuredSpeechSec)}</strong><span>Speaking Time</span></div>
              <div className="rm-kpi"><strong>{targetSpeakSec > 0 ? formatClock(targetSpeakSec) : '—'}</strong><span>Target</span></div>
              <div className="rm-kpi"><strong>{metrics.words}</strong><span>Words</span></div>
              <div className="rm-kpi"><strong>{metrics.wpm ?? '—'}</strong><span>Measured WPM</span></div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {recordingSpeech ? (
                <>
                  <button type="button" className="btn sm danger-outline" onClick={stopDictation}><MicOff size={14} /> Stop Speaking</button>
                  <button type="button" className="btn sm" onClick={togglePauseTimer}>{timerPaused ? <Play size={14} /> : <Pause size={14} />} {timerPaused ? 'Resume' : 'Pause'}</button>
                </>
              ) : (
                <button type="button" className="btn primary sm" disabled={!speechSupported} onClick={startDictation}><Mic size={14} /> Start Speaking</button>
              )}
              <button type="button" className="btn sm" onClick={() => { stopDictation(); setMeasuredSpeechSec(0); setAnswer(''); }}><RotateCcw size={13} /> Restart</button>
            </div>
            <textarea className="input resume-textarea" rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Live transcript appears here — edit recognition errors before analyzing…" />
            <div className="vz2-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 12, display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={audioConsent} onChange={(e) => setAudioConsent(e.target.checked)} />
                Optional local audio recording (stays strictly in your browser — never uploaded)
              </label>
              {audioConsent && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {!recordingAudio ? (
                    <button type="button" className="btn sm" onClick={startLocalAudioRecording}>Start Audio Recording</button>
                  ) : (
                    <button type="button" className="btn sm danger-outline" onClick={() => mediaRecRef.current?.stop()}>● Stop Recording</button>
                  )}
                  {audioUrl && (
                    <>
                      <audio src={audioUrl} controls style={{ height: 34 }} />
                      <a href={audioUrl} download="star-coach-practice.webm" className="btn sm"><Download size={12} /> Download</a>
                      <button type="button" className="btn sm danger-outline" onClick={() => { URL.revokeObjectURL(audioUrl); setAudioUrl(null); }}><Trash2 size={12} /></button>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== TAB: MY STORIES ==================== */}
        {tab === 'stories' && (
          <section className="history-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 19 }}>Personal STAR Story Bank (Private)</h2>
              <input className="input" style={{ maxWidth: 240 }} placeholder="Search stories…" value={storySearch} onChange={(e) => setStorySearch(e.target.value)} />
            </div>
            {stories.length === 0 ? (
              <div className="empty-state">No saved stories yet. Use the Guided STAR Builder tab to save your first real experience!</div>
            ) : (
              <div className="rm-explore-grid">
                {stories.filter((s) => !storySearch.trim() || `${s.title} ${s.category} ${s.situation}`.toLowerCase().includes(storySearch.toLowerCase())).map((st) => (
                  <article key={st.id} className="rm-explore-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span className="lang-pill">{st.category}</span>
                      <button type="button" className="btn sm danger-outline" onClick={() => deleteStory(st.id)}><Trash2 size={12} /></button>
                    </div>
                    <h3 style={{ margin: '8px 0 4px', fontSize: 15 }}>{st.title}</h3>
                    <p className="muted" style={{ margin: '0 0 8px', fontSize: 12 }}>{st.situation || st.action || 'Draft story'}</p>
                    <button
                      type="button"
                      className="btn sm primary"
                      onClick={() => {
                        setStar({ situation: st.situation, task: st.task, action: st.action, result: st.result });
                        setTab('builder');
                      }}
                    >
                      Open in Builder
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ==================== TAB: QUESTION LIBRARY ==================== */}
        {tab === 'library' && (
          <section className="history-card" style={{ padding: 20 }}>
            <div className="rm-explore-controls">
              <div className="rm-search-box">
                <Search size={14} className="muted" />
                <input className="input" placeholder="Search questions, categories or objectives…" value={libSearch} onChange={(e) => setLibSearch(e.target.value)} />
              </div>
              <select className="input" value={libDiff} onChange={(e) => setLibDiff(e.target.value as typeof libDiff)}>
                <option value="All">All Difficulties</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div className="rm-explore-grid">
              {filteredLibrary.map((q) => (
                <article key={q.id} className="rm-explore-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                    <span className="lang-pill">{q.category}</span>
                    <span className="mono muted" style={{ fontSize: 11 }}>{q.difficulty} · {q.estSec}s</span>
                  </div>
                  <strong style={{ margin: '8px 0 4px', fontSize: 13.5, lineHeight: 1.4 }}>{q.text}</strong>
                  <p className="muted" style={{ margin: '0 0 8px', fontSize: 11.5 }}>{q.objective}</p>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <button type="button" className="btn sm primary" onClick={() => { switchContext(q.modeId, q.id, q.text); setTab('practice'); }}>
                      Practice <ArrowRight size={12} />
                    </button>
                    <button type="button" className="btn sm" onClick={() => toggleBookmark(q.id)}>
                      <Bookmark size={12} fill={bookmarks.includes(q.id) ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ==================== TAB: HISTORY & PROGRESS ==================== */}
        {tab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section className="history-card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <h2 style={{ margin: 0, fontSize: 19, display: 'flex', gap: 6, alignItems: 'center' }}><History size={18} /> Practice History (Actual Attempts)</h2>
                <select className="input sm-select" value={histRange} onChange={(e) => setHistRange(e.target.value as typeof histRange)}>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="all">All Time</option>
                </select>
              </div>
              <div className="rm-kpi-strip" style={{ marginBottom: 14 }}>
                <div className="rm-kpi"><strong>{filteredHistory.length}</strong><span>Total Analyzed</span></div>
                <div className="rm-kpi"><strong>{filteredHistory.filter((h) => h.inputType === 'spoken').length}</strong><span>Spoken Attempts</span></div>
                <div className="rm-kpi"><strong>{filteredHistory.filter((h) => h.inputType === 'text').length}</strong><span>Typed Attempts</span></div>
              </div>
              {filteredHistory.length === 0 ? (
                <div className="empty-state">No analyzed attempts in this window yet.</div>
              ) : (
                <div className="rm-task-list">
                  {filteredHistory.map((h) => (
                    <div key={h.id} className="rm-task-row" style={{ flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <strong>{h.questionText.slice(0, 72)}{h.questionText.length > 72 ? '…' : ''}</strong>
                        <div className="muted" style={{ fontSize: 11.5 }}>
                          {h.mode} · {h.inputType === 'spoken' ? `Spoken (${h.durationSec}s)` : 'Typed'} · {h.words}w · {h.fillers} fillers · {new Date(h.date).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          setMode(h.mode);
                          setQuestionId(h.questionId);
                          setQuestionText(h.questionText);
                          setAnswer(h.answer);
                          setVersion(h.version);
                          setTab('practice');
                        }}
                      >
                        Restore Draft
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="history-card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: 16, display: 'flex', gap: 6, alignItems: 'center' }}><BookOpen size={16} /> Communication Learning Paths</h3>
              <div className="rm-explore-grid">
                {COMM_LEARNING_PATHS.map((p) => (
                  <div key={p.id} className="rm-explore-card">
                    <span className="lang-pill">{p.days} Days</span>
                    <strong style={{ margin: '6px 0 4px' }}>{p.title}</strong>
                    <span className="muted" style={{ fontSize: 12, marginBottom: 8 }}>{p.focus}</span>
                    <a href={p.href} className="btn sm" style={{ alignSelf: 'flex-start' }}>Open Path <ArrowRight size={12} /></a>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
