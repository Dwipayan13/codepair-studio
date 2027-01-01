import crypto from 'node:crypto';
import type { Express, Request } from 'express';
import type { Server, Socket } from 'socket.io';
import {
  ActivityEventType,
  AlertPriority,
  ClassroomAnnouncement,
  ClassroomCandidate,
  ClassroomHelpRequest,
  ClassroomMode,
  ClassroomQuestion,
  ClassroomRules,
} from '../shared/classroomTypes.js';
import type { Language, UserProfile } from '../shared/types.js';
import { findProblem } from '../shared/problems.js';
import { verifyPassword } from './auth.js';
import {
  addAnnouncement,
  addPrivateMessage,
  computeClassroomRemaining,
  computeCodeSimilarity,
  createClassroom,
  createHelpRequest,
  deleteClassroom,
  getCandidateById,
  getCandidateByTokenHash,
  getClassroomByCode,
  getClassroomStats,
  initClassroomSchema,
  listActivityEvents,
  listAnnouncements,
  listCandidates,
  listClassroomsForOwner,
  listHelpRequests,
  listPrivateMessages,
  recordActivityEvent,
  registerOrRestoreCandidate,
  resolveActivityEvent,
  toPublicClassroom,
  updateCandidate,
  updateClassroomState,
  updateHelpRequest,
} from './classroomDb.js';

function verifyHost(
  classroomId: string,
  user: UserProfile | null,
  hostKey: string | null | undefined
): boolean {
  const found = getClassroomByCode(classroomId);
  if (!found) return false;
  if (user && found.record.ownerUserId && found.record.ownerUserId === user.id) return true;
  if (hostKey) {
    const hash = crypto.createHash('sha256').update(hostKey).digest('hex');
    if (hash === found.record.hostKeyHash) return true;
  }
  return false;
}

function parseHostKeysHeader(req: Request): Record<string, string> {
  const raw = req.headers['x-classroom-host-keys'];
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.length > 0) out[k.toUpperCase()] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function registerClassroomModule(
  app: Express,
  io: Server,
  getSessionUser: (req: Request) => UserProfile | null
): void {
  initClassroomSchema();

  // Online candidate presence per classroom ID: classroomId -> Map<candidateId, Set<socketId>>
  const onlinePresence = new Map<string, Map<string, Set<string>>>();

  const getOnlineIds = (classroomId: string): Set<string> => {
    const map = onlinePresence.get(classroomId);
    if (!map) return new Set();
    const out = new Set<string>();
    for (const [cid, sockets] of map.entries()) {
      if (sockets.size > 0) out.add(cid);
    }
    return out;
  };

  const hostRoom = (classroomId: string) => `cls-host:${classroomId}`;
  const candRoom = (classroomId: string, candidateId: string) => `cls-cand:${classroomId}:${candidateId}`;
  const allRoom = (classroomId: string) => `cls-all:${classroomId}`;

  const emitHostDashboard = (classroomId: string) => {
    const cls = getClassroomByCode(classroomId)?.record;
    if (!cls) return;
    const onlineIds = getOnlineIds(cls.id);
    io.to(hostRoom(cls.id)).emit('cls:host_state', {
      classroom: toPublicClassroom(cls),
      candidates: listCandidates(cls.id, onlineIds),
      stats: getClassroomStats(cls.id, onlineIds),
    });
  };

  const autoFinalizeAllRemaining = (classroomId: string) => {
    const cls = getClassroomByCode(classroomId)?.record;
    if (!cls) return;
    const now = new Date().toISOString();
    const onlineIds = getOnlineIds(cls.id);
    const candidates = listCandidates(cls.id, onlineIds);
    for (const c of candidates) {
      if (c.status === 'submitted_manual' || c.status === 'submitted_auto' || c.status === 'removed') {
        continue;
      }
      const nextSub = { ...c.submittedQuestions };
      for (const q of cls.questions) {
        if (!nextSub[q.problemId]) {
          const draft = c.drafts[`${q.problemId}:${c.language}`];
          if (draft && draft.trim().length > 0) {
            const testSum = c.testSummaries[q.problemId];
            const passed = testSum?.passedCount ?? 0;
            const total = testSum?.totalCount ?? 0;
            const marksAwarded = total > 0 ? Math.round((passed / total) * q.marks * 100) / 100 : 0;
            nextSub[q.problemId] = {
              code: draft,
              language: c.language,
              passedCount: passed,
              totalCount: total,
              marksAwarded,
              submittedAt: now,
            };
          }
        }
      }
      const updated = updateCandidate(cls.id, c.id, {
        status: 'submitted_auto',
        submittedQuestions: nextSub,
        submittedAt: now,
        submissionType: 'auto',
        lockReason: null,
      });
      if (updated) {
        recordActivityEvent({
          classroomId: cls.id,
          candidateId: c.id,
          candidateName: c.displayName,
          rollNumber: c.rollNumber,
          eventType: 'exam_submitted_auto',
          priority: 'info',
          summary: `${c.displayName} auto-submitted on timer expiry`,
          remainingSec: 0,
        });
        io.to(candRoom(cls.id, c.id)).emit('cls:candidate_state', {
          candidate: updated,
          classroom: toPublicClassroom(cls),
        });
      }
    }
  };

  // --- REST API ---

  // List classrooms owned by the signed-in user or stored host keys
  app.get('/api/classrooms', (req, res) => {
    const user = getSessionUser(req);
    const keys = parseHostKeysHeader(req);
    const classrooms = listClassroomsForOwner(user?.id ?? null, keys);
    res.json({ classrooms });
  });

  // Create classroom / examination
  app.post('/api/classrooms', (req, res) => {
    const user = getSessionUser(req);
    const body = req.body ?? {};
    const validModes: ClassroomMode[] = [
      'one_to_one',
      'classroom_assessment',
      'proctored_exam',
      'teaching_classroom',
      'coding_contest',
    ];
    const mode: ClassroomMode = validModes.includes(body.mode)
      ? body.mode
      : 'proctored_exam';
    const rawQuestions = Array.isArray(body.questions) ? body.questions : [];
    const questions: ClassroomQuestion[] =
      rawQuestions.length > 0
        ? rawQuestions.slice(0, 20).map((q: { problemId?: string; marks?: number; customTitle?: string }, i: number) => ({
            problemId: findProblem(String(q?.problemId ?? 'two-sum')).id,
            marks: Number(q?.marks) || 20,
            orderIndex: i,
            customTitle: typeof q?.customTitle === 'string' ? q.customTitle.slice(0, 120) : undefined,
          }))
        : [{ problemId: 'two-sum', marks: 20, orderIndex: 0 }];

    const { classroom, hostKey } = createClassroom({
      ownerUserId: user?.id ?? null,
      mode,
      title: String(body.title ?? 'Proctored Coding Examination'),
      classroomName: typeof body.classroomName === 'string' ? body.classroomName : '',
      description: typeof body.description === 'string' ? body.description : '',
      institution: typeof body.institution === 'string' ? body.institution : '',
      department: typeof body.department === 'string' ? body.department : '',
      batch: typeof body.batch === 'string' ? body.batch : '',
      subject: typeof body.subject === 'string' ? body.subject : '',
      instructorName: user?.name || String(body.instructorName ?? 'Instructor'),
      instructions: typeof body.instructions === 'string' ? body.instructions : '',
      scheduledStartAt: typeof body.scheduledStartAt === 'string' ? body.scheduledStartAt : null,
      durationMin: Number(body.durationMin) || 60,
      maxCandidates: Number(body.maxCandidates) || 100,
      password: typeof body.password === 'string' ? body.password : undefined,
      expiresInHours: Number(body.expiresInHours) || undefined,
      questions,
      rules: body.rules && typeof body.rules === 'object' ? (body.rules as Partial<ClassroomRules>) : undefined,
      initialStatus: body.initialStatus === 'draft' ? 'draft' : 'waiting',
    });

    res.status(201).json({ classroom: toPublicClassroom(classroom), hostKey });
  });

  // Public metadata for join / waiting room screen (ZERO candidate code or private data leaked!)
  app.get('/api/classrooms/:code', (req, res) => {
    const found = getClassroomByCode(req.params.code);
    if (!found) {
      res.status(404).json({ error: 'Classroom not found. Please check the code.' });
      return;
    }
    const cls = found.record;
    if (cls.expiresAt && new Date(cls.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ error: 'This classroom invitation has expired.' });
      return;
    }
    res.json({ classroom: toPublicClassroom(cls) });
  });

  // Delete classroom (owner or host key only)
  app.delete('/api/classrooms/:code', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const found = getClassroomByCode(req.params.code);
    if (!found) {
      res.status(404).json({ error: 'Classroom not found.' });
      return;
    }
    if (!verifyHost(found.record.id, user, hostKey)) {
      res.status(403).json({ error: 'Only the classroom owner can delete this classroom.' });
      return;
    }
    deleteClassroom(found.record.id);
    res.json({ ok: true });
  });

  // Candidate joins waiting room or restores existing session
  app.post('/api/classrooms/:code/join', (req, res) => {
    const found = getClassroomByCode(req.params.code);
    if (!found) {
      res.status(404).json({ error: 'Classroom not found.' });
      return;
    }
    const cls = found.record;
    if (cls.expiresAt && new Date(cls.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ error: 'This classroom invitation has expired.' });
      return;
    }

    const body = req.body ?? {};
    const existingToken = typeof body.candidateToken === 'string' ? body.candidateToken : null;

    // Restoring existing session skips password gate
    let isRestore = false;
    if (existingToken) {
      const th = crypto.createHash('sha256').update(existingToken).digest('hex');
      if (getCandidateByTokenHash(cls.id, th)) isRestore = true;
    }

    if (!isRestore && found.passwordHash) {
      const provided = typeof body.password === 'string' ? body.password : '';
      if (!provided) {
        res.status(401).json({ error: 'Classroom password required.', passwordRequired: true });
        return;
      }
      if (!verifyPassword(provided, found.passwordHash)) {
        res.status(401).json({ error: 'Incorrect classroom password.', passwordRequired: true });
        return;
      }
    }

    const user = getSessionUser(req);
    const displayName = user?.name || String(body.displayName ?? '').trim();
    if (!isRestore && !displayName) {
      res.status(400).json({ error: 'Please enter your display name.' });
      return;
    }

    const currentCount = listCandidates(cls.id, getOnlineIds(cls.id)).filter(
      (c) => c.status !== 'removed'
    ).length;
    if (!isRestore && currentCount >= cls.maxCandidates) {
      res.status(403).json({ error: 'This classroom has reached its maximum candidate capacity.' });
      return;
    }

    const { candidate, token, restored } = registerOrRestoreCandidate({
      classroom: cls,
      existingToken,
      userId: user?.id ?? null,
      displayName: displayName || 'Student',
      rollNumber: typeof body.rollNumber === 'string' ? body.rollNumber : '',
      registrationId: typeof body.registrationId === 'string' ? body.registrationId : '',
      email: user?.email || (typeof body.email === 'string' ? body.email : ''),
      compatibilityOk: body.compatibilityOk !== false,
      rulesAcknowledged: Boolean(body.rulesAcknowledged),
    });

    if (candidate.status === 'removed') {
      res.status(403).json({ error: 'You have been removed from this classroom by the instructor.' });
      return;
    }

    const event = recordActivityEvent({
      classroomId: cls.id,
      candidateId: candidate.id,
      candidateName: candidate.displayName,
      rollNumber: candidate.rollNumber,
      eventType: restored ? 'reconnected' : 'joined',
      priority: 'info',
      summary: restored
        ? `${candidate.displayName} restored session`
        : `${candidate.displayName} joined waiting room`,
      remainingSec: computeClassroomRemaining(cls),
    });
    io.to(hostRoom(cls.id)).emit('cls:event', event);
    emitHostDashboard(cls.id);

    res.status(restored ? 200 : 201).json({
      classroom: toPublicClassroom(cls),
      candidate,
      candidateToken: token,
      restored,
      announcements: listAnnouncements(cls.id),
      messages: listPrivateMessages(cls.id, candidate.id, false),
    });
  });

  // Host full dashboard snapshot (strictly owner / host-key authorized!)
  app.get('/api/classrooms/:code/host', (req, res) => {
    const user = getSessionUser(req);
    const hostKey = typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    const found = getClassroomByCode(req.params.code);
    if (!found) {
      res.status(404).json({ error: 'Classroom not found.' });
      return;
    }
    if (!verifyHost(found.record.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized: host permissions required.' });
      return;
    }
    const cls = found.record;
    const onlineIds = getOnlineIds(cls.id);
    res.json({
      classroom: toPublicClassroom(cls),
      candidates: listCandidates(cls.id, onlineIds),
      stats: getClassroomStats(cls.id, onlineIds),
      events: listActivityEvents(cls.id),
      announcements: listAnnouncements(cls.id),
      helpRequests: listHelpRequests(cls.id),
      similarity: computeCodeSimilarity(cls.id),
    });
  });

  // Export CSV report (host only — header or HttpOnly session cookie ONLY, NEVER query string credentials!)
  app.get('/api/classrooms/:code/export/csv', (req, res) => {
    const user = getSessionUser(req);
    const hostKey =
      typeof req.headers['x-host-key'] === 'string' ? req.headers['x-host-key'] : null;
    if (typeof req.query.hostKey === 'string') {
      res.status(400).json({ error: 'Credentials in URL query parameters are not permitted. Use x-host-key header.' });
      return;
    }
    const found = getClassroomByCode(req.params.code);
    if (!found) {
      res.status(404).json({ error: 'Classroom not found.' });
      return;
    }
    if (!verifyHost(found.record.id, user, hostKey)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const cls = found.record;
    const candidates = listCandidates(cls.id, getOnlineIds(cls.id));
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Name',
      'Roll Number',
      'Registration ID',
      'Email',
      'Status',
      'Language',
      'Questions Submitted',
      'Score',
      'Max Score',
      'Extra Time (min)',
      'Fullscreen',
      'Activity Alerts',
      'Evaluation Status',
      'Feedback',
      'Joined At',
      'Submitted At',
      'Submission Type',
    ];
    const rows = candidates.map((c) => [
      c.displayName,
      c.rollNumber,
      c.registrationId,
      c.email,
      c.status,
      c.language,
      Object.keys(c.submittedQuestions).length,
      c.totalScore,
      c.maxScore,
      Math.round(c.extraTimeSec / 60),
      c.fullscreen ? 'Yes' : 'No',
      c.alertCount,
      c.evaluationStatus,
      c.candidateFeedback,
      c.joinedAt,
      c.submittedAt ?? '',
      c.submissionType ?? '',
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="classroom-${cls.code}-report.csv"`);
    res.send(csv);
  });

  // Candidate private workspace fetch (strictly own token ONLY — cannot read other candidates!)
  app.get('/api/classrooms/:code/me', (req, res) => {
    const token = typeof req.headers['x-candidate-token'] === 'string' ? req.headers['x-candidate-token'] : '';
    const found = getClassroomByCode(req.params.code);
    if (!found || !token) {
      res.status(401).json({ error: 'Valid candidate token required.' });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const cand = getCandidateByTokenHash(found.record.id, tokenHash, getOnlineIds(found.record.id));
    if (!cand) {
      res.status(401).json({ error: 'Session expired or unauthorized.' });
      return;
    }
    res.json({
      classroom: toPublicClassroom(found.record),
      candidate: cand,
      announcements: listAnnouncements(found.record.id),
      messages: listPrivateMessages(found.record.id, cand.id, false),
    });
  });

  // --- SOCKET.IO EVENTS (`cls:*`) ---
  io.on('connection', (socket: Socket) => {
    let joinedClsId: string | null = null;
    let role: 'host' | 'candidate' | null = null;
    let candId: string | null = null;

    socket.on(
      'cls:join_host',
      (payload: { code: string; hostKey?: string }, ack?: (res: unknown) => void) => {
        const found = getClassroomByCode(String(payload?.code ?? ''));
        if (!found) {
          ack?.({ ok: false, error: 'Classroom not found.' });
          return;
        }
        const hostKey = typeof payload?.hostKey === 'string' ? payload.hostKey : null;
        if (!verifyHost(found.record.id, null, hostKey)) {
          // Fallback check against owner cookie session
          const fakeReq = { headers: { cookie: socket.handshake.headers.cookie ?? '' } } as Request;
          const user = getSessionUser(fakeReq);
          if (!verifyHost(found.record.id, user, hostKey)) {
            ack?.({ ok: false, error: 'Unauthorized host credentials.' });
            return;
          }
        }
        joinedClsId = found.record.id;
        role = 'host';
        candId = null;
        socket.join(hostRoom(joinedClsId));
        socket.join(allRoom(joinedClsId));
        const onlineIds = getOnlineIds(joinedClsId);
        ack?.({
          ok: true,
          classroom: toPublicClassroom(found.record),
          candidates: listCandidates(joinedClsId, onlineIds),
          stats: getClassroomStats(joinedClsId, onlineIds),
          events: listActivityEvents(joinedClsId),
          announcements: listAnnouncements(joinedClsId),
          helpRequests: listHelpRequests(joinedClsId),
          similarity: computeCodeSimilarity(joinedClsId),
        });
      }
    );

    socket.on(
      'cls:join_candidate',
      (payload: { code: string; candidateToken: string }, ack?: (res: unknown) => void) => {
        const found = getClassroomByCode(String(payload?.code ?? ''));
        if (!found || !payload?.candidateToken) {
          ack?.({ ok: false, error: 'Invalid classroom or candidate token.' });
          return;
        }
        const tokenHash = crypto.createHash('sha256').update(payload.candidateToken).digest('hex');
        const cand = getCandidateByTokenHash(found.record.id, tokenHash);
        if (!cand || cand.status === 'removed') {
          ack?.({ ok: false, error: 'Unauthorized or removed from classroom.' });
          return;
        }

        joinedClsId = found.record.id;
        role = 'candidate';
        candId = cand.id;
        let roomMap = onlinePresence.get(joinedClsId);
        if (!roomMap) {
          roomMap = new Map();
          onlinePresence.set(joinedClsId, roomMap);
        }
        let set = roomMap.get(candId);
        if (!set) {
          set = new Set();
          roomMap.set(candId, set);
        }
        const wasAlreadyOnline = set.size > 0;
        set.add(socket.id);

        socket.join(candRoom(joinedClsId, candId));
        socket.join(allRoom(joinedClsId));

        if (wasAlreadyOnline) {
          const evt = recordActivityEvent({
            classroomId: joinedClsId,
            candidateId: cand.id,
            candidateName: cand.displayName,
            rollNumber: cand.rollNumber,
            eventType: 'duplicate_session',
            priority: 'high',
            summary: `${cand.displayName} opened a second tab/session`,
            remainingSec: computeClassroomRemaining(found.record),
          });
          io.to(hostRoom(joinedClsId)).emit('cls:event', evt);
        }

        const refreshed = getCandidateById(joinedClsId, candId, getOnlineIds(joinedClsId))!;
        emitHostDashboard(joinedClsId);
        ack?.({
          ok: true,
          classroom: toPublicClassroom(found.record),
          candidate: refreshed,
          announcements: listAnnouncements(joinedClsId),
          messages: listPrivateMessages(joinedClsId, candId, false),
        });
      }
    );

    // --- Host Controls ---
    socket.on(
      'cls:host_control',
      (
        payload: { action: string; extraSec?: number; forceStart?: boolean },
        ack?: (res: unknown) => void
      ) => {
        if (!joinedClsId || role !== 'host') return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        if (!cls) return;
        const curRem = computeClassroomRemaining(cls);

        if (payload.action === 'start') {
          const allCands = listCandidates(cls.id, getOnlineIds(cls.id)).filter((c) => c.status !== 'removed');
          const approvedCands = allCands.filter((c) => c.status === 'approved');
          const notReadyFs = approvedCands.filter((c) => cls.rules.requireFullscreen && !c.fullscreen);

          // Strict readiness gate: warn before starting if fullscreen-required candidates are not ready
          if (
            cls.rules.requireFullscreen &&
            !payload.forceStart &&
            allCands.length > 0 &&
            notReadyFs.length > 0
          ) {
            ack?.({
              ok: false,
              needsConfirmation: true,
              readyCount: approvedCands.length - notReadyFs.length,
              notReadyCount: notReadyFs.length,
              waitingCount: allCands.filter((c) => c.status === 'waiting').length,
              error: `${notReadyFs.length} approved candidate(s) have not entered fullscreen yet.`,
            });
            return;
          }

          const updated = updateClassroomState(cls.id, {
            status: 'active',
            remainingSec: curRem > 0 ? curRem : cls.durationMin * 60,
            timerRunning: true,
            timerUpdatedAt: Date.now(),
          });
          // Only transition fullscreen-ready candidates to 'coding'; others stay 'approved' (Fullscreen Required)
          for (const c of allCands) {
            if (c.status === 'approved' && (!cls.rules.requireFullscreen || c.fullscreen)) {
              const cu = updateCandidate(cls.id, c.id, { status: 'coding' });
              if (cu && updated) {
                io.to(candRoom(cls.id, c.id)).emit('cls:candidate_state', {
                  candidate: cu,
                  classroom: toPublicClassroom(updated),
                });
              }
            }
          }
          if (updated) io.to(allRoom(cls.id)).emit('cls:timer', toPublicClassroom(updated));
          ack?.({ ok: true });
        } else if (payload.action === 'pause') {
          const updated = updateClassroomState(cls.id, {
            status: 'paused',
            remainingSec: curRem,
            timerRunning: false,
            timerUpdatedAt: Date.now(),
          });
          if (updated) {
            io.to(allRoom(cls.id)).emit('cls:timer', toPublicClassroom(updated));
            for (const c of listCandidates(cls.id, getOnlineIds(cls.id))) {
              io.to(candRoom(cls.id, c.id)).emit('cls:candidate_state', {
                candidate: c,
                classroom: toPublicClassroom(updated),
              });
            }
          }
          ack?.({ ok: true });
        } else if (payload.action === 'resume') {
          const updated = updateClassroomState(cls.id, {
            status: 'active',
            remainingSec: curRem,
            timerRunning: true,
            timerUpdatedAt: Date.now(),
          });
          if (updated) io.to(allRoom(cls.id)).emit('cls:timer', toPublicClassroom(updated));
          ack?.({ ok: true });
        } else if (payload.action === 'add_time') {
          const add = Math.max(60, Math.min(3600, Math.round(Number(payload.extraSec) || 300)));
          const updated = updateClassroomState(cls.id, {
            remainingSec: curRem + add,
            timerUpdatedAt: Date.now(),
          });
          if (updated) io.to(allRoom(cls.id)).emit('cls:timer', toPublicClassroom(updated));
          ack?.({ ok: true });
        } else if (payload.action === 'end') {
          const updated = updateClassroomState(cls.id, {
            status: 'ended',
            remainingSec: 0,
            timerRunning: false,
            timerUpdatedAt: Date.now(),
          });
          autoFinalizeAllRemaining(cls.id);
          if (updated) io.to(allRoom(cls.id)).emit('cls:timer', toPublicClassroom(updated));
          ack?.({ ok: true });
        }
        emitHostDashboard(cls.id);
      }
    );

    // Lightweight server-authoritative clock sync endpoint
    socket.on('cls:sync_time', (_p: unknown, ack?: (res: unknown) => void) => {
      if (!joinedClsId) return;
      const cls = getClassroomByCode(joinedClsId)?.record;
      if (!cls) return;
      ack?.({ ok: true, classroom: toPublicClassroom(cls) });
    });

    socket.on(
      'cls:host_candidate_action',
      (payload: {
        candidateId?: string;
        action: 'approve' | 'approve_all' | 'lock' | 'unlock' | 'extra_time' | 'remove';
        reason?: string;
        extraSec?: number;
      }) => {
        if (!joinedClsId || role !== 'host') return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        if (!cls) return;
        const onlineIds = getOnlineIds(cls.id);

        if (payload.action === 'approve_all') {
          const now = new Date().toISOString();
          for (const c of listCandidates(cls.id, onlineIds)) {
            if (c.status === 'waiting') {
              const nextStatus = cls.status === 'active' ? 'coding' : 'approved';
              const u = updateCandidate(cls.id, c.id, { status: nextStatus, approvedAt: now });
              if (u) {
                io.to(candRoom(cls.id, c.id)).emit('cls:candidate_state', {
                  candidate: u,
                  classroom: toPublicClassroom(cls),
                });
              }
            }
          }
          emitHostDashboard(cls.id);
          return;
        }

        if (!payload.candidateId) return;
        const target = getCandidateById(cls.id, payload.candidateId, onlineIds);
        if (!target) return;

        let updated: ClassroomCandidate | null = null;
        if (payload.action === 'approve') {
          const nextStatus = cls.status === 'active' ? 'coding' : 'approved';
          updated = updateCandidate(cls.id, target.id, {
            status: nextStatus,
            approvedAt: new Date().toISOString(),
          });
          recordActivityEvent({
            classroomId: cls.id,
            candidateId: target.id,
            candidateName: target.displayName,
            rollNumber: target.rollNumber,
            eventType: 'approved',
            priority: 'info',
            summary: `${target.displayName} approved into examination`,
            remainingSec: computeClassroomRemaining(cls),
          });
        } else if (payload.action === 'lock') {
          const reason = payload.reason?.trim() || 'Locked by instructor';
          updated = updateCandidate(cls.id, target.id, {
            status: 'locked',
            lockReason: reason,
            lockedAt: new Date().toISOString(),
          });
          const evt = recordActivityEvent({
            classroomId: cls.id,
            candidateId: target.id,
            candidateName: target.displayName,
            rollNumber: target.rollNumber,
            eventType: 'workspace_locked',
            priority: 'high',
            summary: `${target.displayName}'s workspace locked by instructor`,
            details: reason,
            remainingSec: computeClassroomRemaining(cls),
          });
          io.to(hostRoom(cls.id)).emit('cls:event', evt);
        } else if (payload.action === 'unlock') {
          updated = updateCandidate(cls.id, target.id, {
            status: cls.status === 'active' ? 'coding' : 'approved',
            lockReason: null,
            lockedAt: null,
            unlockRequestMessage: null,
          });
          const evt = recordActivityEvent({
            classroomId: cls.id,
            candidateId: target.id,
            candidateName: target.displayName,
            rollNumber: target.rollNumber,
            eventType: 'workspace_unlocked',
            priority: 'info',
            summary: `${target.displayName}'s workspace unlocked by instructor`,
            remainingSec: computeClassroomRemaining(cls),
          });
          io.to(hostRoom(cls.id)).emit('cls:event', evt);
        } else if (payload.action === 'extra_time') {
          const add = Math.max(60, Math.min(3600, Math.round(Number(payload.extraSec) || 300)));
          updated = updateCandidate(cls.id, target.id, {
            extraTimeSec: target.extraTimeSec + add,
          });
          recordActivityEvent({
            classroomId: cls.id,
            candidateId: target.id,
            candidateName: target.displayName,
            rollNumber: target.rollNumber,
            eventType: 'extra_time_granted',
            priority: 'info',
            summary: `Granted +${Math.round(add / 60)}m extra time to ${target.displayName}`,
            remainingSec: computeClassroomRemaining(cls),
          });
        } else if (payload.action === 'remove') {
          updated = updateCandidate(cls.id, target.id, { status: 'removed' });
          io.to(candRoom(cls.id, target.id)).emit('cls:removed', {
            reason: 'You were removed by the instructor.',
          });
        }

        if (updated) {
          io.to(candRoom(cls.id, target.id)).emit('cls:candidate_state', {
            candidate: updated,
            classroom: toPublicClassroom(cls),
          });
        }
        emitHostDashboard(cls.id);
      }
    );

    socket.on(
      'cls:host_evaluate',
      (payload: {
        candidateId: string;
        manualMarks: number | null;
        evaluationNotes: string;
        candidateFeedback: string;
        evaluationStatus: ClassroomCandidate['evaluationStatus'];
      }) => {
        if (!joinedClsId || role !== 'host') return;
        const updated = updateCandidate(joinedClsId, payload.candidateId, {
          manualMarks: payload.manualMarks,
          evaluationNotes: String(payload.evaluationNotes ?? '').slice(0, 4000),
          candidateFeedback: String(payload.candidateFeedback ?? '').slice(0, 4000),
          evaluationStatus: payload.evaluationStatus ?? 'in_review',
        });
        if (updated) {
          emitHostDashboard(joinedClsId);
        }
      }
    );

    socket.on('cls:host_resolve_event', (payload: { eventId: string; note?: string }) => {
      if (!joinedClsId || role !== 'host') return;
      resolveActivityEvent(joinedClsId, payload.eventId, payload.note ?? '');
      io.to(hostRoom(joinedClsId)).emit('cls:events_sync', listActivityEvents(joinedClsId));
      emitHostDashboard(joinedClsId);
    });

    socket.on(
      'cls:host_announcement',
      (payload: {
        text: string;
        audience?: ClassroomAnnouncement['audience'];
        kind?: ClassroomAnnouncement['kind'];
        pinned?: boolean;
      }) => {
        if (!joinedClsId || role !== 'host') return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        if (!cls || !payload.text?.trim()) return;
        const ann = addAnnouncement({
          classroomId: cls.id,
          audience: payload.audience ?? 'all',
          kind: payload.kind ?? 'info',
          text: payload.text,
          senderName: cls.instructorName,
          pinned: payload.pinned,
        });
        io.to(allRoom(cls.id)).emit('cls:announcement', ann);
      }
    );

    socket.on(
      'cls:host_help_update',
      (payload: { helpId: string; status: ClassroomHelpRequest['status']; note?: string }) => {
        if (!joinedClsId || role !== 'host') return;
        updateHelpRequest(joinedClsId, payload.helpId, payload.status, payload.note ?? '');
        io.to(hostRoom(joinedClsId)).emit('cls:help_sync', listHelpRequests(joinedClsId));
        emitHostDashboard(joinedClsId);
      }
    );

    socket.on(
      'cls:host_chat_fetch',
      (payload: { candidateId: string }, ack?: (res: unknown) => void) => {
        if (!joinedClsId || role !== 'host') return;
        const messages = listPrivateMessages(joinedClsId, payload.candidateId, true);
        emitHostDashboard(joinedClsId);
        ack?.({ ok: true, messages });
      }
    );

    // --- Candidate Private Workspace Events (STRICTLY ISOLATED!) ---
    socket.on(
      'cls:cand_update',
      (payload: {
        problemId?: string;
        language?: Language;
        code?: string;
        cursorLine?: number;
        cursorCol?: number;
        markedForReview?: string[];
        rulesAcknowledged?: boolean;
      }) => {
        if (!joinedClsId || role !== 'candidate' || !candId) return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        const cur = getCandidateById(joinedClsId, candId, getOnlineIds(joinedClsId));
        if (!cls || !cur) return;

        // Server-side enforcement: cannot edit if paused, locked, submitted, removed, or ended
        if (
          cls.status === 'paused' ||
          cur.status === 'locked' ||
          cur.status === 'submitted_manual' ||
          cur.status === 'submitted_auto' ||
          cur.status === 'removed' ||
          cls.status === 'ended'
        ) {
          socket.emit('cls:candidate_state', { candidate: cur, classroom: toPublicClassroom(cls) });
          return;
        }

        const qId = payload.problemId ?? cur.currentQuestionId;
        const lang: Language =
          payload.language && cls.rules.allowedLanguages.includes(payload.language)
            ? payload.language
            : cur.language;
        const drafts = { ...cur.drafts };
        if (typeof payload.code === 'string') {
          drafts[`${qId}:${lang}`] = payload.code.slice(0, 100_000);
        }
        const updated = updateCandidate(cls.id, cur.id, {
          currentQuestionId: qId,
          language: lang,
          drafts,
          cursorLine: payload.cursorLine ?? cur.cursorLine,
          cursorCol: payload.cursorCol ?? cur.cursorCol,
          markedForReview: payload.markedForReview ?? cur.markedForReview,
          rulesAcknowledged:
            payload.rulesAcknowledged !== undefined ? payload.rulesAcknowledged : cur.rulesAcknowledged,
        });
        // ONLY emit to authorized host room — NEVER broadcast candidate code to other candidates!
        if (updated) {
          io.to(hostRoom(cls.id)).emit('cls:candidate_preview', updated);
        }
      }
    );

    socket.on(
      'cls:cand_test_result',
      (payload: {
        problemId: string;
        passedCount: number;
        totalCount: number;
        runtimeMs: number;
        status: 'passed' | 'failed' | 'error';
        errorMessage?: string;
      }) => {
        if (!joinedClsId || role !== 'candidate' || !candId) return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        const cur = getCandidateById(joinedClsId, candId, getOnlineIds(joinedClsId));
        if (!cls || !cur || cls.status === 'paused' || cls.status === 'ended' || cur.status === 'locked' || cur.status === 'submitted_manual' || cur.status === 'submitted_auto') return;
        const testSummaries = { ...cur.testSummaries };
        testSummaries[payload.problemId] = {
          passedCount: Math.max(0, Math.round(Number(payload.passedCount) || 0)),
          totalCount: Math.max(0, Math.round(Number(payload.totalCount) || 0)),
          runtimeMs: Math.max(0, Math.round(Number(payload.runtimeMs) || 0)),
          status: payload.status,
          errorMessage: payload.errorMessage?.slice(0, 500),
          updatedAt: new Date().toISOString(),
        };
        const updated = updateCandidate(joinedClsId, cur.id, { testSummaries });
        if (updated) io.to(hostRoom(joinedClsId)).emit('cls:candidate_preview', updated);
      }
    );

    socket.on(
      'cls:cand_submit_question',
      (
        payload: {
          problemId: string;
          language: Language;
          code: string;
          passedCount: number;
          totalCount: number;
        },
        ack?: (res: unknown) => void
      ) => {
        if (!joinedClsId || role !== 'candidate' || !candId) return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        const cur = getCandidateById(joinedClsId, candId, getOnlineIds(joinedClsId));
        if (!cls || !cur) return;
        if (cls.status === 'paused' || cur.status === 'locked' || cur.status === 'submitted_manual' || cur.status === 'submitted_auto' || cls.status === 'ended') {
          ack?.({
            ok: false,
            error:
              cls.status === 'paused'
                ? 'Examination is paused by the instructor.'
                : 'Workspace is locked or examination has ended.',
          });
          return;
        }
        const q = cls.questions.find((item) => item.problemId === payload.problemId);
        const marks = q?.marks ?? 20;
        const total = Math.max(0, Math.round(Number(payload.totalCount) || 0));
        const passed = Math.max(0, Math.min(total, Math.round(Number(payload.passedCount) || 0)));
        const marksAwarded = total > 0 ? Math.round((passed / total) * marks * 100) / 100 : 0;
        const submittedQuestions = { ...cur.submittedQuestions };
        submittedQuestions[payload.problemId] = {
          code: String(payload.code ?? '').slice(0, 100_000),
          language: payload.language,
          passedCount: passed,
          totalCount: total,
          marksAwarded,
          submittedAt: new Date().toISOString(),
        };
        const drafts = { ...cur.drafts, [`${payload.problemId}:${payload.language}`]: String(payload.code ?? '') };
        const updated = updateCandidate(cls.id, cur.id, { submittedQuestions, drafts });
        recordActivityEvent({
          classroomId: cls.id,
          candidateId: cur.id,
          candidateName: cur.displayName,
          rollNumber: cur.rollNumber,
          eventType: 'question_submitted',
          priority: 'info',
          summary: `${cur.displayName} submitted ${findProblem(payload.problemId).title} (${passed}/${total})`,
          remainingSec: computeClassroomRemaining(cls),
        });
        if (updated) {
          emitHostDashboard(cls.id);
          ack?.({ ok: true, candidate: updated });
        }
      }
    );

    socket.on('cls:cand_submit_exam', (_payload: unknown, ack?: (res: unknown) => void) => {
      if (!joinedClsId || role !== 'candidate' || !candId) return;
      const cls = getClassroomByCode(joinedClsId)?.record;
      const cur = getCandidateById(joinedClsId, candId, getOnlineIds(joinedClsId));
      if (!cls || !cur) return;
      if (cur.status === 'submitted_manual' || cur.status === 'submitted_auto') {
        ack?.({ ok: true, candidate: cur });
        return;
      }
      if (cls.status === 'paused' || cur.status === 'locked') {
        ack?.({ ok: false, error: 'Cannot submit while examination is paused or locked.' });
        return;
      }
      const now = new Date().toISOString();
      const nextSub = { ...cur.submittedQuestions };
      for (const q of cls.questions) {
        if (!nextSub[q.problemId]) {
          const draft = cur.drafts[`${q.problemId}:${cur.language}`];
          if (draft && draft.trim().length > 0) {
            const ts = cur.testSummaries[q.problemId];
            const passed = ts?.passedCount ?? 0;
            const total = ts?.totalCount ?? 0;
            nextSub[q.problemId] = {
              code: draft,
              language: cur.language,
              passedCount: passed,
              totalCount: total,
              marksAwarded: total > 0 ? Math.round((passed / total) * q.marks * 100) / 100 : 0,
              submittedAt: now,
            };
          }
        }
      }
      // NOTE: Submitting one candidate's exam NEVER ends the classroom for others!
      const updated = updateCandidate(cls.id, cur.id, {
        status: 'submitted_manual',
        submittedQuestions: nextSub,
        submittedAt: now,
        submissionType: 'manual',
        lockReason: null,
      });
      const evt = recordActivityEvent({
        classroomId: cls.id,
        candidateId: cur.id,
        candidateName: cur.displayName,
        rollNumber: cur.rollNumber,
        eventType: 'exam_submitted_manual',
        priority: 'info',
        summary: `${cur.displayName} submitted examination`,
        remainingSec: computeClassroomRemaining(cls),
      });
      io.to(hostRoom(cls.id)).emit('cls:event', evt);
      if (updated) {
        io.to(candRoom(cls.id, cur.id)).emit('cls:candidate_state', {
          candidate: updated,
          classroom: toPublicClassroom(cls),
        });
        emitHostDashboard(cls.id);
        ack?.({ ok: true, candidate: updated });
      }
    });

    // Real transparent activity detection & server-side workspace locking
    socket.on(
      'cls:cand_activity',
      (payload: { eventType: ActivityEventType; details?: string }) => {
        if (!joinedClsId || role !== 'candidate' || !candId) return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        const cur = getCandidateById(joinedClsId, candId, getOnlineIds(joinedClsId));
        if (!cls || !cur || cur.status === 'submitted_manual' || cur.status === 'submitted_auto') return;

        const rem = computeClassroomRemaining(cls);
        let priority: AlertPriority = 'info';
        let summary = `${cur.displayName}: ${payload.eventType.replace(/_/g, ' ')}`;
        let shouldLock = false;
        let lockReason = '';
        let fullscreenVal = cur.fullscreen;
        let nextStatusOverride: ClassroomCandidate['status'] | null = null;

        if (payload.eventType === 'fullscreen_entered') {
          fullscreenVal = true;
          priority = 'info';
          summary = `${cur.displayName} entered fullscreen`;
          // Transition approved candidate into active 'coding' once fullscreen is confirmed during active exam
          if (cls.status === 'active' && cur.status === 'approved') {
            nextStatusOverride = 'coding';
          }
        } else if (payload.eventType === 'fullscreen_exited') {
          fullscreenVal = false;
          priority = cls.rules.lockOnFullscreenExit ? 'high' : 'attention';
          summary = `${cur.displayName} exited fullscreen`;
          if (cls.status === 'active' && cls.rules.lockOnFullscreenExit && cur.status !== 'waiting') {
            shouldLock = true;
            lockReason = 'Fullscreen exited.';
          }
        } else if (payload.eventType === 'page_hidden') {
          priority = cls.rules.lockOnPageHidden ? 'high' : 'attention';
          summary = `${cur.displayName}: assessment page hidden`;
          if (cls.status === 'active' && cls.rules.lockOnPageHidden && cur.status !== 'waiting') {
            shouldLock = true;
            lockReason = 'Assessment page became hidden.';
          }
        } else if (payload.eventType === 'focus_lost') {
          priority = 'attention';
          summary = `${cur.displayName}: browser focus lost`;
        } else if (payload.eventType === 'clipboard_attempt') {
          priority = 'attention';
          summary = `${cur.displayName}: clipboard action attempted`;
        } else if (payload.eventType === 'page_visible' || payload.eventType === 'focus_restored') {
          priority = 'info';
          summary = `${cur.displayName}: assessment focus restored`;
        } else if (payload.eventType === 'unlock_requested') {
          priority = 'high';
          summary = `${cur.displayName} requested workspace unlock`;
        }

        const patch: Parameters<typeof updateCandidate>[2] = { fullscreen: fullscreenVal };
        if (nextStatusOverride) {
          patch.status = nextStatusOverride;
        }
        if (shouldLock) {
          patch.status = 'locked';
          patch.lockReason = lockReason;
          patch.lockedAt = new Date().toISOString();
        }
        if (payload.eventType === 'unlock_requested' && payload.details) {
          patch.unlockRequestMessage = payload.details.slice(0, 600);
        }
        const updated = updateCandidate(cls.id, cur.id, patch);

        const evt = recordActivityEvent({
          classroomId: cls.id,
          candidateId: cur.id,
          candidateName: cur.displayName,
          rollNumber: cur.rollNumber,
          eventType: payload.eventType,
          priority,
          summary,
          details: payload.details ?? '',
          remainingSec: rem,
        });
        io.to(hostRoom(cls.id)).emit('cls:event', evt);
        if (updated) {
          if (shouldLock || nextStatusOverride) {
            io.to(candRoom(cls.id, cur.id)).emit('cls:candidate_state', {
              candidate: updated,
              classroom: toPublicClassroom(cls),
            });
          }
          emitHostDashboard(cls.id);
        }
      }
    );

    socket.on(
      'cls:cand_help',
      (
        payload: { category: ClassroomHelpRequest['category']; message: string },
        ack?: (res: unknown) => void
      ) => {
        if (!joinedClsId || role !== 'candidate' || !candId) return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        const cur = getCandidateById(joinedClsId, candId, getOnlineIds(joinedClsId));
        if (!cls || !cur) return;
        const req = createHelpRequest({
          classroomId: cls.id,
          candidateId: cur.id,
          candidateName: cur.displayName,
          rollNumber: cur.rollNumber,
          category: payload.category,
          message: payload.message ?? '',
        });
        const evt = recordActivityEvent({
          classroomId: cls.id,
          candidateId: cur.id,
          candidateName: cur.displayName,
          rollNumber: cur.rollNumber,
          eventType: 'help_requested',
          priority: 'attention',
          summary: `${cur.displayName} raised hand (${payload.category})`,
          details: payload.message ?? '',
          remainingSec: computeClassroomRemaining(cls),
        });
        io.to(hostRoom(cls.id)).emit('cls:event', evt);
        io.to(hostRoom(cls.id)).emit('cls:help_sync', listHelpRequests(cls.id));
        emitHostDashboard(cls.id);
        ack?.({ ok: true, request: req });
      }
    );

    // Strictly isolated 1-to-1 private chat (Candidate A NEVER sees Candidate B's messages!)
    socket.on(
      'cls:private_msg',
      (payload: { candidateId?: string; text: string }, ack?: (res: unknown) => void) => {
        if (!joinedClsId || !role || !payload?.text?.trim()) return;
        const cls = getClassroomByCode(joinedClsId)?.record;
        if (!cls) return;

        const targetCandidateId = role === 'host' ? payload.candidateId : candId;
        if (!targetCandidateId) return;
        const targetCand = getCandidateById(cls.id, targetCandidateId);
        if (!targetCand) return;

        const msg = addPrivateMessage({
          classroomId: cls.id,
          candidateId: targetCandidateId,
          senderRole: role,
          senderName: role === 'host' ? cls.instructorName : targetCand.displayName,
          text: payload.text,
        });
        io.to(hostRoom(cls.id)).emit('cls:private_msg', msg);
        io.to(candRoom(cls.id, targetCandidateId)).emit('cls:private_msg', msg);
        if (role === 'candidate') emitHostDashboard(cls.id);
        ack?.({ ok: true, message: msg });
      }
    );

    socket.on('disconnect', () => {
      if (joinedClsId && role === 'candidate' && candId) {
        const roomMap = onlinePresence.get(joinedClsId);
        const set = roomMap?.get(candId);
        if (set) {
          set.delete(socket.id);
          if (set.size === 0) {
            roomMap?.delete(candId);
            const cls = getClassroomByCode(joinedClsId)?.record;
            const cur = getCandidateById(joinedClsId, candId);
            if (cls && cur) {
              const evt = recordActivityEvent({
                classroomId: cls.id,
                candidateId: cur.id,
                candidateName: cur.displayName,
                rollNumber: cur.rollNumber,
                eventType: 'disconnected',
                priority: 'attention',
                summary: `${cur.displayName} disconnected`,
                remainingSec: computeClassroomRemaining(cls),
              });
              io.to(hostRoom(cls.id)).emit('cls:event', evt);
            }
          }
        }
        emitHostDashboard(joinedClsId);
      }
    });
  });
}
