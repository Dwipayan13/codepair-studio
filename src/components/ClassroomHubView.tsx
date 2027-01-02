import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import {
  CLASSROOM_MODE_META,
  type ClassroomPublicInfo,
  type ClassroomSummaryStats,
} from '../../shared/classroomTypes';
import type { UserProfile } from '../../shared/types';
import type { RoomCreationPrefill } from '../data/roomCapabilities';
import type { ThemeMode } from '../App';
import { ClassroomCreateWizard } from './ClassroomCreateWizard';
import { ConfirmDialog } from './ConfirmDialog';
import { ThemeToggle } from './ThemeToggle';

type OwnedClassroom = ClassroomPublicInfo & { stats: ClassroomSummaryStats };

export function getClassroomHostKey(code: string): string | null {
  try {
    return localStorage.getItem(`codepair:cls-host:${code.toUpperCase()}`);
  } catch {
    return null;
  }
}

export function setClassroomHostKey(code: string, hostKey: string): void {
  try {
    localStorage.setItem(`codepair:cls-host:${code.toUpperCase()}`, hostKey);
  } catch {
    // ignore
  }
}

export function getAllClassroomHostKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('codepair:cls-host:')) {
        const val = localStorage.getItem(k);
        if (val) out[k.slice('codepair:cls-host:'.length)] = val;
      }
    }
  } catch {
    // ignore
  }
  return out;
}

interface ClassroomHubViewProps {
  user: UserProfile | null;
  theme: ThemeMode;
  prefill?: RoomCreationPrefill | null;
  onClearPrefill?: () => void;
  onCycleTheme: () => void;
  onBack: () => void;
  onOpenHost: (code: string) => void;
  onOpenCandidate: (code: string) => void;
}

export const ClassroomHubView: React.FC<ClassroomHubViewProps> = ({
  user,
  theme,
  prefill,
  onClearPrefill,
  onCycleTheme,
  onBack,
  onOpenHost,
  onOpenCandidate,
}) => {
  const [creating, setCreating] = useState(Boolean(prefill));
  const [activePrefill, setActivePrefill] = useState<RoomCreationPrefill | null>(prefill ?? null);
  const [classrooms, setClassrooms] = useState<OwnedClassroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<OwnedClassroom | null>(null);

  const loadList = () => {
    setLoading(true);
    fetch('/api/classrooms', {
      credentials: 'include',
      headers: { 'x-classroom-host-keys': JSON.stringify(getAllClassroomHostKeys()) },
    })
      .then((r) => (r.ok ? r.json() : { classrooms: [] }))
      .then((d) => setClassrooms(d.classrooms ?? []))
      .catch(() => setClassrooms([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (prefill) {
      setActivePrefill(prefill);
      setCreating(true);
      onClearPrefill?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  useEffect(() => {
    loadList();
  }, [user?.id]);

  if (creating) {
    return (
      <ClassroomCreateWizard
        user={user}
        theme={theme}
        prefill={activePrefill}
        onCycleTheme={onCycleTheme}
        onBack={() => {
          setCreating(false);
          setActivePrefill(null);
          loadList();
        }}
        onCreated={(code, hostKey) => {
          setClassroomHostKey(code, hostKey);
          onOpenHost(code);
        }}
      />
    );
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const hostKey = getClassroomHostKey(deleteTarget.code) ?? '';
    await fetch(`/api/classrooms/${deleteTarget.code}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: hostKey ? { 'x-host-key': hostKey } : undefined,
    });
    setDeleteTarget(null);
    loadList();
  };

  return (
    <div className="cls-shell">
      <header className="cls-topbar">
        <div className="cls-topbar-left">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          <ShieldCheck size={18} style={{ color: 'var(--accent)' }} />
          <strong>CodePair Classroom</strong>
          <span className="lang-pill">Multi-Candidate Exams</span>
        </div>
        <div className="cls-topbar-right">
          <button type="button" className="btn primary sm" onClick={() => setCreating(true)}>
            <Plus size={14} /> Create Classroom / Exam
          </button>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </header>

      <main className="cls-main">
        <section className="hero-grid" style={{ alignItems: 'stretch' }}>
          <div className="dual-hub-card" style={{ padding: 22 }}>
            <h2 style={{ margin: 0 }}>Host Multi-Candidate Examinations</h2>
            <p className="solo-launch-desc">
              Create classrooms, assessments, proctored fullscreen exams, teaching labs, or coding contests.
              Every student receives their own completely independent private workspace — switch between students live without refreshing.
            </p>
            <div>
              <button type="button" className="btn primary lg" onClick={() => setCreating(true)}>
                <Plus size={16} /> Launch Creation Wizard
              </button>
            </div>
          </div>

          <form
            className="dual-hub-card"
            style={{ padding: 22, justifyContent: 'center' }}
            onSubmit={(e) => {
              e.preventDefault();
              const clean = joinCode.trim().toUpperCase();
              if (clean) onOpenCandidate(clean);
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={16} style={{ color: 'var(--accent)' }} />
              <h3 style={{ margin: 0 }}>Join a Classroom Exam</h3>
            </div>
            <p className="solo-launch-desc">
              Enter your classroom invitation code (e.g. <code>CLS4X9P</code>) to enter the waiting room.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input mono"
                style={{ flex: 1 }}
                placeholder="Classroom code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={12}
              />
              <button type="submit" className="btn primary">
                Join <ArrowRight size={14} />
              </button>
            </div>
          </form>
        </section>

        <section>
          <div className="section-head">
            <h2>Your Classrooms &amp; Examinations</h2>
            <p>
              {user
                ? `Showing classrooms owned by ${user.name}.`
                : 'Showing classrooms created from this browser. Sign in to sync across devices.'}
            </p>
          </div>
          <div className="history-card">
            {loading ? (
              <div className="history-empty">Loading classrooms...</div>
            ) : classrooms.length === 0 ? (
              <div className="history-empty">
                No classrooms yet. Click <strong>Create Classroom / Exam</strong> to set up your first assessment.
              </div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Examination</th>
                      <th>Mode</th>
                      <th>Questions</th>
                      <th>Candidates</th>
                      <th>Submitted</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {classrooms.map((c) => (
                      <tr key={c.id} onClick={() => onOpenHost(c.code)}>
                        <td><span className="cls-code-badge">{c.code}</span></td>
                        <td>
                          <div className="cell-title">{c.title}</div>
                          <div className="cell-sub">{c.subject || c.institution || `${c.durationMin}m`}</div>
                        </td>
                        <td><span className="lang-pill">{CLASSROOM_MODE_META[c.mode]?.label ?? c.mode}</span></td>
                        <td className="mono">{c.questionCount}</td>
                        <td className="mono">{c.stats.totalJoined}</td>
                        <td className="mono">{c.stats.submitted}</td>
                        <td><span className={`cls-status-pill ${c.status}`}>{c.status}</span></td>
                        <td>
                          <button
                            type="button"
                            className="icon-pill danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(c);
                            }}
                            title="Delete classroom"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Classroom?"
        message={`This permanently removes classroom ${deleteTarget?.code ?? ''} and all candidate workspaces, chat logs, and activity records.`}
        confirmLabel="Delete Classroom"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
