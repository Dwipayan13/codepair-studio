import type { Language } from './types.js';

export type AssessmentStatus = 'draft' | 'lobby' | 'starting' | 'active' | 'ended' | 'cancelled';

export type QuestionAttemptStatus =
    | 'pending'
    | 'active'
    | 'submitted'
    | 'skipped'
    | 'timed_out';

export type ParticipantStatus =
    | 'lobby'
    | 'active'
    | 'locked'
    | 'completed';

export type ResultsVisibility = 'full_leaderboard' | 'anonymous' | 'personal_only' | 'hidden';

export interface AssessmentQuestionConfig {
    id: string;
    problemId: string;
    title: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    timeLimitMin: number;
    marks: number;
}

export interface AssessmentSettings {
    allowedLanguages: Language[];
    allowSkip: boolean;
    strictSequential: boolean;
    transferUnusedTime: boolean;
    negativeMarkingPct: number;
    passingPct: number;
    requireApproval: boolean;
    requireFullscreen: boolean;
    monitorVisibility: boolean;
    lockOnFullscreenExit: boolean;
    allowAiHints: boolean;
    allowLateJoin: boolean;
    autoStart?: boolean;
    timezone?: string;
    joiningDeadlineAt?: string | null;
    resultsVisibility: ResultsVisibility;
    autoReleaseResults?: boolean;
    resultsReleased: boolean;
    maxCandidates: number;
    hasPassword: boolean;
    expiresInHours?: number;
}

export interface AssessmentPublicInfo {
    id: string;
    code: string;
    title: string;
    companyName: string;
    roundName: string;
    description: string;
    instructorName: string;
    instructions: string;
    status: AssessmentStatus;
    countdownEndsAt: number | null;
    startedAt: number | null;
    endedAt: number | null;
    serverNow: number;
    totalMaxDurationMin: number;
    totalMarks: number;
    questionCount: number;
    questions?: AssessmentQuestionConfig[];
    settings: AssessmentSettings;
    scheduledStartAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export type EvaluationStatus = 'not_evaluated' | 'pending_eval' | 'evaluated' | 'failed';

export interface QuestionAttemptRecord {
    questionId: string;
    problemId: string;
    title: string;
    marks: number;
    timeLimitSec: number;
    status: QuestionAttemptStatus;
    language: Language;
    code: string;
    drafts: Record<string, string>;
    startedAt: number | null;
    deadlineAt: number | null;
    submittedAt: number | null;
    timeSpentSec: number;
    runCount: number;
    passedCount: number;
    totalCount: number;
    marksAwarded: number;
    evaluationStatus?: EvaluationStatus;
    evaluatedFromCode?: string | null;
    lastOutput?: import('./types.js').RunOutput | null;
    lastOutputCode?: string | null;
    aiFeedback: string | null;
    aiApproved: boolean;
    hostFeedback: string;
    manualOverrideMarks: number | null;
}

export interface AssessmentParticipantPublic {
    id: string;
    assessmentId: string;
    displayName: string;
    email: string;
    ready: boolean;
    approved: boolean;
    online: boolean;
    fullscreen: boolean;
    status: ParticipantStatus;
    lockReason: string | null;
    alertCount: number;
    currentQuestionIndex: number;
    currentQuestionTitle: string;
    currentQuestionDeadlineAt: number | null;
    currentQuestionRemainingSec: number;
    completedCount: number;
    manuallySubmittedCount: number;
    skippedCount: number;
    timedOutCount: number;
    solvedCount: number;
    partiallySolvedCount: number;
    pendingEvalCount: number;
    totalScore: number;
    maxScore: number;
    percentage: number;
    totalTimeSpentSec: number;
    unreadFromCandidate: number;
    joinedAt: string;
    completedAt: string | null;
    attempts?: QuestionAttemptRecord[];
}

export interface LobbyEntry {
    id: string;
    displayName: string;
    ready: boolean;
    approved: boolean;
    online: boolean;
    fullscreen: boolean;
    status: ParticipantStatus;
    joinedAt: string;
}

export interface LeaderboardEntry {
    rank: number;
    participantId: string;
    displayName: string;
    isCurrentUser?: boolean;
    questionMarks: number[];
    totalScore: number;
    maxScore: number;
    percentage: number;
    solvedCount: number;
    totalTimeSpentSec: number;
    passed: boolean;
    status: ParticipantStatus;
}

export interface AssessmentPrivateMessage {
    id: string;
    assessmentId: string;
    participantId: string;
    senderRole: 'host' | 'candidate';
    senderName: string;
    text: string;
    createdAt: string;
}

export interface AssessmentTemplate {
    id: string;
    ownerUserId: string;
    name: string;
    companyName: string;
    roundName: string;
    description: string;
    instructions: string;
    questions: AssessmentQuestionConfig[];
    settings: AssessmentSettings;
    createdAt: string;
}

export const DEFAULT_ASSESSMENT_SETTINGS: AssessmentSettings = {
    allowedLanguages: ['javascript', 'python', 'java'],
    allowSkip: true,
    strictSequential: true,
    transferUnusedTime: false,
    negativeMarkingPct: 0,
    passingPct: 60,
    requireApproval: false,
    requireFullscreen: false,
    monitorVisibility: true,
    lockOnFullscreenExit: false,
    allowAiHints: false,
    allowLateJoin: false,
    resultsVisibility: 'full_leaderboard',
    autoReleaseResults: true,
    resultsReleased: false,
    maxCandidates: 50,
    hasPassword: false,
};

