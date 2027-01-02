// Pure validation, invitation parsing, recent-session & demo helpers for Join Interview (Phase 10).

export type ResolvedSessionKind = 'room' | 'assessment' | 'classroom';
export type ResolvedSessionStatus = 'scheduled' | 'lobby' | 'live' | 'completed' | 'cancelled' | 'expired';

export interface ResolvedSessionPreview {
  kind: ResolvedSessionKind;
  code: string;
  title: string;
  sessionTypeLabel: string;
  organization: string | null;
  hostName: string;
  status: ResolvedSessionStatus;
  scheduledStartAt: string | null;
  durationMin: number;
  questionCount: number;
  allowedLanguages: string[];
  requiresPassword: boolean;
  requiresFullscreen: boolean;
  requiresApproval: boolean;
  lateJoinAllowed: boolean;
  isDemo: boolean;
  targetRoute: string;
}

export interface JoinValidationErrors {
  code?: string;
  displayName?: string;
}

/**
 * Validates room/exam code and display name strictly without modifying case-sensitive tokens
 * or silently truncating valid invitation codes.
 */
export function validateJoinForm(
  rawCode: string,
  rawName: string,
  requireName = false
): { valid: boolean; cleanCode: string; cleanName: string; errors: JoinValidationErrors } {
  const cleanCode = rawCode.trim();
  const cleanName = rawName.trim();
  const errors: JoinValidationErrors = {};

  if (!cleanCode) {
    errors.code = 'Please enter your interview or exam code.';
  } else if (cleanCode.length < 3) {
    errors.code = 'Code looks too short. Please check the invitation from your interviewer.';
  }

  if (requireName && !cleanName) {
    errors.displayName = 'Please enter your display name.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    cleanCode,
    cleanName,
    errors,
  };
}

const TRUSTED_HOSTS = new Set([
  'codepair-studio.onrender.com',
  'localhost',
  '127.0.0.1',
]);

/**
 * Safely parses either a raw code OR a pasted CodePair Studio invitation URL.
 * Rejects arbitrary external origins and ALWAYS strips `/host` so a candidate link
 * can never escalate into a host route!
 */
export function parseInvitationInput(
  raw: string,
  currentOrigin?: string
): { ok: true; code: string; kindHint?: ResolvedSessionKind } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter your interview or exam code or paste an invitation link.' };
  }

  // Detect URL input
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('#/')) {
    let hashPart = '';
    if (trimmed.startsWith('#/')) {
      hashPart = trimmed;
    } else {
      try {
        const u = new URL(trimmed);
        const curHost = currentOrigin ? new URL(currentOrigin).hostname : '';
        if (!TRUSTED_HOSTS.has(u.hostname) && u.hostname !== curHost) {
          return {
            ok: false,
            error: 'Untrusted invitation URL. Please paste a valid CodePair Studio invitation link or enter the code manually.',
          };
        }
        hashPart = u.hash || u.pathname;
        // Support query ?code= on /join or root
        const qCode = u.searchParams.get('code');
        if (!hashPart && qCode) {
          return { ok: true, code: qCode.trim() };
        }
      } catch {
        return { ok: false, error: 'Malformed invitation link. Please check the URL or enter the code manually.' };
      }
    }

    // Defensive: strip /host suffix so pasted host links stay candidate-safe
    const cleanHash = hashPart.replace(/\/host(?:[/?#]|$)/i, '');
    const roomMatch = cleanHash.match(/\/room\/([A-Za-z0-9_-]+)/);
    if (roomMatch) return { ok: true, code: roomMatch[1], kindHint: 'room' };

    const asmMatch = cleanHash.match(/\/assessments\/([A-Za-z0-9_-]+)/);
    if (asmMatch) return { ok: true, code: asmMatch[1], kindHint: 'assessment' };

    const clsMatch = cleanHash.match(/\/classroom\/([A-Za-z0-9_-]+)/);
    if (clsMatch) return { ok: true, code: clsMatch[1], kindHint: 'classroom' };

    const joinMatch = cleanHash.match(/\/join\?(.*)/);
    if (joinMatch) {
      const p = new URLSearchParams(joinMatch[1]);
      const c = p.get('code')?.trim();
      if (c) return { ok: true, code: c };
    }

    return { ok: false, error: 'This link does not match a supported CodePair Studio interview, assessment, or classroom route.' };
  }

  // Raw code path (preserve characters; trim whitespace only)
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Invalid code format. Enter letters, numbers, hyphens, or underscores only (3–40 characters).',
    };
  }
  return { ok: true, code: trimmed };
}

export function getStatusBadgeMeta(status: ResolvedSessionStatus): { label: string; color: string } {
  switch (status) {
    case 'live':
      return { label: 'Live Now', color: '#10b981' };
    case 'lobby':
      return { label: 'Lobby Open', color: '#6366f1' };
    case 'scheduled':
      return { label: 'Scheduled', color: '#06b6d4' };
    case 'completed':
      return { label: 'Completed', color: 'var(--muted)' };
    case 'cancelled':
      return { label: 'Cancelled', color: '#f43f5e' };
    case 'expired':
      return { label: 'Expired', color: '#f59e0b' };
  }
}

export interface RecentJoinedSession {
  code: string;
  kind: ResolvedSessionKind;
  title: string;
  sessionTypeLabel: string;
  displayName: string;
  lastJoinedAt: string;
  targetRoute: string;
}

const RECENT_JOIN_KEY = 'codepair:join-recent-v1';

export function loadRecentJoinedSessions(): RecentJoinedSession[] {
  try {
    const raw = localStorage.getItem(RECENT_JOIN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as RecentJoinedSession[]) : [];
  } catch {
    return [];
  }
}

export function recordRecentJoinedSession(item: RecentJoinedSession): RecentJoinedSession[] {
  const next = [item, ...loadRecentJoinedSessions().filter((x) => x.code !== item.code)].slice(0, 12);
  try {
    localStorage.setItem(RECENT_JOIN_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
  return next;
}

export function clearRecentJoinedSession(code: string): RecentJoinedSession[] {
  const next = loadRecentJoinedSessions().filter((x) => x.code !== code);
  try {
    localStorage.setItem(RECENT_JOIN_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
  return next;
}

export const DEMO_INTERVIEW_PREVIEW: ResolvedSessionPreview = {
  kind: 'assessment',
  code: 'DEMO-PREVIEW',
  title: 'Demo Coding Assessment (Practice Walkthrough)',
  sessionTypeLabel: 'DEMO ONLY — NOT A REAL INTERVIEW',
  organization: 'CodePair Studio Demo',
  hostName: 'Demo Host',
  status: 'lobby',
  scheduledStartAt: null,
  durationMin: 15,
  questionCount: 1,
  allowedLanguages: ['javascript', 'python'],
  requiresPassword: false,
  requiresFullscreen: false,
  requiresApproval: false,
  lateJoinAllowed: true,
  isDemo: true,
  targetRoute: '#/join',
};
