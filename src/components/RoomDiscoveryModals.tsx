import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  HelpCircle,
  Minus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CAPABILITY_ROWS,
  REC_FEATURES,
  ROOM_TYPES,
  recommendRoom,
  type CapKey,
  type RecPurpose,
  type RoomTypeDef,
  type RoomTypeId,
} from '../data/roomCapabilities';

// ============================================================
// 1. VIEW ALL FEATURES MODAL
// ============================================================
export const RoomFeaturesModal: React.FC<{
  room: RoomTypeDef;
  onClose: () => void;
  onContinue: (id: RoomTypeId) => void;
}> = ({ room, onClose, onContinue }) => (
  <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" aria-label={`${room.name} features`} onClick={onClose}>
    <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
      <div className="vz2-modal-head">
        <div>
          <span className="lang-pill" style={{ background: `${room.accent}22`, color: room.accent, borderColor: `${room.accent}55`, marginBottom: 6, display: 'inline-block' }}>
            {room.badge} · {room.capacityLabel}
          </span>
          <h3 style={{ margin: 0, fontSize: 19 }}>{room.name}</h3>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>{room.shortDesc}</p>
        </div>
        <button type="button" className="btn sm" onClick={onClose} aria-label="Close"><X size={15} /></button>
      </div>
      <div className="vz2-modal-body">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          <div className="vz2-card" style={{ padding: 12 }}>
            <strong style={{ fontSize: 12.5, color: room.accent }}>Interviewer Experience</strong>
            <p className="muted" style={{ fontSize: 12.5, margin: '6px 0 0', lineHeight: 1.5 }}>{room.interviewerExp}</p>
          </div>
          <div className="vz2-card" style={{ padding: 12 }}>
            <strong style={{ fontSize: 12.5, color: '#10b981' }}>Candidate Experience</strong>
            <p className="muted" style={{ fontSize: 12.5, margin: '6px 0 0', lineHeight: 1.5 }}>{room.candidateExp}</p>
          </div>
        </div>
        <div>
          <strong style={{ fontSize: 12.5 }}>Verified Capabilities</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 6, marginTop: 8 }}>
            {CAPABILITY_ROWS.map((row) => {
              const val = room.capabilities[row.key];
              const ok = val !== 'Unavailable';
              return (
                <div key={row.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '5px 8px', borderRadius: 7, background: 'var(--surface-2)', opacity: ok ? 1 : 0.55 }}>
                  <span>{row.label}</span>
                  <strong style={{ fontSize: 11, color: ok ? (val === 'Available' ? '#10b981' : '#f59e0b') : 'var(--dim)' }}>
                    {val}
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
        {room.limitations.length > 0 && (
          <div className="vz2-mycode-alert warn">
            <AlertTriangle size={14} style={{ flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <strong>Supported Limitations</strong>
              {room.limitations.map((l, i) => <span key={i}>{l}</span>)}
            </div>
          </div>
        )}
      </div>
      <div className="vz2-modal-foot">
        <button type="button" className="btn sm" onClick={onClose}>Back</button>
        <button type="button" className="btn primary sm" onClick={() => onContinue(room.id)}>
          Continue with This Room <ArrowRight size={13} />
        </button>
      </div>
    </div>
  </div>
);

// ============================================================
// 2. INTERACTIVE ROOM PREVIEW MODAL (DEMO DATA — NO REAL ROOM)
// ============================================================
export const RoomPreviewModal: React.FC<{
  room: RoomTypeDef;
  onClose: () => void;
  onContinue: (id: RoomTypeId) => void;
}> = ({ room, onClose, onContinue }) => {
  const [role, setRole] = useState<'interviewer' | 'candidate'>('interviewer');
  return (
    <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Preview ${room.name}`} onClick={onClose}>
      <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
        <div className="vz2-modal-head">
          <div>
            <span className="lang-pill" style={{ marginBottom: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Eye size={12} /> Demo Preview — No real room created
            </span>
            <h3 style={{ margin: 0, fontSize: 18 }}>{room.name} Preview</h3>
          </div>
          <button type="button" className="btn sm" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <div className="vz2-modal-tabs">
          <button type="button" className={role === 'interviewer' ? 'active' : ''} onClick={() => setRole('interviewer')}>Interviewer View</button>
          <button type="button" className={role === 'candidate' ? 'active' : ''} onClick={() => setRole('candidate')}>Candidate View</button>
        </div>
        <div className="vz2-modal-body">
          {role === 'interviewer' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="cls-kpi-strip">
                <div className="cls-kpi"><strong>{room.id === 'one-to-one' || room.id === 'quick' ? '1 / 1' : '12 / 50'}</strong><span>Demo Joined</span></div>
                <div className="cls-kpi ok"><strong>{room.capabilities.multipleQuestions === 'Available' ? '3 Questions' : '1 Problem'}</strong><span>Format</span></div>
                <div className="cls-kpi"><strong>{room.capabilities.leaderboard === 'Configurable' ? 'Leaderboard' : 'Private Rubric'}</strong><span>Evaluation</span></div>
              </div>
              <div className="vz2-card" style={{ padding: 14, background: 'var(--surface-2)', fontSize: 13 }}>
                <strong style={{ color: room.accent }}>Host Controls (Simulated Example)</strong>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: 'var(--muted)', lineHeight: 1.65 }}>
                  {room.highlights.map((h) => <li key={h}>{h}</li>)}
                </ul>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="vz2-card" style={{ padding: 14, background: '#0b101d', color: '#e2e8f0', fontFamily: 'var(--mono)', fontSize: 12.5 }}>
                <div style={{ color: '#818cf8', fontSize: 11, marginBottom: 6 }}>DEMO CANDIDATE WORKSPACE · {room.name.toUpperCase()}</div>
                {`// Private notes, scorecards, and hidden tests are never visible here.\nfunction solve(input) {\n  // Candidate writes & tests their solution\n}`}
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                {room.candidateExp}
              </p>
            </div>
          )}
        </div>
        <div className="vz2-modal-foot">
          <span className="muted" style={{ fontSize: 11.5 }}>Preview uses demonstration data only.</span>
          <button type="button" className="btn primary sm" onClick={() => onContinue(room.id)}>
            {room.cta} <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// 3. COMPARE ROOM TYPES MATRIX MODAL
// ============================================================
export const RoomCompareModal: React.FC<{
  onClose: () => void;
  onSelect: (id: RoomTypeId) => void;
}> = ({ onClose, onSelect }) => (
  <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" aria-label="Compare room types" onClick={onClose}>
    <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 980 }}>
      <div className="vz2-modal-head">
        <div>
          <h3 style={{ margin: 0, fontSize: 19 }}>Compare Room Types</h3>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
            Built strictly from CodePair Studio&apos;s verified capability registry.
          </p>
        </div>
        <button type="button" className="btn sm" onClick={onClose} aria-label="Close"><X size={15} /></button>
      </div>
      <div className="vz2-modal-body" style={{ padding: 0 }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="v3-prob-table" style={{ fontSize: 12 }}>
            <thead>
              <tr>
                <th style={{ minWidth: 185, position: 'sticky', left: 0, zIndex: 2, background: 'var(--surface-2)' }}>Capability</th>
                {ROOM_TYPES.map((r) => (
                  <th key={r.id} style={{ textAlign: 'center', minWidth: 120 }}>
                    <div style={{ color: r.accent, fontWeight: 800 }}>{r.name.replace(' Interview', '').replace(' Examination', '')}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CAPABILITY_ROWS.map((row) => (
                <tr key={row.key}>
                  <td style={{ position: 'sticky', left: 0, background: 'var(--surface)', fontWeight: 600 }} title={row.shortHint}>{row.label}</td>
                  {ROOM_TYPES.map((r) => {
                    const val = r.capabilities[row.key];
                    return (
                      <td key={r.id} style={{ textAlign: 'center' }}>
                        {val === 'Available' ? (
                          <span style={{ color: '#10b981', fontWeight: 700 }}><Check size={13} style={{ verticalAlign: -2 }} /> Yes</span>
                        ) : val === 'Unavailable' ? (
                          <span style={{ color: 'var(--dim)' }}><Minus size={13} /></span>
                        ) : (
                          <span style={{ color: val === 'Optional' || val === 'Configurable' ? '#f59e0b' : 'var(--text)', fontWeight: 600 }}>{val}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td style={{ position: 'sticky', left: 0, background: 'var(--surface)', fontWeight: 700 }}>Select</td>
                {ROOM_TYPES.map((r) => (
                  <td key={r.id} style={{ textAlign: 'center' }}>
                    <button type="button" className="btn sm primary" onClick={() => onSelect(r.id)}>Choose</button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
);

// ============================================================
// 4. DETERMINISTIC SMART ROOM RECOMMENDER WIZARD
// ============================================================
export const RoomRecommenderModal: React.FC<{
  onClose: () => void;
  onSelect: (id: RoomTypeId) => void;
  onOpenCompare: () => void;
}> = ({ onClose, onSelect, onOpenCompare }) => {
  const [count, setCount] = useState<'one' | 'multiple'>('multiple');
  const [purpose, setPurpose] = useState<RecPurpose>('placement');
  const [features, setFeatures] = useState<CapKey[]>(['multipleQuestions', 'autoSubmit']);
  const [showResult, setShowResult] = useState(false);

  const result = useMemo(
    () => recommendRoom({ count, purpose, requiredFeatures: features }),
    [count, purpose, features]
  );

  const toggleFeat = (k: CapKey) => {
    setFeatures((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
  };

  return (
    <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" aria-label="Smart room recommendation wizard" onClick={onClose}>
      <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="vz2-modal-head">
          <div>
            <h3 style={{ margin: 0, fontSize: 18, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <HelpCircle size={18} color="var(--accent)" /> Help Me Choose a Room
            </h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
              Deterministic matching — zero API calls, no real room created.
            </p>
          </div>
          <button type="button" className="btn sm" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <div className="vz2-modal-body">
          {!showResult ? (
            <>
              <div>
                <strong style={{ fontSize: 13 }}>1. How many candidates will participate?</strong>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button type="button" className={`btn sm ${count === 'one' ? 'primary' : ''}`} onClick={() => setCount('one')}>One Candidate</button>
                  <button type="button" className={`btn sm ${count === 'multiple' ? 'primary' : ''}`} onClick={() => setCount('multiple')}>Multiple Candidates</button>
                </div>
              </div>
              <div>
                <strong style={{ fontSize: 13 }}>2. What are you planning to conduct?</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {(
                    [
                      ['interview', 'Technical interview'],
                      ['assessment', 'Coding assessment'],
                      ['exam', 'College examination'],
                      ['placement', 'Placement drive'],
                      ['teaching', 'Teaching session'],
                      ['competition', 'Coding competition'],
                    ] as Array<[RecPurpose, string]>
                  ).map(([id, lbl]) => (
                    <button key={id} type="button" className={`filter-chip ${purpose === id ? 'active' : ''}`} onClick={() => setPurpose(id)}>
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <strong style={{ fontSize: 13 }}>3. Which features do you require?</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {REC_FEATURES.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`filter-chip ${features.includes(f.key) ? 'active' : ''}`}
                      onClick={() => toggleFeat(f.key)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="vz2-card" style={{ padding: 16, borderColor: result.recommended.accent }}>
                <span className="lang-pill" style={{ background: `${result.recommended.accent}22`, color: result.recommended.accent, borderColor: `${result.recommended.accent}55` }}>
                  <Sparkles size={11} /> Recommended Room
                </span>
                <h3 style={{ margin: '8px 0 4px', fontSize: 20 }}>{result.recommended.name}</h3>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>{result.reason}</p>
              </div>
              {result.supported.length > 0 && (
                <div style={{ fontSize: 12.5, color: '#10b981' }}>
                  <CheckCircle2 size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
                  <strong>Supported:</strong> {result.supported.join(', ')}
                </div>
              )}
              {result.unsupported.length > 0 && (
                <div className="vz2-mycode-alert warn">
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                  <span><strong>Not supported by this room:</strong> {result.unsupported.join(', ')}</span>
                </div>
              )}
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                <strong>Alternatives:</strong> {result.alternatives.map((a) => a.name).join(' · ')}
              </div>
            </div>
          )}
        </div>
        <div className="vz2-modal-foot">
          {showResult ? (
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn sm" onClick={() => setShowResult(false)}>Change Requirements</button>
                <button type="button" className="btn sm" onClick={onOpenCompare}>Compare Alternatives</button>
              </div>
              <button type="button" className="btn primary sm" onClick={() => onSelect(result.recommended.id)}>
                Continue with {result.recommended.name} <ArrowRight size={13} />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn sm" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary sm" onClick={() => setShowResult(true)}>
                Get Recommendation <ArrowRight size={13} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
