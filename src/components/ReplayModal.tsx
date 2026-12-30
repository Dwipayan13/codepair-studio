import React, { useEffect, useState } from 'react';
import { History, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { InterviewEvent } from '../../shared/types';

interface ReplayModalProps {
  open: boolean;
  roomId: string;
  interviewerKey: string | null;
  candidateId: string | null;
  onClose: () => void;
}

export const ReplayModal: React.FC<ReplayModalProps> = ({
  open,
  roomId,
  interviewerKey,
  candidateId,
  onClose,
}) => {
  const [events, setEvents] = useState<InterviewEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    setPlaying(false);
    setIndex(0);
    const params = new URLSearchParams();
    if (interviewerKey) params.set('key', interviewerKey);
    if (candidateId) params.set('candidateId', candidateId);
    fetch(`/api/rooms/${roomId}/events?${params.toString()}`, { credentials: 'include' })
      .then(async (r) => {
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          throw new Error(d.error || 'Could not load replay events.');
        }
        return r.json();
      })
      .then((d) => setEvents(d.events ?? []))
      .catch((e) => setError(e instanceof Error ? e.message : 'Replay unavailable.'))
      .finally(() => setLoading(false));
  }, [open, roomId, interviewerKey, candidateId]);

  useEffect(() => {
    if (!playing || events.length === 0) return;
    if (index >= events.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setIndex((i) => i + 1), Math.round(900 / speed));
    return () => window.clearTimeout(id);
  }, [playing, index, events.length, speed]);

  if (!open) return null;

  const cur = events[index] ?? null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card replay-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span className="modal-icon">
              <History size={17} />
            </span>
            <h3>Interview Time Machine — {roomId}</h3>
          </div>
          <button type="button" className="icon-pill" onClick={onClose} aria-label="Close replay">
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="history-empty">Loading recorded timeline...</div>
        ) : error ? (
          <div className="form-error">{error}</div>
        ) : events.length === 0 ? (
          <div className="history-empty">
            No timeline events recorded yet. Edit code, run tests, or send messages to capture replay snapshots!
          </div>
        ) : (
          <>
            <div className="replay-body">
              <div className="replay-code-box">
                <div className="replay-code-head">
                  <span className="lang-pill">{cur?.language ?? 'code'}</span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {cur?.summary}
                  </span>
                  <span className="mono" style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--dim)' }}>
                    {cur ? new Date(cur.createdAt).toLocaleTimeString() : ''}
                  </span>
                </div>
                <pre className="replay-code">
                  {cur?.code ?? '(No code snapshot attached to this event)'}
                </pre>
              </div>

              <div className="replay-list">
                {events.map((ev, i) => (
                  <button
                    key={ev.id}
                    type="button"
                    className={`replay-item ${i === index ? 'active' : ''}`}
                    onClick={() => {
                      setPlaying(false);
                      setIndex(i);
                    }}
                  >
                    <span className="replay-type">{ev.eventType.replace('_', ' ')}</span>
                    <span className="replay-sum">{ev.summary}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="replay-controls">
              <button
                type="button"
                className="btn primary sm"
                onClick={() => {
                  if (index >= events.length - 1) setIndex(0);
                  setPlaying((p) => !p);
                }}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setPlaying(false);
                  setIndex(0);
                }}
              >
                <RotateCcw size={13} />
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, events.length - 1)}
                value={index}
                onChange={(e) => {
                  setPlaying(false);
                  setIndex(Number(e.target.value));
                }}
                style={{ flex: 1 }}
              />
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                {index + 1}/{events.length}
              </span>
              <select
                className="input sm-select"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              >
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
