import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Calendar,
  ClipboardCheck,
  Code2,
  Database,
  GraduationCap,
  Home,
  LayoutDashboard,
  Map as MapIcon,
  Mic,
  PlusCircle,
  Search,
  SunMoon,
} from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';

interface CommandAction {
  id: string;
  label: string;
  group: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (
    page:
      | 'home'
      | 'problems'
      | 'private-bank'
      | 'dashboard'
      | 'visualizer'
      | 'practice'
      | 'schedule'
      | 'sql'
      | 'coach'
      | 'ai-interview'
      | 'roadmap'
      | 'assessments'
      | 'classroom'
      | 'create-hub'
  ) => void;
  onCycleTheme: () => void;
  onLaunchProblem: (problemId: string, title: string, durationMin: number) => void;
}

const QUICK_ALGOS = [
  { key: 'quick', label: 'Visualize Quick Sort' },
  { key: 'merge', label: 'Visualize Merge Sort' },
  { key: 'binary', label: 'Visualize Binary Search' },
  { key: 'timsort', label: 'Visualize TimSort' },
  { key: 'radix', label: 'Visualize Radix Sort' },
  { key: 'bfs', label: 'Visualize Breadth First Search (BFS)' },
  { key: 'dfs', label: 'Visualize Depth First Search (DFS)' },
  { key: 'kadane', label: "Visualize Kadane's Maximum Subarray" },
  { key: 'sliding', label: 'Visualize Sliding Window' },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onCycleTheme,
  onLaunchProblem,
}) => {
  const [query, setQuery] = useState('');
  const [selIdx, setSelIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelIdx(0);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const base: CommandAction[] = [
      { id: 'nav-home', label: 'Go to Home', group: 'Navigate', icon: <Home size={14} />, run: () => onNavigate('home') },
      { id: 'nav-problems', label: 'Open Problem Center (100+ Challenges)', group: 'Navigate', icon: <Code2 size={14} />, run: () => onNavigate('problems') },
      { id: 'nav-private-bank', label: 'Open My Private Question Bank', group: 'Navigate', icon: <Code2 size={14} />, run: () => onNavigate('private-bank') },
      { id: 'nav-dash', label: 'Open Progress Dashboard', group: 'Navigate', icon: <LayoutDashboard size={14} />, run: () => onNavigate('dashboard') },
      { id: 'nav-viz', label: 'Open Algorithm Visualizer (70+ labs)', group: 'Learn', icon: <Activity size={14} />, run: () => onNavigate('visualizer') },
      { id: 'nav-sql', label: 'Open SQL Practice Lab (28 challenges)', group: 'Learn', icon: <Database size={14} />, run: () => onNavigate('sql') },
      { id: 'nav-quiz', label: 'Take Placement MCQ Quiz (80 questions)', group: 'Learn', icon: <BookOpen size={14} />, run: () => onNavigate('practice') },
      { id: 'nav-road', label: 'Explore Learning Roadmaps (11 tracks)', group: 'Learn', icon: <MapIcon size={14} />, run: () => onNavigate('roadmap') },
      { id: 'nav-ai', label: 'Start AI Mock Interview', group: 'AI Tools', icon: <Bot size={14} />, run: () => onNavigate('ai-interview') },
      { id: 'nav-coach', label: 'Open STAR Communication Coach', group: 'AI Tools', icon: <Mic size={14} />, run: () => onNavigate('coach') },
      { id: 'nav-assess', label: 'Open Timed Assessments', group: 'Interviews', icon: <ClipboardCheck size={14} />, run: () => onNavigate('assessments') },
      { id: 'nav-class', label: 'Open Classroom Exams', group: 'Interviews', icon: <GraduationCap size={14} />, run: () => onNavigate('classroom') },
      { id: 'nav-create', label: 'Host Interview / Create Assessment', group: 'Interviews', icon: <PlusCircle size={14} />, run: () => onNavigate('create-hub') },
      { id: 'nav-sch', label: 'Open Schedule & Calendar', group: 'Interviews', icon: <Calendar size={14} />, run: () => onNavigate('schedule') },
      { id: 'act-theme', label: 'Cycle Color Theme (Dark / Light / System)', group: 'Actions', icon: <SunMoon size={14} />, run: onCycleTheme },
    ];
    const algos: CommandAction[] = QUICK_ALGOS.map((a) => ({
      id: `algo-${a.key}`,
      label: a.label,
      group: 'Visualizer',
      icon: <Activity size={14} />,
      run: () => {
        try { localStorage.setItem('codepair:vz2-last-algo', a.key); } catch { /* ignore */ }
        onNavigate('visualizer');
      },
    }));
    const probs: CommandAction[] = PROBLEM_BANK.map((p) => ({
      id: `prob-${p.id}`,
      label: `Practice ${p.title} (${p.difficulty})`,
      group: 'Problems',
      icon: <Code2 size={14} />,
      run: () => onLaunchProblem(p.id, p.title, p.timeLimitMin),
    }));
    return [...base, ...algos, ...probs];
  }, [onNavigate, onCycleTheme, onLaunchProblem]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 14);
    return actions.filter((a) => `${a.label} ${a.group}`.toLowerCase().includes(q)).slice(0, 18);
  }, [actions, query]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Global Command Palette">
      <div className="cmd-card" onClick={(e) => e.stopPropagation()} style={{ borderRadius: 14, border: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div className="cmd-input-row">
          <Search size={16} className="muted-icon" />
          <input
            autoFocus
            className="cmd-input"
            placeholder="Search 100 problems, algorithms, SQL Lab, Quiz, interviews…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelIdx(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[selIdx]) {
                filtered[selIdx].run();
                onClose();
              }
            }}
          />
          <kbd className="cmd-kbd">ESC</kbd>
        </div>
        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div className="cmd-empty">No matching pages, algorithms, or problems.</div>
          ) : (
            filtered.map((a, idx) => (
              <button
                key={a.id}
                type="button"
                className={`cmd-item ${idx === selIdx ? 'active' : ''}`}
                style={idx === selIdx ? { background: 'var(--surface-2)' } : undefined}
                onMouseEnter={() => setSelIdx(idx)}
                onClick={() => {
                  a.run();
                  onClose();
                }}
              >
                <span className="cmd-item-icon">{a.icon}</span>
                <span className="cmd-item-label">{a.label}</span>
                <span className="cmd-item-group">{a.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
