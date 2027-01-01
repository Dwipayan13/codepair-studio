import React from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ShieldCheck, Trophy, Users } from 'lucide-react';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface CreateRoomHubViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onSelectOneToOne: () => void;
  onSelectClassroom: () => void;
  onSelectAssessment: () => void;
}

export const CreateRoomHubView: React.FC<CreateRoomHubViewProps> = ({
  theme,
  onCycleTheme,
  onBack,
  onSelectOneToOne,
  onSelectClassroom,
  onSelectAssessment,
}) => {
  const modes = [
    {
      id: 'one-to-one',
      badge: 'Classic',
      title: 'One-to-One Interview',
      desc: 'Live pair-programming interview with shared editor, whiteboard, WebRTC video, private notes & evaluation scorecard.',
      icon: <Users size={22} />,
      action: onSelectOneToOne,
      cta: 'Create 1-to-1 Room',
    },
    {
      id: 'classroom',
      badge: 'Proctored',
      title: 'Classroom Examination',
      desc: 'Multi-candidate exam with completely independent private workspaces, mandatory fullscreen gate, pause lock, live grid & CSV reports.',
      icon: <ShieldCheck size={22} />,
      action: onSelectClassroom,
      cta: 'Open Classroom Wizard',
    },
    {
      id: 'assessment',
      badge: 'Multi-Question',
      title: 'Timed Coding Assessment',
      desc: 'Multiplayer waiting lobby, 3-2-1 synchronized start, per-question timers, auto-advance, isolated JS auto-grading, AI review & leaderboard.',
      icon: <Trophy size={22} />,
      action: onSelectAssessment,
      cta: 'Create Assessment',
    },
    {
      id: 'teaching',
      badge: 'Live Lab',
      title: 'Teaching Classroom',
      desc: 'Instructor-led coding lab with individual student practice workspaces, Raise Hand doubts queue & real-time announcements.',
      icon: <BookOpen size={22} />,
      action: onSelectClassroom,
      cta: 'Launch Teaching Lab',
    },
  ];

  return (
    <div className="cls-shell">
      <header className="cls-topbar">
        <div className="cls-topbar-left">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          <strong>Create Room / Assessment</strong>
        </div>
        <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
      </header>

      <main className="cls-main">
        <div className="section-head">
          <h2>Choose a Room Mode</h2>
          <p>Select the experience that matches your interview, exam, class, or hiring round.</p>
        </div>

        <div className="cls-mode-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          {modes.map((m) => (
            <div key={m.id} className="dual-hub-card" style={{ padding: 20, justifyContent: 'space-between', gap: 14 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--accent)' }}>{m.icon}</span>
                  <span className="lang-pill">{m.badge}</span>
                </div>
                <h3 style={{ margin: 0, fontSize: 16 }}>{m.title}</h3>
                <p className="solo-launch-desc">{m.desc}</p>
              </div>
              <button type="button" className="btn primary" onClick={m.action}>
                {m.cta} <ArrowRight size={14} />
              </button>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};
