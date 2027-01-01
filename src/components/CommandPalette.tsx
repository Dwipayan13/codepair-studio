import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Calendar,
  Code2,
  Database,
  Home,
  LayoutDashboard,
  Mic,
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
    page: 'home' | 'dashboard' | 'visualizer' | 'practice' | 'schedule' | 'sql' | 'coach' | 'ai-interview'
  ) => void;
  onCycleTheme: () => void;
  onLaunchProblem: (problemId: string, title: string, durationMin: number) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onCycleTheme,
  onLaunchProblem,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const base: CommandAction[] = [
      { id: 'nav-home', label: 'Go to Home', group: 'Navigate', icon: <Home size={14} />, run: () => onNavigate('home') },
      { id: 'nav-ai', label: 'Start AI Mock Interview', group: 'Navigate', icon: <Bot size={14} />, run: () => onNavigate('ai-interview') },
      { id: 'nav-coach', label: 'Open AI Communication & STAR Coach', group: 'Navigate', icon: <Mic size={14} />, run: () => onNavigate('coach') },
      { id: 'nav-sql', label: 'Open SQL Practice Lab (In-Browser SQLite)', group: 'Navigate', icon: <Database size={14} />, run: () => onNavigate('sql') },
      { id: 'nav-dash', label: 'Go to Candidate Dashboard', group: 'Navigate', icon: <LayoutDashboard size={14} />, run: () => onNavigate('dashboard') },
      { id: 'nav-viz', label: 'Open Algorithm Visualizer', group: 'Navigate', icon: <Activity size={14} />, run: () => onNavigate('visualizer') },
      { id: 'nav-quiz', label: 'Open Placement MCQ Quiz', group: 'Navigate', icon: <BookOpen size={14} />, run: () => onNavigate('practice') },
      { id: 'nav-sch', label: 'Open Interview Schedule', group: 'Navigate', icon: <Calendar size={14} />, run: () => onNavigate('schedule') },
      { id: 'act-theme', label: 'Cycle Color Theme (Dark / Light / System)', group: 'Actions', icon: <SunMoon size={14} />, run: onCycleTheme },
    ];
    const probs: CommandAction[] = PROBLEM_BANK.map((p) => ({
      id: `prob-${p.id}`,
      label: `Practice: ${p.title} (${p.difficulty})`,
      group: 'Problems',
      icon: <Code2 size={14} />,
      run: () => onLaunchProblem(p.id, p.title, p.timeLimitMin),
    }));
    return [...base, ...probs];
  }, [onNavigate, onCycleTheme, onLaunchProblem]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 14);
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    ).slice(0, 18);
  }, [actions, query]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card cmd-card" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={15} style={{ color: 'var(--dim)' }} />
          <input
            type="text"
            className="cmd-input"
            placeholder="Jump to page, theme, or coding problem... (Esc to close)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div className="history-empty">No matching commands.</div>
          ) : (
            filtered.map((a) => (
              <button
                key={a.id}
                type="button"
                className="cmd-item"
                onClick={() => {
                  a.run();
                  onClose();
                }}
              >
                <span className="cmd-icon">{a.icon}</span>
                <span>{a.label}</span>
                <span className="cmd-group">{a.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
