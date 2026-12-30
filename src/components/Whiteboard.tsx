import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Circle,
  Download,
  Eraser,
  Highlighter,
  LayoutTemplate,
  Minus,
  PenTool,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { WhiteboardStroke } from '../../shared/types';

interface WhiteboardProps {
  strokes: WhiteboardStroke[];
  authorName: string;
  canClear?: boolean;
  onAddStroke: (stroke: WhiteboardStroke) => void;
  onUndo: () => void;
  onClear: () => void;
}

const PALETTE = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#e2e8f0'];

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: WhiteboardStroke,
  w: number,
  h: number
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  if (stroke.tool === 'highlighter') {
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(10, stroke.width * 5);
  } else if (stroke.tool === 'eraser') {
    ctx.strokeStyle = '#0b1019';
    ctx.lineWidth = stroke.width * 5;
  } else {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.tool === 'pen' || stroke.tool === 'highlighter' || stroke.tool === 'eraser') {
    ctx.beginPath();
    ctx.moveTo(pts[0].x * w, pts[0].y * h);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x * w, pts[i].y * h);
    }
    if (pts.length === 1) {
      ctx.lineTo(pts[0].x * w + 0.5, pts[0].y * h + 0.5);
    }
    ctx.stroke();
  } else if (stroke.tool === 'line' && pts.length >= 2) {
    const start = pts[0];
    const end = pts[pts.length - 1];
    ctx.beginPath();
    ctx.moveTo(start.x * w, start.y * h);
    ctx.lineTo(end.x * w, end.y * h);
    ctx.stroke();
  } else if (stroke.tool === 'rect' && pts.length >= 2) {
    const start = pts[0];
    const end = pts[pts.length - 1];
    ctx.strokeRect(
      start.x * w,
      start.y * h,
      (end.x - start.x) * w,
      (end.y - start.y) * h
    );
  } else if (stroke.tool === 'circle' && pts.length >= 2) {
    const start = pts[0];
    const end = pts[pts.length - 1];
    const rx = Math.abs(end.x - start.x) * w * 0.5;
    const ry = Math.abs(end.y - start.y) * h * 0.5;
    const cx = ((start.x + end.x) * 0.5) * w;
    const cy = ((start.y + end.y) * 0.5) * h;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (stroke.tool === 'arrow' && pts.length >= 2) {
    const start = pts[0];
    const end = pts[pts.length - 1];
    const x0 = start.x * w;
    const y0 = start.y * h;
    const x1 = end.x * w;
    const y1 = end.y * h;
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const head = 12;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }

  ctx.restore();
}

export const Whiteboard: React.FC<WhiteboardProps> = ({
  strokes,
  authorName,
  canClear = true,
  onAddStroke,
  onUndo,
  onClear,
}) => {
  const [tool, setTool] = useState<WhiteboardStroke['tool']>('pen');
  const [color, setColor] = useState<string>(PALETTE[0]);
  const [strokeW, setStrokeW] = useState<number>(2.5);
  const [draft, setDraft] = useState<WhiteboardStroke | null>(null);
  const [resizeTick, setResizeTick] = useState<number>(0);
  const [showTemplates, setShowTemplates] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setResizeTick((t) => t + 1));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW <= 0 || cssH <= 0) return;

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b1019';
    ctx.fillRect(0, 0, cssW, cssH);

    // Subtle dot grid
    ctx.fillStyle = 'rgba(148,163,184,0.16)';
    for (let y = 20; y < cssH; y += 24) {
      for (let x = 20; x < cssW; x += 24) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    for (const s of strokes) drawStroke(ctx, s, cssW, cssH);
    if (draft) drawStroke(ctx, draft, cssW, cssH);
  }, [strokes, draft, resizeTick]);

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNorm(e);
    setDraft({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tool,
      color,
      width: strokeW,
      points: [pt],
      author: authorName,
    });
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const pt = toNorm(e);
    const freehand =
      draft.tool === 'pen' || draft.tool === 'highlighter' || draft.tool === 'eraser';
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            points: freehand ? [...prev.points, pt] : [prev.points[0], pt],
          }
        : null
    );
  };

  const handleUp = () => {
    if (!draft) return;
    onAddStroke(draft);
    setDraft(null);
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `codepair-whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const emitTemplate = (kind: 'array' | 'tree' | 'sysdesign') => {
    const mk = (
      t: WhiteboardStroke['tool'],
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      c = '#38bdf8'
    ): WhiteboardStroke => ({
      id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool: t,
      color: c,
      width: 2,
      points: [
        { x: x0, y: y0 },
        { x: x1, y: y1 },
      ],
      author: authorName,
    });

    const batch: WhiteboardStroke[] =
      kind === 'array'
        ? [0.1, 0.24, 0.38, 0.52, 0.66].map((x) => mk('rect', x, 0.36, x + 0.14, 0.52, '#38bdf8'))
        : kind === 'tree'
          ? [
              mk('circle', 0.43, 0.12, 0.57, 0.26, '#38bdf8'),
              mk('circle', 0.21, 0.42, 0.35, 0.56, '#34d399'),
              mk('circle', 0.65, 0.42, 0.79, 0.56, '#34d399'),
              mk('line', 0.46, 0.25, 0.31, 0.43, '#e2e8f0'),
              mk('line', 0.54, 0.25, 0.69, 0.43, '#e2e8f0'),
            ]
          : [
              mk('rect', 0.08, 0.36, 0.26, 0.54, '#38bdf8'),
              mk('rect', 0.4, 0.36, 0.58, 0.54, '#fbbf24'),
              mk('rect', 0.72, 0.36, 0.9, 0.54, '#34d399'),
              mk('arrow', 0.27, 0.45, 0.39, 0.45, '#e2e8f0'),
              mk('arrow', 0.59, 0.45, 0.71, 0.45, '#e2e8f0'),
            ];

    batch.forEach((s) => onAddStroke(s));
    setShowTemplates(false);
  };

  return (
    <div className="wb-wrap">
      <div className="wb-toolbar" style={{ flexWrap: 'wrap' }}>
        <div className="wb-group">
          <button
            type="button"
            className={`icon-pill ${tool === 'pen' ? 'active' : ''}`}
            onClick={() => setTool('pen')}
            title="Pen"
          >
            <PenTool size={14} />
          </button>
          <button
            type="button"
            className={`icon-pill ${tool === 'highlighter' ? 'active' : ''}`}
            onClick={() => setTool('highlighter')}
            title="Highlighter"
          >
            <Highlighter size={14} />
          </button>
          <button
            type="button"
            className={`icon-pill ${tool === 'line' ? 'active' : ''}`}
            onClick={() => setTool('line')}
            title="Straight Line"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className={`icon-pill ${tool === 'rect' ? 'active' : ''}`}
            onClick={() => setTool('rect')}
            title="Rectangle"
          >
            <Square size={14} />
          </button>
          <button
            type="button"
            className={`icon-pill ${tool === 'circle' ? 'active' : ''}`}
            onClick={() => setTool('circle')}
            title="Circle / Tree Node"
          >
            <Circle size={14} />
          </button>
          <button
            type="button"
            className={`icon-pill ${tool === 'arrow' ? 'active' : ''}`}
            onClick={() => setTool('arrow')}
            title="Arrow"
          >
            <ArrowUpRight size={14} />
          </button>
          <button
            type="button"
            className={`icon-pill ${tool === 'eraser' ? 'active' : ''}`}
            onClick={() => setTool('eraser')}
            title="Eraser"
          >
            <Eraser size={14} />
          </button>
        </div>

        <div className="wb-group">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch ${color === c ? 'active' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Select color ${c}`}
            />
          ))}
          <select
            className="input sm-select"
            value={strokeW}
            onChange={(e) => setStrokeW(Number(e.target.value))}
            title="Stroke width"
            style={{ padding: '2px 5px', fontSize: 11 }}
          >
            <option value={1.5}>Thin</option>
            <option value={2.5}>Med</option>
            <option value={4.5}>Thick</option>
          </select>
        </div>

        <div className="wb-group">
          <button
            type="button"
            className={`icon-pill ${showTemplates ? 'active' : ''}`}
            onClick={() => setShowTemplates((v) => !v)}
            title="Diagram templates"
          >
            <LayoutTemplate size={14} />
          </button>
          <button type="button" className="icon-pill" onClick={handleExportPng} title="Export PNG">
            <Download size={14} />
          </button>
          <button type="button" className="icon-pill" onClick={onUndo} title="Undo">
            <Undo2 size={14} />
          </button>
          {canClear && (
            <button
              type="button"
              className="icon-pill danger"
              onClick={onClear}
              title="Clear entire board (Interviewer only)"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {showTemplates && (
        <div className="wb-templates">
          <button type="button" className="btn sm" onClick={() => emitTemplate('array')}>
            Array [5]
          </button>
          <button type="button" className="btn sm" onClick={() => emitTemplate('tree')}>
            Binary Tree
          </button>
          <button type="button" className="btn sm" onClick={() => emitTemplate('sysdesign')}>
            Client → API → DB
          </button>
        </div>
      )}

      <div className="wb-canvas-box">
        <canvas
          ref={canvasRef}
          className="wb-canvas"
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
        />
      </div>
    </div>
  );
};
