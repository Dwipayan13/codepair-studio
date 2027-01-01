import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  GripVertical,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AlgoKey, AlgoMeta } from '../visualizer/types';
import { GRAPH_PRESETS } from '../visualizer/catalog';
import {
  ARRAY_PRESETS,
  DEFAULT_ARRAY,
  MAX_ARRAY_LEN,
  arrangeGraphCircle,
  encodeShareState,
  generateRandomArray,
  loadSavedExamples,
  parseArrayInput,
  persistSavedExamples,
  validateArrayForAlgo,
  validateGraph,
  validateImportedExample,
  type CustomGraphData,
  type SavedVizExample,
} from '../visualizer/inputUtils';

export interface CustomInputEditorProps {
  algo: AlgoKey;
  meta: AlgoMeta;
  currentValues: number[];
  currentTarget: number;
  currentWindowK: number;
  currentGraph: CustomGraphData;
  currentStartNode: string;
  currentStepIdx: number;
  onClose: () => void;
  onApplyArray: (values: number[], target: number, windowK: number) => void;
  onApplyGraph: (graph: CustomGraphData, startNode: string) => void;
  onLoadExample?: (ex: SavedVizExample) => void;
}

type InputTab = 'manual' | 'random' | 'builder' | 'presets';

export const CustomInputEditor: React.FC<CustomInputEditorProps> = ({
  algo,
  meta,
  currentValues,
  currentTarget,
  currentWindowK,
  currentGraph,
  currentStartNode,
  currentStepIdx,
  onClose,
  onApplyArray,
  onApplyGraph,
  onLoadExample,
}) => {
  const [tab, setTab] = useState<InputTab>('manual');

  // Array draft state
  const [manualText, setManualText] = useState(() => currentValues.join(', '));
  const [draftValues, setDraftValues] = useState<number[]>(() => [...currentValues]);
  const [draftTarget, setDraftTarget] = useState<string>(() => String(currentTarget));
  const [draftWindowK, setDraftWindowK] = useState<string>(() => String(currentWindowK));
  const [newItemVal, setNewItemVal] = useState<string>('25');
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Random generator state
  const [rndLen, setRndLen] = useState<number>(Math.min(12, Math.max(5, currentValues.length)));
  const [rndMin, setRndMin] = useState<number>(1);
  const [rndMax, setRndMax] = useState<number>(99);
  const [rndDupes, setRndDupes] = useState<boolean>(false);
  const [rndDecimals, setRndDecimals] = useState<boolean>(false);

  // Graph draft state
  const [draftGraph, setDraftGraph] = useState<CustomGraphData>(() => ({
    ...currentGraph,
    nodes: currentGraph.nodes.map((n) => ({ ...n })),
    edges: currentGraph.edges.map((e) => [e[0], e[1]] as [string, string]),
  }));
  const [draftStart, setDraftStart] = useState<string>(currentStartNode);
  const [edgeFrom, setEdgeFrom] = useState<string>(currentGraph.nodes[0]?.id ?? 'A');
  const [edgeTo, setEdgeTo] = useState<string>(currentGraph.nodes[1]?.id ?? 'B');

  // Save / Load / Export / Share state
  const [savedList, setSavedList] = useState<SavedVizExample[]>(() => loadSavedExamples());
  const [saveName, setSaveName] = useState<string>(`${meta.shortName} custom`);
  const [importJson, setImportJson] = useState<string>('');
  const [showImport, setShowImport] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  // Live parsed/validated array state (explicit errors, NEVER silent replacement)
  const parsedManual = useMemo(() => parseArrayInput(manualText, { allowDecimals: true }), [manualText]);
  const activeValues = tab === 'manual' ? (parsedManual.ok ? parsedManual.values : draftValues) : draftValues;
  const parsedTarget = Number(draftTarget);
  const parsedWinK = Number(draftWindowK);

  const validation = useMemo(() => {
    if (meta.isGraph) return validateGraph(draftGraph, draftStart);
    if (tab === 'manual' && !parsedManual.ok) return { ok: false, error: parsedManual.error };
    return validateArrayForAlgo(algo, activeValues, {
      target: meta.needsTarget ? parsedTarget : undefined,
      windowK: meta.needsWindow ? parsedWinK : undefined,
    });
  }, [meta.isGraph, meta.needsTarget, meta.needsWindow, tab, parsedManual, algo, activeValues, parsedTarget, parsedWinK, draftGraph, draftStart]);

  const syncArray = (vals: number[]) => {
    setDraftValues(vals);
    setManualText(vals.join(', '));
    setErrorMsg(null);
  };

  const handleGenerateRandom = () => {
    const vals = generateRandomArray({
      length: rndLen,
      min: rndMin,
      max: rndMax,
      allowDuplicates: rndDupes,
      allowDecimals: rndDecimals,
    });
    syncArray(vals);
    if (meta.needsWindow && parsedWinK > vals.length) {
      setDraftWindowK(String(Math.max(1, vals.length)));
    }
    flash(`Generated ${vals.length} random values.`);
  };

  const handleReset = () => {
    if (meta.isGraph) {
      const gp = GRAPH_PRESETS[0];
      setDraftGraph({
        id: gp.id,
        name: gp.name,
        directed: gp.directed,
        nodes: gp.nodes.map((n) => ({ ...n })),
        edges: gp.edges.map((e) => [e[0], e[1]] as [string, string]),
      });
      setDraftStart(gp.nodes[0].id);
      flash('Restored default graph.');
    } else {
      syncArray([...DEFAULT_ARRAY]);
      setDraftTarget('43');
      setDraftWindowK('3');
      flash('Restored default array.');
    }
  };

  const handleApply = () => {
    if (meta.isGraph) {
      const v = validateGraph(draftGraph, draftStart);
      if (!v.ok) {
        setErrorMsg(v.error ?? 'Invalid graph.');
        return;
      }
      onApplyGraph(draftGraph, draftStart);
      onClose();
      return;
    }

    const finalVals = tab === 'manual' ? parsedManual.values : draftValues;
    if (tab === 'manual' && !parsedManual.ok) {
      setErrorMsg(parsedManual.error ?? 'Invalid array input.');
      return;
    }
    const v = validateArrayForAlgo(algo, finalVals, {
      target: meta.needsTarget ? parsedTarget : undefined,
      windowK: meta.needsWindow ? parsedWinK : undefined,
    });
    if (!v.ok) {
      setErrorMsg(v.error ?? 'Invalid input.');
      return;
    }
    onApplyArray(
      finalVals,
      meta.needsTarget && Number.isFinite(parsedTarget) ? parsedTarget : currentTarget,
      meta.needsWindow && Number.isInteger(parsedWinK) ? parsedWinK : currentWindowK
    );
    onClose();
  };

  const handleSaveExample = () => {
    const cleanName = saveName.trim() || `${meta.shortName} example`;
    const ex: SavedVizExample = {
      id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 60),
      algo,
      savedAt: new Date().toISOString(),
      stepIdx: currentStepIdx,
      ...(meta.isGraph
        ? { graph: draftGraph, startNode: draftStart }
        : {
            values: tab === 'manual' && parsedManual.ok ? parsedManual.values : draftValues,
            target: meta.needsTarget && Number.isFinite(parsedTarget) ? parsedTarget : undefined,
            windowK: meta.needsWindow && Number.isInteger(parsedWinK) ? parsedWinK : undefined,
          }),
    };
    const next = [ex, ...savedList].slice(0, 40);
    setSavedList(next);
    persistSavedExamples(next);
    flash(`Saved "${ex.name}" privately in browser storage.`);
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedList.filter((x) => x.id !== id);
    setSavedList(next);
    persistSavedExamples(next);
  };

  const handleExportJson = () => {
    const payload = meta.isGraph
      ? { name: saveName.trim() || meta.name, algo, stepIdx: currentStepIdx, graph: draftGraph, startNode: draftStart }
      : {
          name: saveName.trim() || meta.name,
          algo,
          stepIdx: currentStepIdx,
          values: activeValues,
          target: meta.needsTarget ? parsedTarget : undefined,
          windowK: meta.needsWindow ? parsedWinK : undefined,
        };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codepair-${algo}-input.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Exported JSON example.');
  };

  const handleImportJson = () => {
    const res = validateImportedExample(importJson);
    if (!res.ok || !res.example) {
      setErrorMsg(res.error ?? 'Could not import JSON.');
      return;
    }
    const ex = res.example;
    if (ex.graph && meta.isGraph) {
      setDraftGraph(ex.graph);
      if (ex.startNode) setDraftStart(ex.startNode);
    } else if (ex.values && !meta.isGraph) {
      syncArray(ex.values);
      if (ex.target !== undefined) setDraftTarget(String(ex.target));
      if (ex.windowK !== undefined) setDraftWindowK(String(ex.windowK));
    }
    const next = [ex, ...savedList].slice(0, 40);
    setSavedList(next);
    persistSavedExamples(next);
    setShowImport(false);
    setImportJson('');
    flash(`Imported "${ex.name}"!`);
  };

  const handleCopyShareLink = async () => {
    const encoded = encodeShareState({
      v: 1,
      algo,
      stepIdx: currentStepIdx,
      ...(meta.isGraph
        ? { graph: draftGraph, startNode: draftStart }
        : {
            values: activeValues,
            target: meta.needsTarget && Number.isFinite(parsedTarget) ? parsedTarget : undefined,
            windowK: meta.needsWindow && Number.isInteger(parsedWinK) ? parsedWinK : undefined,
          }),
    });
    const base = `${window.location.origin}${window.location.pathname}#/visualizer?share=${encoded}`;
    try {
      await navigator.clipboard.writeText(base);
      flash('Shareable link copied!');
    } catch {
      window.prompt('Copy this shareable visualization link:', base);
    }
  };

  const previewMaxAbs = Math.max(1, ...activeValues.map((v) => Math.abs(v)));

  return (
    <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Edit input for ${meta.name}`} onClick={onClose}>
      <div className="vz2-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vz2-modal-head">
          <div>
            <h3 style={{ margin: 0, fontSize: 17 }}>Edit Input — {meta.name}</h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12 }}>
              {meta.isGraph
                ? 'Customize vertices, edges, direction, start node, or load/share graph JSON.'
                : 'Manual input, random generator, drag-and-drop builder, presets, save/export & shareable links.'}
            </p>
          </div>
          <button type="button" className="btn sm" onClick={onClose} aria-label="Close input editor">
            <X size={15} />
          </button>
        </div>

        {/* Method Tabs */}
        {!meta.isGraph && (
          <div className="vz2-modal-tabs" role="tablist">
            {(
              [
                ['manual', '1. Manual Input'],
                ['random', '2. Random Generator'],
                ['builder', '3. Visual Builder'],
                ['presets', '4. Examples & Saved'],
              ] as Array<[InputTab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={tab === k ? 'active' : ''}
                onClick={() => {
                  if (k !== 'manual' && tab === 'manual' && parsedManual.ok) {
                    setDraftValues(parsedManual.values);
                  }
                  setTab(k);
                  setErrorMsg(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="vz2-modal-body">
          {/* GRAPH MODE EDITOR */}
          {meta.isGraph ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong style={{ fontSize: 12.5 }}>Graph Presets:</strong>
                {GRAPH_PRESETS.map((gp) => (
                  <button
                    key={gp.id}
                    type="button"
                    className="filter-chip"
                    onClick={() => {
                      setDraftGraph({
                        id: gp.id,
                        name: gp.name,
                        directed: gp.directed,
                        nodes: gp.nodes.map((n) => ({ ...n })),
                        edges: gp.edges.map((e) => [e[0], e[1]] as [string, string]),
                      });
                      setDraftStart(gp.nodes[0].id);
                    }}
                  >
                    {gp.name}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  Start Node:
                  <select className="input sm-select" value={draftStart} onChange={(e) => setDraftStart(e.target.value)}>
                    {draftGraph.nodes.map((n) => <option key={n.id} value={n.id}>{n.id}</option>)}
                  </select>
                </label>
                <button type="button" className="btn sm" onClick={() => setDraftGraph((g) => ({ ...g, directed: !g.directed }))}>
                  {draftGraph.directed ? 'Directed →' : 'Undirected ↔'}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    const nextCode = Array.from({ length: 14 }, (_, i) => String.fromCharCode(65 + i)).find(
                      (ch) => !draftGraph.nodes.some((n) => n.id === ch)
                    );
                    if (!nextCode) return;
                    setDraftGraph((g) => ({ ...g, nodes: arrangeGraphCircle([...g.nodes, { id: nextCode, x: 260, y: 130 }]) }));
                  }}
                >
                  <Plus size={12} /> Add Vertex
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setDraftGraph((g) => ({ ...g, nodes: arrangeGraphCircle(g.nodes) }))}
                >
                  Auto-Arrange Circle
                </button>
              </div>

              <div className="vz2-graph-edge-add">
                <select className="input sm-select" value={edgeFrom} onChange={(e) => setEdgeFrom(e.target.value)}>
                  {draftGraph.nodes.map((n) => <option key={n.id} value={n.id}>{n.id}</option>)}
                </select>
                <span>{draftGraph.directed ? '→' : '—'}</span>
                <select className="input sm-select" value={edgeTo} onChange={(e) => setEdgeTo(e.target.value)}>
                  {draftGraph.nodes.map((n) => <option key={n.id} value={n.id}>{n.id}</option>)}
                </select>
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => {
                    if (edgeFrom === edgeTo) {
                      setErrorMsg('Self-loops are ignored for clarity. Choose two different vertices.');
                      return;
                    }
                    setDraftGraph((g) => {
                      const exists = g.edges.some(
                        ([u, v]) => (u === edgeFrom && v === edgeTo) || (!g.directed && u === edgeTo && v === edgeFrom)
                      );
                      return exists ? g : { ...g, edges: [...g.edges, [edgeFrom, edgeTo]] };
                    });
                    setErrorMsg(null);
                  }}
                >
                  <Plus size={12} /> Add Edge
                </button>
              </div>

              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                <strong>Vertices ({draftGraph.nodes.length}):</strong>{' '}
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                  {draftGraph.nodes.map((n) => (
                    <span key={n.id} className="lang-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {n.id}
                      {draftGraph.nodes.length > 1 && (
                        <button
                          type="button"
                          style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0 }}
                          onClick={() => {
                            const nextNodes = draftGraph.nodes.filter((x) => x.id !== n.id);
                            setDraftGraph((g) => ({
                              ...g,
                              nodes: nextNodes,
                              edges: g.edges.filter(([u, v]) => u !== n.id && v !== n.id),
                            }));
                            if (draftStart === n.id) setDraftStart(nextNodes[0]?.id ?? 'A');
                          }}
                          aria-label={`Remove vertex ${n.id}`}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                <strong>Edges ({draftGraph.edges.length}):</strong>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                  {draftGraph.edges.length === 0 && <span>No edges yet.</span>}
                  {draftGraph.edges.map(([u, v], idx) => (
                    <span key={`${u}-${v}-${idx}`} className="lang-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {u}{draftGraph.directed ? '→' : '—'}{v}
                      <button
                        type="button"
                        style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0 }}
                        onClick={() => setDraftGraph((g) => ({ ...g, edges: g.edges.filter((_, i) => i !== idx) }))}
                        aria-label={`Remove edge ${u}-${v}`}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* TAB 1: MANUAL INPUT */}
              {tab === 'manual' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>
                    Paste or type numbers (supports comma-separated, spaces, or JSON brackets <code>[45, 12, 78]</code>):
                  </label>
                  <textarea
                    className="input mono"
                    rows={3}
                    value={manualText}
                    onChange={(e) => {
                      setManualText(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="e.g. [45, 12, 78, 3, -5, 0, 19.5]"
                  />
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    {meta.needsTarget && (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                        <span>Search Target:</span>
                        <input
                          type="number"
                          className="input mono"
                          style={{ width: 92 }}
                          value={draftTarget}
                          onChange={(e) => setDraftTarget(e.target.value)}
                        />
                      </label>
                    )}
                    {meta.needsWindow && (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                        <span>Window Size (k):</span>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, activeValues.length)}
                          className="input mono"
                          style={{ width: 82 }}
                          value={draftWindowK}
                          onChange={(e) => setDraftWindowK(e.target.value)}
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => syncArray([...activeValues].sort((a, b) => a - b))}
                    >
                      Sort Ascending
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: RANDOM GENERATOR */}
              {tab === 'random' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="vz2-rnd-grid">
                    <label>
                      <span>Array Length: <strong>{rndLen}</strong></span>
                      <input type="range" min={1} max={MAX_ARRAY_LEN} value={rndLen} onChange={(e) => setRndLen(Number(e.target.value))} />
                    </label>
                    <label>
                      <span>Minimum Value</span>
                      <input type="number" className="input mono" value={rndMin} onChange={(e) => setRndMin(Number(e.target.value))} />
                    </label>
                    <label>
                      <span>Maximum Value</span>
                      <input type="number" className="input mono" value={rndMax} onChange={(e) => setRndMax(Number(e.target.value))} />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12.5 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={rndDupes} onChange={(e) => setRndDupes(e.target.checked)} />
                      Allow duplicate values
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={rndDecimals} onChange={(e) => setRndDecimals(e.target.checked)} />
                      Include decimal values
                    </label>
                  </div>
                  <div>
                    <button type="button" className="btn primary sm" onClick={handleGenerateRandom}>
                      <Shuffle size={13} /> Generate Random Array
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: INTERACTIVE VISUAL BUILDER */}
              {tab === 'builder' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 110 }}
                      value={newItemVal}
                      onChange={(e) => setNewItemVal(e.target.value)}
                      placeholder="Number"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const n = Number(newItemVal);
                          if (Number.isFinite(n) && draftValues.length < MAX_ARRAY_LEN) {
                            syncArray([...draftValues, n]);
                          }
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn primary sm"
                      disabled={draftValues.length >= MAX_ARRAY_LEN || !Number.isFinite(Number(newItemVal))}
                      onClick={() => syncArray([...draftValues, Number(newItemVal)])}
                    >
                      <Plus size={13} /> Add Number
                    </button>
                    <button type="button" className="btn sm" onClick={() => syncArray([])}>
                      <Trash2 size={13} /> Clear All
                    </button>
                    <button type="button" className="btn sm" onClick={handleReset}>
                      <RotateCcw size={13} /> Restore Default
                    </button>
                  </div>
                  <p className="muted" style={{ fontSize: 11.5, margin: 0 }}>
                    Drag chips to reorder, edit any value directly, or click × to remove.
                  </p>
                  <div className="vz2-builder-chips">
                    {draftValues.length === 0 && <span className="muted" style={{ fontSize: 12 }}>No elements yet — add a number above.</span>}
                    {draftValues.map((val, idx) => (
                      <div
                        key={idx}
                        className="vz2-builder-chip"
                        draggable
                        onDragStart={() => setDragIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIdx === null || dragIdx === idx) return;
                          const copy = [...draftValues];
                          const [moved] = copy.splice(dragIdx, 1);
                          copy.splice(idx, 0, moved);
                          syncArray(copy);
                          setDragIdx(null);
                        }}
                      >
                        <GripVertical size={12} className="muted" />
                        <span className="vz2-bar-idx">[{idx}]</span>
                        <input
                          type="number"
                          className="vz2-chip-input mono"
                          value={val}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (!Number.isFinite(n)) return;
                            const copy = [...draftValues];
                            copy[idx] = n;
                            syncArray(copy);
                          }}
                          aria-label={`Element at index ${idx}`}
                        />
                        <button
                          type="button"
                          className="vz2-chip-del"
                          onClick={() => syncArray(draftValues.filter((_, i) => i !== idx))}
                          aria-label={`Delete element ${idx}`}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: PREDEFINED & SAVED EXAMPLES */}
              {tab === 'presets' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <strong style={{ fontSize: 12.5 }}>Predefined Examples (10)</strong>
                    <div className="vz2-preset-grid" style={{ marginTop: 6 }}>
                      {ARRAY_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="vz2-preset-card"
                          onClick={() => {
                            const vals = p.build(algo);
                            syncArray(vals);
                            if (meta.needsWindow && parsedWinK > vals.length) setDraftWindowK('1');
                            flash(`Loaded "${p.label}" preset.`);
                          }}
                        >
                          <strong>{p.label}</strong>
                          <span>{p.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* LIVE PREVIEW BEFORE APPLYING */}
              <div className="vz2-preview-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                  <strong>Live Preview ({activeValues.length} element{activeValues.length === 1 ? '' : 's'})</strong>
                  <span className="mono muted">[{activeValues.join(', ')}]</span>
                </div>
                <div className="vz2-preview-bars">
                  {activeValues.length === 0 ? (
                    <span className="muted" style={{ fontSize: 12 }}>Empty preview</span>
                  ) : (
                    activeValues.map((v, i) => (
                      <div key={i} className="vz2-preview-col">
                        <span className="vz2-preview-val">{v}</span>
                        <div
                          className={`vz2-preview-bar ${v < 0 ? 'neg' : ''}`}
                          style={{ height: `${Math.max(8, Math.round((Math.abs(v) / previewMaxAbs) * 58))}px` }}
                        />
                        <span className="vz2-bar-idx">{i}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {/* VALIDATION ERRORS & WARNINGS */}
          {(errorMsg || (!validation.ok && validation.error)) && (
            <div className="vz2-mycode-alert error">
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span>{errorMsg || validation.error}</span>
            </div>
          )}
          {validation.ok && validation.warning && (
            <div className="vz2-mycode-alert warn">
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span>{validation.warning}</span>
            </div>
          )}

          {/* SAVE / LOAD / EXPORT / SHARE BAR */}
          <div className="vz2-save-bar">
            <input
              className="input"
              style={{ flex: 1, minWidth: 160, fontSize: 12 }}
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Name this example..."
              aria-label="Example name"
            />
            <button type="button" className="btn sm" onClick={handleSaveExample} disabled={!validation.ok}>
              <Save size={12} /> Save Example
            </button>
            <button type="button" className="btn sm" onClick={handleExportJson} disabled={!validation.ok}>
              <Download size={12} /> Export JSON
            </button>
            <button type="button" className="btn sm" onClick={() => setShowImport((v) => !v)}>
              <Upload size={12} /> Import JSON
            </button>
            <button type="button" className="btn sm" onClick={() => void handleCopyShareLink()} disabled={!validation.ok}>
              <Share2 size={12} /> Copy Share Link
            </button>
          </div>

          {showImport && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea
                className="input mono"
                rows={3}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='Paste exported JSON (e.g. {"algo":"quick","values":[5,2,9,1]})'
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn primary sm" onClick={handleImportJson}>Validate &amp; Import</button>
                <button type="button" className="btn sm" onClick={() => setShowImport(false)}>Cancel</button>
              </div>
            </div>
          )}

          {savedList.length > 0 && (
            <div className="vz2-saved-list">
              <strong style={{ fontSize: 12 }}>Saved Private Examples ({savedList.length})</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 5, maxHeight: 130, overflowY: 'auto' }}>
                {savedList.map((ex) => (
                  <div key={ex.id} className="vz2-saved-row">
                    <div style={{ fontSize: 12, minWidth: 0 }}>
                      <strong>{ex.name}</strong>{' '}
                      <span className="muted mono" style={{ fontSize: 11 }}>
                        ({ex.algo}{ex.values ? ` · [${ex.values.slice(0, 6).join(',')}${ex.values.length > 6 ? '…' : ''}]` : ex.graph ? ` · ${ex.graph.nodes.length}v` : ''})
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          if (onLoadExample && ex.algo !== algo) {
                            onLoadExample(ex);
                            onClose();
                            return;
                          }
                          if (ex.graph && meta.isGraph) {
                            setDraftGraph(ex.graph);
                            if (ex.startNode) setDraftStart(ex.startNode);
                          } else if (ex.values && !meta.isGraph) {
                            syncArray(ex.values);
                            if (ex.target !== undefined) setDraftTarget(String(ex.target));
                            if (ex.windowK !== undefined) setDraftWindowK(String(ex.windowK));
                          }
                          flash(`Loaded "${ex.name}".`);
                        }}
                      >
                        Load Example
                      </button>
                      <button
                        type="button"
                        className="btn sm"
                        title="Duplicate example"
                        onClick={() => {
                          const dup: SavedVizExample = { ...ex, id: `ex-${Date.now()}`, name: `${ex.name} (copy)`, savedAt: new Date().toISOString() };
                          const next = [dup, ...savedList].slice(0, 40);
                          setSavedList(next);
                          persistSavedExamples(next);
                        }}
                      >
                        <Copy size={11} />
                      </button>
                      <button type="button" className="btn sm" onClick={() => handleDeleteSaved(ex.id)} aria-label="Delete saved example">
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {toast && (
            <div style={{ fontSize: 12, color: '#22c55e', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Check size={13} /> {toast}
            </div>
          )}
        </div>

        <div className="vz2-modal-foot">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {!meta.isGraph && (
              <button type="button" className="btn sm" onClick={handleGenerateRandom}>
                <Shuffle size={13} /> Generate Random
              </button>
            )}
            <button type="button" className="btn sm" onClick={handleReset}>
              <RotateCcw size={13} /> Reset
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn sm" onClick={onClose}>Cancel</button>
            <button type="button" className="btn primary sm" onClick={handleApply} disabled={!validation.ok}>
              Apply &amp; Visualize
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
