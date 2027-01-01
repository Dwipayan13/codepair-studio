import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Columns,
  Eye,
  HelpCircle,
  Info,
  Plus,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { PROBLEM_BANK } from '../../shared/problems';
import type { Language, UserProfile } from '../../shared/types';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';
import {
  INTERVIEW_TEMPLATES,
  ROOM_TYPES,
  type InterviewTemplateDef,
  type RoomTypeDef,
  type RoomTypeId,
} from '../data/roomCapabilities';
import {
  RoomCompareModal,
  RoomFeaturesModal,
  RoomPreviewModal,
  RoomRecommenderModal,
} from './RoomDiscoveryModals';

interface CreateRoomHubViewProps {
  user?: UserProfile | null;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onSelectOneToOne: () => void;
  onSelectClassroom: () => void;
  onSelectAssessment: () => void;
  onCreateQuickRoom?: (payload: {
    title: string;
    candidateName: string;
    interviewerName: string;
    problemId: string;
    language: Language;
    durationMin: number;
    roomPassword?: string;
    expiresInHours?: number;
  }) => Promise<void>;
}

const ROOM_ICON: Record<RoomTypeId, React.ReactNode> = {
  'one-to-one': <Users size={22} />,
  assessment: <Trophy size={22} />,
  proctored: <ShieldCheck size={22} />,
  teaching: <BookOpen size={22} />,
  contest: <Sparkles size={22} />,
  quick: <Zap size={22} />,
};

export const CreateRoomHubView: React.FC<CreateRoomHubViewProps> = ({
  user,
  theme,
  onCycleTheme,
  onBack,
  onSelectOneToOne,
  onSelectClassroom,
  onSelectAssessment,
  onCreateQuickRoom,
}) => {
  const [featuresRoom, setFeaturesRoom] = useState<RoomTypeDef | null>(null);
  const [previewRoom, setPreviewRoom] = useState<RoomTypeDef | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [showRecommender, setShowRecommender] = useState(false);

  // Quick Interview / 1-to-1 inline setup state (preserved when switching back to compare!)
  const [quickMode, setQuickMode] = useState<'quick' | 'one-to-one' | null>(null);
  const [title, setTitle] = useState('Technical Interview');
  const [interviewerName, setInterviewerName] = useState(() => {
    try {
      return user?.name || localStorage.getItem('codepair:hostName') || '';
    } catch {
      return user?.name || '';
    }
  });
  const [candidateName, setCandidateName] = useState('');
  const [problemId, setProblemId] = useState(PROBLEM_BANK[0].id);
  const [language, setLanguage] = useState<Language>('javascript');
  const [durationMin, setDurationMin] = useState<number>(30);
  const [roomPassword, setRoomPassword] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(0);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const launchRoomType = (id: RoomTypeId, presetDuration?: number, presetTitle?: string) => {
    setFeaturesRoom(null);
    setPreviewRoom(null);
    setShowCompare(false);
    setShowRecommender(false);

    if (id === 'one-to-one' || id === 'quick') {
      if (presetDuration) setDurationMin(presetDuration);
      if (presetTitle) setTitle(presetTitle);
      if (onCreateQuickRoom) {
        setQuickMode(id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        onSelectOneToOne();
      }
      return;
    }
    if (id === 'assessment' || id === 'contest') {
      onSelectAssessment();
      return;
    }
    // proctored & teaching use the Classroom wizard
    onSelectClassroom();
  };

  const applyTemplate = (tpl: InterviewTemplateDef) => {
    launchRoomType(tpl.roomType, tpl.durationMin, tpl.name);
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateQuickRoom) {
      onSelectOneToOne();
      return;
    }
    setCreating(true);
    setErr(null);
    try {
      await onCreateQuickRoom({
        title: title.trim() || 'Technical Interview',
        candidateName: candidateName.trim() || 'Candidate',
        interviewerName: user?.name || interviewerName.trim() || 'Interviewer',
        problemId,
        language,
        durationMin,
        roomPassword: roomPassword.trim() || undefined,
        expiresInHours: expiresInHours || undefined,
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Unable to create room.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="cls-shell">
      <header className="cls-topbar">
        <div className="cls-topbar-left">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          <strong>Interview &amp; Assessment Creation Center</strong>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="btn sm" onClick={() => setShowCompare(true)}>
            <Columns size={13} /> Compare Room Types
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className="cls-main" style={{ maxWidth: 1220 }}>
        {/* Inline Quick / 1-to-1 Setup Panel (only shown after explicit selection!) */}
        {quickMode && (
          <div className="vz2-card" style={{ padding: 20, marginBottom: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="vz2-mycode-alert ok-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Info size={14} /> Need multiple questions, scheduled exams or candidate monitoring? Explore all interview types.
              </span>
              <button type="button" className="btn sm" onClick={() => setQuickMode(null)}>
                Explore Other Room Types
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20 }}>
                  {quickMode === 'quick' ? 'Quick Interview Setup' : 'One-to-One Interview Setup'}
                </h2>
                <p className="muted" style={{ margin: '3px 0 0', fontSize: 13 }}>
                  Uses the live 1-to-1 collaborative room engine with timer, whiteboard, video, chat &amp; private scorecard.
                </p>
              </div>
              <button type="button" className="btn sm" onClick={() => setQuickMode(null)}>← Back to All Room Types</button>
            </div>

            <form onSubmit={handleQuickSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field-row">
                <label className="field">
                  <span>Session Title</span>
                  <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
                </label>
                <label className="field">
                  <span>Your Name (Interviewer)</span>
                  <input className="input" value={interviewerName} onChange={(e) => setInterviewerName(e.target.value)} placeholder="Enter your name" required />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Candidate Name (optional)</span>
                  <input className="input" value={candidateName} onChange={(e) => setCandidateName(e.target.value)} placeholder="Guest enters on join" />
                </label>
                <label className="field">
                  <span>Initial Problem</span>
                  <select className="input" value={problemId} onChange={(e) => setProblemId(e.target.value)}>
                    {PROBLEM_BANK.map((p) => (
                      <option key={p.id} value={p.id}>[{p.difficulty}] {p.title} ({p.timeLimitMin}m)</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Language</span>
                  <select className="input" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                    <option value="javascript">JavaScript (Live Tests)</option>
                    <option value="python">Python 3 (Live Tests)</option>
                    <option value="java">Java</option>
                  </select>
                </label>
                <label className="field">
                  <span>Duration (minutes)</span>
                  <input type="number" min={5} max={180} className="input mono" value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value) || 30)} required />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Room Password (optional)</span>
                  <input type="password" className="input" value={roomPassword} onChange={(e) => setRoomPassword(e.target.value)} placeholder="Leave blank for open invite" />
                </label>
                <label className="field">
                  <span>Invite Expiry</span>
                  <select className="input" value={expiresInHours} onChange={(e) => setExpiresInHours(Number(e.target.value))}>
                    <option value={0}>Never expires</option>
                    <option value={24}>24 hours</option>
                    <option value={72}>72 hours</option>
                    <option value={168}>7 days</option>
                  </select>
                </label>
              </div>
              {err && <div className="form-error">{err}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn" onClick={() => setQuickMode(null)}>Change Room Type</button>
                <button type="submit" className="btn primary lg" disabled={creating}>
                  <Plus size={15} /> {creating ? 'Creating Room…' : 'Create Interview Room'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Section Header + Discovery Helpers */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>What would you like to host today?</h2>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: 15 }}>
              Choose the right experience for your interview, assessment, classroom or coding competition.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn sm" onClick={() => setShowRecommender(true)}>
              <HelpCircle size={14} /> Not sure? Help me decide
            </button>
            <button type="button" className="btn sm" onClick={() => setShowCompare(true)}>
              <Columns size={14} /> Compare Room Types
            </button>
          </div>
        </div>

        {/* 6 Color-Coded Room Discovery Cards (3-col desktop / 2-col tablet / 1-col mobile) */}
        <div className="v3-room-grid">
          {ROOM_TYPES.map((r) => (
            <div key={r.id} className="v3-room-card" style={{ borderTopColor: r.accent }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div className="v3-room-icon" style={{ background: `${r.accent}1f`, color: r.accent }}>
                  {ROOM_ICON[r.id]}
                </div>
                <span className="lang-pill" style={{ fontSize: 11 }}>{r.capacityLabel}</span>
              </div>

              <div>
                <h3 style={{ margin: '4px 0 4px', fontSize: 17 }}>{r.name}</h3>
                <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{r.shortDesc}</p>
              </div>

              <div style={{ fontSize: 11.5, color: 'var(--dim)' }}>
                <strong>Best for:</strong> {r.bestFor}
              </div>

              <ul className="v3-room-feats">
                {r.highlights.slice(0, 5).map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>

              <div className="v3-room-actions">
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn sm" style={{ flex: 1 }} onClick={() => setFeaturesRoom(r)}>
                    All Features
                  </button>
                  <button type="button" className="btn sm" style={{ flex: 1 }} onClick={() => setPreviewRoom(r)}>
                    <Eye size={12} /> Preview
                  </button>
                </div>
                <button
                  type="button"
                  className="btn primary"
                  style={{ width: '100%' }}
                  onClick={() => launchRoomType(r.id)}
                >
                  {r.cta} <ArrowRight size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Ready-Made Templates */}
        <section style={{ marginTop: 32 }}>
          <div style={{ marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 20 }}>Start with a Template</h3>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 13.5 }}>
              Pre-configured setups — edit every detail before publishing.
            </p>
          </div>
          <div className="v3-room-grid">
            {INTERVIEW_TEMPLATES.map((tpl) => {
              const room = ROOM_TYPES.find((x) => x.id === tpl.roomType)!;
              return (
                <div key={tpl.id} className="vz2-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 14.5 }}>{tpl.name}</strong>
                      <span className="lang-pill" style={{ fontSize: 10.5, color: room.accent }}>{room.badge}</span>
                    </div>
                    <div className="mono muted" style={{ fontSize: 11.5, marginBottom: 8 }}>{tpl.summary}</div>
                    <ul className="v3-room-feats" style={{ margin: 0 }}>
                      {tpl.details.map((d) => <li key={d}>{d}</li>)}
                    </ul>
                  </div>
                  <button type="button" className="btn sm" onClick={() => applyTemplate(tpl)}>
                    Use Template <ArrowRight size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {featuresRoom && (
        <RoomFeaturesModal
          room={featuresRoom}
          onClose={() => setFeaturesRoom(null)}
          onContinue={(id) => launchRoomType(id)}
        />
      )}
      {previewRoom && (
        <RoomPreviewModal
          room={previewRoom}
          onClose={() => setPreviewRoom(null)}
          onContinue={(id) => launchRoomType(id)}
        />
      )}
      {showCompare && (
        <RoomCompareModal
          onClose={() => setShowCompare(false)}
          onSelect={(id) => launchRoomType(id)}
        />
      )}
      {showRecommender && (
        <RoomRecommenderModal
          onClose={() => setShowRecommender(false)}
          onSelect={(id) => launchRoomType(id)}
          onOpenCompare={() => {
            setShowRecommender(false);
            setShowCompare(true);
          }}
        />
      )}
    </div>
  );
};
