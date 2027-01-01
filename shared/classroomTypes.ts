import type { Language } from './types.js';

export type ClassroomMode =
  | 'one_to_one'
  | 'classroom_assessment'
  | 'proctored_exam'
  | 'teaching_classroom'
  | 'coding_contest';

export type StrictnessMode = 'practice' | 'standard' | 'strict' | 'custom';

export type ClassroomStatus = 'draft' | 'waiting' | 'active' | 'paused' | 'ended';

export type CandidateExamStatus =
  | 'waiting'
  | 'approved'
  | 'coding'
  | 'locked'
  | 'submitted_manual'
  | 'submitted_auto'
  | 'removed';

export type ActivityEventType =
  | 'joined'
  | 'approved'
  | 'started'
  | 'fullscreen_entered'
  | 'fullscreen_exited'
  | 'page_hidden'
  | 'page_visible'
  | 'focus_lost'
  | 'focus_restored'
  | 'clipboard_attempt'
  | 'page_refreshed'
  | 'disconnected'
  | 'reconnected'
  | 'duplicate_session'
  | 'workspace_locked'
  | 'workspace_unlocked'
  | 'unlock_requested'
  | 'help_requested'
  | 'extra_time_granted'
  | 'question_submitted'
  | 'exam_submitted_manual'
  | 'exam_submitted_auto'
  | 'host_note';

export type AlertPriority = 'info' | 'attention' | 'high';

export type LockPolicy = 'record_only' | 'warn' | 'require_fullscreen' | 'lock_workspace';

export interface ClassroomRules {
  strictness: StrictnessMode;
  requireFullscreen: boolean;
  monitorVisibility: boolean;
  lockOnFullscreenExit: boolean;
  lockOnPageHidden: boolean;
  lockPolicy: LockPolicy;
  graceSeconds: number;
  allowClipboard: boolean;
  allowAiHints: boolean;
  allowCustomInput: boolean;
  allowWhiteboard: boolean;
  allowChat: boolean;
  allowGuestJoin: boolean;
  requireApproval: boolean;
  randomizeQuestionOrder: boolean;
  allowedLanguages: Language[];
  submissionLimitPerQuestion: number; // 0 = unlimited
  pauseTimerWhenLocked: boolean;
  showLeaderboard: boolean;
}

export interface ClassroomQuestion {
  problemId: string;
  marks: number;
  orderIndex: number;
  customTitle?: string;
}

export interface ClassroomRecord {
  id: string;
  code: string;
  ownerUserId: string | null;
  hostKeyHash: string;
  mode: ClassroomMode;
  title: string;
  classroomName: string;
  description: string;
  institution: string;
  department: string;
  batch: string;
  subject: string;
  instructorName: string;
  instructions: string;
  scheduledStartAt: string | null;
  durationMin: number;
  remainingSec: number;
  timerRunning: boolean;
  timerUpdatedAt: number;
  serverNow?: number;
  deadlineAt?: number | null;
  maxCandidates: number;
  hasPassword: boolean;
  expiresAt: string | null;
  status: ClassroomStatus;
  questions: ClassroomQuestion[];
  rules: ClassroomRules;
  createdAt: string;
  updatedAt: string;
}

export interface ClassroomPublicInfo {
  id: string;
  code: string;
  mode: ClassroomMode;
  title: string;
  classroomName: string;
  description: string;
  institution: string;
  department: string;
  batch: string;
  subject: string;
  instructorName: string;
  instructions: string;
  scheduledStartAt: string | null;
  durationMin: number;
  remainingSec: number;
  timerRunning: boolean;
  timerUpdatedAt: number;
  serverNow?: number;
  deadlineAt?: number | null;
  maxCandidates: number;
  hasPassword: boolean;
  expiresAt: string | null;
  status: ClassroomStatus;
  questionCount: number;
  questions: ClassroomQuestion[];
  rules: ClassroomRules;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateTestSummary {
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  status: 'passed' | 'failed' | 'error' | 'not_run';
  errorMessage?: string;
  updatedAt: string;
}

export interface ClassroomCandidate {
  id: string;
  classroomId: string;
  userId: string | null;
  displayName: string;
  rollNumber: string;
  registrationId: string;
  email: string;
  status: CandidateExamStatus;
  online: boolean;
  fullscreen: boolean;
  compatibilityOk: boolean;
  rulesAcknowledged: boolean;
  currentQuestionId: string;
  questionOrder: string[];
  markedForReview: string[];
  language: Language;
  drafts: Record<string, string>; // key = `${problemId}:${language}`
  submittedQuestions: Record<
    string,
    {
      code: string;
      language: Language;
      passedCount: number;
      totalCount: number;
      marksAwarded: number;
      submittedAt: string;
    }
  >;
  testSummaries: Record<string, CandidateTestSummary>;
  extraTimeSec: number;
  lockReason: string | null;
  lockedAt: string | null;
  unlockRequestMessage: string | null;
  alertCount: number;
  unreadFromCandidate: number;
  manualMarks: number | null;
  evaluationNotes: string;
  candidateFeedback: string;
  evaluationStatus: 'pending' | 'in_review' | 'completed';
  cursorLine: number;
  cursorCol: number;
  joinedAt: string;
  approvedAt: string | null;
  lastActiveAt: string;
  submittedAt: string | null;
  submissionType: 'manual' | 'auto' | null;
  totalScore: number;
  maxScore: number;
}

export interface ClassroomActivityEvent {
  id: string;
  classroomId: string;
  candidateId: string;
  candidateName: string;
  rollNumber: string;
  eventType: ActivityEventType;
  priority: AlertPriority;
  summary: string;
  details: string;
  remainingSec: number;
  resolved: boolean;
  resolutionNote: string;
  createdAt: string;
}

export interface ClassroomPrivateMessage {
  id: string;
  classroomId: string;
  candidateId: string;
  senderRole: 'host' | 'candidate';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface ClassroomAnnouncement {
  id: string;
  classroomId: string;
  audience: 'all' | 'waiting' | 'active' | 'not_submitted' | 'locked';
  kind: 'info' | 'instruction' | 'correction' | 'reminder' | 'emergency';
  text: string;
  senderName: string;
  pinned: boolean;
  createdAt: string;
}

export interface ClassroomHelpRequest {
  id: string;
  classroomId: string;
  candidateId: string;
  candidateName: string;
  rollNumber: string;
  category:
    | 'question'
    | 'clarification'
    | 'execution'
    | 'connection'
    | 'technical'
    | 'locked'
    | 'accessibility';
  message: string;
  status: 'open' | 'acknowledged' | 'resolved';
  resolutionNote: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SimilarityPair {
  problemId: string;
  candidateAId: string;
  candidateAName: string;
  candidateARoll: string;
  candidateBId: string;
  candidateBName: string;
  candidateBRoll: string;
  language: Language;
  similarityPct: number;
  note: string;
}

export interface ClassroomSummaryStats {
  totalJoined: number;
  online: number;
  offline: number;
  waiting: number;
  fullscreenReady: number;
  coding: number;
  locked: number;
  alertsOpen: number;
  helpOpen: number;
  submitted: number;
  pendingEvaluation: number;
}

export const DEFAULT_CLASSROOM_RULES: Record<ClassroomMode, ClassroomRules> = {
  one_to_one: {
    strictness: 'practice',
    requireFullscreen: false,
    monitorVisibility: false,
    lockOnFullscreenExit: false,
    lockOnPageHidden: false,
    lockPolicy: 'record_only',
    graceSeconds: 10,
    allowClipboard: true,
    allowAiHints: true,
    allowCustomInput: true,
    allowWhiteboard: true,
    allowChat: true,
    allowGuestJoin: true,
    requireApproval: false,
    randomizeQuestionOrder: false,
    allowedLanguages: ['javascript', 'python', 'java'],
    submissionLimitPerQuestion: 0,
    pauseTimerWhenLocked: false,
    showLeaderboard: false,
  },
  classroom_assessment: {
    strictness: 'standard',
    requireFullscreen: false,
    monitorVisibility: true,
    lockOnFullscreenExit: false,
    lockOnPageHidden: false,
    lockPolicy: 'warn',
    graceSeconds: 10,
    allowClipboard: true,
    allowAiHints: false,
    allowCustomInput: true,
    allowWhiteboard: false,
    allowChat: true,
    allowGuestJoin: true,
    requireApproval: true,
    randomizeQuestionOrder: false,
    allowedLanguages: ['javascript', 'python', 'java'],
    submissionLimitPerQuestion: 0,
    pauseTimerWhenLocked: false,
    showLeaderboard: false,
  },
  proctored_exam: {
    strictness: 'strict',
    requireFullscreen: true,
    monitorVisibility: true,
    lockOnFullscreenExit: true,
    lockOnPageHidden: true,
    lockPolicy: 'lock_workspace',
    graceSeconds: 5,
    allowClipboard: false,
    allowAiHints: false,
    allowCustomInput: true,
    allowWhiteboard: false,
    allowChat: true,
    allowGuestJoin: true,
    requireApproval: true,
    randomizeQuestionOrder: true,
    allowedLanguages: ['javascript', 'python', 'java'],
    submissionLimitPerQuestion: 5,
    pauseTimerWhenLocked: false,
    showLeaderboard: false,
  },
  teaching_classroom: {
    strictness: 'practice',
    requireFullscreen: false,
    monitorVisibility: false,
    lockOnFullscreenExit: false,
    lockOnPageHidden: false,
    lockPolicy: 'record_only',
    graceSeconds: 15,
    allowClipboard: true,
    allowAiHints: true,
    allowCustomInput: true,
    allowWhiteboard: true,
    allowChat: true,
    allowGuestJoin: true,
    requireApproval: false,
    randomizeQuestionOrder: false,
    allowedLanguages: ['javascript', 'python', 'java'],
    submissionLimitPerQuestion: 0,
    pauseTimerWhenLocked: false,
    showLeaderboard: false,
  },
  coding_contest: {
    strictness: 'standard',
    requireFullscreen: false,
    monitorVisibility: true,
    lockOnFullscreenExit: false,
    lockOnPageHidden: false,
    lockPolicy: 'warn',
    graceSeconds: 10,
    allowClipboard: true,
    allowAiHints: false,
    allowCustomInput: true,
    allowWhiteboard: false,
    allowChat: true,
    allowGuestJoin: true,
    requireApproval: false,
    randomizeQuestionOrder: false,
    allowedLanguages: ['javascript', 'python', 'java'],
    submissionLimitPerQuestion: 0,
    pauseTimerWhenLocked: false,
    showLeaderboard: true,
  },
};

export const CLASSROOM_MODE_META: Record<
  ClassroomMode,
  { label: string; badge: string; desc: string }
> = {
  one_to_one: {
    label: 'One-to-One Interview',
    badge: 'Classic',
    desc: 'Individual interview room with shared editor, whiteboard, and private scorecard.',
  },
  classroom_assessment: {
    label: 'Classroom Assessment',
    badge: 'Multi-Candidate',
    desc: 'Independent private workspaces for every student, central dashboard, shared timer & chat.',
  },
  proctored_exam: {
    label: 'Proctored Examination',
    badge: 'Strict Mode',
    desc: 'Mandatory fullscreen, real activity monitoring, automatic workspace locking & recovery.',
  },
  teaching_classroom: {
    label: 'Teaching Classroom',
    badge: 'Live Lab',
    desc: 'Instructor-led demos, individual student practice, doubts queue & live feedback.',
  },
  coding_contest: {
    label: 'Coding Contest',
    badge: 'Timed',
    desc: 'Multi-question timed competition with independent submissions and optional leaderboard.',
  },
};

export const EXAM_STATUS_META: Record<
  CandidateExamStatus,
  { label: string; color: string; bg: string }
> = {
  waiting: { label: 'Waiting', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
  approved: { label: 'Ready', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
  coding: { label: 'Coding', color: '#34d399', bg: 'rgba(16, 185, 129, 0.14)' },
  locked: { label: 'Locked', color: '#f87171', bg: 'rgba(239, 68, 68, 0.16)' },
  submitted_manual: { label: 'Submitted', color: '#a78bfa', bg: 'rgba(139, 92, 246, 0.16)' },
  submitted_auto: { label: 'Auto-Submitted', color: '#c4b5fd', bg: 'rgba(139, 92, 246, 0.12)' },
  removed: { label: 'Removed', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.14)' },
};
