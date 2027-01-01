import crypto from 'node:crypto';
import type { Express, Request } from 'express';
import type { Server, Socket } from 'socket.io';
import type { Language, UserProfile } from '../shared/types.js';
import type { AssessmentSettings, QuestionAttemptRecord } from '../shared/assessmentTypes.js';
import { db } from './db.js';
import { verifyPassword } from './auth.js';
import { generateAiCodeReview } from './ai.js';
import { findProblem } from '../shared/problems.js';
import { gradeJavaScriptSubmission } from './jsGrader.js';
import {
  addAssessmentMessage,
  addAuditLog,
  advanceExpiredQuestions,
  buildLeaderboard,
  buildLobbyEntries,
  canCandidatesViewResults,
  createAssessment,
  deleteAssessment,
  getAssessmentByCode,
  getParticipantById,
  getParticipantByToken,
  getUnreadCountMap,
  initAssessmentSchema,
  initializeAttemptsForParticipant,
  listAssessmentMessages,
  listAssessmentsForCandidate,
  listAssessmentsForOwner,
  listParticipantRows,
  listTemplates,
  normalizeQuestions,
  registerOrRestoreParticipant,
  saveParticipant,
  saveTemplate,
  toParticipantPublic,
  toPublicAssessment,
  updateAssessment,
} from './assessmentDb.js';

function verifyHost(
  codeOrId: string,
  user: UserProfile | null,
  hostKey: string | null | undefined
): boolean {
  const a = getAssessmentByCode(codeOrId);
  if (!a) return false;
  if (user && a.ownerUserId && a.ownerUserId === user.id) return true;
  if (hostKey) {
    const h = crypto.createHash('sha256').update(hostKey).digest('hex');
    if (h === a.hostKeyHash) return true;
  }
  return false;
}

function parseKeysHeader(req: Request): Record<string, string> {
  const raw = req.headers['x-assessment-host-keys'];
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v) out[k.toUpperCase()] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function registerAssessmentModule(
  app: Express,
  io: Server,
  getSessionUser: (req: Request) => UserProfile | null
): void {
  initAssessmentSchema();

  // Persistent idempotency table to prevent duplicate assessment creation on double-clicks / retries
  db.getRawDb().run(`
    CREATE TABLE IF NOT EXISTS assessment_idempotency (
      request_id TEXT PRIMARY KEY,
      assessment_code TEXT NOT NULL,
      host_key TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS assessment_invites (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      roll_no TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);
  db.flush();

  // Online socket presence: assessmentId -> Map<participantId, Set<socketId>>
  const onlinePresence = new Map<string, Map<string, Set<string>>>();

  const getOnlineIds = (assessmentId: string): Set<string> => {
    const m = onlinePresence.get(assessmentId);
    if (!m) return new Set();
    const out = new Set<string>();
    for (const [pid, socks] of m.entries()) {
      if (socks.size > 0) out.add(pid);
    }
    return out;
  };

  const hostRoom = (id: string) => `asmt-host:${id}`;
  const partRoom = (id: string, pid: string) => `asmt-part:${id}:${pid}`;
  const allRoom = (id: string) => `asmt-all:${id}`;

  const evaluateFrozenAttempt = (assessmentId: string, participantId: string, questionId: string) => {
    const a = getAssessmentByCode(assessmentId);
    const p = a ? getParticipantById(a.id, participantId) : null;
    const att = p?.attempts.find((x) => x.questionId === questionId);
    if (!a || !p || !att) return;

    if (att.language !== 'javascript') {
      if (att.evaluatedFromCode !== att.code && att.lastOutputCode !== att.code) {
        att.evaluationStatus = 'pending_eval';
        saveParticipant(p);
        emitLobbyAndHost(a.id);
      } else {
        att.evaluationStatus = 'evaluated';
        att.evaluatedFromCode = att.code;
        saveParticipant(p);
      }
      return;
    }

    const problem = findProblem(att.problemId);
    const frozenCode = att.code;
    gradeJavaScriptSubmission(frozenCode, problem)
      .then((res) => {
        const freshA = getAssessmentByCode(assessmentId);
        const freshP = freshA ? getParticipantById(freshA.id, participantId) : null;
        const freshAtt = freshP?.attempts.find((x) => x.questionId === questionId);
        if (!freshA || !freshP || !freshAtt) return;
        const total = res.totalCount ?? problem.testCases.length;
        const passed = res.passedCount ?? 0;
        freshAtt.passedCount = passed;
        freshAtt.totalCount = total;
        freshAtt.lastOutput = res;
        freshAtt.lastOutputCode = frozenCode;
        freshAtt.evaluatedFromCode = frozenCode;
        freshAtt.evaluationStatus = 'evaluated';
        if (freshAtt.status !== 'skipped') {
          const rawMarks = total > 0 ? Math.round((passed / total) * freshAtt.marks * 100) / 100 : 0;
          if (total > 0 && passed === 0 && freshA.settings.negativeMarkingPct > 0) {
            freshAtt.marksAwarded = -Math.round(((freshAtt.marks * freshA.settings.negativeMarkingPct) / 100) * 100) / 100;
          } else {
            freshAtt.marksAwarded = rawMarks;
          }
        }
        saveParticipant(freshP);
        const rows = listParticipantRows(freshA.id);
        io.to(partRoom(freshA.id, freshP.id)).emit('asmt:candidate_state', {
          assessment: toPublicAssessment(freshA, true),
          participant: toParticipantPublic(freshA, freshP, getOnlineIds(freshA.id), true),
          completedCountAll: rows.filter((x) => x.status === 'completed').length,
          totalCountAll: rows.length,
          leaderboard: canCandidatesViewResults(freshA) ? buildLeaderboard(freshA, freshP.id, false) : null,
        });
        emitLobbyAndHost(freshA.id);
      })
      .catch(() => {
        const freshP = getParticipantById(assessmentId, participantId);
        const freshAtt = freshP?.attempts.find((x) => x.questionId === questionId);
        if (freshP && freshAtt) {
          freshAtt.evaluationStatus = 'pending_eval';
          saveParticipant(freshP);
          emitLobbyAndHost(assessmentId);
        }
      });
  };

  const sweepAssessment = (assessmentId: string) => {
    const a = getAssessmentByCode(assessmentId);
    if (!a || a.status !== 'active') return;
    const now = Date.now();
    const rows = listParticipantRows(a.id);
    for (const p of rows) {
      const { changed, expiredQuestionIds } = advanceExpiredQuestions(a, p, now);
      if (changed) {
        const pub = toParticipantPublic(a, p, getOnlineIds(a.id), true);
        io.to(partRoom(a.id, p.id)).emit('asmt:candidate_state', {
          assessment: toPublicAssessment(a, true),
          participant: pub,
          completedCountAll: listParticipantRows(a.id).filter((x) => x.status === 'completed').length,
          totalCountAll: rows.length,
        });
        for (const qid of expiredQuestionIds) {
          evaluateFrozenAttempt(a.id, p.id, qid);
        }
      }
    }
  };

  const emitLobbyAndHost = (assessmentId: string) => {
    const a = getAssessmentByCode(assessmentId);
    if (!a) return;
    const onlineIds = getOnlineIds(a.id);
    const unread = getUnreadCountMap(a.id);
    const rows = listParticipantRows(a.id);
    const lobbyEntries = buildLobbyEntries(a.id, onlineIds);
    const hostParticipants = rows.map((p) => toParticipantPublic(a, p, onlineIds, true, unread));
    const completedAll = rows.filter((p) => p.status === 'completed').length;

    io.to(allRoom(a.id)).emit('asmt:lobby_update', {
      assessment: toPublicAssessment(a, false),
      lobby: lobbyEntries,
      completedCountAll: completedAll,
      totalCountAll: rows.length,
    });
    io.to(hostRoom(a.id)).emit('asmt:host_state', {
      assessment: toPublicAssessment(a, true),
      participants: hostParticipants,
      leaderboard: buildLeaderboard(a, null, true),
    });
    io.emit('asmt:history_dirty', {
      code: a.code,
      status: a.status,
      completedCount: completedAll,
      participantCount: rows.length,
    });
  };

  const checkAutoEnd = (assessmentId: string) => {
    const a = getAssessmentByCode(assessmentId);
    if (!a || a.status !== 'active') return;
    const rows = listParticipantRows(a.id);
    if (rows.length > 0 && rows.every((p) => p.status === 'completed')) {
      const autoRelease =
        a.settings.resultsVisibility !== 'hidden' && a.settings.autoReleaseResults !== false;
      const updated = updateAssessment(a.id, {
        status: 'ended',
        endedAt: Date.now(),
        settings: { ...a.settings, resultsReleased: autoRelease ? true : a.settings.resultsReleased },
      });
      if (updated) {
        io.to(allRoom(a.id)).emit('asmt:assessment_ended', {
          assessment: toPublicAssessment(updated, true),
        });
        emitLobbyAndHost(a.id);
      }
    }
  };

    const startAssessmentNow = (assessmentId: string, overrideStartAt?: number): boolean => {
      const a = getAssessmentByCode(assessmentId);
      if (!a || (a.status !== 'lobby' && a.status !== 'draft')) return false;
      const countdownMs = 3000;
      const startAt = overrideStartAt ?? Date.now() + countdownMs;
      const updated = updateAssessment(a.id, {
        status: 'starting',
        countdownEndsAt: startAt,
        startedAt: startAt,
      });
      if (!updated) return false;
      for (const p of listParticipantRows(a.id)) {
        p.attempts = initializeAttemptsForParticipant(updated, startAt);
        p.status = 'active';
        p.currentQuestionIndex = 0;
        saveParticipant(p);
      }
      io.to(allRoom(a.id)).emit('asmt:countdown', {
        assessment: toPublicAssessment(updated, true),
        countdownEndsAt: startAt,
        serverNow: Date.now(),
      });
      const delay = Math.max(50, startAt - Date.now() + 50);
      setTimeout(() => {
        const cur = getAssessmentByCode(a.id);
        if (!cur || cur.status !== 'starting') return;
        const active = updateAssessment(a.id, { status: 'active' });
        if (!active) return;
        const onlineIds = getOnlineIds(a.id);
        for (const p of listParticipantRows(a.id)) {
          io.to(partRoom(a.id, p.id)).emit('asmt:started', {
            assessment: toPublicAssessment(active, true),
            participant: toParticipantPublic(active, p, onlineIds, true),
          });
        }
        emitLobbyAndHost(a.id);
      }, delay);
      return true;
    };

    // Persistent server-side scheduler: auto-starts due scheduled assessments even with NO host browser open!
    const runSchedulerSweep = () => {
      const now = Date.now();
      const stmt = db.getRawDb().prepare(
        `SELECT code, status, scheduled_start_at, settings_json FROM assessments WHERE status = 'lobby' AND scheduled_start_at IS NOT NULL`
      );
      const dueCodes: string[] = [];
      while (stmt.step()) {
        const r = stmt.get();
        const code = String(r[0]);
        const sched = r[2] ? new Date(String(r[2])).getTime() : NaN;
        let autoStart = false;
        try {
          autoStart = Boolean(JSON.parse(String(r[3] ?? '{}')).autoStart);
        } catch {
          autoStart = false;
        }
        if (autoStart && Number.isFinite(sched) && now >= sched) {
          dueCodes.push(code);
        }
      }
      stmt.free();
      for (const c of dueCodes) {
        addAuditLog(getAssessmentByCode(c)?.id ?? c, null, 'auto_started', `Scheduled assessment ${c} auto-started by server scheduler`);
        startAssessmentNow(c, now);
      }
    };

    // Run immediately on boot (cold-start recovery!) and every 10s thereafter
    setTimeout(runSchedulerSweep, 1500);
    setInterval(runSchedulerSweep, 10_000);

    // --- Periodic server-authoritative deadline sweep (every 2s for active assessments) ---
    setInterval(() => {
      for (const asmtId of onlinePresence.keys()) {
        sweepAssessment(asmtId);
        checkAutoEnd(asmtId);
      }
    }, 2000);

  // --- REST API ---

  // List assessments owned by user / host keys
  app.get('/api/assessments', (req, res) => {
    const user = getSessionUser(req);
    const keys = parseKeysHeader(req);
    const assessments = listAssessmentsForOwner(user?.id ?? null, keys);
    res.json({ assessments });
  });

  // Candidate "My Assessments" history (authenticated)
  app.get('/api/assessments/my-history', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to view your assessment history.' });
      return;
    }
    res.json({ items: listAssessmentsForCandidate(user.id) });
  });

  // Templates CRUD (authenticated)
  app.get('/api/assessments/templates', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to view templates.' });
      return;
    }
    res.json({ templates: listTemplates(user.id) });
  });

  app.post('/api/assessments/templates', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to save assessment templates.' });
      return;
    }
    const body = req.body ?? {};
    const tpl = saveTemplate({
      ownerUserId: user.id,
      name: String(body.name ?? body.title ?? 'Assessment Template'),
      companyName: String(body.companyName ?? ''),
      roundName: String(body.roundName ?? ''),
      description: String(body.description ?? ''),
      instructions: String(body.instructions ?? ''),
      questions: body.questions,
      settings: body.settings,
    });
    res.status(201).json({ template: tpl });
  });

  // Create Assessment Room (idempotent via optional requestId to prevent duplicates!)
  app.post('/api/assessments', (req, res) => {
    const user = getSessionUser(req);
    const body = req.body ?? {};
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim().slice(0, 120) : '';
    if (requestId) {
      const stmt = db.getRawDb().prepare(
        `SELECT assessment_code, host_key FROM assessment_idempotency WHERE request_id = ? LIMIT 1`
      );
      stmt.bind([requestId]);
      if (stmt.step()) {
        const r = stmt.get();
        stmt.free();
        const existing = getAssessmentByCode(String(r[0]));
        if (existing) {
          res.status(200).json({
            assessment: toPublicAssessment(existing, true),
            hostKey: String(r[1]),
            deduplicated: true,
          });
          return;
        }
      } else {
        stmt.free();
      }
    }
    const created = createAssessment({
      ownerUserId: user?.id ?? null,
      title: String(body.title ?? 'Timed Coding Assessment'),
      companyName: typeof body.companyName === 'string' ? body.companyName : '',
      roundName: typeof body.roundName === 'string' ? body.roundName : '',
      description: typeof body.description === 'string' ? body.description : '',
      instructorName: user?.name || String(body.instructorName ?? 'Interviewer'),
      instructions: typeof body.instructions === 'string' ? body.instructions : '',
      questions: body.questions,
      settings: body.settings && typeof body.settings === 'object' ? (body.settings as Partial<AssessmentSettings>) : undefined,
      password: typeof body.password === 'string' ? body.password : undefined,
      scheduledStartAt: typeof body.scheduledStartAt === 'string' ? body.scheduledStartAt : null,
    });
    let assessment = created.assessment;
    const hostKey = created.hostKey;
    if (body.initialStatus === 'draft') {
      assessment = updateAssessment(assessment.id, { status: 'draft' }) ?? assessment;
    }
    if (requestId) {
      db.getRawDb().run(
        `INSERT OR IGNORE INTO assessment_idempotency (request_id, assessment_code, host_key, created_at) VALUES (?, ?, ?, ?)`,
        [requestId, assessment.code, hostKey, new Date().toISOString()]
      );
      db.flush();
    }
    addAuditLog(assessment.id, null, 'room_created', `Assessment created (${assessment.questions.length} questions)`);
    res.status(201).json({ assessment: toPublicAssessment(assessment, true), hostKey });
  });

  // Public info for lobby gate (NEVER leaks questions while in lobby!)
  app.get('/api/assessments/:code', (req, res) => {
    const a = getAssessmentByCode(req.params.code);
    if (!a) {
      res.status(404).json({ error: 'Assessment room not found.' });
      return;
    }
    res.json({
      assessment: toPublicAssessment(a, false),
      lobby: buildLobbyEntries(a.id, getOnlineIds(a.id)),
    });
  });

  // Reschedule or publish a draft / scheduled assessment (host only)
  app.patch('/api/assessments/:code/schedule', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    if (a.status !== 'lobby' && a.status !== 'draft') {
      res.status(400).json({ error: 'Cannot reschedule an assessment after it has started.' });
      return;
    }
    const body = req.body ?? {};
    let nextSched: string | null = a.scheduledStartAt;
    if (body.scheduledStartAt === null) {
      nextSched = null;
    } else if (typeof body.scheduledStartAt === 'string') {
      const trimmed = body.scheduledStartAt.trim();
      if (!trimmed) {
        nextSched = null;
      } else {
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) {
          res.status(400).json({ error: 'Invalid scheduledStartAt date.' });
          return;
        }
        nextSched = parsed.toISOString();
      }
    }
    const nextAuto = typeof body.autoStart === 'boolean' ? body.autoStart : a.settings.autoStart;
    const nextTz = typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : a.settings.timezone;
    const nextJoinDeadline =
      body.joiningDeadlineAt === null
        ? null
        : typeof body.joiningDeadlineAt === 'string'
        ? body.joiningDeadlineAt
        : a.settings.joiningDeadlineAt;
    const nextStatus = body.status === 'cancelled' ? 'cancelled' : body.publish ? 'lobby' : a.status;
    db.getRawDb().run(
      `UPDATE assessments SET scheduled_start_at = ?, status = ?, settings_json = ?, updated_at = ? WHERE id = ?`,
      [
        nextSched,
        nextStatus,
        JSON.stringify({
          ...a.settings,
          autoStart: nextAuto,
          timezone: nextTz,
          joiningDeadlineAt: nextJoinDeadline,
        }),
        new Date().toISOString(),
        a.id,
      ]
    );
    db.flush();
    emitLobbyAndHost(a.id);
    const updated = getAssessmentByCode(a.id)!;
    res.json({ assessment: toPublicAssessment(updated, true) });
  });

  // Delete Assessment (owner or host key only)
  app.delete('/api/assessments/:code', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a) {
      res.status(404).json({ error: 'Assessment not found.' });
      return;
    }
    if (!verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    deleteAssessment(a.id);
    res.json({ ok: true });
  });

  // Join waiting lobby (or restore session)
  app.post('/api/assessments/:code/join', (req, res) => {
    const a = getAssessmentByCode(req.params.code);
    if (!a) {
      res.status(404).json({ error: 'Assessment not found.' });
      return;
    }
    if (a.expiresAt && new Date(a.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ error: 'This invitation link has expired.' });
      return;
    }
    const body = req.body ?? {};
    const existingToken = typeof body.candidateToken === 'string' ? body.candidateToken : null;
    const isRestore = Boolean(existingToken && getParticipantByToken(a.id, existingToken));

    if (!isRestore && a.status === 'active' && !a.settings.allowLateJoin) {
      res.status(403).json({ error: 'This assessment has already started and late joining is disabled.' });
      return;
    }
    if (!isRestore && a.status === 'ended') {
      res.status(403).json({ error: 'This assessment has already ended.' });
      return;
    }
    if (!isRestore && a.passwordHash) {
      const pw = typeof body.password === 'string' ? body.password : '';
      if (!pw) {
        res.status(401).json({ error: 'Room password required.', passwordRequired: true });
        return;
      }
      if (!verifyPassword(pw, a.passwordHash)) {
        res.status(401).json({ error: 'Incorrect room password.', passwordRequired: true });
        return;
      }
    }

    const user = getSessionUser(req);
    const displayName = user?.name || String(body.displayName ?? '').trim();
    if (!isRestore && !displayName) {
      res.status(400).json({ error: 'Please enter your display name.' });
      return;
    }
    if (!isRestore && listParticipantRows(a.id).length >= a.settings.maxCandidates) {
      res.status(403).json({ error: 'Assessment room is at maximum capacity.' });
      return;
    }

    const { participant, token, restored } = registerOrRestoreParticipant({
      assessment: a,
      existingToken,
      userId: user?.id ?? null,
      displayName: displayName || 'Candidate',
      email: user?.email || (typeof body.email === 'string' ? body.email : ''),
    });

    // If late join while active, initialize attempts immediately from NOW
    if (!restored && a.status === 'active' && a.settings.allowLateJoin && participant.attempts.length === 0) {
      participant.attempts = initializeAttemptsForParticipant(a, Date.now());
      participant.status = 'active';
      saveParticipant(participant);
    }
    // Catch up any offline expired deadlines on restore!
    if (restored && a.status === 'active') {
      const { expiredQuestionIds } = advanceExpiredQuestions(a, participant, Date.now());
      for (const qid of expiredQuestionIds) evaluateFrozenAttempt(a.id, participant.id, qid);
    }

    emitLobbyAndHost(a.id);
    const includeQuestions = a.status !== 'lobby';
    res.status(restored ? 200 : 201).json({
      assessment: toPublicAssessment(a, includeQuestions),
      participant: toParticipantPublic(a, participant, getOnlineIds(a.id), includeQuestions),
      candidateToken: token,
      restored,
      lobby: buildLobbyEntries(a.id, getOnlineIds(a.id)),
    });
  });

  // Host dashboard snapshot
  app.get('/api/assessments/:code/host', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a) {
      res.status(404).json({ error: 'Assessment not found.' });
      return;
    }
    if (!verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    sweepAssessment(a.id);
    const onlineIds = getOnlineIds(a.id);
    const unread = getUnreadCountMap(a.id);
    res.json({
      assessment: toPublicAssessment(a, true),
      participants: listParticipantRows(a.id).map((p) => toParticipantPublic(a, p, onlineIds, true, unread)),
      leaderboard: buildLeaderboard(a, null, true),
    });
  });

  // Manual re-evaluate endpoint for host (re-grades exact frozen JS submission!)
  app.post('/api/assessments/:code/participants/:pid/reeval', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const qId = typeof req.body?.questionId === 'string' ? req.body.questionId : '';
    if (!qId) {
      res.status(400).json({ error: 'questionId required.' });
      return;
    }
    evaluateFrozenAttempt(a.id, req.params.pid, qId);
    res.json({ ok: true, queued: true });
  });

  // Real Gemini AI post-submission evaluation (host only, honest 503 if unconfigured!)
  app.post('/api/assessments/:code/participants/:pid/ai-eval', async (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const p = getParticipantById(a.id, req.params.pid);
    if (!p) {
      res.status(404).json({ error: 'Candidate not found.' });
      return;
    }
    const qId = typeof req.body?.questionId === 'string' ? req.body.questionId : null;
    const targetAtt = p.attempts.find((x) => (qId ? x.questionId === qId : x.status !== 'pending'));
    if (!targetAtt) {
      res.status(400).json({ error: 'No submitted attempt found for AI review.' });
      return;
    }
    const aiRes = await generateAiCodeReview({
      problemTitle: targetAtt.title,
      language: targetAtt.language,
      code: targetAtt.code || '// (empty submission)',
      passedCount: targetAtt.passedCount,
      totalCount: targetAtt.totalCount,
    });
    if (!aiRes.configured || !aiRes.review) {
      res.status(503).json({
        error: aiRes.message || 'AI evaluation service is not configured on this server. Your submissions are safely preserved for manual review.',
      });
      return;
    }
    targetAtt.aiFeedback = aiRes.review;
    saveParticipant(p);
    emitLobbyAndHost(a.id);
    res.json({ ok: true, questionId: targetAtt.questionId, feedback: aiRes.review, model: aiRes.model });
  });

  // Batch AI review queue: evaluate up to 20 unreviewed submitted/timed-out attempts sequentially (host only)
  app.post('/api/assessments/:code/ai-eval-all', async (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const rows = listParticipantRows(a.id);
    const targets: Array<{ pid: string; qid: string }> = [];
    for (const p of rows) {
      for (const att of p.attempts) {
        if ((att.status === 'submitted' || att.status === 'timed_out') && !att.aiFeedback) {
          targets.push({ pid: p.id, qid: att.questionId });
        }
      }
    }
    if (targets.length === 0) {
      res.json({ ok: true, evaluated: 0, skipped: 0, failed: 0, message: 'No unreviewed submitted attempts remaining.' });
      return;
    }
    const batch = targets.slice(0, 20);
    let evaluated = 0;
    let failed = 0;
    let lastModel: string | null = null;
    for (const t of batch) {
      const p = getParticipantById(a.id, t.pid);
      const att = p?.attempts.find((x) => x.questionId === t.qid);
      if (!p || !att) continue;
      const aiRes = await generateAiCodeReview({
        problemTitle: att.title,
        language: att.language,
        code: att.code || '// (empty submission)',
        passedCount: att.passedCount,
        totalCount: att.totalCount,
      });
      if (!aiRes.configured) {
        res.status(503).json({
          error: aiRes.message || 'AI evaluation service is not configured on this server.',
          evaluated,
          remaining: targets.length - evaluated,
        });
        return;
      }
      if (aiRes.review) {
        att.aiFeedback = aiRes.review;
        saveParticipant(p);
        evaluated++;
        lastModel = aiRes.model ?? lastModel;
      } else {
        failed++;
      }
    }
    emitLobbyAndHost(a.id);
    res.json({
      ok: true,
      evaluated,
      failed,
      remaining: Math.max(0, targets.length - batch.length),
      model: lastModel,
    });
  });

  // --- Phase 6: Bulk CSV Candidate Invite List (host only) ---
  app.get('/api/assessments/:code/invites', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const stmt = db.getRawDb().prepare(
      `SELECT id, display_name, email, roll_no, created_at FROM assessment_invites WHERE assessment_id = ? ORDER BY created_at DESC`
    );
    stmt.bind([a.id]);
    const invites: Array<{ id: string; displayName: string; email: string; rollNo: string; createdAt: string; joined: boolean }> = [];
    const joinedNames = new Set(listParticipantRows(a.id).map((p) => p.displayName.trim().toLowerCase()));
    while (stmt.step()) {
      const r = stmt.get();
      const displayName = String(r[1]);
      invites.push({
        id: String(r[0]),
        displayName,
        email: String(r[2] ?? ''),
        rollNo: String(r[3] ?? ''),
        createdAt: String(r[4]),
        joined: joinedNames.has(displayName.trim().toLowerCase()),
      });
    }
    stmt.free();
    res.json({ invites });
  });

  app.post('/api/assessments/:code/invites/import', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
    const lines = csvText
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean)
      .slice(0, 200);
    if (lines.length === 0) {
      res.status(400).json({ error: 'Provide at least one CSV row (name,email,rollNo).' });
      return;
    }
    const existingKeys = new Set<string>();
    const q = db.getRawDb().prepare(`SELECT display_name, email FROM assessment_invites WHERE assessment_id = ?`);
    q.bind([a.id]);
    while (q.step()) {
      const r = q.get();
      existingKeys.add(`${String(r[0]).trim().toLowerCase()}|${String(r[1] ?? '').trim().toLowerCase()}`);
    }
    q.free();

    let added = 0;
    const now = new Date().toISOString();
    for (let idx = 0; idx < lines.length; idx++) {
      const parts = lines[idx].split(',').map((s: string) => s.trim().replace(/^["']|["']$/g, ''));
      const displayName = (parts[0] ?? '').slice(0, 80);
      const email = (parts[1] ?? '').slice(0, 120);
      const rollNo = (parts[2] ?? '').slice(0, 40);
      if (idx === 0 && /^(name|display_name|student|candidate)$/i.test(displayName)) continue;
      if (!displayName) continue;
      const key = `${displayName.toLowerCase()}|${email.toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      const id = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      db.getRawDb().run(
        `INSERT INTO assessment_invites (id, assessment_id, display_name, email, roll_no, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        [id, a.id, displayName, email, rollNo, now]
      );
      added++;
    }
    db.flush();
    res.json({ ok: true, added });
  });

  app.delete('/api/assessments/:code/invites/:invId', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    db.getRawDb().run(`DELETE FROM assessment_invites WHERE id = ? AND assessment_id = ?`, [req.params.invId, a.id]);
    db.flush();
    res.json({ ok: true });
  });

  // --- Phase 6: Jaccard Code Similarity Review Indicator (host only, human review required!) ---
  app.get('/api/assessments/:code/similarity', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a || !verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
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
    const rows = listParticipantRows(a.id);
    const pairs: Array<{
      questionId: string;
      questionTitle: string;
      aName: string;
      bName: string;
      aLang: string;
      bLang: string;
      aCode: string;
      bCode: string;
      similarityPct: number;
    }> = [];

    for (const q of a.questions) {
      const entries: Array<{ name: string; lang: string; code: string; set: Set<string> }> = [];
      for (const p of rows) {
        const att = p.attempts.find((x) => x.questionId === q.id);
        const code = att?.code ?? '';
        if (code.trim().length < 30) continue;
        const set = tokenize(code);
        if (set.size < 4) continue;
        entries.push({ name: p.displayName, lang: att?.language ?? 'javascript', code, set });
      }
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const x = entries[i];
          const y = entries[j];
          let intersect = 0;
          for (const t of x.set) if (y.set.has(t)) intersect++;
          const union = x.set.size + y.set.size - intersect;
          if (!union) continue;
          const pct = Math.round((intersect / union) * 100);
          if (pct >= 40) {
            pairs.push({
              questionId: q.id,
              questionTitle: q.title,
              aName: x.name,
              bName: y.name,
              aLang: x.lang,
              bLang: y.lang,
              aCode: x.code,
              bCode: y.code,
              similarityPct: pct,
            });
          }
        }
      }
    }
    pairs.sort((x, y) => y.similarityPct - x.similarityPct);
    res.json({ pairs: pairs.slice(0, 50) });
  });

  // Secure CSV Export (header or HttpOnly cookie ONLY — rejects ?hostKey=!)
  app.get('/api/assessments/:code/export/csv', (req, res) => {
    if (typeof req.query.hostKey === 'string') {
      res.status(400).json({ error: 'Credentials in URL query parameters are forbidden. Use x-host-key header.' });
      return;
    }
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const a = getAssessmentByCode(req.params.code);
    if (!a) {
      res.status(404).json({ error: 'Assessment not found.' });
      return;
    }
    if (!verifyHost(a.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const lb = buildLeaderboard(a, null, true);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Rank',
      'Candidate',
      ...a.questions.map((q, i) => `Q${i + 1}: ${q.title} (/${q.marks})`),
      'Total',
      'Max',
      'Percentage',
      'Solved',
      'Time Spent (s)',
      'Status',
    ];
    const rows = lb.map((e) => [
      e.rank,
      e.displayName,
      ...e.questionMarks,
      e.totalScore,
      e.maxScore,
      `${e.percentage}%`,
      e.solvedCount,
      e.totalTimeSpentSec,
      e.status,
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="assessment-${a.code}-results.csv"`);
    res.send(csv);
  });

  // Candidate own state + leaderboard (when allowed!)
  app.get('/api/assessments/:code/me', (req, res) => {
    const token = typeof req.headers['x-candidate-token'] === 'string' ? req.headers['x-candidate-token'] : '';
    const a = getAssessmentByCode(req.params.code);
    if (!a || !token) {
      res.status(401).json({ error: 'Valid candidate token required.' });
      return;
    }
    const p = getParticipantByToken(a.id, token);
    if (!p) {
      res.status(401).json({ error: 'Session expired.' });
      return;
    }
    const { expiredQuestionIds } = advanceExpiredQuestions(a, p, Date.now());
    for (const qid of expiredQuestionIds) evaluateFrozenAttempt(a.id, p.id, qid);
    const rows = listParticipantRows(a.id);
    const canShowResults = canCandidatesViewResults(a);
    res.json({
      assessment: toPublicAssessment(a, a.status !== 'lobby'),
      participant: toParticipantPublic(a, p, getOnlineIds(a.id), a.status !== 'lobby'),
      completedCountAll: rows.filter((x) => x.status === 'completed').length,
      totalCountAll: rows.length,
      leaderboard: canShowResults ? buildLeaderboard(a, p.id, false) : null,
    });
  });

  // --- SOCKET.IO (`asmt:*`) ---
  io.on('connection', (socket: Socket) => {
    let joinedId: string | null = null;
    let role: 'host' | 'candidate' | null = null;
    let partId: string | null = null;

    socket.on(
      'asmt:join_host',
      (payload: { code: string; hostKey?: string }, ack?: (res: unknown) => void) => {
        const a = getAssessmentByCode(String(payload?.code ?? ''));
        if (!a) {
          ack?.({ ok: false, error: 'Assessment not found.' });
          return;
        }
        const hostKey = typeof payload?.hostKey === 'string' ? payload.hostKey : null;
        const fakeReq = { headers: { cookie: socket.handshake.headers.cookie ?? '' } } as Request;
        const user = getSessionUser(fakeReq);
        if (!verifyHost(a.id, user, hostKey)) {
          ack?.({ ok: false, error: 'Unauthorized host credentials.' });
          return;
        }
        joinedId = a.id;
        role = 'host';
        partId = null;
        socket.join(hostRoom(a.id));
        socket.join(allRoom(a.id));
        sweepAssessment(a.id);
        const onlineIds = getOnlineIds(a.id);
        const unread = getUnreadCountMap(a.id);
        ack?.({
          ok: true,
          assessment: toPublicAssessment(a, true),
          participants: listParticipantRows(a.id).map((p) => toParticipantPublic(a, p, onlineIds, true, unread)),
          leaderboard: buildLeaderboard(a, null, true),
        });
      }
    );

    socket.on(
      'asmt:join_candidate',
      (payload: { code: string; candidateToken: string }, ack?: (res: unknown) => void) => {
        const a = getAssessmentByCode(String(payload?.code ?? ''));
        if (!a || !payload?.candidateToken) {
          ack?.({ ok: false, error: 'Invalid room or token.' });
          return;
        }
        const p = getParticipantByToken(a.id, payload.candidateToken);
        if (!p) {
          ack?.({ ok: false, error: 'Session expired.' });
          return;
        }
        joinedId = a.id;
        role = 'candidate';
        partId = p.id;
        let m = onlinePresence.get(a.id);
        if (!m) {
          m = new Map();
          onlinePresence.set(a.id, m);
        }
        let s = m.get(p.id);
        if (!s) {
          s = new Set();
          m.set(p.id, s);
        }
        s.add(socket.id);
        socket.join(partRoom(a.id, p.id));
        socket.join(allRoom(a.id));

        const { expiredQuestionIds } = advanceExpiredQuestions(a, p, Date.now());
        for (const qid of expiredQuestionIds) evaluateFrozenAttempt(a.id, p.id, qid);
        emitLobbyAndHost(a.id);

        const rows = listParticipantRows(a.id);
        const canShowResults = canCandidatesViewResults(a);
        ack?.({
          ok: true,
          assessment: toPublicAssessment(a, a.status !== 'lobby'),
          participant: toParticipantPublic(a, p, getOnlineIds(a.id), a.status !== 'lobby'),
          lobby: buildLobbyEntries(a.id, getOnlineIds(a.id)),
          messages: listAssessmentMessages(a.id, p.id, false),
          completedCountAll: rows.filter((x) => x.status === 'completed').length,
          totalCountAll: rows.length,
          leaderboard: canShowResults ? buildLeaderboard(a, p.id, false) : null,
        });
      }
    );

    // Candidate marks Ready / Unready / Fullscreen state in lobby
    socket.on('asmt:cand_ready', (payload: { ready: boolean; fullscreen?: boolean }) => {
      if (!joinedId || role !== 'candidate' || !partId) return;
      const a = getAssessmentByCode(joinedId);
      const p = getParticipantById(joinedId, partId);
      if (!a || !p) return;
      p.ready = Boolean(payload.ready);
      if (payload.fullscreen !== undefined) p.fullscreen = Boolean(payload.fullscreen);
      saveParticipant(p);
      io.to(partRoom(a.id, p.id)).emit('asmt:candidate_state', {
        assessment: toPublicAssessment(a, a.status !== 'lobby'),
        participant: toParticipantPublic(a, p, getOnlineIds(a.id), a.status !== 'lobby'),
      });
      emitLobbyAndHost(a.id);
    });

    // Host updates questions / timers / marks while in lobby
    socket.on(
      'asmt:host_update_config',
      (payload: { questions?: unknown; settings?: Partial<AssessmentSettings> }, ack?: (res: unknown) => void) => {
        if (!joinedId || role !== 'host') return;
        const a = getAssessmentByCode(joinedId);
        if (!a) return;
        if (a.status !== 'lobby') {
          ack?.({ ok: false, error: 'Questions are locked once the assessment starts.' });
          return;
        }
        const updated = updateAssessment(a.id, {
          questions: payload.questions ? normalizeQuestions(payload.questions) : a.questions,
          settings: payload.settings ? { ...a.settings, ...payload.settings } : a.settings,
        });
        emitLobbyAndHost(a.id);
        ack?.({ ok: true, assessment: updated ? toPublicAssessment(updated, true) : null });
      }
    );

    // Host broadcast announcement to all participants
    socket.on('asmt:host_announcement', (payload: { text: string }) => {
      if (!joinedId || role !== 'host' || !payload?.text?.trim()) return;
      const a = getAssessmentByCode(joinedId);
      if (!a) return;
      const clean = payload.text.trim().slice(0, 600);
      addAuditLog(a.id, null, 'announcement', clean);
      io.to(allRoom(a.id)).emit('asmt:announcement', {
        text: clean,
        senderName: a.instructorName,
        createdAt: new Date().toISOString(),
      });
    });

    // Candidate Raise Hand / Help Request
    socket.on('asmt:cand_help', (payload: { text?: string }) => {
      if (!joinedId || role !== 'candidate' || !partId) return;
      const a = getAssessmentByCode(joinedId);
      const p = getParticipantById(joinedId, partId);
      if (!a || !p) return;
      const note = (payload?.text ?? 'Raised hand for assistance').trim().slice(0, 300);
      addAuditLog(a.id, p.id, 'help_requested', `${p.displayName}: ${note}`);
      io.to(hostRoom(a.id)).emit('asmt:help', {
        participantId: p.id,
        displayName: p.displayName,
        text: note,
        createdAt: new Date().toISOString(),
      });
    });

    // Server-authoritative clock resync on tab focus / visibility restore
    socket.on('asmt:sync_time', (_p: unknown, ack?: (res: unknown) => void) => {
      if (!joinedId) return;
      const a = getAssessmentByCode(joinedId);
      if (!a) return;
      ack?.({ ok: true, serverNow: Date.now(), status: a.status });
    });

    // Host starts the round with synchronized 3-2-1 countdown & authoritative server timestamp!
    socket.on('asmt:host_start', (_p: unknown, ack?: (res: unknown) => void) => {
      if (!joinedId || role !== 'host') return;
      const a = getAssessmentByCode(joinedId);
      if (!a) return;
      if (a.status !== 'lobby' && a.status !== 'draft') {
        ack?.({ ok: false, error: 'Assessment has already started.' });
        return;
      }
      const startAt = Date.now() + 3000;
      const ok = startAssessmentNow(a.id, startAt);
      ack?.({ ok, startsAt: startAt });
    });

    // Host controls: end assessment, release results, lock/unlock candidate, approve feedback, override marks
    socket.on(
      'asmt:host_action',
      (payload: {
        action: 'end_all' | 'release_results' | 'lock' | 'unlock' | 'approve_ai' | 'override_marks' | 'approve' | 'remove';
        participantId?: string;
        questionId?: string;
        marks?: number;
        feedback?: string;
        reason?: string;
      }) => {
        if (!joinedId || role !== 'host') return;
        const a = getAssessmentByCode(joinedId);
        if (!a) return;

        if (payload.action === 'approve' && payload.participantId) {
          const p = getParticipantById(a.id, payload.participantId);
          if (p) {
            p.approved = true;
            saveParticipant(p);
          }
        } else if (payload.action === 'remove' && payload.participantId) {
          const p = getParticipantById(a.id, payload.participantId);
          if (p) {
            p.status = 'completed';
            p.lockReason = 'Removed by interviewer';
            p.completedAt = new Date().toISOString();
            saveParticipant(p);
            io.to(partRoom(a.id, p.id)).emit('asmt:removed', { reason: 'You were removed from this assessment by the interviewer.' });
          }
        } else if (payload.action === 'end_all') {
          const now = Date.now();
          const toGrade: Array<{ pid: string; qid: string }> = [];
          for (const p of listParticipantRows(a.id)) {
            if (p.status !== 'completed') {
              for (const at of p.attempts) {
                if (at.status === 'active') {
                  at.status = 'timed_out';
                  at.submittedAt = now;
                  at.timeSpentSec = at.startedAt ? Math.max(0, Math.round((now - at.startedAt) / 1000)) : 0;
                  at.evaluationStatus = 'pending_eval';
                  toGrade.push({ pid: p.id, qid: at.questionId });
                }
              }
              p.status = 'completed';
              p.completedAt = new Date(now).toISOString();
              saveParticipant(p);
            }
          }
          const autoRel = a.settings.resultsVisibility !== 'hidden' && a.settings.autoReleaseResults !== false;
          const ended = updateAssessment(a.id, {
            status: 'ended',
            endedAt: now,
            settings: { ...a.settings, resultsReleased: autoRel ? true : a.settings.resultsReleased },
          });
          if (ended) {
            io.to(allRoom(a.id)).emit('asmt:assessment_ended', {
              assessment: toPublicAssessment(ended, true),
            });
          }
          for (const item of toGrade) evaluateFrozenAttempt(a.id, item.pid, item.qid);
        } else if (payload.action === 'release_results') {
          const upd = updateAssessment(a.id, {
            settings: { ...a.settings, resultsReleased: true },
          });
          if (upd) {
            io.to(allRoom(a.id)).emit('asmt:results_released', {
              assessment: toPublicAssessment(upd, true),
            });
          }
        } else if (payload.participantId) {
          const p = getParticipantById(a.id, payload.participantId);
          if (!p) return;
          if (payload.action === 'lock') {
            p.status = 'locked';
            p.lockReason = payload.reason || 'Locked by interviewer';
            saveParticipant(p);
          } else if (payload.action === 'unlock') {
            p.status = 'active';
            p.lockReason = null;
            saveParticipant(p);
          } else if (payload.action === 'approve_ai' && payload.questionId) {
            const at = p.attempts.find((x) => x.questionId === payload.questionId);
            if (at) {
              at.aiApproved = true;
              saveParticipant(p);
            }
          } else if (payload.action === 'override_marks' && payload.questionId) {
            const at = p.attempts.find((x) => x.questionId === payload.questionId);
            if (at) {
              if (typeof payload.marks === 'number' && Number.isFinite(payload.marks)) {
                at.manualOverrideMarks = Math.max(0, Math.min(at.marks, payload.marks));
              }
              if (typeof payload.feedback === 'string') {
                at.hostFeedback = payload.feedback.slice(0, 1500);
              }
              saveParticipant(p);
            }
          }
          io.to(partRoom(a.id, p.id)).emit('asmt:candidate_state', {
            assessment: toPublicAssessment(a, true),
            participant: toParticipantPublic(a, p, getOnlineIds(a.id), true),
          });
        }
        emitLobbyAndHost(a.id);
      }
    );

    // Candidate autosave code on current active question ONLY
    socket.on(
      'asmt:cand_code',
      (payload: {
        language: Language;
        code: string;
        runCountDelta?: number;
        passedCount?: number;
        totalCount?: number;
        lastOutput?: import('../shared/types.js').RunOutput | null;
      }) => {
        if (!joinedId || role !== 'candidate' || !partId) return;
        const a = getAssessmentByCode(joinedId);
        const p = getParticipantById(joinedId, partId);
        if (!a || !p || a.status !== 'active') return;
        const { changed, expiredQuestionIds } = advanceExpiredQuestions(a, p, Date.now());
        if (changed) {
          io.to(partRoom(a.id, p.id)).emit('asmt:candidate_state', {
            assessment: toPublicAssessment(a, true),
            participant: toParticipantPublic(a, p, getOnlineIds(a.id), true),
          });
          for (const qid of expiredQuestionIds) evaluateFrozenAttempt(a.id, p.id, qid);
          emitLobbyAndHost(a.id);
          return;
        }
        if (p.status !== 'active') return;
        const cur = p.attempts[p.currentQuestionIndex];
        if (!cur || cur.status !== 'active') return;
        const lang: Language = a.settings.allowedLanguages.includes(payload.language) ? payload.language : cur.language;
        cur.language = lang;
        if (typeof payload.code === 'string') {
          cur.code = payload.code.slice(0, 100_000);
          cur.drafts[lang] = cur.code;
        }
        if (payload.runCountDelta) cur.runCount += 1;
        if (typeof payload.passedCount === 'number' && typeof payload.totalCount === 'number') {
          cur.passedCount = Math.max(0, Math.min(payload.totalCount, Math.round(payload.passedCount)));
          cur.totalCount = Math.max(0, Math.round(payload.totalCount));
        }
        if (payload.lastOutput) {
          cur.lastOutput = payload.lastOutput;
          cur.lastOutputCode = cur.code;
        }
        saveParticipant(p);
        io.to(hostRoom(a.id)).emit('asmt:host_part_update', toParticipantPublic(a, p, getOnlineIds(a.id), true));
      }
    );

    // Submit & Next OR Skip Question (server-authoritative transition — next question gets FULL configured duration!)
    const finishCurrentAndAdvance = (
      mode: 'submit' | 'skip',
      payload: { code?: string; language?: Language; passedCount?: number; totalCount?: number },
      ack?: (res: unknown) => void
    ) => {
      if (!joinedId || role !== 'candidate' || !partId) return;
      const a = getAssessmentByCode(joinedId);
      const p = getParticipantById(joinedId, partId);
      if (!a || !p || a.status !== 'active') {
        ack?.({ ok: false, error: 'Assessment is not active.' });
        return;
      }
      const { changed, expiredQuestionIds } = advanceExpiredQuestions(a, p, Date.now());
      if (changed) {
        io.to(partRoom(a.id, p.id)).emit('asmt:candidate_state', {
          assessment: toPublicAssessment(a, true),
          participant: toParticipantPublic(a, p, getOnlineIds(a.id), true),
        });
        for (const qid of expiredQuestionIds) evaluateFrozenAttempt(a.id, p.id, qid);
        ack?.({ ok: true, timedOutFirst: true, participant: toParticipantPublic(a, p, getOnlineIds(a.id), true) });
        return;
      }
      if (p.status !== 'active') {
        ack?.({ ok: false, error: 'Workspace is locked or completed.' });
        return;
      }
      if (mode === 'skip' && !a.settings.allowSkip) {
        ack?.({ ok: false, error: 'Skipping questions is disabled by the interviewer.' });
        return;
      }

      const cur = p.attempts[p.currentQuestionIndex];
      if (!cur || cur.status !== 'active') {
        ack?.({ ok: false, error: 'No active question.' });
        return;
      }
      const now = Date.now();
      if (typeof payload.code === 'string') {
        cur.code = payload.code.slice(0, 100_000);
        if (payload.language) cur.language = payload.language;
        cur.drafts[cur.language] = cur.code;
      }
      if (mode === 'submit') {
        if (typeof payload.passedCount === 'number' && typeof payload.totalCount === 'number') {
          cur.passedCount = Math.max(0, Math.min(payload.totalCount, Math.round(payload.passedCount)));
          cur.totalCount = Math.max(0, Math.round(payload.totalCount));
        }
        cur.status = 'submitted';
        const rawMarks =
          cur.totalCount > 0 ? Math.round((cur.passedCount / cur.totalCount) * cur.marks * 100) / 100 : 0;
        if (cur.totalCount > 0 && cur.passedCount === 0 && a.settings.negativeMarkingPct > 0) {
          const penalty = Math.round(((cur.marks * a.settings.negativeMarkingPct) / 100) * 100) / 100;
          cur.marksAwarded = -penalty;
        } else {
          cur.marksAwarded = rawMarks;
        }
      } else {
        cur.status = 'skipped';
        cur.marksAwarded = 0;
      }
      cur.submittedAt = now;
      cur.timeSpentSec = cur.startedAt ? Math.max(0, Math.round((now - cur.startedAt) / 1000)) : 0;
      const unusedSec =
        a.settings.transferUnusedTime && cur.deadlineAt
          ? Math.max(0, Math.round((cur.deadlineAt - now) / 1000))
          : 0;

      const nextIdx = p.currentQuestionIndex + 1;
      if (nextIdx < p.attempts.length) {
        const next: QuestionAttemptRecord = p.attempts[nextIdx];
        next.status = 'active';
        next.startedAt = now;
        next.deadlineAt = now + (next.timeLimitSec + unusedSec) * 1000;
        p.currentQuestionIndex = nextIdx;
      } else {
        p.currentQuestionIndex = nextIdx;
        p.status = 'completed';
        p.completedAt = new Date(now).toISOString();
        addAuditLog(a.id, p.id, 'candidate_completed', `${p.displayName} finished all questions`);
      }
      const submittedQid = cur.questionId;
      saveParticipant(p);
      if (mode === 'submit') {
        evaluateFrozenAttempt(a.id, p.id, submittedQid);
      }

      const pub = toParticipantPublic(a, p, getOnlineIds(a.id), true);
      const rows = listParticipantRows(a.id);
      io.to(partRoom(a.id, p.id)).emit('asmt:candidate_state', {
        assessment: toPublicAssessment(a, true),
        participant: pub,
        completedCountAll: rows.filter((x) => x.status === 'completed').length,
        totalCountAll: rows.length,
      });
      checkAutoEnd(a.id);
      emitLobbyAndHost(a.id);
      ack?.({ ok: true, participant: pub });
    };

    socket.on('asmt:cand_submit_next', (payload: Record<string, unknown>, ack?: (res: unknown) => void) =>
      finishCurrentAndAdvance('submit', payload, ack)
    );
    socket.on('asmt:cand_skip', (payload: Record<string, unknown>, ack?: (res: unknown) => void) =>
      finishCurrentAndAdvance('skip', payload, ack)
    );

    // Monitoring events (fullscreen exit, visibility)
    socket.on('asmt:cand_alert', (payload: { type: string }) => {
      if (!joinedId || role !== 'candidate' || !partId) return;
      const a = getAssessmentByCode(joinedId);
      const p = getParticipantById(joinedId, partId);
      if (!a || !p || p.status === 'completed') return;
      if (payload.type === 'fullscreen_entered') {
        p.fullscreen = true;
      } else if (payload.type === 'fullscreen_exited') {
        p.fullscreen = false;
        p.alertCount += 1;
        if (a.status === 'active' && a.settings.lockOnFullscreenExit) {
          p.status = 'locked';
          p.lockReason = 'Fullscreen exited.';
        }
      } else {
        p.alertCount += 1;
      }
      saveParticipant(p);
      addAuditLog(a.id, p.id, payload.type, `${p.displayName}: ${payload.type}`);
      io.to(partRoom(a.id, p.id)).emit('asmt:candidate_state', {
        assessment: toPublicAssessment(a, a.status !== 'lobby'),
        participant: toParticipantPublic(a, p, getOnlineIds(a.id), a.status !== 'lobby'),
      });
      emitLobbyAndHost(a.id);
    });

    // Strictly isolated private chat
    socket.on('asmt:private_msg', (payload: { participantId?: string; text: string }) => {
      if (!joinedId || !role || !payload?.text?.trim()) return;
      const a = getAssessmentByCode(joinedId);
      if (!a) return;
      const targetPid = role === 'host' ? payload.participantId : partId;
      if (!targetPid) return;
      const targetP = getParticipantById(a.id, targetPid);
      if (!targetP) return;
      const msg = addAssessmentMessage({
        assessmentId: a.id,
        participantId: targetPid,
        senderRole: role,
        senderName: role === 'host' ? a.instructorName : targetP.displayName,
        text: payload.text,
      });
      io.to(hostRoom(a.id)).emit('asmt:private_msg', msg);
      io.to(partRoom(a.id, targetPid)).emit('asmt:private_msg', msg);
      if (role === 'candidate') emitLobbyAndHost(a.id);
    });

    socket.on('asmt:host_chat_fetch', (payload: { participantId: string }, ack?: (res: unknown) => void) => {
      if (!joinedId || role !== 'host') return;
      const messages = listAssessmentMessages(joinedId, payload.participantId, true);
      emitLobbyAndHost(joinedId);
      ack?.({ ok: true, messages });
    });

    socket.on('disconnect', () => {
      if (joinedId && role === 'candidate' && partId) {
        const m = onlinePresence.get(joinedId);
        const s = m?.get(partId);
        if (s) {
          s.delete(socket.id);
          if (s.size === 0) m?.delete(partId);
        }
        emitLobbyAndHost(joinedId);
      }
    });
  });
}
