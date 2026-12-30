import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Printer,
  Star,
  Trash2,
} from 'lucide-react';
import {
  EvaluationState,
  RUBRIC_META,
  RubricScores,
  VERDICT_META,
  Verdict,
  computeAverageScore,
} from '../../shared/types';

interface RubricPanelProps {
  evaluation: EvaluationState;
  elapsedSec: number;
  savedAt: string | null;
  roomStatus: 'active' | 'completed';
  readOnly?: boolean;
  onChange: (next: EvaluationState) => void;
  onDownloadReport: () => void;
  onCompleteRoom: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const RubricPanel: React.FC<RubricPanelProps> = ({
  evaluation,
  elapsedSec,
  savedAt,
  roomStatus,
  readOnly = false,
  onChange,
  onDownloadReport,
  onCompleteRoom,
}) => {
  const [noteText, setNoteText] = useState('');
  const [noteCat, setNoteCat] = useState<keyof RubricScores | 'general'>('general');

  const avg = computeAverageScore(evaluation.scores);

  const setScore = (key: keyof RubricScores, value: number) => {
    if (readOnly) return;
    onChange({
      ...evaluation,
      scores: {
        ...evaluation.scores,
        [key]: evaluation.scores[key] === value ? 0 : value,
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const setVerdict = (verdict: Verdict) => {
    if (readOnly) return;
    onChange({
      ...evaluation,
      verdict,
      updatedAt: new Date().toISOString(),
    });
  };

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteText.trim();
    if (!trimmed) return;
    onChange({
      ...evaluation,
      notes: [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestampSec: elapsedSec,
          category: noteCat,
          text: trimmed,
          createdAt: new Date().toISOString(),
        },
        ...evaluation.notes,
      ],
      updatedAt: new Date().toISOString(),
    });
    setNoteText('');
  };

  const removeNote = (id: string) => {
    onChange({
      ...evaluation,
      notes: evaluation.notes.filter((n) => n.id !== id),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="rubric-panel">
      <div className="rubric-header">
        <div>
          <div className="rubric-title">
            <Lock size={13} />
            {readOnly ? 'Sample Scorecard' : 'Private Rubric'}
          </div>
          <div className="rubric-sub">
            {readOnly
              ? 'Read-only showcase evaluation'
              : 'Hidden from candidate • Auto-saved to SQLite'}
          </div>
        </div>
        <div className="avg-badge">
          {avg !== null ? `${avg.toFixed(1)}` : '—'}
          <span>/5</span>
        </div>
      </div>

      {/* Star Ratings */}
      <div className="rubric-section">
        {RUBRIC_META.map((dim) => {
          const score = evaluation.scores[dim.key];
          return (
            <div key={dim.key} className="rubric-row" title={dim.hint}>
              <div className="rubric-row-label">{dim.label}</div>
              <div className="star-group">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    className={`star-btn ${score >= star ? 'filled' : ''}`}
                    onClick={() => setScore(dim.key, star)}
                    aria-label={`${dim.label} ${star} out of 5`}
                  >
                    <Star size={14} fill={score >= star ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Verdict */}
      <div className="rubric-section">
        <div className="section-label">Hiring Verdict</div>
        <div className="verdict-grid">
          {(['strong_hire', 'hire', 'lean_hire', 'no_hire'] as Verdict[]).map((v) => {
            const meta = VERDICT_META[v];
            const active = evaluation.verdict === v;
            return (
              <button
                key={v}
                className={`verdict-chip ${active ? 'active' : ''}`}
                style={
                  active
                    ? { borderColor: meta.color, background: meta.bg, color: meta.color }
                    : undefined
                }
                onClick={() => setVerdict(v)}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary */}
      <div className="rubric-section">
        <div className="section-label">Executive Summary</div>
        <textarea
          className="rubric-textarea"
          rows={3}
          placeholder="Key strengths, red flags, follow-up topics..."
          value={evaluation.summary}
          readOnly={readOnly}
          onChange={(e) =>
            !readOnly &&
            onChange({
              ...evaluation,
              summary: e.target.value,
              updatedAt: new Date().toISOString(),
            })
          }
        />
      </div>

      {/* Timestamped Notes */}
      <div className="rubric-section" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <div className="section-label">Timestamped Notes ({evaluation.notes.length})</div>
        {!readOnly && (
          <form onSubmit={addNote} className="note-form">
            <select
              className="note-select"
              value={noteCat}
              onChange={(e) => setNoteCat(e.target.value as keyof RubricScores | 'general')}
            >
              <option value="general">General</option>
              {RUBRIC_META.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <div className="note-input-row">
              <input
                type="text"
                className="note-input"
                placeholder={`Add note at ${formatTime(elapsedSec)}...`}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
              />
              <button type="submit" className="btn primary sm" title="Add note">
                <Plus size={13} />
              </button>
            </div>
          </form>
        )}

        <div className="notes-list">
          {evaluation.notes.length === 0 ? (
            <div className="notes-empty">No timestamped observations yet.</div>
          ) : (
            evaluation.notes.map((n) => (
              <div key={n.id} className="note-item">
                <div className="note-item-head">
                  <span className="note-ts">{formatTime(n.timestampSec)}</span>
                  <span className="note-cat">{n.category}</span>
                  {!readOnly && (
                    <button
                      className="note-del"
                      onClick={() => removeNote(n.id)}
                      title="Delete note"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
                <div className="note-body">{n.text}</div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Footer Actions */}
      {!readOnly && (
        <div className="rubric-footer">
          <div className="saved-indicator">
            {savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Synced'}
          </div>
          <div className="rubric-actions">
            <button
              className="btn sm"
              type="button"
              onClick={() => window.print()}
              title="Print or save scorecard as PDF"
            >
              <Printer size={13} />
              PDF
            </button>
            <button className="btn sm" onClick={onDownloadReport}>
              <Download size={13} />
              .md
            </button>
            <button
              className="btn primary sm"
              onClick={onCompleteRoom}
              disabled={roomStatus === 'completed'}
            >
              <CheckCircle2 size={13} />
              {roomStatus === 'completed' ? 'Done' : 'End'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
