import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Eraser, PenTool, Square, Trash2, Undo2 } from 'lucide-react';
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
  ctx.strokeStyle = stroke.tool === 'eraser' ? '#0b1019' : stroke.color;
  ctx.lineWidth = stroke.tool === 'eraser' ? stroke.width * 5 : stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.tool === 'pen' || stroke.tool === 'eraser') {
    ctx.beginPath();
    ctx.moveTo(pts[0].x * w, pts[0].y * h);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x * w, pts[i].y * h);
    }
    if (pts.length === 1) {
      ctx.lineTo(pts[0].x * w + 0.5, pts[0].y * h + 0.5);
    }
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
  const [draft, setDraft] = useState<WhiteboardStroke | null>(null);
  const [resizeTick, setResizeTick] = useState<number>(0);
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
      width: tool === 'pen' || tool === 'eraser' ? 2.5 : 2,
      points: [pt],
      author: authorName,
    });
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const pt = toNorm(e);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            points: prev.tool === 'pen' || prev.tool === 'eraser' ? [...prev.points, pt] : [prev.points[0], pt],
          }
        : null
    );
  };

  const handleUp = () => {
    if (!draft) return;
    onAddStroke(draft);
    setDraft(null);
  };

  return (
    <div className="wb-wrap">
      <div className="wb-toolbar">
        <div className="wb-group">
          <button
            className={`icon-pill ${tool === 'pen' ? 'active' : ''}`}
            onClick={() => setTool('pen')}
            title="Freehand Pen"
          >
            <PenTool size={14} />
          </button>
          <button
            className={`icon-pill ${tool === 'rect' ? 'active' : ''}`}
            onClick={() => setTool('rect')}
            title="Box / Node"
          >
            <Square size={14} />
          </button>
          <button
            className={`icon-pill ${tool === 'arrow' ? 'active' : ''}`}
            onClick={() => setTool('arrow')}
            title="Arrow / Pointer"
          >
            <ArrowUpRight size={14} />
          </button>
          <button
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
              className={`color-swatch ${color === c ? 'active' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Select color ${c}`}
            />
          ))}
        </div>

        <div className="wb-group">
          <button className="icon-pill" onClick={onUndo} title="Undo last stroke">
            <Undo2 size={14} />
          </button>
          {canClear && (
            <button className="icon-pill danger" onClick={onClear} title="Clear entire board (Interviewer only)">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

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
