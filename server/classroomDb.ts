import crypto from 'node:crypto';
import type { Database } from 'sql.js';
import {
  ActivityEventType,
  AlertPriority,
  CandidateExamStatus,
  CandidateTestSummary,
  ClassroomActivityEvent,
  ClassroomAnnouncement,
  ClassroomCandidate,
  ClassroomHelpRequest,
  ClassroomMode,
  ClassroomPrivateMessage,
  ClassroomPublicInfo,
  ClassroomQuestion,
  ClassroomRecord,
  ClassroomRules,
  ClassroomStatus,
  ClassroomSummaryStats,
  DEFAULT_CLASSROOM_RULES,
  SimilarityPair,
} from '../shared/classroomTypes.js';
import type { Language } from '../shared/types.js';
import { hashPassword } from './auth.js';
import { db } from './db.js';

function raw(): Database {
  return db.getRawDb();
}

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'CLS';
  for (let i = 0; i < 4; i++) {
    out += chars[crypto.randomInt(chars.length)];
  }
  return out;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function computeCandidateScores(
  questions: ClassroomQuestion[],
  submitted: ClassroomCandidate['submittedQuestions'],
  manualMarks: number | null
): { totalScore: number; maxScore: number } {
  const maxScore = questions.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
  const autoSum = Object.values(submitted).reduce((acc, s) => acc + (Number(s.marksAwarded) || 0), 0);
  const totalScore = manualMarks !== null && Number.isFinite(manualMarks) ? manualMarks : Math.round(autoSum * 100) / 100;
  return { totalScore, maxScore };
}

function seededShuffle(items: string[], seedStr: string): string[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function initClassroomSchema(): void {
  raw().run(`
    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      owner_user_id TEXT,
      host_key_hash TEXT NOT NULL,
      mode TEXT NOT NULL,
      title TEXT NOT NULL,
      classroom_name TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      institution TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      batch TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      instructor_name TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      scheduled_start_at TEXT,
      duration_min INTEGER NOT NULL DEFAULT 60,
      remaining_sec INTEGER NOT NULL DEFAULT 3600,
      timer_running INTEGER NOT NULL DEFAULT 0,
      timer_updated_at INTEGER NOT NULL,
      max_candidates INTEGER NOT NULL DEFAULT 100,
      password_hash TEXT,
      expires_at TEXT,
      status TEXT NOT NULL DEFAULT 'waiting',
      questions_json TEXT NOT NULL,
      rules_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classroom_candidates (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL,
      user_id TEXT,
      token_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      roll_number TEXT NOT NULL DEFAULT '',
      registration_id TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'waiting',
      fullscreen INTEGER NOT NULL DEFAULT 0,
      compatibility_ok INTEGER NOT NULL DEFAULT 1,
      rules_acknowledged INTEGER NOT NULL DEFAULT 0,
      current_question_id TEXT NOT NULL,
      question_order_json TEXT NOT NULL,
      marked_for_review_json TEXT NOT NULL DEFAULT '[]',
      language TEXT NOT NULL DEFAULT 'javascript',
      drafts_json TEXT NOT NULL DEFAULT '{}',
      submitted_questions_json TEXT NOT NULL DEFAULT '{}',
      test_summaries_json TEXT NOT NULL DEFAULT '{}',
      extra_time_sec INTEGER NOT NULL DEFAULT 0,
      lock_reason TEXT,
      locked_at TEXT,
      unlock_request_message TEXT,
      manual_marks REAL,
      evaluation_notes TEXT NOT NULL DEFAULT '',
      candidate_feedback TEXT NOT NULL DEFAULT '',
      evaluation_status TEXT NOT NULL DEFAULT 'pending',
      cursor_line INTEGER NOT NULL DEFAULT 1,
      cursor_col INTEGER NOT NULL DEFAULT 1,
      joined_at TEXT NOT NULL,
      approved_at TEXT,
      last_active_at TEXT NOT NULL,
      submitted_at TEXT,
      submission_type TEXT,
      FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_cls_cand_room ON classroom_candidates(classroom_id);

    CREATE TABLE IF NOT EXISTS classroom_events (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL,
      candidate_id TEXT NOT NULL,
      candidate_name TEXT NOT NULL,
      roll_number TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL,
      priority TEXT NOT NULL,
      summary TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      remaining_sec INTEGER NOT NULL DEFAULT 0,
      resolved INTEGER NOT NULL DEFAULT 0,
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_cls_evt_room ON classroom_events(classroom_id, created_at);

    CREATE TABLE IF NOT EXISTS classroom_messages (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL,
      candidate_id TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      text TEXT NOT NULL,
      read_by_host INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_cls_msg_pair ON classroom_messages(classroom_id, candidate_id);

    CREATE TABLE IF NOT EXISTS classroom_announcements (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'all',
      kind TEXT NOT NULL DEFAULT 'info',
      text TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS classroom_help_requests (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL,
      candidate_id TEXT NOT NULL,
      candidate_name TEXT NOT NULL,
      roll_number TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      resolved_at TEXT,
      FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE
    );
  `);
  db.flush();
}

export function computeClassroomRemaining(rec: ClassroomRecord): number {
  if (!rec.timerRunning) return Math.max(0, Math.round(rec.remainingSec));
  const elapsed = (Date.now() - rec.timerUpdatedAt) / 1000;
  return Math.max(0, Math.round(rec.remainingSec - elapsed));
}

export function toPublicClassroom(rec: ClassroomRecord): ClassroomPublicInfo {
  const now = Date.now();
  const rem = computeClassroomRemaining(rec);
  return {
    id: rec.id,
    code: rec.code,
    mode: rec.mode,
    title: rec.title,
    classroomName: rec.classroomName,
    description: rec.description,
    institution: rec.institution,
    department: rec.department,
    batch: rec.batch,
    subject: rec.subject,
    instructorName: rec.instructorName,
    instructions: rec.instructions,
    scheduledStartAt: rec.scheduledStartAt,
    durationMin: rec.durationMin,
    remainingSec: rem,
    timerRunning: rec.timerRunning,
    timerUpdatedAt: now,
    serverNow: now,
    deadlineAt: rec.timerRunning ? now + rem * 1000 : null,
    maxCandidates: rec.maxCandidates,
    hasPassword: rec.hasPassword,
    expiresAt: rec.expiresAt,
    status: rec.status,
    questionCount: rec.questions.length,
    questions: rec.questions,
    rules: rec.rules,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

function rowToClassroom(r: unknown[]): { record: ClassroomRecord; passwordHash: string | null } {
  const mode = String(r[4]) as ClassroomMode;
  const defaults = DEFAULT_CLASSROOM_RULES[mode] ?? DEFAULT_CLASSROOM_RULES.classroom_assessment;
  const parsedRules = parseJson<Partial<ClassroomRules>>(r[23], {});
  const record: ClassroomRecord = {
    id: String(r[0]),
    code: String(r[1]),
    ownerUserId: r[2] ? String(r[2]) : null,
    hostKeyHash: String(r[3]),
    mode,
    title: String(r[5]),
    classroomName: String(r[6] ?? ''),
    description: String(r[7] ?? ''),
    institution: String(r[8] ?? ''),
    department: String(r[9] ?? ''),
    batch: String(r[10] ?? ''),
    subject: String(r[11] ?? ''),
    instructorName: String(r[12]),
    instructions: String(r[13] ?? ''),
    scheduledStartAt: r[14] ? String(r[14]) : null,
    durationMin: Number(r[15] ?? 60),
    remainingSec: Number(r[16] ?? 3600),
    timerRunning: Number(r[17]) === 1,
    timerUpdatedAt: Number(r[18] ?? Date.now()),
    maxCandidates: Number(r[19] ?? 100),
    hasPassword: Boolean(r[20]),
    expiresAt: r[21] ? String(r[21]) : null,
    status: String(r[22]) as ClassroomStatus,
    questions: parseJson<ClassroomQuestion[]>(r[24], []),
    rules: { ...defaults, ...parsedRules },
    createdAt: String(r[25]),
    updatedAt: String(r[26]),
  };
  return { record, passwordHash: r[20] ? String(r[20]) : null };
}

export function createClassroom(input: {
  ownerUserId: string | null;
  mode: ClassroomMode;
  title: string;
  classroomName?: string;
  description?: string;
  institution?: string;
  department?: string;
  batch?: string;
  subject?: string;
  instructorName: string;
  instructions?: string;
  scheduledStartAt?: string | null;
  durationMin?: number;
  maxCandidates?: number;
  password?: string;
  expiresInHours?: number;
  questions: ClassroomQuestion[];
  rules?: Partial<ClassroomRules>;
  initialStatus?: ClassroomStatus;
}): { classroom: ClassroomRecord; hostKey: string } {
  const id = `cls-${crypto.randomBytes(6).toString('hex')}`;
  let code = generateCode();
  for (let i = 0; i < 8; i++) {
    if (!getClassroomByCode(code)) break;
    code = generateCode();
  }
  const hostKey = crypto.randomBytes(20).toString('hex');
  const hostKeyHash = crypto.createHash('sha256').update(hostKey).digest('hex');
  const durationMin = Math.max(5, Math.min(360, Math.round(Number(input.durationMin) || 60)));
  const remainingSec = durationMin * 60;
  const now = new Date().toISOString();
  const nowMs = Date.now();
  const baseRules = DEFAULT_CLASSROOM_RULES[input.mode] ?? DEFAULT_CLASSROOM_RULES.classroom_assessment;
  const rules: ClassroomRules = { ...baseRules, ...(input.rules ?? {}) };
  const questions: ClassroomQuestion[] = input.questions.map((q, idx) => ({
    problemId: q.problemId,
    marks: Math.max(1, Math.min(100, Math.round(Number(q.marks) || 20))),
    orderIndex: idx,
    customTitle: q.customTitle,
  }));
  const passwordHash = input.password?.trim() ? hashPassword(input.password.trim()) : null;
  const expiresAt =
    input.expiresInHours && input.expiresInHours > 0
      ? new Date(nowMs + input.expiresInHours * 3600_000).toISOString()
      : null;
  const status: ClassroomStatus = input.initialStatus === 'draft' ? 'draft' : 'waiting';

  raw().run(
    `INSERT INTO classrooms (
      id, code, owner_user_id, host_key_hash, mode, title, classroom_name, description,
      institution, department, batch, subject, instructor_name, instructions, scheduled_start_at,
      duration_min, remaining_sec, timer_running, timer_updated_at, max_candidates, password_hash,
      expires_at, status, questions_json, rules_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      code,
      input.ownerUserId,
      hostKeyHash,
      input.mode,
      input.title.trim().slice(0, 120) || 'Classroom Assessment',
      (input.classroomName ?? '').trim().slice(0, 80),
      (input.description ?? '').trim().slice(0, 600),
      (input.institution ?? '').trim().slice(0, 100),
      (input.department ?? '').trim().slice(0, 80),
      (input.batch ?? '').trim().slice(0, 60),
      (input.subject ?? '').trim().slice(0, 80),
      input.instructorName.trim().slice(0, 80) || 'Instructor',
      (input.instructions ?? '').trim().slice(0, 2000),
      input.scheduledStartAt ?? null,
      durationMin,
      remainingSec,
      0,
      nowMs,
      Math.max(1, Math.min(500, Math.round(Number(input.maxCandidates) || 100))),
      passwordHash,
      expiresAt,
      status,
      JSON.stringify(questions),
      JSON.stringify(rules),
      now,
      now,
    ]
  );
  db.flush();
  const loaded = getClassroomByCode(code)!;
  return { classroom: loaded.record, hostKey };
}

export function getClassroomByCode(
  code: string
): { record: ClassroomRecord; passwordHash: string | null } | null {
  const stmt = raw().prepare(
    `SELECT id, code, owner_user_id, host_key_hash, mode, title, classroom_name, description,
            institution, department, batch, subject, instructor_name, instructions, scheduled_start_at,
            duration_min, remaining_sec, timer_running, timer_updated_at, max_candidates, password_hash,
            expires_at, status, rules_json, questions_json, created_at, updated_at
     FROM classrooms WHERE UPPER(code) = UPPER(?) OR id = ? LIMIT 1`
  );
  stmt.bind([code.trim(), code.trim()]);
  if (!stmt.step()) {
    stmt.free();
    return null;
  }
  const row = stmt.get();
  stmt.free();
  return rowToClassroom(row);
}

export function listClassroomsForOwner(
  ownerUserId: string | null,
  hostKeyMap: Record<string, string>
): Array<ClassroomPublicInfo & { stats: ClassroomSummaryStats }> {
  const stmt = raw().prepare(
    `SELECT id, code, owner_user_id, host_key_hash, mode, title, classroom_name, description,
            institution, department, batch, subject, instructor_name, instructions, scheduled_start_at,
            duration_min, remaining_sec, timer_running, timer_updated_at, max_candidates, password_hash,
            expires_at, status, rules_json, questions_json, created_at, updated_at
     FROM classrooms ORDER BY updated_at DESC LIMIT 60`
  );
  const out: Array<ClassroomPublicInfo & { stats: ClassroomSummaryStats }> = [];
  while (stmt.step()) {
    const { record } = rowToClassroom(stmt.get());
    const ownedByUser = Boolean(ownerUserId && record.ownerUserId === ownerUserId);
    const keyCandidate = hostKeyMap[record.code.toUpperCase()];
    const ownedByKey =
      Boolean(keyCandidate) &&
      crypto.createHash('sha256').update(keyCandidate).digest('hex') === record.hostKeyHash;
    if (ownedByUser || ownedByKey) {
      out.push({ ...toPublicClassroom(record), stats: getClassroomStats(record.id, new Set()) });
    }
  }
  stmt.free();
  return out;
}

export function updateClassroomState(
  classroomId: string,
  patch: Partial<{
    status: ClassroomStatus;
    remainingSec: number;
    timerRunning: boolean;
    timerUpdatedAt: number;
    rules: ClassroomRules;
  }>
): ClassroomRecord | null {
  const found = getClassroomByCode(classroomId);
  if (!found) return null;
  const r = found.record;
  const nextStatus = patch.status ?? r.status;
  const nextRem = patch.remainingSec !== undefined ? Math.max(0, Math.round(patch.remainingSec)) : r.remainingSec;
  const nextRun = patch.timerRunning !== undefined ? (patch.timerRunning ? 1 : 0) : r.timerRunning ? 1 : 0;
  const nextUpd = patch.timerUpdatedAt ?? Date.now();
  const nextRules = patch.rules ? JSON.stringify(patch.rules) : JSON.stringify(r.rules);
  const now = new Date().toISOString();
  raw().run(
    `UPDATE classrooms
     SET status = ?, remaining_sec = ?, timer_running = ?, timer_updated_at = ?, rules_json = ?, updated_at = ?
     WHERE id = ?`,
    [nextStatus, nextRem, nextRun, nextUpd, nextRules, now, r.id]
  );
  db.flush();
  return getClassroomByCode(r.id)?.record ?? null;
}

export function deleteClassroom(classroomId: string): boolean {
  raw().run('DELETE FROM classroom_events WHERE classroom_id = ?', [classroomId]);
  raw().run('DELETE FROM classroom_messages WHERE classroom_id = ?', [classroomId]);
  raw().run('DELETE FROM classroom_announcements WHERE classroom_id = ?', [classroomId]);
  raw().run('DELETE FROM classroom_help_requests WHERE classroom_id = ?', [classroomId]);
  raw().run('DELETE FROM classroom_candidates WHERE classroom_id = ?', [classroomId]);
  raw().run('DELETE FROM classrooms WHERE id = ? OR UPPER(code) = UPPER(?)', [classroomId, classroomId]);
  db.flush();
  return true;
}

function rowToCandidate(
  r: unknown[],
  questions: ClassroomQuestion[],
  onlineIds: Set<string>,
  unreadMap: Map<string, number>,
  alertMap: Map<string, number>
): ClassroomCandidate {
  const id = String(r[0]);
  const submitted = parseJson<ClassroomCandidate['submittedQuestions']>(r[16], {});
  const manualMarks = r[22] !== null && r[22] !== undefined ? Number(r[22]) : null;
  const { totalScore, maxScore } = computeCandidateScores(questions, submitted, manualMarks);
  return {
    id,
    classroomId: String(r[1]),
    userId: r[2] ? String(r[2]) : null,
    displayName: String(r[4]),
    rollNumber: String(r[5] ?? ''),
    registrationId: String(r[6] ?? ''),
    email: String(r[7] ?? ''),
    status: String(r[8]) as CandidateExamStatus,
    online: onlineIds.has(id),
    fullscreen: Number(r[9]) === 1,
    compatibilityOk: Number(r[10]) === 1,
    rulesAcknowledged: Number(r[11]) === 1,
    currentQuestionId: String(r[12]),
    questionOrder: parseJson<string[]>(r[13], []),
    markedForReview: parseJson<string[]>(r[14], []),
    language: String(r[15]) as Language,
    drafts: parseJson<Record<string, string>>(r[17], {}),
    submittedQuestions: submitted,
    testSummaries: parseJson<Record<string, CandidateTestSummary>>(r[18], {}),
    extraTimeSec: Number(r[19] ?? 0),
    lockReason: r[20] ? String(r[20]) : null,
    lockedAt: r[21] ? String(r[21]) : null,
    unlockRequestMessage: r[23] ? String(r[23]) : null,
    manualMarks,
    evaluationNotes: String(r[24] ?? ''),
    candidateFeedback: String(r[25] ?? ''),
    evaluationStatus: (String(r[26] ?? 'pending') as ClassroomCandidate['evaluationStatus']),
    cursorLine: Number(r[27] ?? 1),
    cursorCol: Number(r[28] ?? 1),
    joinedAt: String(r[29]),
    approvedAt: r[30] ? String(r[30]) : null,
    lastActiveAt: String(r[31]),
    submittedAt: r[32] ? String(r[32]) : null,
    submissionType: r[33] ? (String(r[33]) as 'manual' | 'auto') : null,
    alertCount: alertMap.get(id) ?? 0,
    unreadFromCandidate: unreadMap.get(id) ?? 0,
    totalScore,
    maxScore,
  };
}

export function registerOrRestoreCandidate(input: {
  classroom: ClassroomRecord;
  existingToken?: string | null;
  userId?: string | null;
  displayName: string;
  rollNumber?: string;
  registrationId?: string;
  email?: string;
  compatibilityOk?: boolean;
  rulesAcknowledged?: boolean;
}): { candidate: ClassroomCandidate; token: string; restored: boolean } {
  // Attempt restore via existing session token
  if (input.existingToken) {
    const tokenHash = crypto.createHash('sha256').update(input.existingToken).digest('hex');
    const existing = getCandidateByTokenHash(input.classroom.id, tokenHash);
    if (existing) {
      return { candidate: existing, token: input.existingToken, restored: true };
    }
  }

  const id = `cc-${crypto.randomBytes(6).toString('hex')}`;
  const token = crypto.randomBytes(20).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const baseOrder = input.classroom.questions.map((q) => q.problemId);
  const questionOrder = input.classroom.rules.randomizeQuestionOrder
    ? seededShuffle(baseOrder, `${input.classroom.id}:${id}`)
    : baseOrder;
  const firstQ = questionOrder[0] ?? 'two-sum';
  const defaultLang = input.classroom.rules.allowedLanguages[0] ?? 'javascript';
  const autoApprove = !input.classroom.rules.requireApproval;
  const initialStatus: CandidateExamStatus = autoApprove
    ? input.classroom.status === 'active'
      ? 'coding'
      : 'approved'
    : 'waiting';
  const now = new Date().toISOString();

  raw().run(
    `INSERT INTO classroom_candidates (
      id, classroom_id, user_id, token_hash, display_name, roll_number, registration_id, email,
      status, fullscreen, compatibility_ok, rules_acknowledged, current_question_id, question_order_json,
      marked_for_review_json, language, drafts_json, submitted_questions_json, test_summaries_json,
      extra_time_sec, manual_marks, evaluation_notes, candidate_feedback, evaluation_status,
      cursor_line, cursor_col, joined_at, approved_at, last_active_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, '[]', ?, '{}', '{}', '{}', 0, NULL, '', '', 'pending', 1, 1, ?, ?, ?)`,
    [
      id,
      input.classroom.id,
      input.userId ?? null,
      tokenHash,
      input.displayName.trim().slice(0, 80) || 'Student',
      (input.rollNumber ?? '').trim().slice(0, 40),
      (input.registrationId ?? '').trim().slice(0, 50),
      (input.email ?? '').trim().slice(0, 120),
      initialStatus,
      input.compatibilityOk === false ? 0 : 1,
      input.rulesAcknowledged ? 1 : 0,
      firstQ,
      JSON.stringify(questionOrder),
      defaultLang,
      now,
      autoApprove ? now : null,
      now,
    ]
  );
  db.flush();
  return {
    candidate: getCandidateById(input.classroom.id, id)!,
    token,
    restored: false,
  };
}

const CAND_SELECT = `
  id, classroom_id, user_id, token_hash, display_name, roll_number, registration_id, email,
  status, fullscreen, compatibility_ok, rules_acknowledged, current_question_id, question_order_json,
  marked_for_review_json, language, submitted_questions_json, drafts_json, test_summaries_json,
  extra_time_sec, lock_reason, locked_at, manual_marks, unlock_request_message, evaluation_notes,
  candidate_feedback, evaluation_status, cursor_line, cursor_col, joined_at, approved_at,
  last_active_at, submitted_at, submission_type
`;

function getCountsForClassroom(classroomId: string): {
  unreadMap: Map<string, number>;
  alertMap: Map<string, number>;
} {
  const unreadMap = new Map<string, number>();
  const s1 = raw().prepare(
    `SELECT candidate_id, COUNT(*) FROM classroom_messages
     WHERE classroom_id = ? AND sender_role = 'candidate' AND read_by_host = 0
     GROUP BY candidate_id`
  );
  s1.bind([classroomId]);
  while (s1.step()) {
    const r = s1.get();
    unreadMap.set(String(r[0]), Number(r[1]));
  }
  s1.free();

  const alertMap = new Map<string, number>();
  const s2 = raw().prepare(
    `SELECT candidate_id, COUNT(*) FROM classroom_events
     WHERE classroom_id = ? AND resolved = 0 AND priority IN ('attention', 'high')
     GROUP BY candidate_id`
  );
  s2.bind([classroomId]);
  while (s2.step()) {
    const r = s2.get();
    alertMap.set(String(r[0]), Number(r[1]));
  }
  s2.free();
  return { unreadMap, alertMap };
}

export function getCandidateByTokenHash(
  classroomId: string,
  tokenHash: string,
  onlineIds: Set<string> = new Set()
): ClassroomCandidate | null {
  const cls = getClassroomByCode(classroomId)?.record;
  if (!cls) return null;
  const stmt = raw().prepare(
    `SELECT ${CAND_SELECT} FROM classroom_candidates WHERE classroom_id = ? AND token_hash = ? LIMIT 1`
  );
  stmt.bind([cls.id, tokenHash]);
  if (!stmt.step()) {
    stmt.free();
    return null;
  }
  const row = stmt.get();
  stmt.free();
  const { unreadMap, alertMap } = getCountsForClassroom(cls.id);
  return rowToCandidate(row, cls.questions, onlineIds, unreadMap, alertMap);
}

export function getCandidateById(
  classroomId: string,
  candidateId: string,
  onlineIds: Set<string> = new Set()
): ClassroomCandidate | null {
  const cls = getClassroomByCode(classroomId)?.record;
  if (!cls) return null;
  const stmt = raw().prepare(
    `SELECT ${CAND_SELECT} FROM classroom_candidates WHERE classroom_id = ? AND id = ? LIMIT 1`
  );
  stmt.bind([cls.id, candidateId]);
  if (!stmt.step()) {
    stmt.free();
    return null;
  }
  const row = stmt.get();
  stmt.free();
  const { unreadMap, alertMap } = getCountsForClassroom(cls.id);
  return rowToCandidate(row, cls.questions, onlineIds, unreadMap, alertMap);
}

export function listCandidates(
  classroomId: string,
  onlineIds: Set<string> = new Set()
): ClassroomCandidate[] {
  const cls = getClassroomByCode(classroomId)?.record;
  if (!cls) return [];
  const { unreadMap, alertMap } = getCountsForClassroom(cls.id);
  const stmt = raw().prepare(
    `SELECT ${CAND_SELECT} FROM classroom_candidates WHERE classroom_id = ? ORDER BY joined_at ASC`
  );
  stmt.bind([cls.id]);
  const out: ClassroomCandidate[] = [];
  while (stmt.step()) {
    out.push(rowToCandidate(stmt.get(), cls.questions, onlineIds, unreadMap, alertMap));
  }
  stmt.free();
  return out;
}

export function updateCandidate(
  classroomId: string,
  candidateId: string,
  patch: Partial<{
    status: CandidateExamStatus;
    fullscreen: boolean;
    compatibilityOk: boolean;
    rulesAcknowledged: boolean;
    currentQuestionId: string;
    markedForReview: string[];
    language: Language;
    drafts: Record<string, string>;
    submittedQuestions: ClassroomCandidate['submittedQuestions'];
    testSummaries: Record<string, CandidateTestSummary>;
    extraTimeSec: number;
    lockReason: string | null;
    lockedAt: string | null;
    unlockRequestMessage: string | null;
    manualMarks: number | null;
    evaluationNotes: string;
    candidateFeedback: string;
    evaluationStatus: ClassroomCandidate['evaluationStatus'];
    cursorLine: number;
    cursorCol: number;
    approvedAt: string | null;
    submittedAt: string | null;
    submissionType: 'manual' | 'auto' | null;
  }>
): ClassroomCandidate | null {
  const cur = getCandidateById(classroomId, candidateId);
  if (!cur) return null;
  const now = new Date().toISOString();
  raw().run(
    `UPDATE classroom_candidates SET
      status = ?, fullscreen = ?, compatibility_ok = ?, rules_acknowledged = ?,
      current_question_id = ?, marked_for_review_json = ?, language = ?, drafts_json = ?,
      submitted_questions_json = ?, test_summaries_json = ?, extra_time_sec = ?,
      lock_reason = ?, locked_at = ?, unlock_request_message = ?,
      manual_marks = ?, evaluation_notes = ?, candidate_feedback = ?, evaluation_status = ?,
      cursor_line = ?, cursor_col = ?, approved_at = ?, last_active_at = ?,
      submitted_at = ?, submission_type = ?
     WHERE classroom_id = ? AND id = ?`,
    [
      patch.status ?? cur.status,
      (patch.fullscreen !== undefined ? patch.fullscreen : cur.fullscreen) ? 1 : 0,
      (patch.compatibilityOk !== undefined ? patch.compatibilityOk : cur.compatibilityOk) ? 1 : 0,
      (patch.rulesAcknowledged !== undefined ? patch.rulesAcknowledged : cur.rulesAcknowledged) ? 1 : 0,
      patch.currentQuestionId ?? cur.currentQuestionId,
      JSON.stringify(patch.markedForReview ?? cur.markedForReview),
      patch.language ?? cur.language,
      JSON.stringify(patch.drafts ?? cur.drafts),
      JSON.stringify(patch.submittedQuestions ?? cur.submittedQuestions),
      JSON.stringify(patch.testSummaries ?? cur.testSummaries),
      patch.extraTimeSec !== undefined ? Math.max(0, Math.round(patch.extraTimeSec)) : cur.extraTimeSec,
      patch.lockReason !== undefined ? patch.lockReason : cur.lockReason,
      patch.lockedAt !== undefined ? patch.lockedAt : cur.lockedAt,
      patch.unlockRequestMessage !== undefined ? patch.unlockRequestMessage : cur.unlockRequestMessage,
      patch.manualMarks !== undefined ? patch.manualMarks : cur.manualMarks,
      patch.evaluationNotes !== undefined ? patch.evaluationNotes : cur.evaluationNotes,
      patch.candidateFeedback !== undefined ? patch.candidateFeedback : cur.candidateFeedback,
      patch.evaluationStatus ?? cur.evaluationStatus,
      patch.cursorLine ?? cur.cursorLine,
      patch.cursorCol ?? cur.cursorCol,
      patch.approvedAt !== undefined ? patch.approvedAt : cur.approvedAt,
      now,
      patch.submittedAt !== undefined ? patch.submittedAt : cur.submittedAt,
      patch.submissionType !== undefined ? patch.submissionType : cur.submissionType,
      cur.classroomId,
      cur.id,
    ]
  );
  db.flush();
  return getCandidateById(cur.classroomId, cur.id);
}

export function getClassroomStats(
  classroomId: string,
  onlineIds: Set<string>
): ClassroomSummaryStats {
  const candidates = listCandidates(classroomId, onlineIds).filter((c) => c.status !== 'removed');
  const openAlertsStmt = raw().prepare(
    `SELECT COUNT(*) FROM classroom_events WHERE classroom_id = ? AND resolved = 0 AND priority IN ('attention', 'high')`
  );
  openAlertsStmt.bind([classroomId]);
  const alertsOpen = openAlertsStmt.step() ? Number(openAlertsStmt.get()[0]) : 0;
  openAlertsStmt.free();

  const openHelpStmt = raw().prepare(
    `SELECT COUNT(*) FROM classroom_help_requests WHERE classroom_id = ? AND status != 'resolved'`
  );
  openHelpStmt.bind([classroomId]);
  const helpOpen = openHelpStmt.step() ? Number(openHelpStmt.get()[0]) : 0;
  openHelpStmt.free();

  return {
    totalJoined: candidates.length,
    online: candidates.filter((c) => c.online).length,
    offline: candidates.filter((c) => !c.online).length,
    waiting: candidates.filter((c) => c.status === 'waiting').length,
    fullscreenReady: candidates.filter((c) => c.fullscreen).length,
    coding: candidates.filter((c) => c.status === 'coding' || c.status === 'approved').length,
    locked: candidates.filter((c) => c.status === 'locked').length,
    alertsOpen,
    helpOpen,
    submitted: candidates.filter(
      (c) => c.status === 'submitted_manual' || c.status === 'submitted_auto'
    ).length,
    pendingEvaluation: candidates.filter((c) => c.evaluationStatus !== 'completed').length,
  };
}

export function recordActivityEvent(input: {
  classroomId: string;
  candidateId: string;
  candidateName: string;
  rollNumber: string;
  eventType: ActivityEventType;
  priority: AlertPriority;
  summary: string;
  details?: string;
  remainingSec: number;
}): ClassroomActivityEvent {
  const id = `evt-${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  raw().run(
    `INSERT INTO classroom_events (
      id, classroom_id, candidate_id, candidate_name, roll_number,
      event_type, priority, summary, details, remaining_sec, resolved, resolution_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?)`,
    [
      id,
      input.classroomId,
      input.candidateId,
      input.candidateName,
      input.rollNumber,
      input.eventType,
      input.priority,
      input.summary.slice(0, 200),
      (input.details ?? '').slice(0, 800),
      Math.max(0, Math.round(input.remainingSec)),
      now,
    ]
  );
  db.flush();
  return {
    id,
    classroomId: input.classroomId,
    candidateId: input.candidateId,
    candidateName: input.candidateName,
    rollNumber: input.rollNumber,
    eventType: input.eventType,
    priority: input.priority,
    summary: input.summary,
    details: input.details ?? '',
    remainingSec: Math.max(0, Math.round(input.remainingSec)),
    resolved: false,
    resolutionNote: '',
    createdAt: now,
  };
}

export function listActivityEvents(
  classroomId: string,
  candidateId?: string
): ClassroomActivityEvent[] {
  const stmt = candidateId
    ? raw().prepare(
        `SELECT id, classroom_id, candidate_id, candidate_name, roll_number, event_type, priority,
                summary, details, remaining_sec, resolved, resolution_note, created_at
         FROM classroom_events WHERE classroom_id = ? AND candidate_id = ? ORDER BY created_at DESC LIMIT 200`
      )
    : raw().prepare(
        `SELECT id, classroom_id, candidate_id, candidate_name, roll_number, event_type, priority,
                summary, details, remaining_sec, resolved, resolution_note, created_at
         FROM classroom_events WHERE classroom_id = ? ORDER BY created_at DESC LIMIT 300`
      );
  stmt.bind(candidateId ? [classroomId, candidateId] : [classroomId]);
  const out: ClassroomActivityEvent[] = [];
  while (stmt.step()) {
    const r = stmt.get();
    out.push({
      id: String(r[0]),
      classroomId: String(r[1]),
      candidateId: String(r[2]),
      candidateName: String(r[3]),
      rollNumber: String(r[4] ?? ''),
      eventType: String(r[5]) as ActivityEventType,
      priority: String(r[6]) as AlertPriority,
      summary: String(r[7]),
      details: String(r[8] ?? ''),
      remainingSec: Number(r[9] ?? 0),
      resolved: Number(r[10]) === 1,
      resolutionNote: String(r[11] ?? ''),
      createdAt: String(r[12]),
    });
  }
  stmt.free();
  return out;
}

export function resolveActivityEvent(
  classroomId: string,
  eventId: string,
  note: string
): boolean {
  raw().run(
    `UPDATE classroom_events SET resolved = 1, resolution_note = ? WHERE classroom_id = ? AND id = ?`,
    [note.slice(0, 400), classroomId, eventId]
  );
  db.flush();
  return true;
}

export function addPrivateMessage(input: {
  classroomId: string;
  candidateId: string;
  senderRole: 'host' | 'candidate';
  senderName: string;
  text: string;
}): ClassroomPrivateMessage {
  const id = `msg-${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const cleanText = input.text.trim().slice(0, 2000);
  raw().run(
    `INSERT INTO classroom_messages (
      id, classroom_id, candidate_id, sender_role, sender_name, text, read_by_host, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.classroomId,
      input.candidateId,
      input.senderRole,
      input.senderName.slice(0, 80),
      cleanText,
      input.senderRole === 'host' ? 1 : 0,
      now,
    ]
  );
  db.flush();
  return {
    id,
    classroomId: input.classroomId,
    candidateId: input.candidateId,
    senderRole: input.senderRole,
    senderName: input.senderName,
    text: cleanText,
    createdAt: now,
  };
}

export function listPrivateMessages(
  classroomId: string,
  candidateId: string,
  markReadByHost = false
): ClassroomPrivateMessage[] {
  if (markReadByHost) {
    raw().run(
      `UPDATE classroom_messages SET read_by_host = 1 WHERE classroom_id = ? AND candidate_id = ?`,
      [classroomId, candidateId]
    );
    db.flush();
  }
  const stmt = raw().prepare(
    `SELECT id, classroom_id, candidate_id, sender_role, sender_name, text, created_at
     FROM classroom_messages WHERE classroom_id = ? AND candidate_id = ? ORDER BY created_at ASC LIMIT 300`
  );
  stmt.bind([classroomId, candidateId]);
  const out: ClassroomPrivateMessage[] = [];
  while (stmt.step()) {
    const r = stmt.get();
    out.push({
      id: String(r[0]),
      classroomId: String(r[1]),
      candidateId: String(r[2]),
      senderRole: String(r[3]) as 'host' | 'candidate',
      senderName: String(r[4]),
      text: String(r[5]),
      createdAt: String(r[6]),
    });
  }
  stmt.free();
  return out;
}

export function addAnnouncement(input: {
  classroomId: string;
  audience: ClassroomAnnouncement['audience'];
  kind: ClassroomAnnouncement['kind'];
  text: string;
  senderName: string;
  pinned?: boolean;
}): ClassroomAnnouncement {
  const id = `ann-${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const cleanText = input.text.trim().slice(0, 1500);
  raw().run(
    `INSERT INTO classroom_announcements (
      id, classroom_id, audience, kind, text, sender_name, pinned, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.classroomId, input.audience, input.kind, cleanText, input.senderName, input.pinned ? 1 : 0, now]
  );
  db.flush();
  return {
    id,
    classroomId: input.classroomId,
    audience: input.audience,
    kind: input.kind,
    text: cleanText,
    senderName: input.senderName,
    pinned: Boolean(input.pinned),
    createdAt: now,
  };
}

export function listAnnouncements(classroomId: string): ClassroomAnnouncement[] {
  const stmt = raw().prepare(
    `SELECT id, classroom_id, audience, kind, text, sender_name, pinned, created_at
     FROM classroom_announcements WHERE classroom_id = ? ORDER BY created_at DESC LIMIT 100`
  );
  stmt.bind([classroomId]);
  const out: ClassroomAnnouncement[] = [];
  while (stmt.step()) {
    const r = stmt.get();
    out.push({
      id: String(r[0]),
      classroomId: String(r[1]),
      audience: String(r[2]) as ClassroomAnnouncement['audience'],
      kind: String(r[3]) as ClassroomAnnouncement['kind'],
      text: String(r[4]),
      senderName: String(r[5]),
      pinned: Number(r[6]) === 1,
      createdAt: String(r[7]),
    });
  }
  stmt.free();
  return out;
}

export function createHelpRequest(input: {
  classroomId: string;
  candidateId: string;
  candidateName: string;
  rollNumber: string;
  category: ClassroomHelpRequest['category'];
  message: string;
}): ClassroomHelpRequest {
  const id = `hlp-${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  raw().run(
    `INSERT INTO classroom_help_requests (
      id, classroom_id, candidate_id, candidate_name, roll_number, category, message, status, resolution_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', '', ?)`,
    [
      id,
      input.classroomId,
      input.candidateId,
      input.candidateName,
      input.rollNumber,
      input.category,
      input.message.trim().slice(0, 600),
      now,
    ]
  );
  db.flush();
  return {
    id,
    classroomId: input.classroomId,
    candidateId: input.candidateId,
    candidateName: input.candidateName,
    rollNumber: input.rollNumber,
    category: input.category,
    message: input.message.trim().slice(0, 600),
    status: 'open',
    resolutionNote: '',
    createdAt: now,
    resolvedAt: null,
  };
}

export function listHelpRequests(classroomId: string): ClassroomHelpRequest[] {
  const stmt = raw().prepare(
    `SELECT id, classroom_id, candidate_id, candidate_name, roll_number, category, message,
            status, resolution_note, created_at, resolved_at
     FROM classroom_help_requests WHERE classroom_id = ? ORDER BY created_at DESC LIMIT 200`
  );
  stmt.bind([classroomId]);
  const out: ClassroomHelpRequest[] = [];
  while (stmt.step()) {
    const r = stmt.get();
    out.push({
      id: String(r[0]),
      classroomId: String(r[1]),
      candidateId: String(r[2]),
      candidateName: String(r[3]),
      rollNumber: String(r[4] ?? ''),
      category: String(r[5]) as ClassroomHelpRequest['category'],
      message: String(r[6] ?? ''),
      status: String(r[7]) as ClassroomHelpRequest['status'],
      resolutionNote: String(r[8] ?? ''),
      createdAt: String(r[9]),
      resolvedAt: r[10] ? String(r[10]) : null,
    });
  }
  stmt.free();
  return out;
}

export function updateHelpRequest(
  classroomId: string,
  helpId: string,
  status: ClassroomHelpRequest['status'],
  note = ''
): boolean {
  const resolvedAt = status === 'resolved' ? new Date().toISOString() : null;
  raw().run(
    `UPDATE classroom_help_requests SET status = ?, resolution_note = ?, resolved_at = ?
     WHERE classroom_id = ? AND id = ?`,
    [status, note.slice(0, 400), resolvedAt, classroomId, helpId]
  );
  db.flush();
  return true;
}

/** Real Jaccard token-similarity review indicator (human review required, never auto-penalizes!). */
export function computeCodeSimilarity(classroomId: string): SimilarityPair[] {
  const candidates = listCandidates(classroomId, new Set()).filter((c) => c.status !== 'removed');
  const cls = getClassroomByCode(classroomId)?.record;
  if (!cls) return [];

  const tokenize = (code: string): Set<string> => {
    const stripped = code
      .replace(/\/\/.*$/gm, '')
      .replace(/#.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .toLowerCase();
    const tokens = stripped.match(/[a-z_][a-z0-9_]{1,}/g) ?? [];
    const common = new Set(['var', 'let', 'const', 'function', 'return', 'def', 'for', 'if', 'else', 'in', 'of', 'new', 'true', 'false', 'none', 'null']);
    return new Set(tokens.filter((t) => !common.has(t)));
  };

  const pairs: SimilarityPair[] = [];
  for (const q of cls.questions) {
    const entries: Array<{ c: ClassroomCandidate; code: string; lang: Language; set: Set<string> }> = [];
    for (const c of candidates) {
      const sub = c.submittedQuestions[q.problemId];
      const code = sub?.code ?? c.drafts[`${q.problemId}:${c.language}`] ?? '';
      if (code.trim().length < 40) continue;
      const set = tokenize(code);
      if (set.size < 4) continue;
      entries.push({ c, code, lang: sub?.language ?? c.language, set });
    }
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i];
        const b = entries[j];
        let intersect = 0;
        for (const t of a.set) if (b.set.has(t)) intersect++;
        const union = a.set.size + b.set.size - intersect;
        if (union === 0) continue;
        const pct = Math.round((intersect / union) * 100);
        if (pct >= 55) {
          pairs.push({
            problemId: q.problemId,
            candidateAId: a.c.id,
            candidateAName: a.c.displayName,
            candidateARoll: a.c.rollNumber,
            candidateBId: b.c.id,
            candidateBName: b.c.displayName,
            candidateBRoll: b.c.rollNumber,
            language: a.lang,
            similarityPct: pct,
            note: 'Review indicator only — standard algorithms naturally share structure.',
          });
        }
      }
    }
  }
  return pairs.sort((x, y) => y.similarityPct - x.similarityPct).slice(0, 50);
}
