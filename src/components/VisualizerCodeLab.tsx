import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Code2,
  Edit3,
  Layers,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  StepForward,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  TRACE_PRESETS,
  traceJavaScript,
  type TraceLang,
  type TracePreset,
  type TraceResult,
} from '../visualizer/codeTracer';
import { isPyodideLoaded, tracePythonInBrowser } from '../utils/pythonRunner';

const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 3, 5];

export const VisualizerCodeLab: React.FC = () => {
  const defaultPreset = TRACE_PRESETS[0];
  const [lang, setLang] = useState<TraceLang>('javascript');
  const [code, setCode] = useState<string>(defaultPreset.code);
  const [activePresetId, setActivePresetId] = useState<string>(defaultPreset.id);
  const [paneMode, setPaneMode] = useState<'trace' | 'edit'>('trace');
  const [maxSteps, setMaxSteps] = useState<number>(300);

  const [trace, setTrace] = useState<TraceResult>(() => traceJavaScript(defaultPreset.code, { maxSteps: 300 }));
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [rightTab, setRightTab] = useState<'vars' | 'stack' | 'bp'>('vars');
  const [loadingPy, setLoadingPy] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const presets = useMemo(() => TRACE_PRESETS.filter((p) => p.language === lang), [lang]);
  const codeLines = useMemo(() => code.split('\n'), [code]);
  const currentStep = trace.steps[stepIdx] ?? trace.steps[0] ?? null;

  const runTrace = useCallback(
    async (targetLang: TraceLang, src: string, stepsCap: number) => {
      setPlaying(false);
      if (targetLang === 'javascript') {
        const res = traceJavaScript(src, { maxSteps: stepsCap });
        setTrace(res);
        setStepIdx(0);
        setPaneMode('trace');
        return;
      }
      setLoadingPy(true);
      try {
        const res = await tracePythonInBrowser(src, stepsCap);
        setTrace(res);
        setStepIdx(0);
        setPaneMode('trace');
      } finally {
        setLoadingPy(false);
      }
    },
    []
  );

  const switchLang = (nextLang: TraceLang) => {
    if (nextLang === lang) return;
    setPlaying(false);
    setLang(nextLang);
    setBreakpoints([]);
    const preset = TRACE_PRESETS.find((p) => p.language === nextLang)!;
    setActivePresetId(preset.id);
    setCode(preset.code);
    if (nextLang === 'javascript') {
      const res = traceJavaScript(preset.code, { maxSteps });
      setTrace(res);
      setStepIdx(0);
      setPaneMode('trace');
    } else if (isPyodideLoaded()) {
      void runTrace('python', preset.code, maxSteps);
    } else {
      // Avoid auto-downloading Pyodide until user clicks Trace Code
      setTrace({
        ok: true,
        language: 'python',
        steps: [],
        stdout: '',
        runtimeLabel: 'Pyodide WASM (ready on Trace)',
        durationMs: 0,
      });
      setStepIdx(0);
      setPaneMode('edit');
    }
  };

  const applyPreset = (p: TracePreset) => {
    setPlaying(false);
    setActivePresetId(p.id);
    setCode(p.code);
    setBreakpoints([]);
    if (p.language === 'javascript') {
      const res = traceJavaScript(p.code, { maxSteps });
      setTrace(res);
      setStepIdx(0);
      setPaneMode('trace');
    } else if (isPyodideLoaded()) {
      void runTrace('python', p.code, maxSteps);
    } else {
      setPaneMode('edit');
      setTrace({
        ok: true,
        language: 'python',
        steps: [],
        stdout: '',
        runtimeLabel: 'Pyodide WASM (ready on Trace)',
        durationMs: 0,
      });
      setStepIdx(0);
    }
  };

  const toggleBreakpoint = (lineNum: number) => {
    setBreakpoints((prev) =>
      prev.includes(lineNum) ? prev.filter((l) => l !== lineNum) : [...prev, lineNum].sort((a, b) => a - b)
    );
  };

  const jumpToNextBreakpoint = useCallback(() => {
    if (breakpoints.length === 0 || trace.steps.length === 0) return;
    const bpSet = new Set(breakpoints);
    for (let i = stepIdx + 1; i < trace.steps.length; i++) {
      if (bpSet.has(trace.steps[i].line)) {
        setStepIdx(i);
        setPlaying(false);
        return;
      }
    }
    // Wrap around from start
    for (let i = 0; i <= stepIdx; i++) {
      if (bpSet.has(trace.steps[i].line)) {
        setStepIdx(i);
        setPlaying(false);
        return;
      }
    }
  }, [breakpoints, stepIdx, trace.steps]);

  // Playback loop (pauses automatically when landing on a breakpoint)
  useEffect(() => {
    if (!playing || trace.steps.length === 0) return;
    if (stepIdx >= trace.steps.length - 1) {
      setPlaying(false);
      return;
    }
    const delayMs = Math.max(90, Math.round(560 / speed));
    timerRef.current = window.setTimeout(() => {
      setStepIdx((prev) => {
        const next = Math.min(prev + 1, trace.steps.length - 1);
        const nextStep = trace.steps[next];
        if (nextStep && breakpoints.includes(nextStep.line)) {
          setPlaying(false);
        }
        return next;
      });
    }, delayMs);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [playing, stepIdx, speed, trace.steps, breakpoints]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (trace.steps.length > 0) setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        setPlaying(false);
        setStepIdx((i) => Math.min(i + 1, Math.max(0, trace.steps.length - 1)));
      } else if (e.key === 'ArrowLeft') {
        setPlaying(false);
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Home') {
        setPlaying(false);
        setStepIdx(0);
      } else if (e.key === 'End') {
        setPlaying(false);
        setStepIdx(Math.max(0, trace.steps.length - 1));
      } else if (e.key.toLowerCase() === 'b') {
        jumpToNextBreakpoint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [trace.steps.length, jumpToNextBreakpoint]);

  // Numeric arrays in the active frame for instant visual array watching
  const watchedArrays = useMemo(() => {
    if (!currentStep) return [];
    return currentStep.vars.filter((v) => v.arrayNums && v.arrayNums.length > 0).slice(0, 3);
  }, [currentStep]);

  const bpHitIndices = useMemo(() => {
    if (breakpoints.length === 0) return new Set<number>();
    const bpSet = new Set(breakpoints);
    const out = new Set<number>();
    trace.steps.forEach((s) => {
      if (bpSet.has(s.line)) out.add(s.stepIndex);
    });
    return out;
  }, [breakpoints, trace.steps]);

  const eventLabel = (ev?: string) => {
    if (ev === 'call') return { text: 'CALL', color: '#8b5cf6' };
    if (ev === 'return') return { text: 'RETURN', color: '#22c55e' };
    if (ev === 'exception') return { text: 'ERROR', color: '#ef4444' };
    return { text: 'LINE', color: '#3b82f6' };
  };

  const badge = eventLabel(currentStep?.event);

  return (
    <div className="vz2-mycode-wrap">
      {/* Left Pane: Language, Presets, Editable Code / Breakpoint Trace View */}
      <section className="vz2-card vz2-mycode-left">
        <div className="vz2-mycode-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="vz2-mode-pills" role="group" aria-label="Tracer language">
              <button type="button" className={lang === 'javascript' ? 'active' : ''} onClick={() => switchLang('javascript')}>
                JavaScript
              </button>
              <button type="button" className={lang === 'python' ? 'active' : ''} onClick={() => switchLang('python')}>
                Python 3
              </button>
            </div>
            <div className="vz2-mode-pills" role="group" aria-label="Code pane mode">
              <button type="button" className={paneMode === 'trace' ? 'active' : ''} onClick={() => setPaneMode('trace')}>
                <Code2 size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                Trace
              </button>
              <button type="button" className={paneMode === 'edit' ? 'active' : ''} onClick={() => setPaneMode('edit')}>
                <Edit3 size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                Edit
              </button>
            </div>
          </div>

          <button
            type="button"
            className="btn primary sm"
            disabled={loadingPy || !code.trim()}
            onClick={() => void runTrace(lang, code, maxSteps)}
          >
            {loadingPy ? (
              <>
                <Loader2 size={13} className="spin" /> Loading Python...
              </>
            ) : (
              <>
                <Play size={13} /> Trace Code
              </>
            )}
          </button>
        </div>

        <div className="vz2-mycode-presets">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`filter-chip ${activePresetId === p.id ? 'active' : ''}`}
              style={{ fontSize: 11, padding: '3px 8px' }}
              onClick={() => applyPreset(p)}
              title={p.description}
            >
              {p.title}
            </button>
          ))}
        </div>

        {paneMode === 'edit' ? (
          <div className="vz2-mycode-editor-box">
            <textarea
              className="vz2-mycode-textarea"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setActivePresetId('');
              }}
              spellCheck={false}
              aria-label="Source code to visualize"
              placeholder={
                lang === 'javascript'
                  ? 'Write or paste JavaScript (functions, loops, arrays, objects, Map/Set, recursion)...'
                  : 'Write or paste Python 3 code...'
              }
            />
            <div className="vz2-mycode-foot">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
                Step cap:
                <select
                  className="select"
                  style={{ fontSize: 11.5, padding: '2px 6px' }}
                  value={maxSteps}
                  onChange={(e) => setMaxSteps(Number(e.target.value))}
                >
                  <option value={150}>150</option>
                  <option value={300}>300</option>
                  <option value={500}>500</option>
                </select>
              </label>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                {lang === 'javascript'
                  ? 'Isolated JS AST tracer — no eval, DOM, or network.'
                  : 'Browser Pyodide WASM (CPython sys.settrace).'}
              </span>
            </div>
          </div>
        ) : (
          <div className="vz2-mycode-gutter-code" role="region" aria-label="Interactive traced code with breakpoints">
            {codeLines.map((text, idx) => {
              const lineNum = idx + 1;
              const isActive = currentStep?.line === lineNum;
              const isErr = isActive && currentStep?.event === 'exception';
              const hasBp = breakpoints.includes(lineNum);
              return (
                <div
                  key={lineNum}
                  className={`vz2-tr-line ${isActive ? 'active' : ''} ${isErr ? 'is-error' : ''}`}
                >
                  <button
                    type="button"
                    className={`vz2-bp-btn ${hasBp ? 'has-bp' : ''}`}
                    onClick={() => toggleBreakpoint(lineNum)}
                    title={hasBp ? `Remove breakpoint at line ${lineNum}` : `Set breakpoint at line ${lineNum}`}
                    aria-label={hasBp ? `Remove breakpoint line ${lineNum}` : `Add breakpoint line ${lineNum}`}
                  >
                    <Circle size={hasBp ? 9 : 7} fill={hasBp ? '#ef4444' : 'transparent'} color={hasBp ? '#ef4444' : 'currentColor'} />
                  </button>
                  <span className="vz2-line-num">{lineNum}</span>
                  <span className="vz2-tr-text">{text || ' '}</span>
                </div>
              );
            })}
            <div className="vz2-mycode-foot">
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Click any line gutter dot to set a breakpoint.
              </span>
              <span className="lang-pill" style={{ fontSize: 10.5 }}>
                {trace.runtimeLabel}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Center Pane: Playback, Timeline, Live Array Watch, Console */}
      <section className="vz2-center">
        <div className="vz2-card vz2-stage">
          <div className="vz2-stage-head">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 16 }}>Visualize My Code</strong>
                <span className="lang-pill" style={{ fontSize: 11 }}>
                  {lang === 'javascript' ? 'JS Subset' : 'Python 3'}
                </span>
                {trace.durationMs > 0 && (
                  <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Traced in {trace.durationMs}ms</span>
                )}
              </div>
              <p className="muted" style={{ fontSize: 12.5, margin: '4px 0 0' }}>
                {currentStep
                  ? currentStep.explanation
                  : lang === 'python'
                    ? 'Click "Trace Code" to load Pyodide WASM and step through real Python 3 execution with sys.settrace.'
                    : 'Write code and press "Trace Code" to inspect every line, variable diff, and stack frame.'}
              </p>
            </div>
            {currentStep && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: 999,
                    background: badge.color,
                    color: '#fff',
                  }}
                >
                  {badge.text}
                </span>
                <span className="lang-pill" style={{ fontSize: 11 }}>
                  Line {currentStep.line} · {currentStep.func}
                </span>
              </div>
            )}
          </div>

          {trace.error && (
            <div className="vz2-mycode-alert error">
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span>{trace.error}</span>
            </div>
          )}

          {trace.truncated && (
            <div className="vz2-mycode-alert warn">
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span>
                Execution stopped at the {maxSteps}-step safety limit (prevents infinite loops). Raise the step cap in Edit mode if needed.
              </span>
            </div>
          )}

          {/* Playback Controls */}
          <div className="vz2-controls">
            <div className="vz2-playback-btns">
              <button
                type="button"
                className="btn sm"
                disabled={trace.steps.length === 0 || stepIdx === 0}
                onClick={() => { setPlaying(false); setStepIdx(0); }}
                title="Jump to start (Home)"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={trace.steps.length === 0 || stepIdx === 0}
                onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }}
                title="Previous step (←)"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                className="btn primary sm"
                disabled={trace.steps.length === 0}
                onClick={() => {
                  if (stepIdx >= trace.steps.length - 1) setStepIdx(0);
                  setPlaying((p) => !p);
                }}
                title="Play / Pause (Space)"
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={trace.steps.length === 0 || stepIdx >= trace.steps.length - 1}
                onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(trace.steps.length - 1, i + 1)); }}
                title="Next step (→)"
              >
                <ChevronRight size={14} />
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={breakpoints.length === 0 || trace.steps.length === 0}
                onClick={jumpToNextBreakpoint}
                title="Jump to next breakpoint (B)"
              >
                <StepForward size={14} /> Next BP
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={trace.steps.length === 0 || stepIdx >= trace.steps.length - 1}
                onClick={() => { setPlaying(false); setStepIdx(Math.max(0, trace.steps.length - 1)); }}
                title="Jump to end (End)"
              >
                <SkipForward size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)' }}>
                Step {trace.steps.length ? stepIdx + 1 : 0}/{trace.steps.length}
              </span>
              <select
                className="select"
                style={{ fontSize: 12, padding: '4px 8px' }}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="Playback speed"
              >
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>{s}x</option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Timeline + Breakpoint / Exception Markers */}
          <div className="vz2-timeline-wrap">
            <input
              type="range"
              min={0}
              max={Math.max(0, trace.steps.length - 1)}
              value={Math.min(stepIdx, Math.max(0, trace.steps.length - 1))}
              disabled={trace.steps.length <= 1}
              onChange={(e) => {
                setPlaying(false);
                setStepIdx(Number(e.target.value));
              }}
              aria-label="Execution step timeline"
            />
            {trace.steps.length > 1 && (
              <div className="vz2-markers">
                {trace.steps.map((s) => {
                  const isBp = bpHitIndices.has(s.stepIndex);
                  const isEx = s.event === 'exception';
                  const isRet = s.event === 'return';
                  if (!isBp && !isEx && !isRet) return null;
                  const pct = (s.stepIndex / Math.max(1, trace.steps.length - 1)) * 100;
                  return (
                    <button
                      key={s.stepIndex}
                      type="button"
                      className="vz2-marker-dot"
                      style={{
                        left: `${pct}%`,
                        background: isEx ? '#ef4444' : isBp ? '#f59e0b' : '#22c55e',
                      }}
                      title={`Step ${s.stepIndex + 1} (Line ${s.line}): ${s.explanation}`}
                      onClick={() => {
                        setPlaying(false);
                        setStepIdx(s.stepIndex);
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Numeric Array Watch */}
          <div className="vz2-mycode-watch">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <strong style={{ fontSize: 12.5 }}>Live Array Watch</strong>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Auto-detects numeric arrays/lists in the active frame (≤ 20 items)
              </span>
            </div>
            {watchedArrays.length === 0 ? (
              <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                No numeric arrays in the current scope at this step.
              </p>
            ) : (
              <div className="vz2-watch-grid">
                {watchedArrays.map((arrVar) => {
                  const nums = arrVar.arrayNums ?? [];
                  const maxAbs = Math.max(1, ...nums.map((n) => Math.abs(n)));
                  return (
                    <div key={arrVar.name} className={`vz2-watch-card ${arrVar.prev ? 'changed' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 6, fontFamily: 'var(--mono)' }}>
                        <strong>{arrVar.name}</strong>
                        <span className="muted">len={nums.length}</span>
                      </div>
                      <div className="vz2-watch-bars">
                        {nums.map((num, i) => {
                          const h = Math.max(10, Math.round((Math.abs(num) / maxAbs) * 76));
                          return (
                            <div key={i} className="vz2-watch-col">
                              <span className="vz2-watch-val">{num}</span>
                              <div
                                className={`vz2-watch-bar ${num < 0 ? 'neg' : ''}`}
                                style={{ height: `${h}px` }}
                                title={`${arrVar.name}[${i}] = ${num}`}
                              />
                              <span className="vz2-bar-idx">{i}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Progressive Console Output */}
          <div className="vz2-mycode-console">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
              <Terminal size={13} /> Console Output (up to Step {trace.steps.length ? stepIdx + 1 : 0})
            </div>
            <pre className="vz2-mycode-stdout">
              {currentStep?.stdout
                ? currentStep.stdout
                : '(no console output yet at this step)'}
            </pre>
          </div>
        </div>
      </section>

      {/* Right Pane: Variables, Call Stack, Breakpoints */}
      <aside className="vz2-card vz2-right">
        <div className="vz2-right-tabs" role="tablist">
          <button type="button" className={rightTab === 'vars' ? 'active' : ''} onClick={() => setRightTab('vars')}>
            Variables ({currentStep?.vars.length ?? 0})
          </button>
          <button type="button" className={rightTab === 'stack' ? 'active' : ''} onClick={() => setRightTab('stack')}>
            <Layers size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
            Stack ({currentStep?.stack.length ?? 0})
          </button>
          <button type="button" className={rightTab === 'bp' ? 'active' : ''} onClick={() => setRightTab('bp')}>
            Breakpoints ({breakpoints.length})
          </button>
        </div>

        <div className="vz2-right-body">
          {rightTab === 'vars' && (
            <>
              {!currentStep || currentStep.vars.length === 0 ? (
                <p className="muted" style={{ fontSize: 12.5 }}>
                  No local variables initialized in <code>{currentStep?.func ?? '<global>'}</code> yet.
                </p>
              ) : (
                <div className="vz2-var-grid">
                  {currentStep.vars.map((v) => (
                    <div key={v.name} className={`vz2-var-card ${v.prev ? 'changed' : ''}`}>
                      <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{v.name}</div>
                      <div style={{ wordBreak: 'break-word', fontWeight: 700, marginTop: 2 }}>{v.value}</div>
                      {v.prev !== undefined && (
                        <div style={{ fontSize: 10.5, color: '#f59e0b', marginTop: 3 }}>
                          {v.prev} <ArrowRight size={10} style={{ verticalAlign: -1 }} /> {v.value}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {currentStep?.returnValue !== undefined && (
                <div className="vz2-var-card" style={{ borderColor: '#22c55e', background: 'rgba(34,197,94,0.12)' }}>
                  <div style={{ fontSize: 10.5, color: '#22c55e', fontWeight: 700 }}>RETURN VALUE</div>
                  <div style={{ fontWeight: 700, marginTop: 2 }}>{currentStep.returnValue}</div>
                </div>
              )}
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                Shortcuts: <span className="vz2-kbd">Space</span> Play · <span className="vz2-kbd">←/→</span> Step ·{' '}
                <span className="vz2-kbd">B</span> Next Breakpoint
              </div>
            </>
          )}

          {rightTab === 'stack' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(!currentStep || currentStep.stack.length === 0) ? (
                <p className="muted" style={{ fontSize: 12.5 }}>Run a trace to inspect active call frames.</p>
              ) : (
                currentStep.stack.map((frame, i) => (
                  <div key={`${frame.name}-${i}`} className={`vz2-stack-frame ${i === 0 ? 'top' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>
                        {i === 0 ? '▸ ' : ''}{frame.name}
                      </strong>
                      <span className="lang-pill" style={{ fontSize: 10 }}>line {frame.line}</span>
                    </div>
                    {Object.keys(frame.locals).length > 0 && (
                      <div className="vz2-stack-locals">
                        {Object.entries(frame.locals).slice(0, 8).map(([k, v]) => (
                          <div key={k}>
                            <span className="muted">{k}</span> = <span>{v}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {rightTab === 'bp' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {breakpoints.length === 0 ? (
                <p className="muted" style={{ fontSize: 12.5 }}>
                  Click the circle gutter beside any line in Trace view to add a breakpoint. Playback automatically pauses when hitting one.
                </p>
              ) : (
                <>
                  {breakpoints.map((ln) => (
                    <div key={ln} className="vz2-bp-row">
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>
                        <Circle size={8} fill="#ef4444" color="#ef4444" style={{ verticalAlign: 0, marginRight: 6 }} />
                        Line {ln}: <span className="muted">{(codeLines[ln - 1] ?? '').trim().slice(0, 28) || '(blank)'}</span>
                      </span>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => toggleBreakpoint(ln)}
                        title="Remove breakpoint"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <button type="button" className="btn sm" onClick={() => setBreakpoints([])}>
                    Clear All Breakpoints
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
