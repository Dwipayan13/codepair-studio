import React, { useState } from 'react';
import { Eye, EyeOff, LogOut, User, X } from 'lucide-react';
import type { AuthRole, UserProfile } from '../../shared/types';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  user: UserProfile | null;
  onClose: () => void;
  onAuthChange: (user: UserProfile | null) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  user,
  onClose,
  onAuthChange,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [role, setRole] = useState<AuthRole>(user?.role ?? 'candidate');
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { email, password, name, role }
          : { email, password, rememberMe };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onAuthChange(data.user);
      onClose();
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update profile.');
        return;
      }
      onAuthChange(data.user);
      setNotice('Profile saved.');
    } catch {
      setError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      onAuthChange(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card auth-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span className="modal-icon">
              <User size={17} />
            </span>
            <h3>
              {user
                ? 'Your Account'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Sign In to CodePair Studio'}
            </h3>
          </div>
          <button type="button" className="icon-pill" onClick={onClose} aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>

        {user ? (
          <form onSubmit={saveProfile} className="auth-form">
            <div className="auth-meta">
              <strong>{user.email}</strong>
              <span className="lang-pill">{user.role}</span>
            </div>
            <label className="field">
              <span>Display Name</span>
              <input
                type="text"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Preferred Workspace</span>
              <select
                className="input"
                value={role}
                onChange={(e) => setRole(e.target.value as AuthRole)}
              >
                <option value="candidate">Candidate (Recommended for students)</option>
                <option value="interviewer">Interviewer</option>
                <option value="both">Both (Candidate &amp; Interviewer)</option>
              </select>
            </label>
            {error && <div className="form-error">{error}</div>}
            {notice && <div className="form-success">{notice}</div>}
            <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn danger-outline" onClick={logout} disabled={busy}>
                <LogOut size={14} /> Sign Out
              </button>
              <button type="submit" className="btn primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitAuth} className="auth-form">
            <div className="auth-tabs">
              <button
                type="button"
                className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
              >
                Get Started
              </button>
            </div>

            {mode === 'register' && (
              <>
                <label className="field">
                  <span>Full Name</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </label>
                <div className="field">
                  <span>How would you like to use CodePair Studio?</span>
                  <div className="role-choice-grid">
                    {(
                      [
                        {
                          id: 'candidate' as AuthRole,
                          title: 'Candidate (Recommended)',
                          desc: 'Practice coding solo, prepare for placements, attend interviews & get AI mentoring.',
                        },
                        {
                          id: 'interviewer' as AuthRole,
                          title: 'Interviewer',
                          desc: 'Conduct live technical interviews, create custom problems & evaluate candidates.',
                        },
                        {
                          id: 'both' as AuthRole,
                          title: 'Both',
                          desc: 'Practice independently and also conduct interviews — switch anytime.',
                        },
                      ]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`role-choice-card ${role === opt.id ? 'active' : ''}`}
                        onClick={() => setRole(opt.id)}
                      >
                        <strong>{opt.title}</strong>
                        <span>{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                className="input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  style={{ flex: 1 }}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={mode === 'register' ? 8 : 1}
                  required
                />
                <button
                  type="button"
                  className="btn sm"
                  style={{ height: 38, padding: '0 10px', flexShrink: 0 }}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span style={{ fontSize: 12 }}>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
            </label>

            {mode === 'login' && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Keep me signed in (14 days)</span>
              </label>
            )}

            {error && <div className="form-error">{error}</div>}

            <button type="submit" className="btn primary lg" disabled={busy}>
              {busy ? 'Please wait...' : mode === 'register' ? 'Create Account' : 'Sign In'}
            </button>

            <p className="auth-footnote">
              Accounts use salted `scrypt` password hashing and `HttpOnly` session cookies. You can also continue joining rooms as a guest.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
