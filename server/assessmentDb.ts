import crypto from 'node:crypto';
import type { Database } from 'sql.js';
import {
    AssessmentParticipantPublic,
    AssessmentPrivateMessage,
    AssessmentPublicInfo,
    AssessmentQuestionConfig,
    AssessmentSettings,
    AssessmentStatus,
    AssessmentTemplate,
    DEFAULT_ASSESSMENT_SETTINGS,
    LeaderboardEntry,
    LobbyEntry,
    ParticipantStatus,
    QuestionAttemptRecord,
} from '../shared/assessmentTypes.js';
import { findProblem } from '../shared/problems.js';
import type { Language } from '../shared/types.js';
import { hashPassword } from './auth.js';
import { db } from './db.js';

function raw(): Database {
    return db.getRawDb();
}

function parseJson<T>(v: unknown, fallback: T): T {
    if (typeof v !== 'string' || !v) return fallback;
    try {
        return JSON.parse(v) as T;
    } catch {
        return fallback;
    }
}

function genCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'ASM';
    for (let i = 0; i < 4; i++) out += chars[crypto.randomInt(chars.length)];
    return out;
}

export interface InternalAssessment {
    id: string;
    code: string;
    ownerUserId: string | null;
    hostKeyHash: string;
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
    questions: AssessmentQuestionConfig[];
    settings: AssessmentSettings;
    passwordHash: string | null;
    scheduledStartAt: string | null;
    expiresAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export function initAssessmentSchema(): void {
    raw().run(`
    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      owner_user_id TEXT,
      host_key_hash TEXT NOT NULL,
      title TEXT NOT NULL,
      company_name TEXT NOT NULL DEFAULT '',
      round_name TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      instructor_name TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'lobby',
      countdown_ends_at INTEGER,
      started_at INTEGER,
      ended_at INTEGER,
      questions_json TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      password_hash TEXT,
      scheduled_start_at TEXT,
      expires_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_templates (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      company_name TEXT NOT NULL DEFAULT '',
      round_name TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      instructions TEXT NOT NULL DEFAULT '',
      questions_json TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_participants (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL,
      user_id TEXT,
      token_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      ready INTEGER NOT NULL DEFAULT 0,
      approved INTEGER NOT NULL DEFAULT 1,
      fullscreen INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'lobby',
      lock_reason TEXT,
      alert_count INTEGER NOT NULL DEFAULT 0,
      current_question_index INTEGER NOT NULL DEFAULT 0,
      attempts_json TEXT NOT NULL DEFAULT '[]',
      joined_at TEXT NOT NULL,
      completed_at TEXT,
      FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_asmt_part_room ON assessment_participants(assessment_id);

    CREATE TABLE IF NOT EXISTS assessment_messages (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      text TEXT NOT NULL,
      read_by_host INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assessment_audit_logs (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL,
      participant_id TEXT,
      event_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
    db.flush();
}

export function normalizeQuestions(input: unknown): AssessmentQuestionConfig[] {
    const arr = Array.isArray(input) ? input : [];
    if (arr.length === 0) {
        const p = findProblem('two-sum');
        return [{ id: 'q1', problemId: p.id, title: p.title, difficulty: p.difficulty, timeLimitMin: 40, marks: 30 }];
    }
    return arr.slice(0, 15).map((item, i) => {
        const obj = (item ?? {}) as Record<string, unknown>;
        const p = findProblem(String(obj.problemId ?? 'two-sum'));
        return {
            id: typeof obj.id === 'string' && obj.id ? obj.id : `q${i + 1}`,
            problemId: p.id,
            title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 100) : p.title,
            difficulty: p.difficulty,
            timeLimitMin: Math.max(1, Math.min(180, Math.round(Number(obj.timeLimitMin) || p.timeLimitMin || 30))),
            marks: Math.max(1, Math.min(200, Math.round(Number(obj.marks) || 20))),
        };
    });
}

function rowToAssessment(r: unknown[]): InternalAssessment {
    const settings = {
        ...DEFAULT_ASSESSMENT_SETTINGS,
        ...parseJson<Partial<AssessmentSettings>>(r[15], {}),
    };
    settings.hasPassword = Boolean(r[16]);
    return {
        id: String(r[0]),
        code: String(r[1]),
        ownerUserId: r[2] ? String(r[2]) : null,
        hostKeyHash: String(r[3]),
        title: String(r[4]),
        companyName: String(r[5] ?? ''),
        roundName: String(r[6] ?? ''),
        description: String(r[7] ?? ''),
        instructorName: String(r[8]),
        instructions: String(r[9] ?? ''),
        status: String(r[10]) as AssessmentStatus,
        countdownEndsAt: r[11] !== null && r[11] !== undefined ? Number(r[11]) : null,
        startedAt: r[12] !== null && r[12] !== undefined ? Number(r[12]) : null,
        endedAt: r[13] !== null && r[13] !== undefined ? Number(r[13]) : null,
        questions: parseJson<AssessmentQuestionConfig[]>(r[14], []),
        settings,
        passwordHash: r[16] ? String(r[16]) : null,
        scheduledStartAt: r[17] ? String(r[17]) : null,
        expiresAt: r[18] ? String(r[18]) : null,
        createdAt: String(r[19]),
        updatedAt: String(r[20]),
    };
}

export function toPublicAssessment(
    a: InternalAssessment,
    includeQuestions: boolean
): AssessmentPublicInfo {
    const totalMaxDurationMin = a.questions.reduce((acc, q) => acc + q.timeLimitMin, 0);
    const totalMarks = a.questions.reduce((acc, q) => acc + q.marks, 0);
    return {
        id: a.id,
        code: a.code,
        title: a.title,
        companyName: a.companyName,
        roundName: a.roundName,
        description: a.description,
        instructorName: a.instructorName,
        instructions: a.instructions,
        status: a.status,
        countdownEndsAt: a.countdownEndsAt,
        startedAt: a.startedAt,
        endedAt: a.endedAt,
        serverNow: Date.now(),
        totalMaxDurationMin,
        totalMarks,
        questionCount: a.questions.length,
        questions: includeQuestions ? a.questions : undefined,
        settings: a.settings,
        scheduledStartAt: a.scheduledStartAt,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
    };
}

export function createAssessment(input: {
    ownerUserId: string | null;
    title: string;
    companyName?: string;
    roundName?: string;
    description?: string;
    instructorName: string;
    instructions?: string;
    questions: unknown;
    settings?: Partial<AssessmentSettings>;
    password?: string;
    scheduledStartAt?: string | null;
}): { assessment: InternalAssessment; hostKey: string } {
    const id = `asm-${crypto.randomBytes(6).toString('hex')}`;
    let code = genCode();
    for (let i = 0; i < 8; i++) {
        if (!getAssessmentByCode(code)) break;
        code = genCode();
    }
    const hostKey = crypto.randomBytes(20).toString('hex');
    const hostKeyHash = crypto.createHash('sha256').update(hostKey).digest('hex');
    const questions = normalizeQuestions(input.questions);
    const settings: AssessmentSettings = {
        ...DEFAULT_ASSESSMENT_SETTINGS,
        ...(input.settings ?? {}),
        hasPassword: Boolean(input.password?.trim()),
        resultsReleased: false,
    };
    const passwordHash = input.password?.trim() ? hashPassword(input.password.trim()) : null;
    const expiresAt =
        settings.expiresInHours && settings.expiresInHours > 0
            ? new Date(Date.now() + settings.expiresInHours * 3600_000).toISOString()
            : null;
    const now = new Date().toISOString();

    raw().run(
        `INSERT INTO assessments (
      id, code, owner_user_id, host_key_hash, title, company_name, round_name, description,
      instructor_name, instructions, status, questions_json, settings_json, password_hash,
      scheduled_start_at, expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'lobby', ?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            code,
            input.ownerUserId,
            hostKeyHash,
            input.title.trim().slice(0, 120) || 'Timed Coding Assessment',
            (input.companyName ?? '').trim().slice(0, 100),
            (input.roundName ?? '').trim().slice(0, 80),
            (input.description ?? '').trim().slice(0, 600),
            input.instructorName.trim().slice(0, 80) || 'Interviewer',
            (input.instructions ?? '').trim().slice(0, 2000),
            JSON.stringify(questions),
            JSON.stringify(settings),
            passwordHash,
            input.scheduledStartAt ?? null,
            expiresAt,
            now,
            now,
        ]
    );
    db.flush();
    return { assessment: getAssessmentByCode(code)!, hostKey };
}

export function getAssessmentByCode(code: string): InternalAssessment | null {
    const stmt = raw().prepare(
        `SELECT id, code, owner_user_id, host_key_hash, title, company_name, round_name, description,
            instructor_name, instructions, status, countdown_ends_at, started_at, ended_at,
            questions_json, settings_json, password_hash, scheduled_start_at, expires_at,
            created_at, updated_at
     FROM assessments WHERE UPPER(code) = UPPER(?) OR id = ? LIMIT 1`
    );
    stmt.bind([code.trim(), code.trim()]);
    if (!stmt.step()) {
        stmt.free();
        return null;
    }
    const r = stmt.get();
    stmt.free();
    return rowToAssessment(r);
}

export function updateAssessment(
    id: string,
    patch: Partial<{
        title: string;
        status: AssessmentStatus;
        countdownEndsAt: number | null;
        startedAt: number | null;
        endedAt: number | null;
        questions: AssessmentQuestionConfig[];
        settings: AssessmentSettings;
    }>
): InternalAssessment | null {
    const cur = getAssessmentByCode(id);
    if (!cur) return null;
    const now = new Date().toISOString();
    raw().run(
        `UPDATE assessments SET
      title = ?, status = ?, countdown_ends_at = ?, started_at = ?, ended_at = ?,
      questions_json = ?, settings_json = ?, updated_at = ?
     WHERE id = ?`,
        [
            patch.title ?? cur.title,
            patch.status ?? cur.status,
            patch.countdownEndsAt !== undefined ? patch.countdownEndsAt : cur.countdownEndsAt,
            patch.startedAt !== undefined ? patch.startedAt : cur.startedAt,
            patch.endedAt !== undefined ? patch.endedAt : cur.endedAt,
            JSON.stringify(patch.questions ?? cur.questions),
            JSON.stringify(patch.settings ?? cur.settings),
            now,
            cur.id,
        ]
    );
    db.flush();
    return getAssessmentByCode(cur.id);
}

export function deleteAssessment(id: string): void {
    raw().run('DELETE FROM assessment_messages WHERE assessment_id = ?', [id]);
    raw().run('DELETE FROM assessment_participants WHERE assessment_id = ?', [id]);
    raw().run('DELETE FROM assessment_audit_logs WHERE assessment_id = ?', [id]);
    raw().run('DELETE FROM assessments WHERE id = ? OR UPPER(code) = UPPER(?)', [id, id]);
    db.flush();
}

export function listAssessmentsForOwner(
    ownerUserId: string | null,
    hostKeys: Record<string, string>
): Array<AssessmentPublicInfo & { participantCount: number; completedCount: number }> {
    const stmt = raw().prepare(
        `SELECT id, code, owner_user_id, host_key_hash, title, company_name, round_name, description,
            instructor_name, instructions, status, countdown_ends_at, started_at, ended_at,
            questions_json, settings_json, password_hash, scheduled_start_at, expires_at,
            created_at, updated_at
     FROM assessments ORDER BY updated_at DESC LIMIT 80`
    );
    const out: Array<AssessmentPublicInfo & { participantCount: number; completedCount: number }> = [];
    while (stmt.step()) {
        const a = rowToAssessment(stmt.get());
        const byUser = Boolean(ownerUserId && a.ownerUserId === ownerUserId);
        const k = hostKeys[a.code.toUpperCase()];
        const byKey = Boolean(k) && crypto.createHash('sha256').update(k).digest('hex') === a.hostKeyHash;
        if (byUser || byKey) {
            const parts = listParticipantRows(a.id);
            out.push({
                ...toPublicAssessment(a, true),
                participantCount: parts.length,
                completedCount: parts.filter((p) => p.status === 'completed').length,
            });
        }
    }
    stmt.free();
    return out;
}

export function listAssessmentsForCandidate(userId: string) {
    const stmt = raw().prepare(
        `SELECT p.assessment_id, p.status, p.completed_at, a.code, a.title, a.company_name,
            a.status as a_status, a.questions_json, p.attempts_json
     FROM assessment_participants p
     JOIN assessments a ON a.id = p.assessment_id
     WHERE p.user_id = ?
     ORDER BY p.joined_at DESC LIMIT 50`
    );
    stmt.bind([userId]);
    const out: Array<{
        code: string;
        title: string;
        companyName: string;
        status: ParticipantStatus;
        assessmentStatus: AssessmentStatus;
        totalScore: number;
        maxScore: number;
        completedAt: string | null;
    }> = [];
    while (stmt.step()) {
        const r = stmt.get();
        const qs = parseJson<AssessmentQuestionConfig[]>(r[7], []);
        const atts = parseJson<QuestionAttemptRecord[]>(r[8], []);
        const maxScore = qs.reduce((s, q) => s + q.marks, 0);
        const totalScore = Math.round(
            atts.reduce((s, at) => s + (at.manualOverrideMarks ?? at.marksAwarded ?? 0), 0) * 100
        ) / 100;
        out.push({
            code: String(r[3]),
            title: String(r[4]),
            companyName: String(r[5] ?? ''),
            status: String(r[1]) as ParticipantStatus,
            assessmentStatus: String(r[6]) as AssessmentStatus,
            totalScore,
            maxScore,
            completedAt: r[2] ? String(r[2]) : null,
        });
    }
    stmt.free();
    return out;
}

export function saveTemplate(input: {
    ownerUserId: string;
    name: string;
    companyName?: string;
    roundName?: string;
    description?: string;
    instructions?: string;
    questions: unknown;
    settings?: Partial<AssessmentSettings>;
}): AssessmentTemplate {
    const id = `tpl-${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const questions = normalizeQuestions(input.questions);
    const settings = { ...DEFAULT_ASSESSMENT_SETTINGS, ...(input.settings ?? {}) };
    raw().run(
        `INSERT INTO assessment_templates (
      id, owner_user_id, name, company_name, round_name, description, instructions, questions_json, settings_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            input.ownerUserId,
            input.name.trim().slice(0, 100) || 'Assessment Template',
            (input.companyName ?? '').trim().slice(0, 100),
            (input.roundName ?? '').trim().slice(0, 80),
            (input.description ?? '').trim().slice(0, 500),
            (input.instructions ?? '').trim().slice(0, 2000),
            JSON.stringify(questions),
            JSON.stringify(settings),
            now,
        ]
    );
    db.flush();
    return {
        id,
        ownerUserId: input.ownerUserId,
        name: input.name,
        companyName: input.companyName ?? '',
        roundName: input.roundName ?? '',
        description: input.description ?? '',
        instructions: input.instructions ?? '',
        questions,
        settings,
        createdAt: now,
    };
}

export function listTemplates(ownerUserId: string): AssessmentTemplate[] {
    const stmt = raw().prepare(
        `SELECT id, owner_user_id, name, company_name, round_name, description, instructions, questions_json, settings_json, created_at
     FROM assessment_templates WHERE owner_user_id = ? ORDER BY created_at DESC LIMIT 40`
    );
    stmt.bind([ownerUserId]);
    const out: AssessmentTemplate[] = [];
    while (stmt.step()) {
        const r = stmt.get();
        out.push({
            id: String(r[0]),
            ownerUserId: String(r[1]),
            name: String(r[2]),
            companyName: String(r[3] ?? ''),
            roundName: String(r[4] ?? ''),
            description: String(r[5] ?? ''),
            instructions: String(r[6] ?? ''),
            questions: parseJson<AssessmentQuestionConfig[]>(r[7], []),
            settings: { ...DEFAULT_ASSESSMENT_SETTINGS, ...parseJson<Partial<AssessmentSettings>>(r[8], {}) },
            createdAt: String(r[9]),
        });
    }
    stmt.free();
    return out;
}

export interface InternalParticipant {
    id: string;
    assessmentId: string;
    userId: string | null;
    tokenHash: string;
    displayName: string;
    email: string;
    ready: boolean;
    approved: boolean;
    fullscreen: boolean;
    status: ParticipantStatus;
    lockReason: string | null;
    alertCount: number;
    currentQuestionIndex: number;
    attempts: QuestionAttemptRecord[];
    joinedAt: string;
    completedAt: string | null;
}

function rowToParticipant(r: unknown[]): InternalParticipant {
    return {
        id: String(r[0]),
        assessmentId: String(r[1]),
        userId: r[2] ? String(r[2]) : null,
        tokenHash: String(r[3]),
        displayName: String(r[4]),
        email: String(r[5] ?? ''),
        ready: Number(r[6]) === 1,
        approved: Number(r[7]) === 1,
        fullscreen: Number(r[8]) === 1,
        status: String(r[9]) as ParticipantStatus,
        lockReason: r[10] ? String(r[10]) : null,
        alertCount: Number(r[11] ?? 0),
        currentQuestionIndex: Number(r[12] ?? 0),
        attempts: parseJson<QuestionAttemptRecord[]>(r[13], []),
        joinedAt: String(r[14]),
        completedAt: r[15] ? String(r[15]) : null,
    };
}

const PART_SELECT = `
  id, assessment_id, user_id, token_hash, display_name, email, ready, approved, fullscreen,
  status, lock_reason, alert_count, current_question_index, attempts_json, joined_at, completed_at
`;

export function listParticipantRows(assessmentId: string): InternalParticipant[] {
    const stmt = raw().prepare(
        `SELECT ${PART_SELECT} FROM assessment_participants WHERE assessment_id = ? ORDER BY joined_at ASC`
    );
    stmt.bind([assessmentId]);
    const out: InternalParticipant[] = [];
    while (stmt.step()) out.push(rowToParticipant(stmt.get()));
    stmt.free();
    return out;
}

export function getParticipantById(assessmentId: string, participantId: string): InternalParticipant | null {
    const stmt = raw().prepare(
        `SELECT ${PART_SELECT} FROM assessment_participants WHERE assessment_id = ? AND id = ? LIMIT 1`
    );
    stmt.bind([assessmentId, participantId]);
    if (!stmt.step()) {
        stmt.free();
        return null;
    }
    const r = stmt.get();
    stmt.free();
    return rowToParticipant(r);
}

export function getParticipantByToken(assessmentId: string, token: string): InternalParticipant | null {
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const stmt = raw().prepare(
        `SELECT ${PART_SELECT} FROM assessment_participants WHERE assessment_id = ? AND token_hash = ? LIMIT 1`
    );
    stmt.bind([assessmentId, hash]);
    if (!stmt.step()) {
        stmt.free();
        return null;
    }
    const r = stmt.get();
    stmt.free();
    return rowToParticipant(r);
}

export function registerOrRestoreParticipant(input: {
    assessment: InternalAssessment;
    existingToken?: string | null;
    userId?: string | null;
    displayName: string;
    email?: string;
}): { participant: InternalParticipant; token: string; restored: boolean } {
    if (input.existingToken) {
        const existing = getParticipantByToken(input.assessment.id, input.existingToken);
        if (existing) {
            return { participant: existing, token: input.existingToken, restored: true };
        }
    }
    const id = `ap-${crypto.randomBytes(6).toString('hex')}`;
    const token = crypto.randomBytes(20).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const now = new Date().toISOString();
    const approved = input.assessment.settings.requireApproval ? 0 : 1;

    raw().run(
        `INSERT INTO assessment_participants (
      id, assessment_id, user_id, token_hash, display_name, email, ready, approved,
      fullscreen, status, alert_count, current_question_index, attempts_json, joined_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0, 'lobby', 0, 0, '[]', ?)`,
        [id, input.assessment.id, input.userId ?? null, tokenHash, input.displayName.trim().slice(0, 80) || 'Candidate', input.email ?? '', approved, now]
    );
    db.flush();
    return { participant: getParticipantById(input.assessment.id, id)!, token, restored: false };
}

export function saveParticipant(p: InternalParticipant): void {
    raw().run(
        `UPDATE assessment_participants SET
      ready = ?, approved = ?, fullscreen = ?, status = ?, lock_reason = ?,
      alert_count = ?, current_question_index = ?, attempts_json = ?, completed_at = ?
     WHERE assessment_id = ? AND id = ?`,
        [
            p.ready ? 1 : 0,
            p.approved ? 1 : 0,
            p.fullscreen ? 1 : 0,
            p.status,
            p.lockReason,
            p.alertCount,
            p.currentQuestionIndex,
            JSON.stringify(p.attempts),
            p.completedAt,
            p.assessmentId,
            p.id,
        ]
    );
    db.flush();
}

export function initializeAttemptsForParticipant(
    assessment: InternalAssessment,
    startTimeMs: number
): QuestionAttemptRecord[] {
    const defaultLang: Language = assessment.settings.allowedLanguages[0] ?? 'javascript';
    return assessment.questions.map((q, idx) => {
        const prob = findProblem(q.problemId);
        const timeLimitSec = q.timeLimitMin * 60;
        const isFirst = idx === 0;
        const starter = prob.starterCode[defaultLang] ?? '';
        return {
            questionId: q.id,
            problemId: q.problemId,
            title: q.title,
            marks: q.marks,
            timeLimitSec,
            status: isFirst ? 'active' : 'pending',
            language: defaultLang,
            code: starter,
            drafts: { [defaultLang]: starter },
            startedAt: isFirst ? startTimeMs : null,
            deadlineAt: isFirst ? startTimeMs + timeLimitSec * 1000 : null,
            submittedAt: null,
            timeSpentSec: 0,
            runCount: 0,
            passedCount: 0,
            totalCount: prob.testCases.length,
            marksAwarded: 0,
            aiFeedback: null,
            aiApproved: false,
            hostFeedback: '',
            manualOverrideMarks: null,
        };
    });
}

export function canCandidatesViewResults(a: InternalAssessment): boolean {
    if (a.settings.resultsVisibility === 'hidden') return Boolean(a.settings.resultsReleased);
    const autoRel = a.settings.autoReleaseResults !== false;
    return Boolean(a.settings.resultsReleased) || (autoRel && a.status === 'ended');
}

export function advanceExpiredQuestions(
    assessment: InternalAssessment,
    participant: InternalParticipant,
    nowMs = Date.now()
): { changed: boolean; expiredQuestionIds: string[] } {
    if (participant.status !== 'active' && participant.status !== 'locked') {
        return { changed: false, expiredQuestionIds: [] };
    }
    if (!participant.attempts || participant.attempts.length === 0) {
        return { changed: false, expiredQuestionIds: [] };
    }

    let changed = false;
    const expiredQuestionIds: string[] = [];
    while (participant.currentQuestionIndex < participant.attempts.length) {
        const idx = participant.currentQuestionIndex;
        const att = participant.attempts[idx];
        if (att.status !== 'active') {
            participant.currentQuestionIndex++;
            changed = true;
            continue;
        }
        if (!att.deadlineAt || nowMs < att.deadlineAt) {
            break;
        }
        const frozenDeadline = att.deadlineAt;
        att.status = 'timed_out';
        att.submittedAt = frozenDeadline;
        att.timeSpentSec = att.startedAt ? Math.max(0, Math.round((frozenDeadline - att.startedAt) / 1000)) : att.timeLimitSec;
        att.evaluationStatus = 'pending_eval';
        att.marksAwarded = 0;
        expiredQuestionIds.push(att.questionId);
        addAuditLog(assessment.id, participant.id, 'question_timeout', `${participant.displayName}: ${att.title} timed out`);
        changed = true;

        const nextIdx = idx + 1;
        if (nextIdx < participant.attempts.length) {
            const next = participant.attempts[nextIdx];
            next.status = 'active';
            next.startedAt = frozenDeadline;
            next.deadlineAt = frozenDeadline + next.timeLimitSec * 1000;
            participant.currentQuestionIndex = nextIdx;
        } else {
            participant.currentQuestionIndex = nextIdx;
            participant.status = 'completed';
            participant.lockReason = null;
            participant.completedAt = new Date(frozenDeadline).toISOString();
            addAuditLog(assessment.id, participant.id, 'candidate_completed', `${participant.displayName} completed assessment`);
            break;
        }
    }

    if (changed) saveParticipant(participant);
    return { changed, expiredQuestionIds };
}

export function getUnreadCountMap(assessmentId: string): Map<string, number> {
    const map = new Map<string, number>();
    const stmt = raw().prepare(
        `SELECT participant_id, COUNT(*) FROM assessment_messages
     WHERE assessment_id = ? AND sender_role = 'candidate' AND read_by_host = 0
     GROUP BY participant_id`
    );
    stmt.bind([assessmentId]);
    while (stmt.step()) {
        const r = stmt.get();
        map.set(String(r[0]), Number(r[1]));
    }
    stmt.free();
    return map;
}

export function toParticipantPublic(
    a: InternalAssessment,
    p: InternalParticipant,
    onlineIds: Set<string>,
    includeAttempts: boolean,
    unreadMap?: Map<string, number>
): AssessmentParticipantPublic {
    const now = Date.now();
    const maxScore = a.questions.reduce((s, q) => s + q.marks, 0);
    const totalScore = Math.round(
        p.attempts.reduce((s, at) => s + (at.manualOverrideMarks ?? at.marksAwarded ?? 0), 0) * 100
    ) / 100;
    const totalTimeSpentSec = p.attempts.reduce((s, at) => s + (at.timeSpentSec || 0), 0);
    const curAtt = p.attempts[p.currentQuestionIndex];
    const curRem =
        curAtt && curAtt.status === 'active' && curAtt.deadlineAt
            ? Math.max(0, Math.round((curAtt.deadlineAt - now) / 1000))
            : 0;
    return {
        id: p.id,
        assessmentId: p.assessmentId,
        displayName: p.displayName,
        email: p.email,
        ready: p.ready,
        approved: p.approved,
        online: onlineIds.has(p.id),
        fullscreen: p.fullscreen,
        status: p.status,
        lockReason: p.lockReason,
        alertCount: p.alertCount,
        currentQuestionIndex: p.currentQuestionIndex,
        currentQuestionTitle: curAtt?.title ?? (p.status === 'completed' ? 'Completed' : 'Waiting'),
        currentQuestionDeadlineAt: curAtt?.deadlineAt ?? null,
        currentQuestionRemainingSec: curRem,
        completedCount: p.attempts.filter((x) => x.status === 'submitted' || x.status === 'timed_out').length,
        manuallySubmittedCount: p.attempts.filter((x) => x.status === 'submitted').length,
        skippedCount: p.attempts.filter((x) => x.status === 'skipped').length,
        timedOutCount: p.attempts.filter((x) => x.status === 'timed_out').length,
        solvedCount: p.attempts.filter((x) => x.totalCount > 0 && x.passedCount === x.totalCount).length,
        partiallySolvedCount: p.attempts.filter((x) => x.passedCount > 0 && x.passedCount < x.totalCount).length,
        pendingEvalCount: p.attempts.filter((x) => x.evaluationStatus === 'pending_eval').length,
        totalScore,
        maxScore,
        percentage: maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0,
        totalTimeSpentSec,
        unreadFromCandidate: unreadMap?.get(p.id) ?? 0,
        joinedAt: p.joinedAt,
        completedAt: p.completedAt,
        attempts: includeAttempts ? p.attempts : undefined,
    };
}

export function buildLobbyEntries(assessmentId: string, onlineIds: Set<string>): LobbyEntry[] {
    return listParticipantRows(assessmentId).map((p) => ({
        id: p.id,
        displayName: p.displayName,
        ready: p.ready,
        approved: p.approved,
        online: onlineIds.has(p.id),
        fullscreen: p.fullscreen,
        status: p.status,
        joinedAt: p.joinedAt,
    }));
}

export function buildLeaderboard(
    a: InternalAssessment,
    viewerParticipantId?: string | null,
    isHost = false
): LeaderboardEntry[] {
    const rows = listParticipantRows(a.id);
    const maxScore = a.questions.reduce((s, q) => s + q.marks, 0);
    const computed = rows.map((p) => {
        const qMarks = a.questions.map((q) => {
            const at = p.attempts.find((x) => x.questionId === q.id);
            return Math.round(((at?.manualOverrideMarks ?? at?.marksAwarded ?? 0)) * 100) / 100;
        });
        const totalScore = Math.round(qMarks.reduce((s, m) => s + m, 0) * 100) / 100;
        const solvedCount = p.attempts.filter(
            (x) => (x.status === 'submitted' || x.status === 'timed_out') && x.totalCount > 0 && x.passedCount === x.totalCount
        ).length;
        const totalTimeSpentSec = p.attempts.reduce((s, x) => s + (x.timeSpentSec || 0), 0);
        const pct = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
        return {
            participantId: p.id,
            displayName: p.displayName,
            questionMarks: qMarks,
            totalScore,
            maxScore,
            percentage: pct,
            solvedCount,
            totalTimeSpentSec,
            passed: pct >= a.settings.passingPct,
            status: p.status,
        };
    });

    computed.sort((x, y) => {
        if (y.totalScore !== x.totalScore) return y.totalScore - x.totalScore;
        if (y.solvedCount !== x.solvedCount) return y.solvedCount - x.solvedCount;
        return x.totalTimeSpentSec - y.totalTimeSpentSec;
    });

    const vis = a.settings.resultsVisibility;
    let lastScore = -1;
    let lastSolved = -1;
    let lastRank = 0;

    return computed
        .map((entry, idx) => {
            const rank =
                entry.totalScore === lastScore && entry.solvedCount === lastSolved ? lastRank : idx + 1;
            lastScore = entry.totalScore;
            lastSolved = entry.solvedCount;
            lastRank = rank;
            const isMe = Boolean(viewerParticipantId && entry.participantId === viewerParticipantId);
            const displayName =
                isHost || isMe || vis === 'full_leaderboard'
                    ? entry.displayName
                    : `Candidate #${rank}`;
            return { rank, ...entry, displayName, isCurrentUser: isMe };
        })
        .filter((entry) => isHost || vis !== 'personal_only' || entry.isCurrentUser);
}

export function addAssessmentMessage(input: {
    assessmentId: string;
    participantId: string;
    senderRole: 'host' | 'candidate';
    senderName: string;
    text: string;
}): AssessmentPrivateMessage {
    const id = `am-${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const clean = input.text.trim().slice(0, 2000);
    raw().run(
        `INSERT INTO assessment_messages (
      id, assessment_id, participant_id, sender_role, sender_name, text, read_by_host, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, input.assessmentId, input.participantId, input.senderRole, input.senderName.slice(0, 80), clean, input.senderRole === 'host' ? 1 : 0, now]
    );
    db.flush();
    return {
        id,
        assessmentId: input.assessmentId,
        participantId: input.participantId,
        senderRole: input.senderRole,
        senderName: input.senderName,
        text: clean,
        createdAt: now,
    };
}

export function listAssessmentMessages(
    assessmentId: string,
    participantId: string,
    markReadByHost = false
): AssessmentPrivateMessage[] {
    if (markReadByHost) {
        raw().run(
            `UPDATE assessment_messages SET read_by_host = 1 WHERE assessment_id = ? AND participant_id = ?`,
            [assessmentId, participantId]
        );
        db.flush();
    }
    const stmt = raw().prepare(
        `SELECT id, assessment_id, participant_id, sender_role, sender_name, text, created_at
     FROM assessment_messages WHERE assessment_id = ? AND participant_id = ? ORDER BY created_at ASC LIMIT 200`
    );
    stmt.bind([assessmentId, participantId]);
    const out: AssessmentPrivateMessage[] = [];
    while (stmt.step()) {
        const r = stmt.get();
        out.push({
            id: String(r[0]),
            assessmentId: String(r[1]),
            participantId: String(r[2]),
            senderRole: String(r[3]) as 'host' | 'candidate',
            senderName: String(r[4]),
            text: String(r[5]),
            createdAt: String(r[6]),
        });
    }
    stmt.free();
    return out;
}

export function addAuditLog(
    assessmentId: string,
    participantId: string | null,
    eventType: string,
    summary: string
): void {
    const id = `al-${crypto.randomBytes(6).toString('hex')}`;
    raw().run(
        `INSERT INTO assessment_audit_logs (id, assessment_id, participant_id, event_type, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
        [id, assessmentId, participantId, eventType, summary.slice(0, 300), new Date().toISOString()]
    );
    db.flush();
}

