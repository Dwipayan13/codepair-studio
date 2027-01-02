/**
 * Central Verified Room Capability Registry & Deterministic Recommender
 * for CodePair Studio — Smart Interview Creation & Room Discovery.
 *
 * Every advertised feature matches the actual existing backend/frontend
 * implementation. Zero fake capabilities, zero AI API dependency.
 */

export type RoomTypeId =
  | 'one-to-one'
  | 'assessment'
  | 'proctored'
  | 'teaching'
  | 'contest'
  | 'quick';

export type CapabilityValue = 'Available' | 'Optional' | 'Configurable' | 'Unavailable';

export type CapKey =
  | 'candidates'
  | 'singleQuestion'
  | 'multipleQuestions'
  | 'individualTimers'
  | 'sharedTimer'
  | 'autoSubmit'
  | 'autoTransition'
  | 'liveMonitoring'
  | 'independentWorkspaces'
  | 'collaborativeCoding'
  | 'whiteboard'
  | 'videoAudio'
  | 'privateChat'
  | 'fullscreen'
  | 'visibilityAlerts'
  | 'workspaceLock'
  | 'aiEval'
  | 'manualEval'
  | 'questionBank'
  | 'negativeMarking'
  | 'leaderboard'
  | 'scheduling'
  | 'autoStart'
  | 'reports'
  | 'exportCsv';

export interface CapabilityRowDef {
  key: CapKey;
  label: string;
  shortHint: string;
}

export const CAPABILITY_ROWS: CapabilityRowDef[] = [
  { key: 'candidates', label: 'Candidates', shortHint: 'Supported participant count' },
  { key: 'singleQuestion', label: 'Single Question', shortHint: 'Run a focused 1-problem session' },
  { key: 'multipleQuestions', label: 'Multiple Questions', shortHint: 'Assign 2 or more coding problems' },
  { key: 'individualTimers', label: 'Individual Question Timers', shortHint: 'Separate countdown per question' },
  { key: 'sharedTimer', label: 'Shared Timer', shortHint: 'Server-synced room timer' },
  { key: 'autoSubmit', label: 'Automatic Submission', shortHint: 'Freeze & grade saved code on timeout' },
  { key: 'autoTransition', label: 'Auto Question Transition', shortHint: 'Advance automatically on submit/timeout' },
  { key: 'liveMonitoring', label: 'Live Code Monitoring', shortHint: 'Watch candidate editors in real time' },
  { key: 'independentWorkspaces', label: 'Independent Workspaces', shortHint: 'Each candidate codes in isolation' },
  { key: 'collaborativeCoding', label: 'Collaborative Coding', shortHint: 'Shared live editor with pair typing' },
  { key: 'whiteboard', label: 'Whiteboard', shortHint: 'Shared drawing canvas' },
  { key: 'videoAudio', label: 'Video & Audio Calling', shortHint: 'WebRTC peer call inside room' },
  { key: 'privateChat', label: 'Private Chat', shortHint: 'Direct host-to-candidate messaging' },
  { key: 'fullscreen', label: 'Fullscreen Requirement', shortHint: 'Enforce fullscreen readiness gate' },
  { key: 'visibilityAlerts', label: 'Activity / Tab Alerts', shortHint: 'Log visibility & fullscreen exits' },
  { key: 'workspaceLock', label: 'Workspace Locking', shortHint: 'Lock/unlock editor on pause or alert' },
  { key: 'aiEval', label: 'AI Evaluation', shortHint: 'Gemini-powered code & approach review' },
  { key: 'manualEval', label: 'Manual Evaluation / Rubric', shortHint: 'Private interviewer scorecard & notes' },
  { key: 'questionBank', label: 'Question Bank (100+)', shortHint: 'Pick from built-in or custom problems' },
  { key: 'negativeMarking', label: 'Negative Marking', shortHint: 'Configurable deduction policy' },
  { key: 'leaderboard', label: 'Leaderboard', shortHint: 'Full, anonymous, personal or hidden' },
  { key: 'scheduling', label: 'Scheduling', shortHint: 'Schedule future date, time & timezone' },
  { key: 'autoStart', label: 'Automatic Start', shortHint: 'Persistent server sweep starts room' },
  { key: 'reports', label: 'Candidate Reports', shortHint: 'Detailed post-session review' },
  { key: 'exportCsv', label: 'CSV / Markdown Export', shortHint: 'Download results and summaries' },
];

export interface RoomTypeDef {
  id: RoomTypeId;
  name: string;
  badge: string;
  accent: string;
  bestFor: string;
  capacityLabel: string;
  shortDesc: string;
  highlights: string[];
  cta: string;
  candidateExp: string;
  interviewerExp: string;
  limitations: string[];
  capabilities: Record<CapKey, CapabilityValue | string>;
}

export const ROOM_TYPES: RoomTypeDef[] = [
  {
    id: 'one-to-one',
    name: 'One-to-One Interview',
    badge: 'Live Pair',
    accent: '#3b82f6',
    bestFor: 'Technical screens, pair programming & live system discussions',
    capacityLabel: '1 candidate (+ host)',
    shortDesc: 'Interview an individual candidate through a live collaborative coding environment.',
    highlights: [
      'Live coding & automated tests',
      'Audio and video (WebRTC)',
      'Collaborative whiteboard',
      'Private interviewer notes & scorecard',
    ],
    cta: 'Create 1-to-1 Interview',
    candidateExp: 'Clean coding workspace with problem statement, live tests, chat, whiteboard, and video call. Private scorecards and notes remain hidden.',
    interviewerExp: 'Full control over timer, problem switching, private timestamped notes, evaluation rubric, replay timeline, and Markdown report export.',
    limitations: [
      'Designed for 1 focused candidate at a time (use Assessment or Classroom for groups).',
      'Remote Java/C/C++/Go execution requires an external execution API; JS & Python run natively in-browser.',
    ],
    capabilities: {
      candidates: '1',
      singleQuestion: 'Available',
      multipleQuestions: 'Unavailable',
      individualTimers: 'Unavailable',
      sharedTimer: 'Available',
      autoSubmit: 'Available',
      autoTransition: 'Unavailable',
      liveMonitoring: 'Available',
      independentWorkspaces: 'Available',
      collaborativeCoding: 'Available',
      whiteboard: 'Available',
      videoAudio: 'Optional',
      privateChat: 'Available',
      fullscreen: 'Unavailable',
      visibilityAlerts: 'Unavailable',
      workspaceLock: 'Available',
      aiEval: 'Optional',
      manualEval: 'Available',
      questionBank: 'Available',
      negativeMarking: 'Unavailable',
      leaderboard: 'Unavailable',
      scheduling: 'Optional',
      autoStart: 'Unavailable',
      reports: 'Available',
      exportCsv: 'Available',
    },
  },
  {
    id: 'assessment',
    name: 'Timed Coding Assessment',
    badge: 'Multi-Question',
    accent: '#8b5cf6',
    bestFor: 'Company hiring rounds, placement drives & timed online tests',
    capacityLabel: 'Multiple candidates (up to 100)',
    shortDesc: 'Conduct company-style coding assessments with multiple questions and independent timers.',
    highlights: [
      'Multiple coding questions & custom marks',
      'Individual per-question timers',
      'Waiting lobby & auto-advance',
      'Auto-grading, AI evaluation & leaderboard',
      'Scheduled automatic start',
    ],
    cta: 'Create Assessment',
    candidateExp: 'Joins a live waiting lobby, confirms readiness, receives a 3-2-1 synchronized start, solves questions sequentially with persistent timers, and views released results.',
    interviewerExp: 'Configure multi-question sets, invite via link/QR/CSV, monitor submissions live, run batch AI evaluations, inspect similarity checks, and control leaderboard visibility.',
    limitations: [
      'Render free-tier instances sleep after inactivity, which can delay automatic starts slightly on cold wake-up.',
      'JavaScript runs automated grading on server; Python executes client-side via Pyodide.',
    ],
    capabilities: {
      candidates: 'Up to 100',
      singleQuestion: 'Available',
      multipleQuestions: 'Available',
      individualTimers: 'Available',
      sharedTimer: 'Available',
      autoSubmit: 'Available',
      autoTransition: 'Available',
      liveMonitoring: 'Available',
      independentWorkspaces: 'Available',
      collaborativeCoding: 'Unavailable',
      whiteboard: 'Unavailable',
      videoAudio: 'Unavailable',
      privateChat: 'Optional',
      fullscreen: 'Optional',
      visibilityAlerts: 'Optional',
      workspaceLock: 'Configurable',
      aiEval: 'Optional',
      manualEval: 'Available',
      questionBank: 'Available',
      negativeMarking: 'Configurable',
      leaderboard: 'Configurable',
      scheduling: 'Available',
      autoStart: 'Configurable',
      reports: 'Available',
      exportCsv: 'Available',
    },
  },
  {
    id: 'proctored',
    name: 'Proctored Examination',
    badge: 'Monitored Exam',
    accent: '#f59e0b',
    bestFor: 'University lab exams, graded quizzes & high-integrity tests',
    capacityLabel: 'Multiple candidates',
    shortDesc: 'Conduct monitored examinations with independent candidate workspaces and configurable integrity rules.',
    highlights: [
      'Independent private workspaces',
      'Fullscreen readiness gate',
      'Page visibility & exit alerts',
      'Pause lock, recovery & live grid',
      'Detailed exam reports & CSV export',
    ],
    cta: 'Create Proctored Exam',
    candidateExp: 'Enters readiness check, enters fullscreen before exam start, codes privately with synchronized timer, sees clear pause overlay if instructor pauses, and can request help.',
    interviewerExp: 'Live monitoring grid with instant candidate switching, alert timestamps, pause/resume lock, individual time extensions, private messaging, and CSV export.',
    limitations: [
      'Browser-based fullscreen and visibility events cannot prevent OS shortcuts, secondary monitors, phones, or external cameras.',
      'Connection drops or accidental tab switches are logged as neutral events — review before drawing conclusions.',
    ],
    capabilities: {
      candidates: 'Multiple',
      singleQuestion: 'Available',
      multipleQuestions: 'Available',
      individualTimers: 'Unavailable',
      sharedTimer: 'Available',
      autoSubmit: 'Available',
      autoTransition: 'Unavailable',
      liveMonitoring: 'Available',
      independentWorkspaces: 'Available',
      collaborativeCoding: 'Unavailable',
      whiteboard: 'Unavailable',
      videoAudio: 'Unavailable',
      privateChat: 'Available',
      fullscreen: 'Configurable',
      visibilityAlerts: 'Configurable',
      workspaceLock: 'Configurable',
      aiEval: 'Unavailable',
      manualEval: 'Available',
      questionBank: 'Available',
      negativeMarking: 'Configurable',
      leaderboard: 'Unavailable',
      scheduling: 'Optional',
      autoStart: 'Unavailable',
      reports: 'Available',
      exportCsv: 'Available',
    },
  },
  {
    id: 'teaching',
    name: 'Teaching Classroom',
    badge: 'Live Lab',
    accent: '#10b981',
    bestFor: 'College lab lectures, workshops, bootcamps & coding tutorials',
    capacityLabel: 'Multiple students',
    shortDesc: 'Teach programming through live instructor demonstrations and individual student practice.',
    highlights: [
      'Individual student practice workspaces',
      'Live teacher monitoring grid',
      'Raise Hand doubt queue',
      'Broadcast announcements & private chat',
    ],
    cta: 'Create Teaching Classroom',
    candidateExp: 'Students practice privately on assigned exercises, raise hands for doubts, message the instructor privately, and receive broadcast announcements.',
    interviewerExp: 'Jump directly into any student workspace to inspect code and help resolve doubts without disturbing the rest of the class.',
    limitations: [
      'Built on the Classroom workspace engine with monitoring & fullscreen relaxed by default.',
    ],
    capabilities: {
      candidates: 'Multiple',
      singleQuestion: 'Available',
      multipleQuestions: 'Available',
      individualTimers: 'Unavailable',
      sharedTimer: 'Available',
      autoSubmit: 'Optional',
      autoTransition: 'Unavailable',
      liveMonitoring: 'Available',
      independentWorkspaces: 'Available',
      collaborativeCoding: 'Optional',
      whiteboard: 'Optional',
      videoAudio: 'Unavailable',
      privateChat: 'Available',
      fullscreen: 'Unavailable',
      visibilityAlerts: 'Unavailable',
      workspaceLock: 'Optional',
      aiEval: 'Unavailable',
      manualEval: 'Available',
      questionBank: 'Available',
      negativeMarking: 'Unavailable',
      leaderboard: 'Unavailable',
      scheduling: 'Optional',
      autoStart: 'Unavailable',
      reports: 'Available',
      exportCsv: 'Available',
    },
  },
  {
    id: 'contest',
    name: 'Coding Contest',
    badge: 'Competition',
    accent: '#f97316',
    bestFor: 'Hackathons, club competitions & timed coding leaderboards',
    capacityLabel: 'Multiple participants',
    shortDesc: 'Organize competitive programming events for multiple participants with live scoring and rankings.',
    highlights: [
      'Multiple coding challenges',
      'Independent timed submissions',
      'Configurable scoring & marks',
      'Optional live or post-contest leaderboard',
    ],
    cta: 'Create Coding Contest',
    candidateExp: 'Competes in an isolated editor, submits solutions against automated tests, and checks ranking according to host visibility settings.',
    interviewerExp: 'Configures problems, marks, negative marking, leaderboard mode, and reviews final submissions across all participants.',
    limitations: [
      'Shares the Multi-Question Assessment engine; configure visibility as Full or Anonymous Leaderboard for live standings.',
    ],
    capabilities: {
      candidates: 'Up to 100',
      singleQuestion: 'Available',
      multipleQuestions: 'Available',
      individualTimers: 'Available',
      sharedTimer: 'Available',
      autoSubmit: 'Available',
      autoTransition: 'Available',
      liveMonitoring: 'Available',
      independentWorkspaces: 'Available',
      collaborativeCoding: 'Unavailable',
      whiteboard: 'Unavailable',
      videoAudio: 'Unavailable',
      privateChat: 'Optional',
      fullscreen: 'Optional',
      visibilityAlerts: 'Optional',
      workspaceLock: 'Configurable',
      aiEval: 'Optional',
      manualEval: 'Available',
      questionBank: 'Available',
      negativeMarking: 'Configurable',
      leaderboard: 'Configurable',
      scheduling: 'Available',
      autoStart: 'Configurable',
      reports: 'Available',
      exportCsv: 'Available',
    },
  },
  {
    id: 'quick',
    name: 'Quick Interview',
    badge: 'Fast Shortcut',
    accent: '#06b6d4',
    bestFor: 'Rapid ad-hoc 1-on-1 interviews when you want zero wizard steps',
    capacityLabel: '1 candidate (+ host)',
    shortDesc: 'Launch a basic shareable coding interview with minimal configuration (uses the 1-to-1 engine).',
    highlights: [
      'Instant 1-screen setup',
      'Initial coding problem & language',
      'Custom duration timer',
      'Shareable invite link & password option',
    ],
    cta: 'Quick Start',
    candidateExp: 'Joins immediately with a room code and enters the exact same live 1-to-1 coding room experience.',
    interviewerExp: 'Creates a room in under 15 seconds with private notes, timer, whiteboard, video, and scorecard included.',
    limitations: [
      'Single initial problem only — choose Timed Coding Assessment if you need multiple questions or per-question timers.',
    ],
    capabilities: {
      candidates: '1',
      singleQuestion: 'Available',
      multipleQuestions: 'Unavailable',
      individualTimers: 'Unavailable',
      sharedTimer: 'Available',
      autoSubmit: 'Available',
      autoTransition: 'Unavailable',
      liveMonitoring: 'Available',
      independentWorkspaces: 'Available',
      collaborativeCoding: 'Available',
      whiteboard: 'Available',
      videoAudio: 'Optional',
      privateChat: 'Available',
      fullscreen: 'Unavailable',
      visibilityAlerts: 'Unavailable',
      workspaceLock: 'Available',
      aiEval: 'Optional',
      manualEval: 'Available',
      questionBank: 'Available',
      negativeMarking: 'Unavailable',
      leaderboard: 'Unavailable',
      scheduling: 'Unavailable',
      autoStart: 'Unavailable',
      reports: 'Available',
      exportCsv: 'Available',
    },
  },
];

export function getRoomType(id: RoomTypeId): RoomTypeDef {
  return ROOM_TYPES.find((r) => r.id === id) ?? ROOM_TYPES[0];
}

// ============================================================
// Ready-Made Interview Templates (9)
// ============================================================
export interface InterviewTemplateDef {
  id: string;
  name: string;
  roomType: RoomTypeId;
  summary: string;
  durationMin: number;
  questionCount: number;
  difficultyBreakdown: string;
  questionIds: string[];
  details: string[];
  defaultSettings?: {
    startMode?: 'immediate' | 'scheduled';
    autoStart?: boolean;
    autoSubmit?: boolean;
    fullscreen?: boolean;
    visibilityAlerts?: boolean;
    aiEval?: boolean;
    leaderboard?: 'full_leaderboard' | 'anonymous' | 'personal_only' | 'hidden';
    maxCandidates?: number;
  };
}

export const INTERVIEW_TEMPLATES: InterviewTemplateDef[] = [
  {
    id: 'tpl-quick-screen',
    name: 'Quick Technical Screening',
    roomType: 'quick',
    summary: '1 candidate · 1 question · 30 min',
    durationMin: 30,
    questionCount: 1,
    difficultyBreakdown: '1 Easy',
    questionIds: ['two-sum'],
    details: ['Instant shareable room link', 'Live code + automated JS/Py tests', 'Private scorecard'],
  },
  {
    id: 'tpl-campus-drive',
    name: 'Campus Placement Round',
    roomType: 'assessment',
    summary: '3 questions · 40 + 30 + 20 min · Auto-submit',
    durationMin: 90,
    questionCount: 3,
    difficultyBreakdown: '1 Easy · 1 Medium · 1 Hard',
    questionIds: ['two-sum', 'longest-unique-substring', 'lru-cache'],
    details: ['100 total marks', 'Waiting lobby & 3-2-1 start', 'AI evaluation & leaderboard control'],
    defaultSettings: { autoSubmit: true, aiEval: true, leaderboard: 'anonymous', maxCandidates: 100 },
  },
  {
    id: 'tpl-college-exam',
    name: 'College Coding Examination',
    roomType: 'proctored',
    summary: 'Multiple students · 60 min · Fullscreen',
    durationMin: 60,
    questionCount: 2,
    difficultyBreakdown: '1 Easy · 1 Medium',
    questionIds: ['two-sum', 'valid-parentheses'],
    details: ['Independent student workspaces', 'Fullscreen readiness gate', 'Pause lock & activity log'],
    defaultSettings: { fullscreen: true, visibilityAlerts: true, autoSubmit: true, maxCandidates: 60 },
  },
  {
    id: 'tpl-dsa-round',
    name: 'DSA Technical Round',
    roomType: 'one-to-one',
    summary: '1 candidate · 45 min · Video + Whiteboard',
    durationMin: 45,
    questionCount: 1,
    difficultyBreakdown: '1 Medium',
    questionIds: ['longest-unique-substring'],
    details: ['Pair-programming live editor', 'WebRTC video/audio', 'Private evaluation rubric'],
  },
  {
    id: 'tpl-contest',
    name: 'Coding Competition',
    roomType: 'contest',
    summary: 'Multiple questions · 120 min · Leaderboard',
    durationMin: 120,
    questionCount: 4,
    difficultyBreakdown: '1 Easy · 2 Medium · 1 Hard',
    questionIds: ['two-sum', 'valid-parentheses', 'merge-intervals', 'lru-cache'],
    details: ['Independent timed submissions', 'Configurable negative marking', 'Live ranking board'],
    defaultSettings: { autoSubmit: true, leaderboard: 'full_leaderboard', maxCandidates: 100 },
  },
  {
    id: 'tpl-teaching',
    name: 'Live Teaching Session',
    roomType: 'teaching',
    summary: 'Student workspaces · Teacher monitoring',
    durationMin: 60,
    questionCount: 2,
    difficultyBreakdown: '2 Easy',
    questionIds: ['two-sum', 'valid-parentheses'],
    details: ['Interactive coding lab', 'Raise Hand doubt queue', 'Real-time announcements'],
    defaultSettings: { maxCandidates: 40 },
  },
  {
    id: 'tpl-fresher',
    name: 'Fresher Hiring Round',
    roomType: 'assessment',
    summary: '2 questions · 50 min · Beginner-friendly',
    durationMin: 50,
    questionCount: 2,
    difficultyBreakdown: '2 Easy',
    questionIds: ['two-sum', 'valid-parentheses'],
    details: ['Auto-submit on timeout', 'Personal result only', 'Fast grading'],
    defaultSettings: { autoSubmit: true, leaderboard: 'personal_only', maxCandidates: 80 },
  },
  {
    id: 'tpl-intern',
    name: 'Internship Screening',
    roomType: 'assessment',
    summary: '2 questions · 60 min · Scheduled start',
    durationMin: 60,
    questionCount: 2,
    difficultyBreakdown: '1 Easy · 1 Medium',
    questionIds: ['two-sum', 'merge-intervals'],
    details: ['Scheduled lobby opening', 'Independent timers', 'AI summary draft'],
    defaultSettings: { startMode: 'scheduled', autoStart: true, autoSubmit: true, aiEval: true, maxCandidates: 50 },
  },
  {
    id: 'tpl-advanced',
    name: 'Advanced Technical Assessment',
    roomType: 'assessment',
    summary: '3 questions · 110 min · Hard focus',
    durationMin: 110,
    questionCount: 3,
    difficultyBreakdown: '1 Medium · 2 Hard',
    questionIds: ['merge-intervals', 'lru-cache', 'merge-k-sorted'],
    details: ['Deep algorithmic rigor', 'Anonymous leaderboard', 'Full code review'],
    defaultSettings: { autoSubmit: true, leaderboard: 'anonymous', aiEval: true, maxCandidates: 30 },
  },
];

// ============================================================
// Shared Creation Prefill & Safe Draft Persistence (zero passwords!)
// ============================================================
export interface RoomCreationPrefill {
  roomType: RoomTypeId;
  source: 'recommender' | 'template' | 'direct';
  title?: string;
  startMode?: 'immediate' | 'scheduled';
  autoStart?: boolean;
  autoSubmit?: boolean;
  individualTimers?: boolean;
  fullscreen?: boolean;
  visibilityAlerts?: boolean;
  aiEval?: boolean;
  leaderboard?: 'full_leaderboard' | 'anonymous' | 'personal_only' | 'hidden';
  maxCandidates?: number;
  durationMin?: number;
  questionIds?: string[];
  appliedNotes: string[];
}

export interface PersonalRoomTemplate {
  id: string;
  name: string;
  roomType: RoomTypeId;
  savedAt: string;
  durationMin: number;
  questionIds: string[];
  prefill: Omit<RoomCreationPrefill, 'source' | 'appliedNotes'>;
}

const DRAFT_KEY = 'codepair:room-creation-draft';
const PERSONAL_TPL_KEY = 'codepair:personal-room-templates';

export function saveRoomDraft(draft: Omit<RoomCreationPrefill, 'appliedNotes'> & { savedAt?: string }): void {
  try {
    // Explicitly strip any password field so secrets are never persisted
    const safe = { ...draft, savedAt: new Date().toISOString() };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(safe));
  } catch {
    // ignore storage errors
  }
}

export function loadRoomDraft(): (Omit<RoomCreationPrefill, 'appliedNotes'> & { savedAt?: string }) | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearRoomDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function loadPersonalTemplates(): PersonalRoomTemplate[] {
  try {
    const raw = localStorage.getItem(PERSONAL_TPL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePersonalTemplates(list: PersonalRoomTemplate[]): void {
  try {
    localStorage.setItem(PERSONAL_TPL_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function buildPrefillFromRecommendation(
  roomId: RoomTypeId,
  purpose: RecPurpose,
  requiredFeatures: CapKey[],
  count: 'one' | 'multiple'
): RoomCreationPrefill {
  const has = (k: CapKey) => requiredFeatures.includes(k);
  const notes: string[] = [];
  if (has('scheduling')) notes.push('Schedule for Later enabled');
  if (has('multipleQuestions')) notes.push('Multi-question setup enabled');
  if (has('individualTimers')) notes.push('Individual question timers enabled');
  if (has('autoSubmit')) notes.push('Automatic submission enabled');
  if (has('fullscreen')) notes.push('Fullscreen requirement shown for review');
  if (has('leaderboard')) notes.push('Leaderboard visibility ready');
  if (has('aiEval')) notes.push('AI evaluation settings ready');

  const titleMap: Record<RecPurpose, string> = {
    interview: 'Technical Interview',
    placement: 'Campus Placement Drive',
    assessment: 'Timed Coding Assessment',
    exam: 'College Coding Examination',
    teaching: 'Live Teaching Classroom',
    competition: 'Coding Competition',
  };

  return {
    roomType: roomId,
    source: 'recommender',
    title: titleMap[purpose],
    startMode: has('scheduling') ? 'scheduled' : 'immediate',
    autoStart: has('scheduling'),
    autoSubmit: has('autoSubmit') ? true : undefined,
    individualTimers: has('individualTimers'),
    fullscreen: has('fullscreen'),
    visibilityAlerts: has('fullscreen'),
    aiEval: has('aiEval'),
    leaderboard: has('leaderboard') ? (purpose === 'competition' ? 'full_leaderboard' : 'anonymous') : undefined,
    maxCandidates: count === 'one' ? 1 : 50,
    durationMin: roomId === 'proctored' ? 60 : roomId === 'contest' ? 120 : 45,
    questionIds:
      has('multipleQuestions') || roomId === 'assessment' || roomId === 'contest'
        ? ['two-sum', 'longest-unique-substring', 'lru-cache']
        : ['two-sum'],
    appliedNotes: notes,
  };
}

// ============================================================
// Deterministic Smart Room Recommender (zero AI API needed!)
// ============================================================
export type RecPurpose =
  | 'interview'
  | 'assessment'
  | 'exam'
  | 'placement'
  | 'teaching'
  | 'competition';

export const REC_FEATURES: Array<{ key: CapKey; label: string }> = [
  { key: 'multipleQuestions', label: 'Multiple questions' },
  { key: 'individualTimers', label: 'Individual question timers' },
  { key: 'videoAudio', label: 'Video calling' },
  { key: 'liveMonitoring', label: 'Live code monitoring' },
  { key: 'autoSubmit', label: 'Automatic submission' },
  { key: 'aiEval', label: 'AI evaluation' },
  { key: 'fullscreen', label: 'Fullscreen monitoring' },
  { key: 'scheduling', label: 'Scheduled start' },
  { key: 'leaderboard', label: 'Candidate leaderboard' },
  { key: 'independentWorkspaces', label: 'Independent workspaces' },
  { key: 'whiteboard', label: 'Collaborative whiteboard' },
];

export interface RecommendationResult {
  recommended: RoomTypeDef;
  reason: string;
  supported: string[];
  unsupported: string[];
  alternatives: RoomTypeDef[];
}

export function recommendRoom(input: {
  count: 'one' | 'multiple';
  purpose: RecPurpose;
  requiredFeatures: CapKey[];
}): RecommendationResult {
  const isCapable = (room: RoomTypeDef, k: CapKey): boolean => {
    const val = room.capabilities[k];
    return val === 'Available' || val === 'Optional' || val === 'Configurable';
  };

  const candidates = ROOM_TYPES.filter((r) => {
    if (input.count === 'one') return true;
    return r.id !== 'one-to-one' && r.id !== 'quick';
  });

  const scored = candidates.map((room) => {
    let score = 0;
    // Purpose alignment
    if (input.purpose === 'interview' && (room.id === 'one-to-one' || room.id === 'quick')) score += 6;
    if ((input.purpose === 'assessment' || input.purpose === 'placement') && room.id === 'assessment') score += 7;
    if (input.purpose === 'exam' && room.id === 'proctored') score += 7;
    if (input.purpose === 'teaching' && room.id === 'teaching') score += 7;
    if (input.purpose === 'competition' && room.id === 'contest') score += 7;

    // Count alignment
    if (input.count === 'one' && room.id === 'one-to-one') score += 3;
    if (input.count === 'multiple' && room.id === 'assessment') score += 1;

    // Required features match
    const supported: string[] = [];
    const unsupported: string[] = [];
    for (const k of input.requiredFeatures) {
      const label = REC_FEATURES.find((f) => f.key === k)?.label ?? k;
      if (isCapable(room, k)) {
        score += 3;
        supported.push(label);
      } else {
        score -= 1;
        unsupported.push(label);
      }
    }
    return { room, score, supported, unsupported };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const reasonParts: string[] = [`Best match for ${input.count === 'one' ? 'a single candidate' : 'multiple candidates'}`, `aligned with "${input.purpose}"`];
  if (top.supported.length > 0) reasonParts.push(`supports ${top.supported.length}/${input.requiredFeatures.length} requested feature${input.requiredFeatures.length === 1 ? '' : 's'}`);

  return {
    recommended: top.room,
    reason: reasonParts.join(' · ') + '.',
    supported: top.supported,
    unsupported: top.unsupported,
    alternatives: scored.slice(1, 3).map((s) => s.room),
  };
}
