import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Database,
  GraduationCap,
  HelpCircle,
  Home,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Mic,
  Monitor,
  Moon,
  PlusCircle,
  Search,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile, WorkspaceMode } from '../../shared/types';
import type { ThemeMode } from '../App';
import { DailyChallengeNavButton } from './DailyChallengeNavButton';

const SIDEBAR_KEY = 'codepair:v3-sidebar-collapsed';

interface AppShellProps {
  activePage: string;
  user: UserProfile | null;
  theme: ThemeMode;
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  onCycleTheme: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenCommandPalette?: () => void;
  dailySolvedIds?: string[];
  onDailyChallengeClick?: (dailyProblemId: string) => void;
  onNavigate: {
    home: () => void;
    dashboard: () => void;
    problems: () => void;
    visualizer: () => void;
    sql: () => void;
    quiz: () => void;
    roadmap: () => void;
    aiInterview: () => void;
    coach: () => void;
    assessments: () => void;
    classroom: () => void;
    createHub: () => void;
    schedule: () => void;
    joinRoom: () => void;
  };
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  user,
  theme,
  workspaceMode,
  onSwitchWorkspace,
  onCycleTheme,
  onOpenAuth,
  onOpenCommandPalette,
  dailySolvedIds,
  onDailyChallengeClick,
  onNavigate,
  children,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [collapsed]);

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  const go = (fn: () => void) => {
    setMobileOpen(false);
    fn();
  };

  const navGroups: Array<{
    label: string;
    items: Array<{ id: string; label: string; icon: React.ReactNode; onClick: () => void; accent?: string }>;
  }> = [
    {
      label: 'Workspace',
      items: [
        { id: 'home', label: 'Home', icon: <Home size={16} />, onClick: onNavigate.home },
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} />, onClick: onNavigate.dashboard, accent: 'var(--feat-dash)' },
      ],
    },
    {
      label: 'Practice & Learn',
      items: [
        { id: 'problems', label: 'Problem Center', icon: <Code2 size={16} />, onClick: onNavigate.problems, accent: 'var(--feat-practice)' },
        { id: 'visualizer', label: 'Algorithm Visualizer', icon: <Activity size={16} />, onClick: onNavigate.visualizer, accent: 'var(--feat-viz)' },
        { id: 'sql', label: 'SQL Lab', icon: <Database size={16} />, onClick: onNavigate.sql, accent: 'var(--feat-sql)' },
        { id: 'quiz', label: 'Quiz & Placement Prep', icon: <BookOpen size={16} />, onClick: onNavigate.quiz, accent: 'var(--feat-quiz)' },
        { id: 'roadmap', label: 'Learning Roadmaps', icon: <MapIcon size={16} />, onClick: onNavigate.roadmap, accent: 'var(--feat-viz)' },
      ],
    },
    {
      label: 'AI Tools',
      items: [
        { id: 'ai-interview', label: 'AI Mock Interview', icon: <Bot size={16} />, onClick: onNavigate.aiInterview, accent: 'var(--feat-ai)' },
        { id: 'coach', label: 'STAR Coach', icon: <Mic size={16} />, onClick: onNavigate.coach, accent: 'var(--feat-ai)' },
      ],
    },
    {
      label: 'Interviews',
      items: [
        { id: 'join', label: 'Join Interview', icon: <Users size={16} />, onClick: onNavigate.joinRoom, accent: 'var(--feat-interview)' },
        { id: 'assessments', label: 'Assessments', icon: <ClipboardCheck size={16} />, onClick: onNavigate.assessments, accent: 'var(--feat-interview)' },
        { id: 'classroom', label: 'Classroom Exams', icon: <GraduationCap size={16} />, onClick: onNavigate.classroom, accent: 'var(--feat-interview)' },
        { id: 'schedule', label: 'Schedule & Calendar', icon: <Calendar size={16} />, onClick: onNavigate.schedule, accent: 'var(--feat-schedule)' },
      ],
    },
    ...(workspaceMode === 'interviewer'
      ? [
          {
            label: 'Interviewer Tools',
            items: [
              { id: 'create-hub', label: 'Host Interview / Exam', icon: <PlusCircle size={16} />, onClick: onNavigate.createHub, accent: 'var(--feat-interview)' },
            ],
          },
        ]
      : []),
  ];

  return (
    <div className="v3-shell">
      {mobileOpen && <div className="v3-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      {/* Collapsible Sidebar */}
      <aside className={`v3-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Primary navigation">
        <div className="v3-sidebar-top">
          <button
            type="button"
            onClick={() => go(onNavigate.home)}
            style={{ display: 'flex', alignItems: 'center', gap: 9, border: 'none', background: 'transparent', color: 'var(--text)', cursor: 'pointer', padding: 0, overflow: 'hidden' }}
            title="CodePair Studio Home"
          >
            <div className="brand-icon" style={{ flexShrink: 0 }}><Code2 size={17} /></div>
            {!collapsed && (
              <span style={{ fontWeight: 800, fontSize: 15, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                CodePair <span style={{ color: 'var(--accent)', fontWeight: 600, fontSize: 12.5 }}>Studio</span>
              </span>
            )}
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{ width: 28, height: 28, padding: 0, flexShrink: 0 }}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>

        <nav className="v3-sidebar-scroll">
          {navGroups.map((group) => (
            <div key={group.label} className="v3-nav-group">
              {!collapsed && <div className="v3-nav-label">{group.label}</div>}
              {group.items.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`v3-nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => go(item.onClick)}
                    title={collapsed ? item.label : undefined}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span style={{ color: isActive ? 'var(--accent)' : item.accent, display: 'inline-flex', flexShrink: 0 }}>
                      {item.icon}
                    </span>
                    {!collapsed && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="v3-sidebar-bottom">
          <button
            type="button"
            className="v3-nav-item"
            onClick={onCycleTheme}
            title={`Theme: ${theme} (click to switch)`}
          >
            <ThemeIcon size={16} />
            {!collapsed && <span>Theme: {theme[0].toUpperCase() + theme.slice(1)}</span>}
          </button>
          <button
            type="button"
            className="v3-nav-item"
            onClick={() => setHelpOpen(true)}
            title="Help & Shortcuts"
          >
            <HelpCircle size={16} />
            {!collapsed && <span>Help &amp; Shortcuts</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="v3-main-col">
        <header className="v3-topbar">
          <div className="v3-topbar-left">
            <button
              type="button"
              className="btn sm v3-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={16} />
            </button>
            <button
              type="button"
              className="v3-search-trigger"
              onClick={() => {
                if (onOpenCommandPalette) onOpenCommandPalette();
                else window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
              }}
              aria-label="Open global search (Ctrl+K)"
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Search size={14} />
                <span className="v3-search-label">Search problems, algorithms, tools…</span>
              </span>
              <span className="vz2-kbd" style={{ fontSize: 10 }}>Ctrl K</span>
            </button>
            <DailyChallengeNavButton
              solvedIds={dailySolvedIds}
              onClick={(dailyProblemId) => {
                if (onDailyChallengeClick) {
                  onDailyChallengeClick(dailyProblemId);
                  return;
                }
                const el = document.getElementById('daily-challenge');
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el.classList.remove('daily-card-pulse');
                  void el.offsetWidth;
                  el.classList.add('daily-card-pulse');
                } else {
                  onNavigate.problems();
                }
              }}
            />
          </div>

          <div className="v3-topbar-right">
            <div className="vz2-mode-pills" role="group" aria-label="Workspace switcher">
              <button
                type="button"
                className={workspaceMode === 'candidate' ? 'active' : ''}
                onClick={() => onSwitchWorkspace('candidate')}
              >
                Candidate
              </button>
              <button
                type="button"
                className={workspaceMode === 'interviewer' ? 'active' : ''}
                onClick={() => onSwitchWorkspace('interviewer')}
              >
                Interviewer
              </button>
            </div>
            <button type="button" className="btn sm" onClick={onCycleTheme} title={`Theme: ${theme}`} aria-label={`Switch theme (current: ${theme})`}>
              <ThemeIcon size={15} />
            </button>
            <button type="button" className="btn sm" onClick={() => setHelpOpen(true)} title="Help" aria-label="Open help guide">
              <HelpCircle size={15} />
            </button>
            {user ? (
              <button type="button" className="btn sm" onClick={() => onOpenAuth('login')} title={`Signed in as ${user.name}`}>
                <User size={14} />
                <span>{user.name.split(' ')[0]}</span>
              </button>
            ) : (
              <>
                <button type="button" className="btn sm" onClick={() => onOpenAuth('login')}>Sign In</button>
                <button type="button" className="btn primary sm" onClick={() => onOpenAuth('register')}>Get Started</button>
              </>
            )}
          </div>
        </header>

        <main className="v3-content">{children}</main>
      </div>

      {/* Mobile Bottom Navigation (<= 820px, >= 44px targets) */}
      <nav className="v3-mobile-bar" aria-label="Mobile quick navigation">
        <button type="button" className={`v3-mobile-tab ${activePage === 'home' ? 'active' : ''}`} onClick={() => go(onNavigate.home)}>
          <Home size={18} />
          <span>Home</span>
        </button>
        <button type="button" className={`v3-mobile-tab ${activePage === 'problems' ? 'active' : ''}`} onClick={() => go(onNavigate.problems)}>
          <Code2 size={18} />
          <span>Practice</span>
        </button>
        <button type="button" className={`v3-mobile-tab ${activePage === 'visualizer' ? 'active' : ''}`} onClick={() => go(onNavigate.visualizer)}>
          <Activity size={18} />
          <span>Learn</span>
        </button>
        <button type="button" className={`v3-mobile-tab ${activePage === 'dashboard' ? 'active' : ''}`} onClick={() => go(onNavigate.dashboard)}>
          <LayoutDashboard size={18} />
          <span>Progress</span>
        </button>
        <button type="button" className="v3-mobile-tab" onClick={() => setMobileOpen(true)}>
          <Menu size={18} />
          <span>More</span>
        </button>
      </nav>

      {/* Contextual Help Drawer */}
      {helpOpen && (
        <div className="v3-help-backdrop" role="dialog" aria-modal="true" aria-label="CodePair Studio Help Guide" onClick={() => setHelpOpen(false)}>
          <div className="v3-help-drawer" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Quick Guide &amp; Shortcuts</h3>
              <button type="button" className="btn sm" onClick={() => setHelpOpen(false)} aria-label="Close help">
                <X size={15} />
              </button>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
              Both <strong>Candidate</strong> and <strong>Interviewer</strong> workspaces have full access to private coding <strong>Practice</strong> — clicking any problem never creates an interview room.
            </p>
            <div className="vz2-card" style={{ padding: 12, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong>Keyboard Shortcuts</strong>
              <div><span className="vz2-kbd">Ctrl/⌘ + K</span> — Global search across problems, algorithms &amp; tools</div>
              <div><span className="vz2-kbd">Space</span> — Play / Pause Visualizer playback</div>
              <div><span className="vz2-kbd">← / →</span> — Step backward / forward in Visualizer</div>
              <div><span className="vz2-kbd">B</span> — Jump to next breakpoint in My Code</div>
              <div><span className="vz2-kbd">F</span> — Toggle Fullscreen in Visualizer</div>
            </div>
            <div className="vz2-card" style={{ padding: 12, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong>Common Concepts</strong>
              <div><strong>Weighted Terrain:</strong> Costs 5 units in Pathfinding (use A* or Dijkstra for optimal routing).</div>
              <div><strong>Auto-Submit:</strong> Assessments freeze your latest saved answer when a question timer hits zero.</div>
              <div><strong>Isolated Tracing:</strong> My Code executes JS inside an AST subset interpreter (zero eval) and Python inside browser Pyodide WASM.</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  try {
                    localStorage.removeItem('codepair:v3-onboard-done');
                    localStorage.removeItem('codepair:home-onboarding-goal');
                  } catch {
                    // ignore
                  }
                  window.dispatchEvent(new Event('codepair:restart-onboarding'));
                  setHelpOpen(false);
                  go(onNavigate.home);
                }}
              >
                Restart Onboarding Guide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
