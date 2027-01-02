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
  loadRoomDraft,
  clearRoomDraft,
  type InterviewTemplateDef,
  type RoomCreationPrefill,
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
  initialAction?: 'decide' | 'compare' | 'templates' | null;
  onClearInitialAction?: () => void;
  onCycleTheme: () => void;
  onBack: () => void;
  onSelectOneToOne: () => void;
  onSelectClassroom: (prefill?: RoomCreationPrefill) => void;
  onSelectAssessment: (prefill?: RoomCreationPrefill) => void;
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

/** Lightweight SVG miniature previews representing each room experience */
const RoomMiniPreview: React.FC<{ id: RoomTypeId; accent: string }> = ({ id, accent }) => {
  if (id === 'one-to-one') {
    return (
      <svg viewBox="0 0 220 52" style={{ width: '100%', height: 52, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }} aria-hidden="true">
        <circle cx="24" cy="26" r="10" fill={accent} opacity="0.85" />
        <circle cx="48" cy="26" r="10" fill="#22d3ee" opacity="0.8" />
        <rect x="72" y="13" width="128" height="6" rx="3" fill={accent} opacity="0.45" />
        <rect x="72" y="24" width="96" height="5" rx="2.5" fill="var(--muted)" opacity="0.35" />
        <rect x="72" y="34" width="112" height="5" rx="2.5" fill="#10b981" opacity="0.45" />
      </svg>
    );
  }
  if (id === 'assessment') {
    return (
      <svg viewBox="0 0 220 52" style={{ width: '100%', height: 52, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }} aria-hidden="true">
        <rect x="14" y="14" width="116" height="8" rx="4" fill="var(--border)" />
        <rect x="14" y="14" width="76" height="8" rx="4" fill={accent} />
        <rect x="144" y="11" width="62" height="16" rx="6" fill={accent} opacity="0.22" />
        <text x="175" y="23" textAnchor="middle" fill={accent} fontSize="10" fontWeight="700" fontFamily="monospace">24:18</text>
        <text x="14" y="39" fill="var(--muted)" fontSize="9.5" fontFamily="sans-serif">Q1 ✓   Q2 Active   Q3 Next</text>
      </svg>
    );
  }
  if (id === 'proctored') {
    return (
      <svg viewBox="0 0 220 52" style={{ width: '100%', height: 52, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }} aria-hidden="true">
        {[14, 65, 116, 167].map((x, i) => (
          <g key={x}>
            <rect x={x} y="10" width="42" height="32" rx="5" fill="var(--surface)" stroke={i === 2 ? accent : 'var(--border)'} strokeWidth="1.5" />
            <circle cx={x + 11} cy="21" r="4" fill={i === 2 ? accent : '#10b981'} />
            <rect x={x + 8} y="30" width="26" height="4" rx="2" fill="var(--muted)" opacity="0.35" />
          </g>
        ))}
      </svg>
    );
  }
  if (id === 'teaching') {
    return (
      <svg viewBox="0 0 220 52" style={{ width: '100%', height: 52, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }} aria-hidden="true">
        <rect x="14" y="10" width="84" height="32" rx="5" fill={accent} opacity="0.2" stroke={accent} strokeWidth="1.2" />
        <rect x="22" y="18" width="52" height="4" rx="2" fill={accent} />
        <rect x="22" y="27" width="66" height="4" rx="2" fill={accent} opacity="0.55" />
        {[114, 150, 186].map((x) => (
          <rect key={x} x={x} y="15" width="24" height="22" rx="4" fill="var(--surface)" stroke="var(--border)" />
        ))}
      </svg>
    );
  }
  if (id === 'contest') {
    return (
      <svg viewBox="0 0 220 52" style={{ width: '100%', height: 52, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }} aria-hidden="true">
        <rect x="16" y="12" width="142" height="7" rx="3.5" fill={accent} />
        <rect x="16" y="24" width="110" height="7" rx="3.5" fill={accent} opacity="0.65" />
        <rect x="16" y="36" width="80" height="7" rx="3.5" fill={accent} opacity="0.4" />
        <text x="190" y="19" textAnchor="middle" fill="var(--muted)" fontSize="9.5" fontFamily="monospace">#1</text>
        <text x="190" y="31" textAnchor="middle" fill="var(--muted)" fontSize="9.5" fontFamily="monospace">#2</text>
        <text x="190" y="43" textAnchor="middle" fill="var(--muted)" fontSize="9.5" fontFamily="monospace">#3</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 52" style={{ width: '100%', height: 52, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }} aria-hidden="true">
      <rect x="14" y="12" width="122" height="28" rx="5" fill="var(--surface)" stroke="var(--border)" />
      <rect x="22" y="20" width="68" height="4" rx="2" fill={accent} />
      <rect x="22" y="29" width="88" height="4" rx="2" fill="var(--muted)" opacity="0.4" />
      <rect x="148" y="17" width="58" height="18" rx="9" fill={accent} opacity="0.22" stroke={accent} strokeWidth="1" />
      <text x="177" y="29" textAnchor="middle" fill={accent} fontSize="9.5" fontWeight="700">INVITE</text>
    </svg>
  );
};

export const CreateRoomHubView: React.FC<CreateRoomHubViewProps> = ({
  user,
  theme,
  initialAction,
  onClearInitialAction,
  onCycleTheme,
  onBack,
  onSelectOneToOne,
  onSelectClassroom,
  onSelectAssessment,
  onCreateQuickRoom,
}) => {
  const [featuresRoom, setFeaturesRoom] = useState<RoomTypeDef | null>(null);
  const [previewRoom, setPreviewRoom] = useState<RoomTypeDef | null>(null);
  const [showCompare, setShowCompare] = useState(initialAction === 'compare');
  const [showRecommender, setShowRecommender] = useState(initialAction === 'decide');
  const [savedDraft, setSavedDraft] = useState(() => loadRoomDraft());

  React.useEffect(() => {
    if (!initialAction) return;
    if (initialAction === 'decide') setShowRecommender(true);
    else if (initialAction === 'compare') setShowCompare(true);
    else if (initialAction === 'templates') {
      window.setTimeout(() => {
        document.getElementById('room-templates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
    onClearInitialAction?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAction]);

  // Quick Interview / 1-to-1 inline setup state (preserved when switching back!)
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

  const launchRoomType = (id: RoomTypeId, prefill?: RoomCreationPrefill) => {
    setFeaturesRoom(null);
    setPreviewRoom(null);
    setShowCompare(false);
    setShowRecommender(false);

    if (id === 'one-to-one' || id === 'quick') {
      if (prefill?.durationMin) setDurationMin(prefill.durationMin);
      if (prefill?.title) setTitle(prefill.title);
      if (prefill?.questionIds?.[0] && PROBLEM_BANK.some((p) => p.id === prefill.questionIds![0])) {
        setProblemId(prefill.questionIds[0]);
      }
      if (onCreateQuickRoom) {
        setQuickMode(id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        onSelectOneToOne();
      }
      return;
    }
    const finalPrefill: RoomCreationPrefill = prefill ?? {
      roomType: id,
      source: 'direct',
      appliedNotes: [],
    };
    if (id === 'assessment' || id === 'contest') {
      onSelectAssessment(finalPrefill);
      return;
    }
    onSelectClassroom(finalPrefill);
  };

  const applyTemplate = (tpl: InterviewTemplateDef) => {
    const ds = tpl.defaultSettings;
    const notes: string[] = [`Template "${tpl.name}" applied`];
    if (ds?.startMode === 'scheduled') notes.push('Schedule for Later enabled');
    if (ds?.autoSubmit) notes.push('Automatic submission enabled');
    if (ds?.fullscreen) notes.push('Fullscreen requirement enabled for review');
    if (ds?.leaderboard) notes.push(`Leaderboard set to ${ds.leaderboard.replace('_', ' ')}`);
    launchRoomType(tpl.roomType, {
      roomType: tpl.roomType,
      source: 'template',
      title: tpl.name,
      durationMin: tpl.durationMin,
      questionIds: tpl.questionIds,
      startMode: ds?.startMode,
      autoStart: ds?.autoStart,
      autoSubmit: ds?.autoSubmit,
      fullscreen: ds?.fullscreen,
      visibilityAlerts: ds?.visibilityAlerts,
      aiEval: ds?.aiEval,
      leaderboard: ds?.leaderboard,
      maxCandidates: ds?.maxCandidates,
      appliedNotes: notes,
    });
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
          <button type="button" className="btn sm" onClick={() => setShowRecommender(true)}>
            <HelpCircle size={13} /> Help Me Decide
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className="cls-main" style={{ maxWidth: 1220 }}>
        {/* Unfinished Draft Recovery Banner */}
        {savedDraft && !quickMode && (
          <div className="vz2-mycode-alert ok-note" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span>
              <strong>Resume unfinished draft:</strong> {savedDraft.title || savedDraft.roomType}
              {savedDraft.savedAt ? ` (saved ${new Date(savedDraft.savedAt).toLocaleTimeString()})` : ''}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn sm primary"
                onClick={() => launchRoomType(savedDraft.roomType, { ...savedDraft, appliedNotes: ['Restored from your saved draft.'] })}
              >
                Resume Draft
              </button>
              <button type="button" className="btn sm" onClick={() => { clearRoomDraft(); setSavedDraft(null); }}>
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Inline Quick / 1-to-1 Setup Panel */}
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

        {/* Section Header + ONE Prominent Compare Button */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 28, letterSpacing: '-0.02em' }}>What would you like to host today?</h2>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: 15 }}>
              Choose the right experience for your interview, assessment, classroom or coding competition.
            </p>
          </div>
          <button type="button" className="btn sm" onClick={() => setShowCompare(true)}>
            <Columns size={14} /> Compare Room Types
          </button>
        </div>

        {/* 6 Color-Coded Room Discovery Cards with SVG Mini Previews */}
        <div className="v3-room-grid">
          {ROOM_TYPES.map((r) => (
            <div key={r.id} className="v3-room-card" style={{ borderTopColor: r.accent }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div className="v3-room-icon" style={{ background: `${r.accent}1f`, color: r.accent }}>
                  {ROOM_ICON[r.id]}
                </div>
                <span className="lang-pill" style={{ fontSize: 11 }}>{r.capacityLabel}</span>
              </div>

              <RoomMiniPreview id={r.id} accent={r.accent} />

              <div>
                <h3 style={{ margin: '2px 0 5px', fontSize: 18 }}>{r.name}</h3>
                <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>{r.shortDesc}</p>
              </div>

              <div style={{ fontSize: 12, color: 'var(--dim)' }}>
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

        {/* 9 Ready-Made Templates */}
        <section style={{ marginTop: 34 }}>
          <div style={{ marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 21 }}>Start with a Template</h3>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 13.5 }}>
              Pre-configured setups that open directly into the configuration form with every setting applied.
            </p>
          </div>
          <div className="v3-room-grid">
            {INTERVIEW_TEMPLATES.map((tpl) => {
              const room = ROOM_TYPES.find((x) => x.id === tpl.roomType)!;
              return (
                <div key={tpl.id} className="vz2-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6 }}>
                      <strong style={{ fontSize: 15 }}>{tpl.name}</strong>
                      <span className="lang-pill" style={{ fontSize: 10.5, color: room.accent }}>{room.badge}</span>
                    </div>
                    <div className="mono muted" style={{ fontSize: 11.5, marginBottom: 4 }}>{tpl.summary}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--dim)', marginBottom: 8 }}>Difficulty: {tpl.difficultyBreakdown}</div>
                    <ul className="v3-room-feats" style={{ margin: 0 }}>
                      {tpl.details.map((d) => <li key={d}>{d}</li>)}
                    </ul>
                  </div>
                  <button type="button" className="btn sm primary" onClick={() => applyTemplate(tpl)}>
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
          onSelect={(id, prefill) => launchRoomType(id, prefill)}
          onOpenCompare={() => {
            setShowRecommender(false);
            setShowCompare(true);
          }}
        />
      )}
    </div>
  );
};
