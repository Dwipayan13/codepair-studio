import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  HelpCircle,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import { ALGO_CATALOG, ALGO_CATEGORIES, ALGO_KEYS, GRAPH_PRESETS } from '../visualizer/catalog';
import { MARKER_META, buildTrace } from '../visualizer/engine';
import { buildDynamicComparison, type ComparisonMetric } from '../visualizer/comparisonRegistry';
import type { AlgoCategory, AlgoDifficulty, AlgoKey, CodeLang, LearningMode, MarkerKind } from '../visualizer/types';
import { findProblem } from '../../shared/problems';
import type { ThemeMode } from '../App';
import { MarkdownText } from './MarkdownText';
import { ThemeToggle } from './ThemeToggle';
import { CustomInputEditor } from './CustomInputEditor';
import { ComplexityPlayground } from './ComplexityPlayground';
import { clearRoadmapReturn, loadRoadmapReturn } from '../utils/roadmapHelpers';

const VisualizerStructures = lazy(() => import('./VisualizerStructures').then((m) => ({ default: m.VisualizerStructures })));
const VisualizerCodeLab = lazy(() => import('./VisualizerCodeLab').then((m) => ({ default: m.VisualizerCodeLab })));
const VisualizerPathfinding = lazy(() => import('./VisualizerPathfinding').then((m) => ({ default: m.VisualizerPathfinding })));
const VisualizerCSSystems = lazy(() => import('./VisualizerCSSystems').then((m) => ({ default: m.VisualizerCSSystems })));
const VisualizerAdvancedLabs = lazy(() => import('./VisualizerAdvancedLabs').then((m) => ({ default: m.VisualizerAdvancedLabs })));

const TAB_FALLBACK = (
  <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)', fontSize: 13.5 }}>
    Loading visualizer lab…
  </div>
);
import {
  ARRAY_PRESETS,
  MAX_ARRAY_LEN,
  arrangeGraphCircle,
  decodeShareState,
  encodeShareState,
  parseArrayInput,
  validateArrayForAlgo,
  validateGraph,
} from '../visualizer/inputUtils';

interface VisualizerViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenProblem?: (problemId: string) => void;
  initialAlgo?: string;
  initialViewMode?: 'core' | 'labs' | 'advanced' | 'pathfinding' | 'cs' | 'code';
  initialCsTopic?: string;
  onReturnToRoadmap?: (trackId: string) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5];
const LAST_ALGO_KEY = 'codepair:vz2-last-algo';
const FAV_KEY = 'codepair:vz2-favs';
const DONE_KEY = 'codepair:vz2-done';
const RECENT_KEY = 'codepair:vz2-recent';

function readArr(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const VisualizerView: React.FC<VisualizerViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
  onOpenProblem,
  initialAlgo,
  initialViewMode,
  initialCsTopic,
  onReturnToRoadmap,
}) => {
  const roadmapReturn = useMemo(() => loadRoadmapReturn(), []);
  const [algo, setAlgo] = useState<AlgoKey>(() => {
    if (initialAlgo && ALGO_CATALOG[initialAlgo as AlgoKey]) {
      return initialAlgo as AlgoKey;
    }
    try {
      const saved = localStorage.getItem(LAST_ALGO_KEY) as AlgoKey | null;
      return saved && ALGO_CATALOG[saved] ? saved : 'quick';
    } catch {
      return 'quick';
    }
  });
  const [search, setSearch] = useState('');
  const [diffFilter, setDiffFilter] = useState<'All' | AlgoDifficulty | 'Favorites' | 'Completed'>('All');
  const [openCats, setOpenCats] = useState<Record<AlgoCategory, boolean>>({
    Sorting: true,
    Searching: true,
    'Array Techniques': true,
    Graphs: true,
  });
  const [favorites, setFavorites] = useState<string[]>(() => readArr(FAV_KEY));
  const [completed, setCompleted] = useState<string[]>(() => readArr(DONE_KEY));
  const [recent, setRecent] = useState<string[]>(() => readArr(RECENT_KEY));

  // Layout toggles
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [learningMode, setLearningMode] = useState<LearningMode>('standard');
  const [viewMode, setViewMode] = useState<'core' | 'labs' | 'advanced' | 'pathfinding' | 'cs' | 'code'>(
    () => initialViewMode ?? 'core'
  );
  const [rightTab, setRightTab] = useState<'code' | 'vars' | 'ai' | 'complexity'>('code');

  // Input state
  const [rawInput, setRawInput] = useState('38, 27, 43, 3, 9, 82, 10, 54');
  const [inputError, setInputError] = useState<string | null>(null);
  const [target, setTarget] = useState(43);
  const [windowK, setWindowK] = useState(3);
  const [graphPresetId, setGraphPresetId] = useState(GRAPH_PRESETS[0].id);
  const [customGraph, setCustomGraph] = useState(() => ({
    id: GRAPH_PRESETS[0].id,
    name: GRAPH_PRESETS[0].name,
    directed: GRAPH_PRESETS[0].directed,
    nodes: GRAPH_PRESETS[0].nodes.map((n) => ({ ...n })),
    edges: GRAPH_PRESETS[0].edges.map((e) => [e[0], e[1]] as [string, string]),
  }));
  const [graphTool, setGraphTool] = useState<'start' | 'connect' | 'remove' | 'delete-node'>('start');
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const [startNode, setStartNode] = useState('A');

  // Universal Custom Input Modal, Undo/Redo, Direct Bar Editing & Share feedback
  const [showInputModal, setShowInputModal] = useState(false);
  const [lastValidNums, setLastValidNums] = useState<number[]>([38, 27, 43, 3, 9, 82, 10, 54]);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [editingBarIdx, setEditingBarIdx] = useState<number | null>(null);
  const [editingBarVal, setEditingBarVal] = useState<string>('');
  const [dragBarIdx, setDragBarIdx] = useState<number | null>(null);
  const [dragOverBarIdx, setDragOverBarIdx] = useState<number | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [inputWarning, setInputWarning] = useState<string | null>(null);

  // Predict the Next Step state (real accuracy tracking!)
  const [predictMode, setPredictMode] = useState(false);
  const [predictAnswer, setPredictAnswer] = useState<string | null>(null);
  const [predictStats, setPredictStats] = useState<{ correct: number; total: number }>(() => {
    try {
      const r = localStorage.getItem('codepair:vz2-predict');
      return r ? JSON.parse(r) : { correct: 0, total: 0 };
    } catch {
      return { correct: 0, total: 0 };
    }
  });
  const [showRaceBars, setShowRaceBars] = useState(true);
  const [compareMetric, setCompareMetric] = useState<ComparisonMetric>('comparisons');
  const [hiddenCompareIds, setHiddenCompareIds] = useState<string[]>([]);
  const [showComplexity, setShowComplexity] = useState(false);

  // Playback state
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMult, setSpeedMult] = useState(1);
  const [showWhy, setShowWhy] = useState(false);
  const [codeLang, setCodeLang] = useState<CodeLang>('javascript');
  const [codeFontSize, setCodeFontSize] = useState(12.5);
  const [copiedCode, setCopiedCode] = useState(false);
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  // AI Tutor state (grounded strictly on current execution step!)
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLang, setAiLang] = useState('English');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiErr, setAiErr] = useState<string | null>(null);

  const meta = ALGO_CATALOG[algo];
  const graphPreset = customGraph;

  // Hydrate favorites, completed & predictStats from /api/progress (safe union merge!)
  useEffect(() => {
    fetch('/api/progress', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const vz = d?.progress?.visualizer;
        if (!vz) return;
        if (Array.isArray(vz.favorites)) {
          setFavorites((prev) => Array.from(new Set([...prev, ...vz.favorites.map(String)])));
        }
        if (Array.isArray(vz.completed)) {
          setCompleted((prev) => Array.from(new Set([...prev, ...vz.completed.map(String)])));
        }
        if (vz.predictStats && typeof vz.predictStats.total === 'number') {
          setPredictStats((prev) => (vz.predictStats.total > prev.total ? vz.predictStats : prev));
        }
      })
      .catch(() => {});
  }, []);

  const syncVizProgress = (nextFavs: string[], nextDone: string[], nextPred: { correct: number; total: number }) => {
    fetch('/api/progress/visualizer', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ payload: { favorites: nextFavs, completed: nextDone, predictStats: nextPred } }),
    }).catch(() => {});
  };

  // Hydrate shareable link state (#/visualizer?share=...) on mount
  useEffect(() => {
    const hash = window.location.hash;
    const qIdx = hash.indexOf('?share=');
    if (qIdx === -1) return;
    const encoded = hash.slice(qIdx + 7).split('&')[0];
    const payload = decodeShareState(encoded);
    if (!payload) return;
    if (ALGO_CATALOG[payload.algo]) setAlgo(payload.algo);
    if (payload.values && payload.values.length > 0) {
      setRawInput(payload.values.join(', '));
      setLastValidNums(payload.values);
    }
    if (typeof payload.target === 'number') setTarget(payload.target);
    if (typeof payload.windowK === 'number') setWindowK(payload.windowK);
    if (payload.graph) {
      setCustomGraph(payload.graph);
      if (payload.startNode) setStartNode(payload.startNode);
    }
    if (typeof payload.stepIdx === 'number' && payload.stepIdx > 0) {
      window.setTimeout(() => setStepIdx(payload.stepIdx!), 80);
    }
  }, []);

  const parsedInput = useMemo(() => parseArrayInput(rawInput, { allowDecimals: true }), [rawInput]);
  const numbers = parsedInput.ok ? parsedInput.values : lastValidNums;

  useEffect(() => {
    if (parsedInput.ok) {
      setLastValidNums(parsedInput.values);
    }
  }, [parsedInput]);

  useEffect(() => {
    if (meta.isGraph) {
      const gv = validateGraph(customGraph, startNode);
      setInputError(gv.ok ? null : gv.error ?? null);
      setInputWarning(gv.warning ?? null);
      return;
    }
    if (!parsedInput.ok) {
      setInputError(parsedInput.error ?? 'Invalid array input.');
      setInputWarning(null);
      return;
    }
    const v = validateArrayForAlgo(algo, parsedInput.values, {
      target: meta.needsTarget ? target : undefined,
      windowK: meta.needsWindow ? windowK : undefined,
    });
    setInputError(v.ok ? null : v.error ?? null);
    setInputWarning(v.warning ?? null);
  }, [algo, meta.isGraph, meta.needsTarget, meta.needsWindow, parsedInput, target, windowK, customGraph, startNode]);

  const commitArrayText = (nextRaw: string) => {
    setUndoStack((s) => [...s.slice(-24), rawInput]);
    setRedoStack([]);
    setRawInput(nextRaw);
    setPlaying(false);
    setStepIdx(0);
  };

  const handleUndoInput = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, rawInput]);
    setRawInput(prev);
    setPlaying(false);
    setStepIdx(0);
  };

  const handleRedoInput = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, rawInput]);
    setRawInput(next);
    setPlaying(false);
    setStepIdx(0);
  };

  const handleQuickShare = async () => {
    const encoded = encodeShareState({
      v: 1,
      algo,
      stepIdx: safeIdx,
      ...(meta.isGraph
        ? { graph: customGraph, startNode }
        : {
            values: numbers,
            target: meta.needsTarget ? target : undefined,
            windowK: meta.needsWindow ? windowK : undefined,
          }),
    });
    const url = `${window.location.origin}${window.location.pathname}#/visualizer?share=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      window.prompt('Copy shareable visualization link:', url);
    }
  };

  const trace = useMemo(
    () => buildTrace(algo, numbers, { target, windowK, graphPreset, startNode }),
    [algo, numbers, target, windowK, graphPreset, startNode]
  );

  const safeIdx = Math.min(stepIdx, Math.max(0, trace.length - 1));
  const cur = trace[safeIdx] ?? trace[0];

  // Persist last opened & recently viewed algorithms
  useEffect(() => {
    try {
      localStorage.setItem(LAST_ALGO_KEY, algo);
    } catch {
      // ignore
    }
    setRecent((prev) => {
      const next = [algo, ...prev.filter((x) => x !== algo)].slice(0, 6);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    setStepIdx(0);
    setPlaying(false);
    setShowWhy(learningMode === 'beginner');
    setAiReply(null);
    setAiErr(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [algo, rawInput, target, windowK, graphPresetId, startNode]);

  // Mark algorithm completed ONLY when user actually reaches the final step!
  useEffect(() => {
    if (trace.length > 1 && safeIdx === trace.length - 1) {
      setCompleted((prev) => {
        if (prev.includes(algo)) return prev;
        const next = [...prev, algo];
        try { localStorage.setItem(DONE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        syncVizProgress(favorites, next, predictStats);
        return next;
      });
    }
  }, [safeIdx, trace.length, algo]);

  // Adjust playback delay by learning mode + speed multiplier (prevents duplicate timers!)
  useEffect(() => {
    if (!playing) return;
    if (safeIdx >= trace.length - 1) {
      setPlaying(false);
      return;
    }
    const baseMs = learningMode === 'beginner' ? 950 : learningMode === 'advanced' ? 420 : 650;
    const delay = Math.max(90, Math.round(baseMs / speedMult));
    const timer = window.setTimeout(() => setStepIdx((i) => Math.min(trace.length - 1, i + 1)), delay);
    return () => window.clearTimeout(timer);
  }, [playing, safeIdx, trace.length, speedMult, learningMode]);

  // Auto-scroll highlighted active code line into view
  useEffect(() => {
    if (rightTab === 'code') {
      activeLineRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [cur?.activeLine, rightTab]);

  // Global keyboard shortcuts (disabled when typing inside inputs/textareas!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false);
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        setFullscreen((v) => !v);
        return;
      }
      if (viewMode !== 'core') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (safeIdx >= trace.length - 1) { setStepIdx(0); setPlaying(true); }
        else setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault(); setPlaying(false); setStepIdx((i) => Math.min(trace.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault(); setPlaying(false); setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Home') {
        e.preventDefault(); setPlaying(false); setStepIdx(0);
      } else if (e.key === 'End') {
        e.preventDefault(); setPlaying(false); setStepIdx(trace.length - 1);
      } else if (e.key === 'r' || e.key === 'R') {
        setPlaying(false); setStepIdx(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safeIdx, trace.length, fullscreen, viewMode]);

  const toggleFav = (e: React.MouseEvent, key: AlgoKey) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const next = prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key];
      try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      syncVizProgress(next, completed, predictStats);
      return next;
    });
  };

  const applyPreset = (kind: string) => {
    if (kind === 'default') {
      commitArrayText('38, 27, 43, 3, 9, 82, 10, 54');
      return;
    }
    const found = ARRAY_PRESETS.find((p) => p.id === kind);
    if (found) {
      const vals = found.build(algo);
      commitArrayText(vals.join(', '));
      if (meta.needsWindow && windowK > vals.length) setWindowK(Math.max(1, vals.length));
    }
  };

  const askAiTutor = async (qOverride?: string) => {
    const q = (qOverride ?? aiQuestion).trim();
    if (!q || !cur) return;
    setAiBusy(true);
    setAiErr(null);
    setRightTab('ai');
    try {
      const res = await fetch('/api/ai/visualizer-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          algoName: meta.name,
          question: q,
          stepExplanation: cur.explanation,
          stepWhy: cur.why,
          variables: cur.vars.map((v) => `${v.name}=${v.value}`).join(', '),
          language: codeLang,
          codeSnippet: meta.code[codeLang],
          tutorLang: aiLang === 'English' ? undefined : aiLang,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || d.error || 'AI Tutor unavailable.');
      setAiReply(d.review || null);
      if (!qOverride) setAiQuestion('');
    } catch (e) {
      setAiErr(e instanceof Error ? e.message : 'Unable to reach AI Tutor.');
    } finally {
      setAiBusy(false);
    }
  };

  const filteredAlgos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALGO_KEYS.filter((k) => {
      const m = ALGO_CATALOG[k];
      if (diffFilter === 'Favorites' && !favorites.includes(k)) return false;
      if (diffFilter === 'Completed' && !completed.includes(k)) return false;
      if ((diffFilter === 'Beginner' || diffFilter === 'Intermediate' || diffFilter === 'Advanced') && m.difficulty !== diffFilter) return false;
      if (!q) return true;
      return `${m.name} ${m.shortName} ${m.category} ${m.aliases.join(' ')}`.toLowerCase().includes(q);
    });
  }, [search, diffFilter, favorites, completed]);

  const progressPct = trace.length > 1 ? Math.round((safeIdx / (trace.length - 1)) * 100) : 100;
  const maxAbsVal = cur?.items ? Math.max(1, ...cur.items.map((x) => Math.abs(x.value))) : 1;
  const codeLines = meta.code[codeLang].split('\n');
  const nodeMap = new Map(graphPreset.nodes.map((n) => [n.id, n]));

  const dynamicComparison = useMemo(
    () => buildDynamicComparison(algo, numbers, { target, windowK, graphPreset, startNode }),
    [algo, numbers, target, windowK, graphPreset, startNode]
  );

  useEffect(() => {
    setCompareMetric(dynamicComparison.availableMetrics[0]?.key ?? 'comparisons');
    setHiddenCompareIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dynamicComparison.groupId]);

  return (
    <div className={`vz2-shell ${fullscreen ? 'is-fullscreen' : ''}`}>
      <header className="vz2-topbar">
        <div className="vz2-top-left">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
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
          <div className="brand-icon"><Code2 size={17} /></div>
          <strong style={{ fontSize: 15 }}>Algorithm Visualizer</strong>
          <span className="lang-pill">{completed.length}/{ALGO_KEYS.length} Completed</span>
        </div>
        <div className="vz2-top-right">
          <div className="vz2-mode-pills" role="group" aria-label="Visualizer section">
            <button type="button" className={viewMode === 'core' ? 'active' : ''} onClick={() => { setViewMode('core'); }}>Core (30)</button>
            <button type="button" className={viewMode === 'labs' ? 'active' : ''} onClick={() => { setPlaying(false); setViewMode('labs'); }}>DS / DP / Trees (16)</button>
            <button type="button" className={viewMode === 'advanced' ? 'active' : ''} onClick={() => { setPlaying(false); setViewMode('advanced'); }}>Advanced (14)</button>
            <button type="button" className={viewMode === 'pathfinding' ? 'active' : ''} onClick={() => { setPlaying(false); setViewMode('pathfinding'); }}>Pathfinding</button>
            <button type="button" className={viewMode === 'cs' ? 'active' : ''} onClick={() => { setPlaying(false); setViewMode('cs'); }}>CS Systems (11)</button>
            <button type="button" className={viewMode === 'code' ? 'active' : ''} onClick={() => { setPlaying(false); setViewMode('code'); }}>My Code</button>
          </div>
          {viewMode === 'core' && (
            <div className="vz2-mode-pills" role="group" aria-label="Learning mode">
              {(['beginner', 'standard', 'advanced'] as LearningMode[]).map((m) => (
                <button key={m} type="button" className={learningMode === m ? 'active' : ''} onClick={() => setLearningMode(m)}>
                  {m[0].toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>
          )}
          {viewMode === 'core' && (
            <>
              <button type="button" className="btn sm" onClick={() => setShowLeft((v) => !v)} title="Toggle algorithm library">
                {showLeft ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
              </button>
              <button type="button" className="btn sm" onClick={() => setShowRight((v) => !v)} title="Toggle code & inspector">
                {showRight ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
              </button>
            </>
          )}
          <button type="button" className="btn sm" onClick={() => setFullscreen((v) => !v)} title="Fullscreen (F)">
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      {viewMode === 'labs' ? (
        <Suspense fallback={TAB_FALLBACK}><VisualizerStructures /></Suspense>
      ) : viewMode === 'advanced' ? (
        <Suspense fallback={TAB_FALLBACK}><VisualizerAdvancedLabs /></Suspense>
      ) : viewMode === 'pathfinding' ? (
        <Suspense fallback={TAB_FALLBACK}><VisualizerPathfinding /></Suspense>
      ) : viewMode === 'cs' ? (
        <Suspense fallback={TAB_FALLBACK}><VisualizerCSSystems initialTopic={initialCsTopic} /></Suspense>
      ) : viewMode === 'code' ? (
        <Suspense fallback={TAB_FALLBACK}><VisualizerCodeLab /></Suspense>
      ) : (
      <div className={`vz2-workspace ${!showLeft ? 'no-left' : ''} ${!showRight ? 'no-right' : ''}`}>
        {/* LEFT SIDEBAR — Searchable, Categorized Algorithm Library */}
        {showLeft && (
          <aside className="vz2-card vz2-sidebar">
            <div className="vz2-sidebar-head">
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                <input
                  className="input"
                  style={{ width: '100%', paddingLeft: 28, fontSize: 12.5 }}
                  placeholder="Search (e.g. BFS, Kadane)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="vz2-preset-row">
                {(['All', 'Beginner', 'Intermediate', 'Advanced', 'Favorites', 'Completed'] as const).map((f) => (
                  <button key={f} type="button" className={`filter-chip ${diffFilter === f ? 'active' : ''}`} style={{ fontSize: 10.5, padding: '3px 7px' }} onClick={() => setDiffFilter(f)}>
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="vz2-cat-scroll">
              {recent.length > 0 && !search && diffFilter === 'All' && (
                <div style={{ padding: '0 4px 6px', borderBottom: '1px solid var(--border)' }}>
                  <div className="vz2-cat-btn" style={{ cursor: 'default' }}>Recently Viewed</div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {recent.slice(0, 4).map((k) => {
                      const rk = k as AlgoKey;
                      if (!ALGO_CATALOG[rk]) return null;
                      return (
                        <button key={rk} type="button" className="filter-chip" style={{ fontSize: 10.5, padding: '2px 7px' }} onClick={() => setAlgo(rk)}>
                          {ALGO_CATALOG[rk].shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {ALGO_CATEGORIES.map((cat) => {
                const items = filteredAlgos.filter((k) => ALGO_CATALOG[k].category === cat);
                if (items.length === 0) return null;
                const open = openCats[cat];
                return (
                  <div key={cat}>
                    <button
                      type="button"
                      className="vz2-cat-btn"
                      onClick={() => setOpenCats((p) => ({ ...p, [cat]: !p[cat] }))}
                    >
                      <span>{cat} ({items.length})</span>
                      <ChevronDown size={13} style={{ transform: open ? undefined : 'rotate(-90deg)' }} />
                    </button>
                    {open && items.map((k) => {
                      const m = ALGO_CATALOG[k];
                      const isFav = favorites.includes(k);
                      const isDone = completed.includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          className={`vz2-algo-item ${algo === k ? 'active' : ''}`}
                          onClick={() => setAlgo(k)}
                        >
                          <div className="vz2-algo-row">
                            <strong style={{ fontSize: 12.5 }}>{m.name}</strong>
                            <span onClick={(e) => toggleFav(e, k)} role="button" aria-label="Favorite" style={{ color: isFav ? '#facc15' : 'var(--muted)' }}>
                              <Star size={12} fill={isFav ? 'currentColor' : 'none'} />
                            </span>
                          </div>
                          <div className="vz2-algo-meta">
                            <span>{m.difficulty}</span>
                            <span>•</span>
                            <span className="mono">{m.timeAvg}</span>
                            {isDone && <span style={{ color: '#22c55e', fontWeight: 700 }}>✓</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* CENTER WORKSPACE */}
        <main className="vz2-center">
          <section className="vz2-card vz2-stage">
            <div className="vz2-stage-head">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: 20 }}>{meta.name}</h2>
                  <span className="lang-pill">{meta.difficulty}</span>
                  <span className="lang-pill">Avg: {meta.timeAvg}</span>
                  {meta.timeWorst !== meta.timeAvg && <span className="lang-pill">Worst: {meta.timeWorst}</span>}
                  <span className="lang-pill">Space: {meta.space}</span>
                </div>
                <p style={{ margin: '5px 0 0', fontSize: 13, color: 'var(--muted)' }}>{meta.desc}</p>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className="btn primary sm" onClick={() => setShowInputModal(true)}>
                  <SlidersHorizontal size={13} /> Edit Input
                </button>
                {!meta.isGraph && (
                  <>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={undoStack.length === 0}
                      onClick={handleUndoInput}
                      title="Undo input change"
                      aria-label="Undo input change"
                    >
                      <Undo2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={redoStack.length === 0}
                      onClick={handleRedoInput}
                      title="Redo input change"
                      aria-label="Redo input change"
                    >
                      <Redo2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={numbers.length >= MAX_ARRAY_LEN}
                      onClick={() => commitArrayText([...numbers, Math.floor(Math.random() * 80) + 5].join(', '))}
                      title="Add a bar"
                    >
                      <Plus size={13} /> Bar
                    </button>
                  </>
                )}
                <button type="button" className="btn sm" onClick={() => void handleQuickShare()} title="Copy shareable link with exact input & step">
                  {shareCopied ? <Check size={13} /> : <Share2 size={13} />} {shareCopied ? 'Copied!' : 'Share'}
                </button>
                {meta.relatedProblemIds[0] && onOpenProblem && (
                  <button type="button" className="btn sm" onClick={() => onOpenProblem(meta.relatedProblemIds[0].id)}>
                    Practice <ArrowRight size={13} />
                  </button>
                )}
              </div>
            </div>

            {inputError && (
              <div className="vz2-mycode-alert error" role="alert">
                <span><strong>Invalid input:</strong> {inputError} (Showing last valid trace until fixed.)</span>
                <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} onClick={() => setShowInputModal(true)}>
                  Fix Input
                </button>
              </div>
            )}
            {!inputError && inputWarning && (
              <div className="vz2-mycode-alert warn" role="status">
                <span>{inputWarning}</span>
                {meta.needsSortedNote || algo === 'twopointer' ? (
                  <button
                    type="button"
                    className="btn sm"
                    style={{ marginLeft: 'auto', flexShrink: 0 }}
                    onClick={() => commitArrayText([...numbers].sort((a, b) => a - b).join(', '))}
                  >
                    Sort Array
                  </button>
                ) : null}
              </div>
            )}

            {/* Accessible Color Legend */}
            <div className="vz2-legend">
              <span><i className="vz2-legend-dot" style={{ background: '#3b82f6' }} />Default</span>
              <span><i className="vz2-legend-dot" style={{ background: '#f59e0b' }} />Comparing</span>
              <span><i className="vz2-legend-dot" style={{ background: '#f97316' }} />Swapping / Moving</span>
              <span><i className="vz2-legend-dot" style={{ background: '#a855f7' }} />Pivot / Key</span>
              <span><i className="vz2-legend-dot" style={{ background: '#22c55e' }} />Finalized / Best</span>
              <span><i className="vz2-legend-dot" style={{ background: '#ef4444' }} />Negative</span>
            </div>

            {/* Visualization Canvas */}
            {meta.isGraph ? (
              <div className="viz-graph-wrap">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                  <button type="button" className={`btn sm ${graphTool === 'start' ? 'primary' : ''}`} onClick={() => { setGraphTool('start'); setConnectFrom(null); }}>Select Start</button>
                  <button type="button" className={`btn sm ${graphTool === 'connect' ? 'primary' : ''}`} onClick={() => { setGraphTool('connect'); setConnectFrom(null); }}>Connect Edge</button>
                  <button type="button" className={`btn sm ${graphTool === 'remove' ? 'primary' : ''}`} onClick={() => { setGraphTool('remove'); setConnectFrom(null); }}>Remove Edge</button>
                  <button type="button" className={`btn sm ${graphTool === 'delete-node' ? 'primary' : ''}`} onClick={() => { setGraphTool('delete-node'); setConnectFrom(null); }}>Delete Node</button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      const nextId = Array.from({ length: 14 }, (_, i) => String.fromCharCode(65 + i)).find(
                        (ch) => !customGraph.nodes.some((n) => n.id === ch)
                      );
                      if (!nextId) return;
                      const x = 70 + ((customGraph.nodes.length * 87) % 380);
                      const y = 55 + ((customGraph.nodes.length * 63) % 170);
                      setCustomGraph((g) => ({ ...g, nodes: [...g.nodes, { id: nextId, x, y }] }));
                    }}
                  >
                    + Add Node
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => setCustomGraph((g) => ({ ...g, nodes: arrangeGraphCircle(g.nodes) }))}
                  >
                    Auto Layout
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => setCustomGraph((g) => ({ ...g, directed: !g.directed }))}
                  >
                    {customGraph.directed ? 'Directed →' : 'Undirected ↔'}
                  </button>
                </div>
                <svg
                  viewBox="0 0 520 260"
                  className="viz-graph-svg"
                  role="img"
                  aria-label={`${meta.name} interactive graph visualization`}
                  onClick={(e) => {
                    if (e.target !== e.currentTarget || graphTool !== 'start') return;
                    const nextId = Array.from({ length: 14 }, (_, i) => String.fromCharCode(65 + i)).find(
                      (ch) => !customGraph.nodes.some((n) => n.id === ch)
                    );
                    if (!nextId) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.round(Math.max(28, Math.min(492, ((e.clientX - rect.left) / rect.width) * 520)));
                    const y = Math.round(Math.max(28, Math.min(232, ((e.clientY - rect.top) / rect.height) * 260)));
                    setCustomGraph((g) => ({ ...g, nodes: [...g.nodes, { id: nextId, x, y }] }));
                  }}
                  onPointerMove={(e) => {
                    if (!dragNodeId) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.max(28, Math.min(492, ((e.clientX - rect.left) / rect.width) * 520));
                    const y = Math.max(28, Math.min(232, ((e.clientY - rect.top) / rect.height) * 260));
                    setCustomGraph((g) => ({
                      ...g,
                      nodes: g.nodes.map((n) => (n.id === dragNodeId ? { ...n, x, y } : n)),
                    }));
                  }}
                  onPointerUp={() => setDragNodeId(null)}
                  onPointerLeave={() => setDragNodeId(null)}
                >
                  {graphPreset.directed && (
                    <defs>
                      <marker id="vz-arrow" markerWidth="8" markerHeight="8" refX="26" refY="3" orient="auto">
                        <path d="M0,0 L0,6 L7,3 z" fill="rgba(148,163,184,0.65)" />
                      </marker>
                    </defs>
                  )}
                  {graphPreset.edges.map(([u, v], eIdx) => {
                    const a = nodeMap.get(u);
                    const b = nodeMap.get(v);
                    if (!a || !b) return null;
                    const active = cur?.activeEdge && ((cur.activeEdge[0] === u && cur.activeEdge[1] === v) || (!graphPreset.directed && cur.activeEdge[0] === v && cur.activeEdge[1] === u));
                    return (
                      <line
                        key={`${u}-${v}-${eIdx}`}
                        x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                        stroke={graphTool === 'remove' ? '#f87171' : active ? '#06b6d4' : 'rgba(148,163,184,0.4)'}
                        strokeWidth={active ? 4 : graphTool === 'remove' ? 3 : 2}
                        style={{ cursor: graphTool === 'remove' ? 'pointer' : undefined }}
                        markerEnd={graphPreset.directed ? 'url(#vz-arrow)' : undefined}
                        onClick={() => {
                          if (graphTool === 'remove') {
                            setCustomGraph((g) => ({ ...g, edges: g.edges.filter((_, i) => i !== eIdx) }));
                          }
                        }}
                      />
                    );
                  })}
                  {graphPreset.nodes.map((node) => {
                    const isCur = cur?.currentNode === node.id;
                    const isComp = cur?.completedNodes?.includes(node.id);
                    const isVis = cur?.visitedNodes?.includes(node.id);
                    const isFront = cur?.frontierNodes?.includes(node.id);
                    const fill = connectFrom === node.id ? '#f97316' : isCur ? '#a855f7' : isComp ? '#22c55e' : isFront ? '#f59e0b' : isVis ? '#06b6d4' : '#334155';
                    return (
                      <g
                        key={node.id}
                        style={{ cursor: 'grab' }}
                        onPointerDown={(e) => { e.stopPropagation(); setDragNodeId(node.id); }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (graphTool === 'start') {
                            setStartNode(node.id);
                          } else if (graphTool === 'delete-node') {
                            if (customGraph.nodes.length <= 1) return;
                            const nextNodes = customGraph.nodes.filter((x) => x.id !== node.id);
                            setCustomGraph((g) => ({
                              ...g,
                              nodes: nextNodes,
                              edges: g.edges.filter(([a, b]) => a !== node.id && b !== node.id),
                            }));
                            if (startNode === node.id) setStartNode(nextNodes[0].id);
                          } else if (graphTool === 'connect') {
                            if (!connectFrom) setConnectFrom(node.id);
                            else if (connectFrom !== node.id) {
                              setCustomGraph((g) => {
                                const exists = g.edges.some(([a, b]) => (a === connectFrom && b === node.id) || (!g.directed && a === node.id && b === connectFrom));
                                return exists ? g : { ...g, edges: [...g.edges, [connectFrom, node.id]] };
                              });
                              setConnectFrom(null);
                            } else {
                              setConnectFrom(null);
                            }
                          }
                        }}
                      >
                        <circle cx={node.x} cy={node.y} r={22} fill={fill} stroke={startNode === node.id ? '#fff' : 'rgba(255,255,255,0.25)'} strokeWidth={startNode === node.id ? 3 : 1.5} />
                        <text x={node.x} y={node.y + 5} textAnchor="middle" fill="#fff" fontWeight="700" fontSize="14">{node.id}</text>
                      </g>
                    );
                  })}
                </svg>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)', padding: '6px 4px', flexWrap: 'wrap', gap: 6 }}>
                  <span><strong>{algo === 'bfs' ? 'FIFO Queue' : 'LIFO Stack'}:</strong> [{(cur?.frontierNodes ?? []).join(', ') || 'empty'}]</span>
                  <span>
                    {graphTool === 'connect'
                      ? connectFrom ? `Click target node to connect from ${connectFrom}` : 'Click first node to start edge'
                      : graphTool === 'remove'
                        ? 'Click any red edge to remove it'
                        : graphTool === 'delete-node'
                          ? 'Click any vertex to delete it and its edges'
                          : `Start: ${startNode} • Click empty space to add vertex • Drag to move`}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, fontFamily: 'var(--mono)', color: 'var(--muted)', marginTop: 4 }}>
                  <strong>Adjacency List:</strong>{' '}
                  {customGraph.nodes.map((n) => {
                    const nbrs = customGraph.edges
                      .filter(([a, b]) => a === n.id || (!customGraph.directed && b === n.id))
                      .map(([a, b]) => (a === n.id ? b : a));
                    return `${n.id}:[${nbrs.join(',')}]`;
                  }).join('  ')}
                </div>
              </div>
            ) : (
              <>
              <div className="vz2-bars-wrap" role="img" aria-label={`${meta.name} interactive bar visualization — double-click a bar to edit, drag to reorder`}>
                {(cur?.items ?? []).map((item, idx) => {
                  const isSorted = cur?.sorted?.includes(idx);
                  const isFound = cur?.found === idx;
                  const isPivot = cur?.pivot === idx;
                  const isSwap = cur?.swapped?.includes(idx);
                  const isActive = cur?.active?.includes(idx);
                  const outRange = cur?.range && (idx < cur.range[0] || idx > cur.range[1]);
                  const barCls = isFound || isSorted ? 'sorted' : isSwap ? 'swapped' : isPivot ? 'pivot' : isActive ? 'active' : item.value < 0 ? 'negative' : '';
                  const hPx = Math.max(14, Math.round((Math.abs(item.value) / maxAbsVal) * 165));
                  const canDirectEdit = safeIdx === 0;
                  return (
                    <div
                      key={item.id}
                      className={`vz2-bar-col ${outRange ? 'inactive' : ''} ${dragOverBarIdx === idx ? 'drag-over' : ''}`}
                      draggable={canDirectEdit}
                      tabIndex={canDirectEdit ? 0 : undefined}
                      aria-label={`Index ${idx}, value ${item.value}${canDirectEdit ? '. Double-click or press Enter to edit.' : ''}`}
                      onDragStart={() => { if (canDirectEdit) setDragBarIdx(idx); }}
                      onDragOver={(e) => {
                        if (dragBarIdx === null) return;
                        e.preventDefault();
                        setDragOverBarIdx(idx);
                      }}
                      onDragLeave={() => setDragOverBarIdx((curOver) => (curOver === idx ? null : curOver))}
                      onDrop={() => {
                        if (dragBarIdx === null || dragBarIdx === idx) {
                          setDragBarIdx(null);
                          setDragOverBarIdx(null);
                          return;
                        }
                        const copy = [...numbers];
                        const [moved] = copy.splice(dragBarIdx, 1);
                        copy.splice(idx, 0, moved);
                        commitArrayText(copy.join(', '));
                        setDragBarIdx(null);
                        setDragOverBarIdx(null);
                      }}
                      onDragEnd={() => { setDragBarIdx(null); setDragOverBarIdx(null); }}
                      onDoubleClick={() => {
                        setPlaying(false);
                        setStepIdx(0);
                        setEditingBarIdx(idx);
                        setEditingBarVal(String(numbers[idx] ?? item.value));
                      }}
                      onKeyDown={(e) => {
                        if (canDirectEdit && e.key === 'Enter') {
                          e.preventDefault();
                          setEditingBarIdx(idx);
                          setEditingBarVal(String(numbers[idx] ?? item.value));
                        }
                      }}
                    >
                      {canDirectEdit && numbers.length > 1 && (
                        <button
                          type="button"
                          className="vz2-bar-del"
                          title={`Delete index ${idx}`}
                          aria-label={`Delete index ${idx}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            commitArrayText(numbers.filter((_, i) => i !== idx).join(', '));
                          }}
                        >
                          <X size={10} />
                        </button>
                      )}
                      {editingBarIdx === idx ? (
                        <input
                          type="number"
                          className="vz2-bar-edit-input mono"
                          autoFocus
                          value={editingBarVal}
                          onChange={(e) => setEditingBarVal(e.target.value)}
                          onBlur={() => {
                            const n = Number(editingBarVal);
                            if (Number.isFinite(n) && idx < numbers.length) {
                              const copy = [...numbers];
                              copy[idx] = n;
                              commitArrayText(copy.join(', '));
                            }
                            setEditingBarIdx(null);
                          }}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              const n = Number(editingBarVal);
                              if (Number.isFinite(n) && idx < numbers.length) {
                                const copy = [...numbers];
                                copy[idx] = n;
                                commitArrayText(copy.join(', '));
                              }
                              setEditingBarIdx(null);
                            } else if (e.key === 'Escape') {
                              setEditingBarIdx(null);
                            }
                          }}
                        />
                      ) : (
                        <span className="vz2-bar-val">{item.value}</span>
                      )}
                      <div
                        className={`vz2-bar ${barCls}`}
                        style={{ height: `${hPx}px`, cursor: canDirectEdit ? 'grab' : 'pointer' }}
                        title={`index ${idx}: ${item.value} (double-click to edit${canDirectEdit ? ', drag to reorder' : ''})`}
                      />
                      <span className="vz2-bar-idx">[{idx}]</span>
                    </div>
                  );
                })}
              </div>
              {safeIdx === 0 && !meta.isGraph && (
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: -4 }}>
                  Direct edit: double-click any bar to change its value, drag bars to reorder, or hover to delete.
                </div>
              )}
              </>
            )}

            {/* Current Step Explanation */}
            {cur && (
              <div className="vz2-explain-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="lang-pill" style={{ background: MARKER_META[cur.marker].color, color: '#fff', border: 'none' }}>
                      {MARKER_META[cur.marker].label}
                    </span>
                    <strong style={{ fontSize: 13.5 }}>{cur.explanation}</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn sm ${predictMode ? 'primary' : ''}`}
                      onClick={() => { setPredictMode((v) => !v); setPredictAnswer(null); setPlaying(false); }}
                    >
                      Predict Next {predictStats.total > 0 ? `(${Math.round((predictStats.correct / predictStats.total) * 100)}%)` : ''}
                    </button>
                    <button type="button" className="btn sm" onClick={() => setShowWhy((v) => !v)}>
                      <HelpCircle size={12} /> {showWhy ? 'Hide Why' : 'Why This Step?'}
                    </button>
                  </div>
                </div>
                {predictMode && safeIdx < trace.length - 1 && (() => {
                  const nextStep = trace[safeIdx + 1];
                  const pool: MarkerKind[] = [nextStep.marker, 'compare', 'swap', 'pivot', 'found', 'visit'];
                  const choices: MarkerKind[] = Array.from(new Set<MarkerKind>(pool.filter((x) => x !== 'start'))).slice(0, 4);
                  return (
                    <div style={{ marginTop: 8, padding: 10, borderRadius: 8, border: '1px solid var(--accent)', background: 'var(--surface)' }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                        Challenge: What operation happens on Step {safeIdx + 2}?
                        <span style={{ marginLeft: 8, fontSize: 11.5, color: 'var(--muted)' }}>
                          (Accuracy: {predictStats.correct}/{predictStats.total})
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {choices.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            className={`btn sm ${predictAnswer === ch ? (ch === nextStep.marker ? 'primary' : '') : ''}`}
                            disabled={predictAnswer !== null}
                            onClick={() => {
                              setPredictAnswer(ch);
                              const ok = ch === nextStep.marker;
                              const nextStats = { correct: predictStats.correct + (ok ? 1 : 0), total: predictStats.total + 1 };
                              setPredictStats(nextStats);
                              try { localStorage.setItem('codepair:vz2-predict', JSON.stringify(nextStats)); } catch { /* ignore */ }
                              syncVizProgress(favorites, completed, nextStats);
                            }}
                          >
                            {MARKER_META[ch].label}
                          </button>
                        ))}
                        {predictAnswer !== null && (
                          <button type="button" className="btn sm primary" onClick={() => { setPredictAnswer(null); setStepIdx(safeIdx + 1); }}>
                            Next Step →
                          </button>
                        )}
                      </div>
                      {predictAnswer !== null && (
                        <div style={{ marginTop: 6, fontSize: 12, color: predictAnswer === nextStep.marker ? '#22c55e' : '#f87171' }}>
                          {predictAnswer === nextStep.marker ? 'Correct! ' : `Not quite — next step is "${MARKER_META[nextStep.marker].label}". `}
                          <span style={{ color: 'var(--muted)' }}>{nextStep.why}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}
                {(showWhy || learningMode === 'beginner') && (
                  <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                    <strong>Why:</strong> {cur.why}
                    {learningMode === 'beginner' && (
                      <div style={{ marginTop: 4 }}><strong>Analogy:</strong> {meta.analogy}</div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Interactive Timeline with Operation Markers */}
            <div className="vz2-timeline-wrap">
              <div className="vz2-markers" aria-label="Operation markers">
                {trace.slice(0, 120).map((st, i) => (
                  <button
                    key={i}
                    type="button"
                    className="vz2-marker-dot"
                    style={{
                      left: `${trace.length > 1 ? (st.stepIndex / (trace.length - 1)) * 100 : 0}%`,
                      background: MARKER_META[st.marker].color,
                    }}
                    title={`Step ${st.stepIndex + 1}: ${st.explanation}`}
                    onClick={() => { setPlaying(false); setStepIdx(st.stepIndex); }}
                  />
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, trace.length - 1)}
                value={safeIdx}
                onChange={(e) => { setPlaying(false); setStepIdx(Number(e.target.value)); }}
                aria-label="Timeline scrubber"
                style={{ width: '100%' }}
              />
            </div>

            {/* Playback Controls */}
            <div className="vz2-controls">
              <div className="vz2-playback-btns">
                <button type="button" className="btn sm" onClick={() => { setPlaying(false); setStepIdx(0); }} title="First (Home)"><SkipBack size={14} /></button>
                <button type="button" className="btn sm" onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }} title="Prev (Left)"><ChevronLeft size={14} /></button>
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={() => {
                    if (safeIdx >= trace.length - 1) { setStepIdx(0); setPlaying(true); }
                    else setPlaying((p) => !p);
                  }}
                >
                  {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? 'Pause' : safeIdx >= trace.length - 1 ? 'Replay' : 'Play'}
                </button>
                <button type="button" className="btn sm" onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(trace.length - 1, i + 1)); }} title="Next (Right)"><ChevronRight size={14} /></button>
                <button type="button" className="btn sm" onClick={() => { setPlaying(false); setStepIdx(trace.length - 1); }} title="Last (End)"><SkipForward size={14} /></button>
                <button type="button" className="btn sm" onClick={() => { setPlaying(false); setStepIdx(0); }} title="Restart (R)"><RotateCcw size={14} /></button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
                <span className="mono">Step <strong>{safeIdx + 1}</strong>/{trace.length} ({progressPct}%)</span>
                <select className="input sm-select" value={speedMult} onChange={(e) => setSpeedMult(Number(e.target.value))} aria-label="Playback speed">
                  {SPEED_OPTIONS.map((sp) => <option key={sp} value={sp}>{sp}x</option>)}
                </select>
                <span className="vz2-kbd">Space</span>
                <span className="vz2-kbd">←/→</span>
                <span className="vz2-kbd">F</span>
              </div>
            </div>

            {/* Interactive Input Builder */}
            <div style={{ paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {meta.isGraph ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12.5 }}>Graph Preset:</strong>
                  {GRAPH_PRESETS.map((gp) => (
                    <button
                      key={gp.id}
                      type="button"
                      className={`filter-chip ${graphPresetId === gp.id ? 'active' : ''}`}
                      onClick={() => {
                        setGraphPresetId(gp.id);
                        setCustomGraph({
                          id: gp.id,
                          name: gp.name,
                          directed: gp.directed,
                          nodes: gp.nodes.map((n) => ({ ...n })),
                          edges: gp.edges.map((e) => [e[0], e[1]] as [string, string]),
                        });
                        setStartNode(gp.nodes[0].id);
                        setConnectFrom(null);
                      }}
                    >
                      {gp.name} ({gp.directed ? 'Directed' : 'Undirected'})
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="input mono"
                      style={{ flex: 1, minWidth: 200 }}
                      value={rawInput}
                      onChange={(e) => setRawInput(e.target.value)}
                      placeholder="e.g. 38, 27, 43, 3, 9, 82"
                      aria-label="Custom array input"
                    />
                    {meta.needsTarget && (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                        <span>Target:</span>
                        <input type="number" className="input mono" style={{ width: 76 }} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
                      </label>
                    )}
                    {meta.needsWindow && (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                        <span>Window k:</span>
                        <input type="number" min={1} max={Math.max(1, numbers.length)} className="input mono" style={{ width: 64 }} value={windowK} onChange={(e) => setWindowK(Number(e.target.value))} />
                      </label>
                    )}
                  </div>
                  {inputError && <div className="form-error">{inputError}</div>}
                  {meta.needsSortedNote && (
                    <div className="form-hint" style={{ fontSize: 11.5 }}>
                      {meta.name} requires sorted input for guaranteed results. Use the Sort Array button in the warning banner or open Edit Input.
                    </div>
                  )}
                  <div className="vz2-preset-row">
                    {([['random', 'Random'], ['sorted', 'Sorted'], ['reverse', 'Reverse'], ['nearly', 'Nearly Sorted'], ['duplicates', 'Duplicates'], ['negatives', 'Negatives'], ['all-equal', 'All Equal'], ['single', 'Single'], ['best-case', 'Best Case'], ['worst-case', 'Worst Case'], ['default', 'Reset']] as const).map(([id, lbl]) => (
                      <button key={id} type="button" className="filter-chip" style={{ fontSize: 11 }} onClick={() => applyPreset(id)}>{lbl}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Bottom Section: Universal Dynamic Comparison Engine + Complexity Playground */}
          {(() => {
            const visibleRows = dynamicComparison.rows.filter(
              (r) => r.isCurrent || !hiddenCompareIds.includes(r.id)
            );
            const activeMetricLabel =
              dynamicComparison.availableMetrics.find((m) => m.key === compareMetric)?.label ?? 'Comparisons';
            const metricVal = (r: (typeof visibleRows)[number]) => r[compareMetric] ?? 0;
            const maxMetricVal = Math.max(1, ...visibleRows.map(metricVal));

            return (
              <section className="vz2-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, flexWrap: 'wrap', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>{dynamicComparison.heading}</h3>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select
                      className="input sm-select"
                      style={{ width: 'auto', fontSize: 12 }}
                      value={compareMetric}
                      onChange={(e) => setCompareMetric(e.target.value as ComparisonMetric)}
                      aria-label="Comparison metric"
                    >
                      {dynamicComparison.availableMetrics.map((m) => (
                        <option key={m.key} value={m.key}>Metric: {m.label}</option>
                      ))}
                    </select>
                    <button type="button" className="btn sm" onClick={() => setShowRaceBars((v) => !v)}>
                      {showRaceBars ? 'Hide Bars' : 'Show Bars'}
                    </button>
                    <button type="button" className="btn sm" onClick={() => setShowComplexity((v) => !v)}>
                      {showComplexity ? 'Hide' : 'Show'} Complexity Playground
                    </button>
                  </div>
                </div>
                <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--muted)' }}>
                  {dynamicComparison.description}
                </p>
                {dynamicComparison.note && (
                  <div className="vz2-mycode-alert warn" style={{ marginBottom: 10 }}>
                    <span>{dynamicComparison.note}</span>
                  </div>
                )}

                {dynamicComparison.rows.length > 3 && (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                    {dynamicComparison.rows.map((r) => {
                      const shown = r.isCurrent || !hiddenCompareIds.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          className={`filter-chip ${shown ? 'active' : ''}`}
                          style={{ fontSize: 11, opacity: r.isCurrent ? 1 : shown ? 0.95 : 0.55 }}
                          disabled={r.isCurrent}
                          onClick={() =>
                            setHiddenCompareIds((prev) =>
                              prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                            )
                          }
                          title={r.isCurrent ? 'Active algorithm is always shown' : 'Toggle visibility'}
                        >
                          {r.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                {showRaceBars && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
                    <div className="muted" style={{ fontSize: 11 }}>
                      <strong>Active playback:</strong> Step {safeIdx + 1} of {trace.length} ({progressPct}% complete) · <strong>Bars below:</strong> Relative {activeMetricLabel} (lower bar = fewer operations)
                    </div>
                    {visibleRows.map((r) => {
                      const val = metricVal(r);
                      const relPct = val === 0 ? 0 : Math.max(4, Math.round((val / maxMetricVal) * 100));
                      return (
                        <div key={r.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(130px, 190px) 1fr 120px', alignItems: 'center', gap: 8, fontSize: 12 }}>
                          <strong style={{ color: r.isCurrent ? 'var(--accent)' : undefined }}>
                            {r.name}{r.isCurrent ? ' (Active)' : ''}
                          </strong>
                          <div className="bar-track" style={{ height: 8 }}>
                            <div
                              className="bar-fill"
                              style={{
                                width: `${relPct}%`,
                                background: r.isCurrent ? 'var(--accent-2)' : val === Math.min(...visibleRows.map(metricVal)) ? '#10b981' : undefined,
                              }}
                            />
                          </div>
                          <span className="mono" style={{ fontSize: 11, textAlign: 'right', color: 'var(--muted)' }}>
                            {val} / {maxMetricVal} ({Math.round((val / maxMetricVal) * 100)}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr>
                        <th>Algorithm</th>
                        <th>Result</th>
                        <th>{dynamicComparison.groupId === 'graphs' ? 'Visited' : 'Comparisons'}</th>
                        {dynamicComparison.groupId === 'sorting' && <th>Swaps</th>}
                        {dynamicComparison.groupId === 'sorting' && <th>Writes</th>}
                        <th>Steps</th>
                        <th>Avg</th>
                        <th>Worst</th>
                        <th>Space</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((r) => (
                        <tr
                          key={r.id}
                          onClick={() => { if (r.key) setAlgo(r.key); }}
                          style={{ cursor: r.key ? 'pointer' : 'default', fontWeight: r.isCurrent ? 700 : undefined }}
                        >
                          <td>
                            {r.name}
                            {r.warning && <div style={{ fontSize: 10.5, color: '#f59e0b', fontWeight: 400 }}>{r.warning}</div>}
                          </td>
                          <td className="mono" style={{ fontSize: 11.5 }}>{r.resultText}</td>
                          <td className="mono">{r.comparisons}</td>
                          {dynamicComparison.groupId === 'sorting' && <td className="mono">{r.swaps}</td>}
                          {dynamicComparison.groupId === 'sorting' && <td className="mono">{r.writes}</td>}
                          <td className="mono">{r.steps}</td>
                          <td className="mono">{r.avg}</td>
                          <td className="mono">{r.worst}</td>
                          <td className="mono">{r.space}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>{dynamicComparison.disclaimer}</div>
              </section>
            );
          })()}

          {showComplexity && <ComplexityPlayground />}

          {meta.relatedProblemIds.length > 0 && (
            <section className="vz2-card" style={{ padding: 16 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Related CodePair Studio Coding Challenges</h3>
              <div className="dash-mini-list">
                {meta.relatedProblemIds.map((rp) => {
                  const p = findProblem(rp.id);
                  return (
                    <div key={rp.id} className="dash-mini-row">
                      <div>
                        <strong style={{ fontSize: 13 }}>{p.title}</strong>
                        <span className={`diff-badge ${p.difficulty.toLowerCase()}`} style={{ marginLeft: 8 }}>{p.difficulty}</span>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{rp.note}</div>
                      </div>
                      {onOpenProblem && (
                        <button type="button" className="btn sm primary" onClick={() => onOpenProblem(p.id)}>
                          Solo Practice <ArrowRight size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>

        {/* RIGHT PANEL — Code, Variables, AI Tutor & Complexity */}
        {showRight && (
          <aside className="vz2-card vz2-right">
            <div className="vz2-right-tabs">
              {([['code', 'Code'], ['vars', 'Variables'], ['ai', 'AI Tutor'], ['complexity', 'Complexity']] as const).map(([id, lbl]) => (
                <button key={id} type="button" className={rightTab === id ? 'active' : ''} onClick={() => setRightTab(id)}>
                  {lbl}
                </button>
              ))}
            </div>
            <div className="vz2-right-body">
              {rightTab === 'code' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <select className="input sm-select" value={codeLang} onChange={(e) => setCodeLang(e.target.value as CodeLang)} aria-label="Code language">
                      <option value="javascript">JavaScript</option>
                      <option value="python">Python</option>
                      <option value="java">Java</option>
                      <option value="cpp">C++</option>
                      <option value="c">C</option>
                      <option value="pseudocode">Pseudocode</option>
                    </select>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <select className="input sm-select" value={codeFontSize} onChange={(e) => setCodeFontSize(Number(e.target.value))} aria-label="Code font size">
                        {[11, 12.5, 14, 16].map((s) => <option key={s} value={s}>{s}px</option>)}
                      </select>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(meta.code[codeLang]);
                          setCopiedCode(true);
                          window.setTimeout(() => setCopiedCode(false), 1500);
                        }}
                      >
                        {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                  <div className="vz2-code-block" style={{ fontSize: codeFontSize }}>
                    {codeLines.map((line, i) => {
                      const isActive = cur?.activeLine === i + 1;
                      return (
                        <div key={i} ref={isActive ? activeLineRef : undefined} className={`vz2-code-line ${isActive ? 'active' : ''}`}>
                          <span className="vz2-line-num">{i + 1}</span>
                          <span>{line || ' '}</span>
                        </div>
                      );
                    })}
                  </div>
                  {cur?.lineReason && (
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      <strong>Active step:</strong> {cur.lineReason}
                    </div>
                  )}
                </>
              )}

              {rightTab === 'vars' && (
                <>
                  <div className="vz2-var-grid">
                    {(cur?.vars ?? []).map((v) => (
                      <div key={v.name} className={`vz2-var-card ${v.prev !== undefined ? 'changed' : ''}`}>
                        <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{v.name}</div>
                        <strong>{v.value}</strong>
                        {v.prev !== undefined && <div style={{ fontSize: 10, color: '#f59e0b' }}>was {v.prev}</div>}
                      </div>
                    ))}
                  </div>
                  <div className="vz2-var-grid">
                    <div className="vz2-var-card"><div style={{ fontSize: 10.5, color: 'var(--muted)' }}>comparisons</div><strong>{cur?.comparisons ?? 0}</strong></div>
                    <div className="vz2-var-card"><div style={{ fontSize: 10.5, color: 'var(--muted)' }}>swaps / shifts</div><strong>{cur?.swaps ?? 0}</strong></div>
                  </div>
                </>
              )}

              {rightTab === 'ai' && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 13 }}><Sparkles size={13} /> Ask AI Tutor</strong>
                    <select className="input sm-select" value={aiLang} onChange={(e) => setAiLang(e.target.value)} aria-label="AI explanation language">
                      <option value="English">English</option>
                      <option value="Bengali">Bengali</option>
                      <option value="Hindi">Hindi</option>
                    </select>
                  </div>
                  <div className="vz2-preset-row">
                    {[
                      'Explain this step simply',
                      'Why did this happen?',
                      'Explain time complexity',
                      'Give an interview question',
                    ].map((p) => (
                      <button key={p} type="button" className="filter-chip" style={{ fontSize: 11 }} onClick={() => askAiTutor(p)}>{p}</button>
                    ))}
                  </div>
                  <form style={{ display: 'flex', gap: 6 }} onSubmit={(e) => { e.preventDefault(); askAiTutor(); }}>
                    <input className="input" style={{ flex: 1, fontSize: 12.5 }} placeholder="Ask about this step..." value={aiQuestion} onChange={(e) => setAiQuestion(e.target.value)} />
                    <button type="submit" className="btn primary sm" disabled={aiBusy || !aiQuestion.trim()}>Ask</button>
                  </form>
                  {aiBusy && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Thinking...</div>}
                  {aiErr && <div className="form-error">{aiErr}</div>}
                  {aiReply && (
                    <div className="ai-review-box" style={{ margin: 0 }}>
                      <div className="ai-review-body"><MarkdownText text={aiReply} /></div>
                    </div>
                  )}
                </>
              )}

              {rightTab === 'complexity' && (
                <>
                  <div className="vz2-var-grid">
                    <div className="vz2-var-card"><div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Best Time</div><strong>{meta.timeBest}</strong></div>
                    <div className="vz2-var-card"><div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Average Time</div><strong>{meta.timeAvg}</strong></div>
                    <div className="vz2-var-card"><div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Worst Time</div><strong>{meta.timeWorst}</strong></div>
                    <div className="vz2-var-card"><div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Space</div><strong>{meta.space}</strong></div>
                  </div>
                  <div className="vz2-var-card"><strong>Stable:</strong> {meta.stable}</div>
                  <div className="vz2-var-card"><strong>Real-World Analogy:</strong><div style={{ color: 'var(--muted)', marginTop: 4 }}>{meta.analogy}</div></div>
                  <div className="vz2-var-card">
                    <strong>Best Use Cases:</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 16, color: 'var(--muted)' }}>
                      {meta.useCases.map((u) => <li key={u}>{u}</li>)}
                    </ul>
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
      </div>
      )}
      {showInputModal && (
        <CustomInputEditor
          algo={algo}
          meta={meta}
          currentValues={numbers}
          currentTarget={target}
          currentWindowK={windowK}
          currentGraph={customGraph}
          currentStartNode={startNode}
          currentStepIdx={safeIdx}
          onClose={() => setShowInputModal(false)}
          onApplyArray={(vals, t, k) => {
            commitArrayText(vals.join(', '));
            setTarget(t);
            setWindowK(k);
          }}
          onApplyGraph={(g, st) => {
            setCustomGraph(g);
            setStartNode(st);
            setPlaying(false);
            setStepIdx(0);
          }}
          onLoadExample={(ex) => {
            if (ALGO_CATALOG[ex.algo]) setAlgo(ex.algo);
            if (ex.values) commitArrayText(ex.values.join(', '));
            if (ex.target !== undefined) setTarget(ex.target);
            if (ex.windowK !== undefined) setWindowK(ex.windowK);
            if (ex.graph) setCustomGraph(ex.graph);
            if (ex.startNode) setStartNode(ex.startNode);
            if (typeof ex.stepIdx === 'number') window.setTimeout(() => setStepIdx(ex.stepIdx!), 50);
          }}
        />
      )}
    </div>
  );
};
