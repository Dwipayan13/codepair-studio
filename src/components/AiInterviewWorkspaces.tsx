import React, { useEffect, useMemo, useRef, useState } from 'react';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Lightbulb,
  Mic,
  MicOff,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  Volume2,
  Wifi,
  XCircle,
} from 'lucide-react';
import { PROBLEM_BANK, findProblem } from '../../shared/problems';
import { SQL_PROBLEMS } from '../../shared/sqlProblems';
import type { Language, RunOutput } from '../../shared/types';
import { runCodeLocally } from '../utils/sandboxRunner';
import { runPythonInBrowser } from '../utils/pythonRunner';
import { sameResults } from './SqlLabView';
import { SYSTEM_DESIGN_SCENARIOS } from '../utils/aiInterviewEngine';

// ============================================================
// 1. DEVICE READINESS CHECK (REAL BROWSER & SERVER PROBES)
// ============================================================

export const DeviceReadinessPanel: React.FC<{
  requireCamera?: boolean;
  voiceLang: string;
  onContinueText?: () => void;
}> = ({ requireCamera = false, voiceLang, onContinueText }) => {
  const [micStatus, setMicStatus] = useState<'idle' | 'ok' | 'denied' | 'missing'>('idle');
  const [camStatus, setCamStatus] = useState<'idle' | 'ok' | 'denied' | 'missing'>('idle');
  const [aiStatus, setAiStatus] = useState<'checking' | 'ok' | 'down'>('checking');
  const [level, setLevel] = useState(0);
  const [testingMic, setTestingMic] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAiStatus(d?.configured ? 'ok' : 'down'))
      .catch(() => setAiStatus('down'));

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const testMic = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('missing');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      setMicStatus('ok');
      setTestingMic(true);
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((s, v) => s + v, 0) / buf.length;
        setLevel(Math.min(100, Math.round((avg / 90) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      setTimeout(() => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        setTestingMic(false);
        setLevel(0);
      }, 4500);
    } catch {
      setMicStatus('denied');
    }
  };

  const testSpeaker = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('Audio check complete. You are ready for the interview.');
    u.lang = voiceLang;
    window.speechSynthesis.speak(u);
  };

  const testCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamStatus('missing');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true });
      s.getTracks().forEach((t) => t.stop());
      setCamStatus('ok');
    } catch {
      setCamStatus('denied');
    }
  };

  const pill = (ok: boolean | null, label: string) => (
    <span className="lang-pill" style={{ color: ok === true ? 'var(--ok)' : ok === false ? '#f43f5e' : 'var(--muted)' }}>
      {ok === true ? '✓ ' : ok === false ? '✕ ' : '• '}
      {label}
    </span>
  );

  return (
    <div className="vz2-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
      <strong style={{ fontSize: 12.5 }}>Device &amp; Service Readiness</strong>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {pill(navigator.onLine, navigator.onLine ? 'Online' : 'Offline')}
        {pill(aiStatus === 'ok' ? true : aiStatus === 'down' ? false : null, aiStatus === 'ok' ? 'AI Provider Ready' : aiStatus === 'down' ? 'AI Unavailable' : 'Checking AI…')}
        {pill(micStatus === 'ok' ? true : micStatus === 'idle' ? null : false, micStatus === 'ok' ? 'Mic OK' : micStatus === 'denied' ? 'Mic Denied' : micStatus === 'missing' ? 'No Mic API' : 'Mic Untested')}
        {requireCamera && pill(camStatus === 'ok' ? true : camStatus === 'idle' ? null : false, camStatus === 'ok' ? 'Camera OK' : camStatus === 'denied' ? 'Cam Denied' : 'Cam Untested')}
      </div>
      {testingMic && (
        <div className="bar-track" style={{ height: 6 }}>
          <div className="bar-fill" style={{ width: `${level}%` }} />
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className="btn sm" onClick={testMic}><Mic size={12} /> {testingMic ? 'Listening…' : 'Test Mic'}</button>
        <button type="button" className="btn sm" onClick={testSpeaker}><Volume2 size={12} /> Test Speaker</button>
        {requireCamera && <button type="button" className="btn sm" onClick={testCamera}><Camera size={12} /> Test Cam</button>}
        {onContinueText && (micStatus === 'denied' || micStatus === 'missing') && (
          <button type="button" className="btn sm primary" onClick={onContinueText}>Continue with Text</button>
        )}
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>
        <Wifi size={11} style={{ verticalAlign: 'middle' }} /> Language: {voiceLang}. Text interviews work even without microphone or camera access.
      </div>
    </div>
  );
};

// ============================================================
// 2. OPTIONAL LOCAL CAMERA PRACTICE PANEL (NO EMOTION/EYE SCORING)
// ============================================================

export const CameraPracticePanel: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [active, setActive] = useState(false);
  const [hideSelf, setHideSelf] = useState(false);
  const [blurBg, setBlurBg] = useState(false);
  const [muted, setMuted] = useState(false);
  const [consentRec, setConsentRec] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordUrl, setRecordUrl] = useState<string | null>(null);
  const [camErr, setCamErr] = useState<string | null>(null);

  const stopAll = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActive(false);
    setRecording(false);
  };

  useEffect(() => {
    return () => {
      stopAll();
      if (recordUrl) URL.revokeObjectURL(recordUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCam = async () => {
    setCamErr(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = s;
      setActive(true);
      if (videoRef.current) videoRef.current.srcObject = s;
    } catch {
      setCamErr('Camera permission denied or unavailable. Text/Voice practice still works normally.');
    }
  };

  const toggleMute = () => {
    const next = !muted;
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setMuted(next);
  };

  const startRecording = () => {
    if (!streamRef.current || !consentRec || typeof MediaRecorder === 'undefined') return;
    chunksRef.current = [];
    const mr = new MediaRecorder(streamRef.current);
    mr.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      if (recordUrl) URL.revokeObjectURL(recordUrl);
      setRecordUrl(URL.createObjectURL(blob));
      setRecording(false);
    };
    recorderRef.current = mr;
    mr.start();
    setRecording(true);
  };

  return (
    <div className="vz2-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <strong style={{ fontSize: 13 }}>Optional Camera Practice (Local Only)</strong>
        {recording && <span className="lang-pill" style={{ color: '#f43f5e', borderColor: 'rgba(244,63,94,0.5)' }}>● REC (Local)</span>}
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>
        Stays strictly in your browser — never auto-uploaded, and never used to judge honesty, emotions, appearance, or accents.
      </div>
      {camErr && <div className="form-error">{camErr}</div>}
      {active && !hideSelf && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            width: '100%',
            maxHeight: 200,
            objectFit: 'cover',
            borderRadius: 10,
            background: '#000',
            filter: blurBg ? 'blur(0.5px)' : undefined,
          }}
        />
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {!active ? (
          <button type="button" className="btn sm primary" onClick={startCam}><Camera size={13} /> Enable Camera Preview</button>
        ) : (
          <>
            <button type="button" className="btn sm" onClick={stopAll}><CameraOff size={13} /> Stop Camera</button>
            <button type="button" className="btn sm" onClick={toggleMute}>{muted ? <MicOff size={13} /> : <Mic size={13} />} {muted ? 'Unmute' : 'Mute'}</button>
            <button type="button" className="btn sm" onClick={() => setHideSelf((v) => !v)}>{hideSelf ? 'Show Self-View' : 'Hide Self-View'}</button>
            <button type="button" className="btn sm" onClick={() => setBlurBg((v) => !v)}>{blurBg ? 'Soft Blur On' : 'Soft Blur'}</button>
          </>
        )}
      </div>
      {active && (
        <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={consentRec} onChange={(e) => setConsentRec(e.target.checked)} />
          I consent to local browser-only recording
        </label>
      )}
      {active && consentRec && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {!recording ? (
            <button type="button" className="btn sm" onClick={startRecording}>Start Local Recording</button>
          ) : (
            <button type="button" className="btn sm danger-outline" onClick={() => recorderRef.current?.stop()}>Stop Recording</button>
          )}
        </div>
      )}
      {recordUrl && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <video src={recordUrl} controls style={{ width: '100%', maxHeight: 160, borderRadius: 8 }} />
          <div style={{ display: 'flex', gap: 6 }}>
            <a href={recordUrl} download="codepair-practice-recording.webm" className="btn sm"><Download size={12} /> Download</a>
            <button type="button" className="btn sm danger-outline" onClick={() => { URL.revokeObjectURL(recordUrl); setRecordUrl(null); }}><Trash2 size={12} /> Delete</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// 3. SYSTEM DESIGN INTERACTIVE WHITEBOARD
// ============================================================

interface DesignNode {
  id: string;
  label: string;
  kind: 'client' | 'lb' | 'api' | 'cache' | 'db' | 'queue' | 'storage' | 'note';
  x: number;
  y: number;
}

interface DesignEdge {
  from: string;
  to: string;
}

export const SystemDesignWhiteboard: React.FC<{
  onSummaryChange: (summary: string) => void;
}> = ({ onSummaryChange }) => {
  const [scenarioId, setScenarioId] = useState(SYSTEM_DESIGN_SCENARIOS[0].id);
  const [nodes, setNodes] = useState<DesignNode[]>([
    { id: 'n1', label: 'Client App', kind: 'client', x: 70, y: 120 },
    { id: 'n2', label: 'Load Balancer', kind: 'lb', x: 240, y: 120 },
    { id: 'n3', label: 'API Service', kind: 'api', x: 410, y: 120 },
    { id: 'n4', label: 'Primary DB', kind: 'db', x: 580, y: 120 },
  ]);
  const [edges, setEdges] = useState<DesignEdge[]>([
    { from: 'n1', to: 'n2' },
    { from: 'n2', to: 'n3' },
    { from: 'n3', to: 'n4' },
  ]);
  const [history, setHistory] = useState<Array<{ nodes: DesignNode[]; edges: DesignEdge[] }>>([]);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState('');

  const scenario = SYSTEM_DESIGN_SCENARIOS.find((s) => s.id === scenarioId) ?? SYSTEM_DESIGN_SCENARIOS[0];

  useEffect(() => {
    const byId = new Map(nodes.map((n) => [n.id, n.label]));
    const comps = nodes.map((n) => `${n.label} (${n.kind})`).join(', ');
    const conns = edges.map((e) => `${byId.get(e.from) ?? e.from} -> ${byId.get(e.to) ?? e.to}`).join('; ');
    onSummaryChange(`Scenario: ${scenario.title}\nComponents: ${comps || 'None'}\nConnections: ${conns || 'None'}`);
  }, [nodes, edges, scenario.title, onSummaryChange]);

  const pushHistory = () => setHistory((h) => [...h.slice(-15), { nodes, edges }]);

  const addNode = (kind: DesignNode['kind'], defaultLabel: string) => {
    pushHistory();
    const id = `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    setNodes((prev) => [
      ...prev,
      { id, kind, label: newLabel.trim() || defaultLabel, x: 90 + (prev.length % 4) * 145, y: 60 + Math.floor(prev.length / 4) * 95 },
    ]);
    setNewLabel('');
  };

  const handleNodeClick = (id: string) => {
    if (connectFrom && connectFrom !== id) {
      pushHistory();
      setEdges((prev) =>
        prev.some((e) => e.from === connectFrom && e.to === id) ? prev : [...prev, { from: connectFrom, to: id }]
      );
      setConnectFrom(null);
      return;
    }
    setSelectedId(id);
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setNodes(last.nodes);
    setEdges(last.edges);
    setHistory((h) => h.slice(0, -1));
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ scenario: scenario.title, nodes, edges }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scenario.id}-architecture.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="vz2-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <strong style={{ fontSize: 13 }}>System Design Whiteboard</strong>
        <select className="input sm-select" value={scenarioId} onChange={(e) => setScenarioId(e.target.value)}>
          {SYSTEM_DESIGN_SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>{scenario.prompt}</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="input" style={{ maxWidth: 160, padding: '5px 8px', fontSize: 12 }} placeholder="Label (optional)" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
        {([
          ['cache', 'Redis Cache'],
          ['queue', 'Message Queue'],
          ['api', 'Worker/API'],
          ['db', 'Database'],
          ['storage', 'Object Store'],
          ['note', 'Annotation'],
        ] as Array<[DesignNode['kind'], string]>).map(([k, lbl]) => (
          <button key={k} type="button" className="btn sm" onClick={() => addNode(k, lbl)}>
            <Plus size={11} /> {lbl}
          </button>
        ))}
        <button type="button" className="btn sm" disabled={history.length === 0} onClick={undo}><Undo2 size={12} /></button>
        <button type="button" className="btn sm" onClick={exportJson}><Download size={12} /> JSON</button>
      </div>
      <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)' }}>
        <svg viewBox="0 0 740 280" style={{ width: '100%', minWidth: 520, display: 'block' }}>
          <defs>
            <marker id="sd-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
            </marker>
          </defs>
          {edges.map((e, i) => {
            const a = nodes.find((n) => n.id === e.from);
            const b = nodes.find((n) => n.id === e.to);
            if (!a || !b) return null;
            return <line key={i} x1={a.x + 56} y1={a.y} x2={b.x - 56} y2={b.y} stroke="var(--accent)" strokeWidth={2} markerEnd="url(#sd-arrow)" />;
          })}
          {nodes.map((n) => (
            <g key={n.id} transform={`translate(${n.x}, ${n.y})`} style={{ cursor: 'pointer' }} onClick={() => handleNodeClick(n.id)}>
              <rect
                x={-56}
                y={-22}
                width={112}
                height={44}
                rx={9}
                fill={connectFrom === n.id ? 'rgba(16,185,129,0.22)' : 'var(--surface-2)'}
                stroke={selectedId === n.id || connectFrom === n.id ? 'var(--accent)' : 'var(--border)'}
                strokeWidth={selectedId === n.id ? 2.4 : 1.4}
              />
              <text textAnchor="middle" y={-3} fontSize={9.5} fill="var(--muted)" fontFamily="var(--mono)">{n.kind.toUpperCase()}</text>
              <text textAnchor="middle" y={12} fontSize={11} fontWeight={600} fill="var(--text)">{n.label.slice(0, 16)}</text>
            </g>
          ))}
        </svg>
      </div>
      {selectedId && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn sm primary" onClick={() => setConnectFrom(selectedId)}>Connect to another node…</button>
          <button
            type="button"
            className="btn sm danger-outline"
            onClick={() => {
              pushHistory();
              setNodes((p) => p.filter((x) => x.id !== selectedId));
              setEdges((p) => p.filter((e) => e.from !== selectedId && e.to !== selectedId));
              setSelectedId(null);
            }}
          >
            <Trash2 size={12} /> Remove Selected
          </button>
          {connectFrom && <span className="muted" style={{ fontSize: 12 }}>Now click the destination component.</span>}
        </div>
      )}
    </div>
  );
};

// ============================================================
// 4. LIVE AI CODING INTERVIEW PANEL (REAL JS/PYTHON RUNNER)
// ============================================================

export const LiveCodingPanel: React.FC<{
  onSnapshotChange: (snapshot: string) => void;
}> = ({ onSnapshotChange }) => {
  const [problemId, setProblemId] = useState(PROBLEM_BANK[0].id);
  const problem = useMemo(() => findProblem(problemId), [problemId]);
  const [lang, setLang] = useState<Language>('javascript');
  const [code, setCode] = useState(problem.starterCode.javascript);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);

  useEffect(() => {
    setCode(problem.starterCode[lang]);
    setOutput(null);
    setHintsUsed(0);
  }, [problem, lang]);

  useEffect(() => {
    const testSummary = output?.tests
      ? `${output.tests.filter((t) => t.passed).length}/${output.tests.length} tests passed`
      : 'Not executed yet';
    onSnapshotChange(`Problem: ${problem.title} (${problem.difficulty})\nLanguage: ${lang}\nHints Requested: ${hintsUsed}\nActual Run Status: ${testSummary}\n${code}`);
  }, [problem, lang, code, output, hintsUsed, onSnapshotChange]);

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = lang === 'python'
        ? await runPythonInBrowser(code, 'Candidate', problem)
        : await runCodeLocally(lang, code, 'Candidate', problem);
      setOutput(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="vz2-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <strong style={{ fontSize: 13 }}>Live Coding Workspace (Real Test Runs)</strong>
        <div style={{ display: 'flex', gap: 6 }}>
          <select className="input sm-select" value={problemId} onChange={(e) => setProblemId(e.target.value)}>
            {PROBLEM_BANK.slice(0, 30).map((p) => <option key={p.id} value={p.id}>{p.title} ({p.difficulty})</option>)}
          </select>
          <select className="input sm-select" value={lang} onChange={(e) => setLang(e.target.value as Language)}>
            <option value="javascript">JavaScript</option>
            <option value="python">Python (Pyodide)</option>
          </select>
        </div>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>{problem.prompt.slice(0, 220)}{problem.prompt.length > 220 ? '…' : ''}</div>
      <textarea
        className="input mono"
        rows={8}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        style={{ fontSize: 12.5, lineHeight: 1.45 }}
      />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="btn primary sm" disabled={running} onClick={handleRun}>
          <Play size={12} /> {running ? 'Running…' : 'Run Real Tests'}
        </button>
        <button type="button" className="btn sm" onClick={() => setCode(problem.starterCode[lang])}><RotateCcw size={12} /> Reset</button>
        <button type="button" className="btn sm" onClick={() => setHintsUsed((h) => Math.min(problem.hints.length, h + 1))}>
          <Lightbulb size={12} /> Hint ({hintsUsed}/{problem.hints.length})
        </button>
      </div>
      {hintsUsed > 0 && (
        <div className="rm-example-card" style={{ fontSize: 12 }}>
          <strong>Hint {hintsUsed}:</strong> {problem.hints[hintsUsed - 1]}
        </div>
      )}
      {output?.tests && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 12 }}>
          {output.tests.map((t, idx) => (
            <span key={idx} className="lang-pill" style={{ color: t.passed ? 'var(--ok)' : '#f43f5e' }}>
              {t.passed ? <CheckCircle2 size={11} /> : <XCircle size={11} />} {t.label}
            </span>
          ))}
        </div>
      )}
      {output?.stderr && <div className="form-error">{output.stderr}</div>}
    </div>
  );
};

// ============================================================
// 5. LIVE SQL INTERVIEW PANEL (REAL SQLITE WASM)
// ============================================================

export const LiveSqlPanel: React.FC<{
  onSnapshotChange: (snapshot: string) => void;
}> = ({ onSnapshotChange }) => {
  const sqlRef = useRef<SqlJsStatic | null>(null);
  const [ready, setReady] = useState(false);
  const [probId, setProbId] = useState(SQL_PROBLEMS[0].id);
  const prob = useMemo(() => SQL_PROBLEMS.find((p) => p.id === probId) ?? SQL_PROBLEMS[0], [probId]);
  const [query, setQuery] = useState(prob.starterQuery);
  const [passed, setPassed] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [rowsCount, setRowsCount] = useState<number | null>(null);

  useEffect(() => {
    initSqlJs({ locateFile: (f: string) => `/${f}` })
      .then((s) => { sqlRef.current = s; setReady(true); })
      .catch(() => setErr('SQLite engine failed to load.'));
  }, []);

  useEffect(() => {
    setQuery(prob.starterQuery);
    setPassed(null);
    setErr(null);
    setRowsCount(null);
  }, [prob]);

  useEffect(() => {
    onSnapshotChange(`Dialect: SQLite\nChallenge: ${prob.title} (${prob.difficulty})\nCheck Result: ${passed === null ? 'Not checked' : passed ? 'PASSED' : 'FAILED'}\nQuery:\n${query}`);
  }, [prob, query, passed, onSnapshotChange]);

  const runCheck = () => {
    if (!sqlRef.current) return;
    setErr(null);
    const db = new sqlRef.current.Database();
    const expDb = new sqlRef.current.Database();
    try {
      db.run(prob.seedSql);
      expDb.run(prob.seedSql);
      const uRes = db.exec(query)[0] ?? { columns: [], values: [] };
      const eRes = expDb.exec(prob.solutionQuery)[0] ?? { columns: [], values: [] };
      setRowsCount(uRes.values.length);
      setPassed(sameResults(uRes, eRes, false));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'SQL execution failed.');
      setPassed(false);
    } finally {
      db.close();
      expDb.close();
    }
  };

  return (
    <div className="vz2-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <strong style={{ fontSize: 13 }}>Live SQL Workspace</strong>
          <span className="lang-pill">SQLite Dialect</span>
        </div>
        <select className="input sm-select" value={probId} onChange={(e) => setProbId(e.target.value)}>
          {SQL_PROBLEMS.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.difficulty})</option>)}
        </select>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>{prob.prompt}</div>
      <div className="muted mono" style={{ fontSize: 11 }}>{prob.schemaSummary}</div>
      <textarea className="input mono" rows={5} value={query} onChange={(e) => setQuery(e.target.value)} style={{ fontSize: 12.5 }} />
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn primary sm" disabled={!ready} onClick={runCheck}>
          <Play size={12} /> {ready ? 'Run & Check SQLite Query' : 'Loading SQLite…'}
        </button>
        {passed !== null && (
          <span className="lang-pill" style={{ color: passed ? 'var(--ok)' : '#f43f5e' }}>
            {passed ? `✓ Passed (${rowsCount ?? 0} rows)` : `✕ Output mismatch (${rowsCount ?? 0} rows)`}
          </span>
        )}
      </div>
      {err && <div className="form-error">{err}</div>}
    </div>
  );
};
