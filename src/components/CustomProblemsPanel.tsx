import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Eye,
  FolderPlus,
  Lock,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import type { Difficulty, UserProfile } from '../../shared/types';
import { ConfirmDialog } from './ConfirmDialog';

export interface CustomProblemItem {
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
  onOpenAssessments?: () => void;
  onAddToCollection?: (item: { kind: 'custom'; id: string; title: string; difficulty: Difficulty; category: string }) => void;
  onAddToBuilder?: (item: CustomProblemItem) => void;
  onItemsChange?: (items: CustomProblemItem[]) => void;
  openCreateSignal?: number;
}

export const CustomProblemsPanel: React.FC<CustomProblemsPanelProps> = ({
  user,
  onOpenAuth,
  onLaunchRoom,
  onOpenAssessments,
  onAddToCollection,
  onAddToBuilder,
  onItemsChange,
  openCreateSignal,
}) => {
  const [items, setItems] = useState<CustomProblemItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium');
  const [category, setCategory] = useState('Custom');
  const [durationMin, setDurationMin] = useState(30);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [diffFilter, setDiffFilter] = useState<'All' | Difficulty>('All');
  const [topicFilter, setTopicFilter] = useState('All');
  const [previewItem, setPreviewItem] = useState<CustomProblemItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomProblemItem | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importRaw, setImportRaw] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);

  const handleExportJson = () => {
    const payload = items.map(({ title: t, difficulty: d, category: c, prompt: pr, durationMin: dm }) => ({
      title: t, difficulty: d, category: c, prompt: pr, durationMin: dm,
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'codepair-private-questions.json';
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${payload.length} private question(s).`);
  };

  const handleAiDraft = async () => {
    if (!aiTopic.trim()) {
      setError('Enter a topic first for AI draft generation.');
      return;
    }
    setAiBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/generate-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          topic: aiTopic.trim(),
          difficulty,
          roleFocus: 'Software Engineer',
          language: 'javascript',
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.review) throw new Error(d.message || d.error || 'AI assistant unavailable.');
      setTitle(title || `${aiTopic.trim()} Challenge`);
      setCategory(aiTopic.trim().slice(0, 40));
      setPrompt(String(d.review).slice(0, 4000));
      setNotice('AI draft inserted for your review — nothing is saved until you click Save Private Question.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate AI draft.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleImportSubmit = async () => {
    setImportErr(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(importRaw);
    } catch {
      setImportErr('Invalid JSON format. Provide an array of { title, difficulty, category, prompt, durationMin }.');
      return;
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      setImportErr('Expected a non-empty JSON array of question objects.');
      return;
    }
    const existingTitles = new Set(items.map((x) => x.title.toLowerCase()));
    const errors: string[] = [];
    const valid: Array<{ title: string; difficulty: Difficulty; category: string; prompt: string; durationMin: number }> = [];
    parsed.slice(0, 50).forEach((row, idx) => {
      const r = row as Record<string, unknown>;
      const t = String(r?.title ?? '').trim();
      const pr = String(r?.prompt ?? '').trim();
      const diff = String(r?.difficulty ?? 'Medium');
      if (!t || pr.length < 10) errors.push(`Row ${idx + 1}: title & prompt (min 10 chars) required.`);
      else if (!['Easy', 'Medium', 'Hard'].includes(diff)) errors.push(`Row ${idx + 1}: invalid difficulty "${diff}".`);
      else if (existingTitles.has(t.toLowerCase())) errors.push(`Row ${idx + 1}: duplicate title "${t}".`);
      else {
        existingTitles.add(t.toLowerCase());
        valid.push({
          title: t.slice(0, 100),
          difficulty: diff as Difficulty,
          category: String(r?.category ?? 'Custom').trim().slice(0, 40) || 'Custom',
          prompt: pr.slice(0, 4000),
          durationMin: Math.max(5, Math.min(180, Number(r?.durationMin) || 30)),
        });
      }
    });
    if (errors.length > 0 && valid.length === 0) {
      setImportErr(errors.slice(0, 4).join(' '));
      return;
    }
    let added: CustomProblemItem[] = [];
    for (const q of valid) {
      const res = await fetch('/api/custom-problems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(q),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.item) added.push(d.item);
      }
    }
    syncItems([...added, ...items]);
    setImportOpen(false);
    setImportRaw('');
    setNotice(`Imported ${added.length} question(s)${errors.length > 0 ? ` (${errors.length} skipped)` : ''}.`);
  };

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0 && user) {
      setEditingId(null);
      setTitle('');
      setDifficulty('Medium');
      setCategory('Custom');
      setDurationMin(30);
      setPrompt('');
      setError(null);
      setFormOpen(true);
    }
  }, [openCreateSignal, user]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      onItemsChange?.([]);
      return;
    }
    setLoading(true);
    fetch('/api/custom-problems', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: CustomProblemItem[] = d?.items ?? [];
        setItems(list);
        onItemsChange?.(list);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const syncItems = (next: CustomProblemItem[]) => {
    setItems(next);
    onItemsChange?.(next);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDifficulty('Medium');
    setCategory('Custom');
    setDurationMin(30);
    setPrompt('');
    setError(null);
    setFormOpen(false);
  };

  const startEdit = (it: CustomProblemItem) => {
    setEditingId(it.id);
    setTitle(it.title);
    setDifficulty(it.difficulty);
    setCategory(it.category);
    setDurationMin(it.durationMin);
    setPrompt(it.prompt);
    setError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth('login');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const url = editingId ? `/api/custom-problems/${editingId}` : '/api/custom-problems';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title, difficulty, category, prompt, durationMin }),
      });
      const data = await res.json();
      if (!res.ok || !data.item) {
        setError(data.error || 'Could not save question.');
        return;
      }
      if (editingId) {
        syncItems(items.map((x) => (x.id === editingId ? data.item : x)));
        setNotice(`Updated "${data.item.title}".`);
      } else {
        syncItems([data.item, ...items]);
        setNotice(`Saved "${data.item.title}" to your private bank.`);
      }
      resetForm();
    } catch {
      setError('Network error saving question.');
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    setNotice(null);
    const res = await fetch(`/api/custom-problems/${id}/duplicate`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.item) {
      syncItems([data.item, ...items]);
      setNotice(`Duplicated as "${data.item.title}".`);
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

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/custom-problems/${deleteTarget.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (res.ok) {
      syncItems(items.filter((it) => it.id !== deleteTarget.id));
      setNotice(`Deleted "${deleteTarget.title}".`);
    }
    setDeleteTarget(null);
  };

  const topics = useMemo(
    () => Array.from(new Set(items.map((it) => it.category))).sort(),
    [items]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      const okDiff = diffFilter === 'All' || it.difficulty === diffFilter;
      const okTopic = topicFilter === 'All' || it.category === topicFilter;
      const okQ =
        !q || `${it.title} ${it.category} ${it.prompt} ${it.difficulty}`.toLowerCase().includes(q);
      return okDiff && okTopic && okQ;
    });
  }, [items, query, diffFilter, topicFilter]);

  return (
    <section className="home-section" style={{ marginTop: 0 }}>
      <div
        className="section-head"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}
      >
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <Lock size={17} style={{ color: 'var(--accent)' }} /> My Private Question Bank
          </h2>
          <p style={{ margin: '4px 0 0' }}>
            Create, edit, duplicate, and organize custom prompts visible only to your account.
          </p>
        </div>
        {user ? (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn sm" onClick={() => setImportOpen((v) => !v)}>
              <Upload size={13} /> Import JSON
            </button>
            {items.length > 0 && (
              <button type="button" className="btn sm" onClick={handleExportJson}>
                <Download size={13} /> Export JSON
              </button>
            )}
            <button
              type="button"
              className="btn sm primary"
              onClick={() => (formOpen ? resetForm() : setFormOpen(true))}
            >
              <Plus size={13} /> {formOpen ? 'Cancel' : 'New Custom Question'}
            </button>
          </div>
        ) : (
          <button type="button" className="btn sm primary" onClick={() => onOpenAuth('login')}>
            Sign In to Create
          </button>
        )}
      </div>

      {!user && (
        <div className="history-card" style={{ padding: 28, textAlign: 'center' }}>
          <Lock size={28} style={{ color: 'var(--accent)', marginBottom: 8 }} />
          <h3 style={{ margin: '4px 0 6px' }}>Build Your Private Question Bank</h3>
          <p className="muted" style={{ maxWidth: 480, margin: '0 auto 14px', fontSize: 13.5 }}>
            Create your own question bank, organize interview questions and reuse them in future assessments.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn primary" onClick={() => onOpenAuth('login')}>
              Sign In
            </button>
            <button type="button" className="btn" onClick={() => onOpenAuth('register')}>
              Create Free Account
            </button>
          </div>
        </div>
      )}

      {user && importOpen && (
        <div className="create-card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 14.5 }}>Import Questions (JSON Array)</strong>
            <button type="button" className="btn sm" onClick={() => setImportOpen(false)}><X size={14} /></button>
          </div>
          <p className="muted" style={{ fontSize: 12, margin: 0 }}>
            Paste an array of objects with <code>title</code>, <code>difficulty</code>, <code>category</code>, <code>durationMin</code>, and <code>prompt</code> (min 10 chars). Duplicates are skipped safely.
          </p>
          <textarea
            className="input mono"
            rows={5}
            placeholder={'[\n  { "title": "LRU Cache Variant", "difficulty": "Medium", "category": "Design", "durationMin": 35, "prompt": "Design a thread-safe LRU cache with TTL support..." }\n]'}
            value={importRaw}
            onChange={(e) => setImportRaw(e.target.value)}
          />
          {importErr && <div className="form-error">{importErr}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn sm primary" onClick={handleImportSubmit}>Validate &amp; Import</button>
            <button
              type="button"
              className="btn sm"
              onClick={() =>
                setImportRaw(
                  JSON.stringify(
                    [{ title: 'Sample Rate Limiter', difficulty: 'Medium', category: 'Design', durationMin: 35, prompt: 'Implement a sliding window rate limiter allowing K requests per T seconds per user.' }],
                    null,
                    2
                  )
                )
              }
            >
              Load Template Example
            </button>
          </div>
        </div>
      )}

      {user && notice && (
        <div className="vz2-mycode-alert ok-note" style={{ marginBottom: 12 }}>
          <span>{notice}</span>
        </div>
      )}

      {user && formOpen && (
        <form onSubmit={handleSave} className="create-card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 15 }}>
              {editingId ? 'Edit Private Question' : 'Create Custom Question'}
            </strong>
            <button type="button" className="btn sm" onClick={resetForm} aria-label="Close form">
              <X size={14} />
            </button>
          </div>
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
              rows={5}
              placeholder="Write the full question, examples, and constraints..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              required
            />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: 10, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)', alignItems: 'center' }}>
            <Sparkles size={14} style={{ color: 'var(--accent)' }} />
            <input
              className="input"
              style={{ flex: 1, minWidth: 180 }}
              placeholder="Optional AI Assistant topic (e.g. Intervals, Trie, Sliding Window)..."
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
            />
            <button type="button" className="btn sm" disabled={aiBusy} onClick={handleAiDraft}>
              {aiBusy ? 'Generating Draft...' : 'Draft with AI'}
            </button>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn primary sm" disabled={busy}>
              {busy ? 'Saving...' : editingId ? 'Save Changes' : 'Save Private Question'}
            </button>
            <button type="button" className="btn sm" onClick={resetForm}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {user && items.length > 0 && (
        <div className="problem-filter-row" style={{ marginBottom: 12 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--dim)' }}
            />
            <input
              className="input"
              style={{ width: '100%', paddingLeft: 30 }}
              placeholder="Search your private questions..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="input sm-select"
            style={{ maxWidth: 160 }}
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            aria-label="Filter private questions by topic"
          >
            <option value="All">All Topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <div className="filter-chips">
            {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`filter-chip ${diffFilter === lvl ? 'active' : ''}`}
                onClick={() => setDiffFilter(lvl)}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>
      )}

      {user && (
        <div className="history-card">
          {loading ? (
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="cp-skeleton" style={{ height: 42 }} />
              <div className="cp-skeleton" style={{ height: 42 }} />
            </div>
          ) : items.length === 0 ? (
            <div className="history-empty">
              No custom questions yet. Click <strong>New Custom Question</strong> above to build your private bank.
            </div>
          ) : filtered.length === 0 ? (
            <div className="history-empty">No private questions match your current filters.</div>
          ) : (
            <div className="problem-grid" style={{ padding: 12 }}>
              {filtered.map((it) => (
                <div key={it.id} className="problem-card" style={{ cursor: 'default' }}>
                  <div className="problem-card-top">
                    <span className={`diff-badge ${it.difficulty.toLowerCase()}`}>{it.difficulty}</span>
                    <span className="problem-time">{it.durationMin}m</span>
                  </div>
                  <h3>{it.title}</h3>
                  <div className="problem-cat">{it.category}</div>
                  <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: '6px 0 12px', lineHeight: 1.45 }}>
                    {it.prompt.slice(0, 140)}{it.prompt.length > 140 ? '…' : ''}
                  </p>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn sm primary" onClick={() => handleLaunch(it.id)} title="Create live interview room">
                      <Play size={12} /> Use in Interview
                    </button>
                    {onAddToBuilder && (
                      <button type="button" className="btn sm" onClick={() => onAddToBuilder(it)} title="Add to Interview Builder">
                        + Build
                      </button>
                    )}
                    <button type="button" className="btn sm" onClick={() => setPreviewItem(it)} title="Preview question">
                      <Eye size={12} />
                    </button>
                    <button type="button" className="btn sm" onClick={() => startEdit(it)} title="Edit question">
                      <Edit3 size={12} />
                    </button>
                    <button type="button" className="btn sm" onClick={() => handleDuplicate(it.id)} title="Duplicate question">
                      <Copy size={12} />
                    </button>
                    {onAddToCollection && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() =>
                          onAddToCollection({
                            kind: 'custom',
                            id: it.id,
                            title: it.title,
                            difficulty: it.difficulty,
                            category: it.category,
                          })
                        }
                        title="Add to collection"
                      >
                        <FolderPlus size={12} />
                      </button>
                    )}
                    {onOpenAssessments && (
                      <button type="button" className="btn sm" onClick={onOpenAssessments} title="Open Assessments">
                        <Trophy size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn sm danger"
                      onClick={() => setDeleteTarget(it)}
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

      {previewItem && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setPreviewItem(null)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="vz2-modal-head">
              <div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                  <span className={`diff-badge ${previewItem.difficulty.toLowerCase()}`}>{previewItem.difficulty}</span>
                  <span className="lang-pill">{previewItem.category}</span>
                  <span className="mono muted" style={{ fontSize: 12 }}>{previewItem.durationMin}m</span>
                </div>
                <h3 style={{ margin: 0 }}>{previewItem.title}</h3>
              </div>
              <button type="button" className="btn sm" onClick={() => setPreviewItem(null)} aria-label="Close preview">
                <X size={15} />
              </button>
            </div>
            <div className="vz2-modal-body">
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--sans)', fontSize: 13.5, lineHeight: 1.6, margin: 0 }}>
                {previewItem.prompt}
              </pre>
            </div>
            <div className="vz2-modal-foot">
              <button type="button" className="btn sm" onClick={() => setPreviewItem(null)}>Close</button>
              <button
                type="button"
                className="btn sm primary"
                onClick={() => {
                  const id = previewItem.id;
                  setPreviewItem(null);
                  handleLaunch(id);
                }}
              >
                <Play size={12} /> Use in Interview
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Private Question?"
        message={`Permanently delete "${deleteTarget?.title ?? ''}" from your private question bank?`}
        confirmLabel="Delete Question"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};
