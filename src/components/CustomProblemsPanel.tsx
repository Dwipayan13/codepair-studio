import React, { useEffect, useState } from 'react';
import { Lock, Play, Plus, Trash2 } from 'lucide-react';
import type { Difficulty, UserProfile } from '../../shared/types';

interface CustomProblemItem {
  id: string;
  title: string;
  difficulty: Difficulty;
  category: string;
  prompt: string;
  durationMin: number;
  createdAt: string;
}

interface CustomProblemsPanelProps {
  user: UserProfile | null;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onLaunchRoom: (roomId: string, interviewerKey: string) => void;
}

export const CustomProblemsPanel: React.FC<CustomProblemsPanelProps> = ({
  user,
  onOpenAuth,
  onLaunchRoom,
}) => {
  const [items, setItems] = useState<CustomProblemItem[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium');
  const [category, setCategory] = useState('Custom');
  const [durationMin, setDurationMin] = useState(30);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }
    fetch('/api/custom-problems', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setItems(d.items ?? []))
      .catch(() => {});
  }, [user]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth('login');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/custom-problems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title, difficulty, category, prompt, durationMin }),
      });
      const data = await res.json();
      if (!res.ok || !data.item) {
        setError(data.error || 'Could not save question.');
        return;
      }
      setItems((prev) => [data.item, ...prev]);
      setTitle('');
      setPrompt('');
      setFormOpen(false);
    } catch {
      setError('Network error saving question.');
    } finally {
      setBusy(false);
    }
  };

  const handleLaunch = async (id: string) => {
    const res = await fetch(`/api/custom-problems/${id}/launch`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.room?.id && data.interviewerKey) {
      onLaunchRoom(data.room.id, data.interviewerKey);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/custom-problems/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (res.ok) setItems((prev) => prev.filter((it) => it.id !== id));
  };

  return (
    <section className="home-section">
      <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={17} style={{ color: 'var(--accent)' }} /> Your Private Question Bank
          </h2>
          <p>Create custom interview prompts only you can see, then launch a live room in one click.</p>
        </div>
        {user ? (
          <button type="button" className="btn sm primary" onClick={() => setFormOpen((v) => !v)}>
            <Plus size={13} /> {formOpen ? 'Cancel' : 'New Custom Question'}
          </button>
        ) : (
          <button type="button" className="btn sm" onClick={() => onOpenAuth('login')}>
            Sign in to Create
          </button>
        )}
      </div>

      {user && formOpen && (
        <form onSubmit={handleCreate} className="create-card" style={{ marginBottom: 14 }}>
          <div className="field-row">
            <label className="field">
              <span>Question Title</span>
              <input
                className="input"
                placeholder="e.g. Rate Limiter Design"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Difficulty</span>
              <select
                className="input"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span>Category / Topic</span>
              <input
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Duration (min)</span>
              <input
                type="number"
                className="input mono"
                min={5}
                max={180}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
              />
            </label>
          </div>
          <label className="field">
            <span>Problem Prompt</span>
            <textarea
              className="input resume-textarea"
              rows={4}
              placeholder="Write the full question, examples, and constraints..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              required
            />
          </label>
          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="btn primary sm" disabled={busy} style={{ alignSelf: 'flex-start' }}>
            {busy ? 'Saving...' : 'Save Private Question'}
          </button>
        </form>
      )}

      {user && (
        <div className="history-card">
          {items.length === 0 ? (
            <div className="history-empty">
              No custom questions yet. Click <strong>New Custom Question</strong> above to build your private bank.
            </div>
          ) : (
            <div className="problem-grid" style={{ padding: 12 }}>
              {items.map((it) => (
                <div key={it.id} className="problem-card" style={{ cursor: 'default' }}>
                  <div className="problem-card-top">
                    <span className={`diff-badge ${it.difficulty.toLowerCase()}`}>{it.difficulty}</span>
                    <span className="problem-time">{it.durationMin}m</span>
                  </div>
                  <h3>{it.title}</h3>
                  <div className="problem-cat">{it.category}</div>
                  <p style={{ fontSize: 12, color: 'var(--muted)', margin: '6px 0 10px', lineHeight: 1.4 }}>
                    {it.prompt.slice(0, 120)}{it.prompt.length > 120 ? '...' : ''}
                  </p>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn sm primary" onClick={() => handleLaunch(it.id)}>
                      <Play size={12} /> Launch Room
                    </button>
                    <button
                      type="button"
                      className="btn sm danger"
                      onClick={() => handleDelete(it.id)}
                      title="Delete custom question"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
