import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Code2,
  FileText,
  Layers,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';
import { Language, RoomSummary, VERDICT_META } from '../../shared/types';

interface HomeViewProps {
  onCreateRoom: (payload: {
    title: string;
    candidateName: string;
    interviewerName: string;
    problemId: string;
    language: Language;
    durationMin: number;
  }) => Promise<void>;
  onJoinRoom: (roomId: string, name: string) => void;
  onOpenRoom: (roomId: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onCreateRoom,
  onJoinRoom,
  onOpenRoom,
}) => {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);

  // Create room form
  const [title, setTitle] = useState('SDE Technical Screen');
  const [interviewerName, setInterviewerName] = useState('Dwipayan');
  const [candidateName, setCandidateName] = useState('Candidate');
  const [problemId, setProblemId] = useState(PROBLEM_BANK[0].id);
  const [language, setLanguage] = useState<Language>('javascript');
  const [durationMin, setDurationMin] = useState(45);
  const [creating, setCreating] = useState(false);

  // Join room form
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');

  // Problem bank search & filter
  const [problemQuery, setProblemQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');

  const loadRooms = async () => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = await res.json();
        setRooms(data.rooms ?? []);
      }
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await onCreateRoom({
        title,
        candidateName,
        interviewerName,
        problemId,
        language,
        durationMin,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    onJoinRoom(cleaned, joinName.trim() || 'Candidate');
  };

  const handleDeleteRoom = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const res = await fetch(`/api/rooms/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setRooms((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const completedCount = rooms.filter((r) => r.status === 'completed').length;
  const activeCount = rooms.filter((r) => r.status === 'active').length;
  const filteredProblems = PROBLEM_BANK.filter((p) => {
    const matchDiff = difficultyFilter === 'All' || p.difficulty === difficultyFilter;
    const q = problemQuery.trim().toLowerCase();
    const matchQuery =
      !q || p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    return matchDiff && matchQuery;
  });

  return (
    <div className="home-shell">
      {/* Header */}
      <header className="home-nav">
        <div className="brand">
          <div className="brand-icon">
            <Code2 size={18} />
          </div>
          <div>
            <span className="brand-name">CodePair</span>
            <span className="brand-tag">Studio</span>
          </div>
        </div>

        <div className="nav-pills">
          <span className="nav-pill">
            <Zap size={12} /> WebSockets
          </span>
          <span className="nav-pill">
            <Layers size={12} /> SQLite
          </span>
          <span className="nav-pill">
            <Lock size={12} /> Role-Gated Rubric
          </span>
        </div>
      </header>

      <main className="home-main">
        {/* Hero + Quick Create */}
        <section className="hero-grid">
          <div className="hero-copy">
            <div className="hero-badge">
              <Sparkles size={13} />
              Real-Time Technical Interview Platform
            </div>
            <h1>
              Run sharper coding interviews with{' '}
              <span className="grad-text">live code, whiteboard & rubric</span>.
            </h1>
            <p className="hero-sub">
              One shareable room URL connects interviewer and candidate with real-time
              CodeMirror sync, a collaborative whiteboard, synced countdown timer,
              sandboxed JavaScript runner, and a <strong>server-gated private scorecard</strong>.
            </p>

            <div className="hero-stats">
              <div className="stat-chip">
                <strong>{PROBLEM_BANK.length}</strong>
                <span>Curated DSA Problems</span>
              </div>
              <div className="stat-chip">
                <strong>{activeCount}</strong>
                <span>Active Rooms</span>
              </div>
              <div className="stat-chip">
                <strong>{completedCount}</strong>
                <span>Saved Scorecards</span>
              </div>
            </div>

            {/* Join Existing Room */}
            <form onSubmit={handleJoin} className="join-card">
              <div className="join-title">
                <Users size={14} /> Have a room code?
              </div>
              <div className="join-row">
                <input
                  type="text"
                  placeholder="Code (e.g. DEMO42)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={8}
                  className="input mono"
                />
                <input
                  type="text"
                  placeholder="Your name"
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  className="input"
                />
                <button type="submit" className="btn">
                  Join <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </div>

          {/* Create Interview Form */}
          <form onSubmit={handleCreate} className="create-card">
            <div className="create-head">
              <h2>Start New Interview Room</h2>
              <span className="chip-green">Interviewer Host</span>
            </div>

            <label className="field">
              <span>Session Title</span>
              <input
                type="text"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>

            <div className="field-row">
              <label className="field">
                <span>Interviewer Name</span>
                <input
                  type="text"
                  className="input"
                  value={interviewerName}
                  onChange={(e) => setInterviewerName(e.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>Candidate Name</span>
                <input
                  type="text"
                  className="input"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  required
                />
              </label>
            </div>

            <label className="field">
              <span>Initial Problem</span>
              <select
                className="input"
                value={problemId}
                onChange={(e) => setProblemId(e.target.value)}
              >
                {PROBLEM_BANK.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.difficulty}] {p.title} — {p.category}
                  </option>
                ))}
              </select>
            </label>

            <div className="field-row">
              <label className="field">
                <span>Language</span>
                <select
                  className="input"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as Language)}
                >
                  <option value="javascript">JavaScript (Live Run)</option>
                  <option value="java">Java (Syntax Check)</option>
                  <option value="python">Python (Syntax Check)</option>
                </select>
              </label>
              <label className="field">
                <span>Timer</span>
                <select
                  className="input"
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                >
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </label>
            </div>

            <button type="submit" className="btn primary lg" disabled={creating}>
              <Plus size={16} />
              {creating ? 'Creating room...' : 'Create Shareable Room'}
            </button>

            <div className="create-foot">
              <ShieldCheck size={13} />
              Generates a private interviewer key stored in your browser so candidates can never view or edit the rubric.
            </div>
          </form>
        </section>

        {/* Problem Bank */}
        <section className="home-section">
          <div className="section-head">
            <div>
              <h2>Curated DSA Problem Bank ({PROBLEM_BANK.length} Problems)</h2>
              <p>Filter by difficulty or topic — every problem includes JS/Java/Python templates and live test cases.</p>
            </div>
          </div>
          <div className="problem-filter-row">
            <input
              type="text"
              className="input"
              placeholder="Search title or pattern (e.g. DP, Binary Search, Stack)..."
              value={problemQuery}
              onChange={(e) => setProblemQuery(e.target.value)}
            />
            <div className="filter-chips">
              {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
                <button
                  key={lvl}
                  className={`filter-chip ${difficultyFilter === lvl ? 'active' : ''}`}
                  onClick={() => setDifficultyFilter(lvl)}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
          <div className="problem-grid">
            {filteredProblems.map((p) => (
              <button
                key={p.id}
                className="problem-card"
                onClick={() =>
                  onCreateRoom({
                    title: `${p.title} Practice`,
                    candidateName: 'Candidate',
                    interviewerName: interviewerName || 'Interviewer',
                    problemId: p.id,
                    language,
                    durationMin: p.timeLimitMin,
                  })
                }
              >
                <div className="problem-card-top">
                  <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>
                    {p.difficulty}
                  </span>
                  <span className="problem-time">
                    <Clock size={11} /> {p.timeLimitMin}m
                  </span>
                </div>
                <h3>{p.title}</h3>
                <div className="problem-cat">{p.category}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Interview History / Scorecards */}
        <section className="home-section">
          <div className="section-head">
            <div>
              <h2>Recent Rooms & Scorecards</h2>
              <p>Persisted in SQLite via sql.js — reopen any session or inspect past evaluations.</p>
            </div>
          </div>

          <div className="history-card">
            {loadingRooms ? (
              <div className="history-empty">Loading sessions...</div>
            ) : rooms.length === 0 ? (
              <div className="history-empty">No interview sessions yet. Create your first room above!</div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>Room</th>
                      <th>Session & Problem</th>
                      <th>Candidate</th>
                      <th>Lang</th>
                      <th>Verdict</th>
                      <th>Score</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map((r) => {
                      const vm = VERDICT_META[r.verdict] ?? VERDICT_META.pending;
                      return (
                        <tr key={r.id} onClick={() => onOpenRoom(r.id)}>
                          <td>
                            <span className="room-code">{r.id}</span>
                          </td>
                          <td>
                            <div className="cell-title">{r.title}</div>
                            <div className="cell-sub">{r.problemTitle}</div>
                          </td>
                          <td>{r.candidateName}</td>
                          <td>
                            <span className="lang-pill">{r.language}</span>
                          </td>
                          <td>
                            <span
                              className="verdict-pill"
                              style={{ color: vm.color, background: vm.bg }}
                            >
                              {vm.label}
                            </span>
                          </td>
                          <td className="mono">
                            {r.averageScore !== null ? `${r.averageScore.toFixed(1)}/5` : '—'}
                          </td>
                          <td>
                            <span className={`status-dot ${r.status}`}>
                              {r.status}
                            </span>
                          </td>
                          <td>
                            <button
                              className="icon-pill danger"
                              title="Delete room"
                              onClick={(e) => handleDeleteRoom(e, r.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <footer className="home-footer">
          <FileText size={13} />
          <span>CodePair Studio — Full-stack Express · Socket.IO · SQLite · CodeMirror 6 · React + TypeScript</span>
        </footer>
      </main>
    </div>
  );
};
