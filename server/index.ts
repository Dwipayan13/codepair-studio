import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { PROBLEM_BANK, findProblem } from '../shared/problems.js';
import type {
  ChatMessage,
  EvaluationState,
  Language,
  Participant,
  Role,
  RunOutput,
  TimerState,
  WhiteboardStroke,
} from '../shared/types.js';
import { db } from './db.js';
import { buildMarkdownReport } from './report.js';

const PORT = Number(process.env.PORT ?? 3001);

const COLORS = ['#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#f472b6', '#22d3ee'];

function computeCurrentRemaining(timer: TimerState): number {
  if (!timer.running) return Math.max(0, Math.round(timer.remainingSec));
  const elapsed = (Date.now() - timer.updatedAt) / 1000;
  return Math.max(0, Math.round(timer.remainingSec - elapsed));
}

async function start() {
  await db.init();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  });

  // Live room presence tracked in memory
  const presence = new Map<string, Map<string, Participant>>();

  const getParticipants = (roomId: string): Participant[] => {
    const map = presence.get(roomId);
    return map ? Array.from(map.values()) : [];
  };

  const getOnlineCandidateIds = (roomId: string): Set<string> => {
    const set = new Set<string>();
    const map = presence.get(roomId);
    if (!map) return set;
    for (const p of map.values()) {
      if (p.role === 'candidate' && p.candidateId) set.add(p.candidateId);
    }
    return set;
  };

  const emitCandidateList = (roomId: string) => {
    io.to(`int:${roomId}`).emit(
      'candidate:list',
      db.listCandidateSummaries(roomId, getOnlineCandidateIds(roomId))
    );
  };

  // --- REST API ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'codepair-studio', timestamp: new Date().toISOString() });
  });

  app.get('/api/problems', (_req, res) => {
    res.json({ problems: PROBLEM_BANK });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: db.listRooms() });
  });

  app.post('/api/rooms', (req, res) => {
    const { title, candidateName, interviewerName, problemId, language, durationMin } = req.body ?? {};
    const record = db.createRoom({
      title,
      candidateName,
      interviewerName,
      problemId,
      language,
      durationMin,
    });
    res.status(201).json({
      room: { ...record.publicState, participants: [] },
      interviewerKey: record.interviewerKey,
    });
  });

  app.get('/api/rooms/:id', (req, res) => {
    const record = db.getRoom(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Interview room not found' });
      return;
    }

    const providedKey = String(req.headers['x-interviewer-key'] ?? req.query.key ?? '');
    const isVerifiedInterviewer =
      providedKey.length > 0 && providedKey === record.interviewerKey;
    const isDemoShowcase =
      record.publicState.status === 'completed' &&
      (record.publicState.id === 'DEMO42' || record.publicState.id === 'SYS808');

    res.json({
      room: {
        ...record.publicState,
        participants: getParticipants(record.publicState.id),
      },
      isInterviewer: isVerifiedInterviewer,
      isDemoShowcase,
      // Active room rubrics are strictly gated to verified interviewers;
      // completed seeded showcase rooms are readable so recruiters can preview scorecards.
      evaluation: isVerifiedInterviewer || isDemoShowcase ? record.evaluation : null,
    });
  });

  app.patch('/api/rooms/:id/complete', (req, res) => {
    const record = db.getRoom(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const providedKey = String(req.headers['x-interviewer-key'] ?? '');
    if (providedKey !== record.interviewerKey) {
      res.status(403).json({ error: 'Only the room interviewer can complete the session' });
      return;
    }
    const nextTimer: TimerState = {
      ...record.publicState.timer,
      remainingSec: computeCurrentRemaining(record.publicState.timer),
      running: false,
      updatedAt: Date.now(),
    };
    db.updateRoomFields(record.publicState.id, { status: 'completed', timer: nextTimer });
    db.flush();
    io.to(record.publicState.id).emit('room:status', { status: 'completed', timer: nextTimer });
    res.json({ ok: true, status: 'completed' });
  });

  app.get('/api/rooms/:id/report', (req, res) => {
    const record = db.getRoom(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const providedKey = String(req.headers['x-interviewer-key'] ?? req.query.key ?? '');
    if (providedKey !== record.interviewerKey) {
      res.status(403).json({ error: 'Interviewer access required for scorecard report' });
      return;
    }
    const cid = typeof req.query.candidateId === 'string' ? req.query.candidateId : '';
    let reportRecord = record;
    if (cid) {
      const sess = db.getCandidateSession(record.publicState.id, cid);
      if (sess) {
        reportRecord = {
          ...record,
          publicState: {
            ...record.publicState,
            candidateName: sess.workspace.name,
            language: sess.workspace.language,
            code: sess.workspace.code,
          },
          evaluation: sess.evaluation,
        };
      }
    }
    const markdown = buildMarkdownReport(reportRecord);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="codepair-scorecard-${record.publicState.id}${cid ? `-${cid.slice(0, 6)}` : ''}.md"`
    );
    res.send(markdown);
  });

  app.delete('/api/rooms/:id', (req, res) => {
    const ok = db.deleteRoom(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Socket.IO Real-Time Collaboration (Per-Candidate Isolated Workspaces) ---
  io.on('connection', (socket) => {
    let joinedRoomId: string | null = null;
    let isInterviewer = false;
    let displayName = 'Guest';
    let candidateId: string | null = null;
    let focusedCandidateId: string | null = null;

    const activeWorkspaceId = (): string | null =>
      isInterviewer ? focusedCandidateId : candidateId;

    const workspaceChannel = (roomId: string, cid: string) => `ws:${roomId}:${cid}`;

    const emitWorkspaceStateToInterviewer = (roomId: string, cid: string) => {
      const sess = db.getCandidateSession(roomId, cid);
      if (!sess) return;
      socket.emit('workspace:sync', {
        workspace: sess.workspace,
        evaluation: sess.evaluation,
      });
    };

    socket.on(
      'room:join',
      (payload: {
        roomId: string;
        name?: string;
        role?: Role;
        interviewerKey?: string;
        candidateId?: string;
      }) => {
        const roomId = String(payload?.roomId ?? '').toUpperCase();
        const record = db.getRoom(roomId);
        if (!record) {
          socket.emit('room:error', { message: 'Room not found' });
          return;
        }

        if (joinedRoomId) {
          socket.leave(joinedRoomId);
          socket.leave(`int:${joinedRoomId}`);
          if (candidateId) socket.leave(workspaceChannel(joinedRoomId, candidateId));
          presence.get(joinedRoomId)?.delete(socket.id);
          io.to(joinedRoomId).emit('room:participants', getParticipants(joinedRoomId));
          emitCandidateList(joinedRoomId);
        }

        joinedRoomId = roomId;
        displayName = String(payload.name ?? '').trim().slice(0, 32) || 'Guest';
        isInterviewer =
          payload.role === 'interviewer' &&
          Boolean(payload.interviewerKey) &&
          payload.interviewerKey === record.interviewerKey;

        const effectiveRole: Role = isInterviewer ? 'interviewer' : 'candidate';
        socket.join(roomId);

        if (!presence.has(roomId)) presence.set(roomId, new Map());
        const roomMap = presence.get(roomId)!;

        const isDemoShowcase =
          record.publicState.status === 'completed' &&
          (record.publicState.id === 'DEMO42' || record.publicState.id === 'SYS808');

        if (isInterviewer) {
          candidateId = null;
          socket.join(`int:${roomId}`);
          const summaries = db.listCandidateSummaries(roomId, getOnlineCandidateIds(roomId));
          focusedCandidateId = summaries[0]?.candidateId ?? null;
        } else if (!isDemoShowcase) {
          const cidRaw = String(payload.candidateId ?? '').trim().slice(0, 64);
          candidateId = cidRaw || `c-${socket.id.slice(0, 8)}`;
          focusedCandidateId = null;
          socket.join(workspaceChannel(roomId, candidateId));
          db.getOrCreateCandidateSession(roomId, candidateId, displayName);
        }

        const participant: Participant = {
          socketId: socket.id,
          name: displayName,
          role: effectiveRole,
          candidateId: candidateId ?? undefined,
          joinedAt: new Date().toISOString(),
          color: COLORS[roomMap.size % COLORS.length],
        };
        roomMap.set(socket.id, participant);

        let roomPayload = {
          ...record.publicState,
          participants: getParticipants(roomId),
        };
        let evalPayload = isInterviewer || isDemoShowcase ? record.evaluation : null;
        let focusedWs = null;

        if (!isInterviewer && candidateId) {
          const sess = db.getCandidateSession(roomId, candidateId);
          if (sess) {
            roomPayload = {
              ...roomPayload,
              language: sess.workspace.language,
              code: sess.workspace.code,
              strokes: sess.workspace.strokes,
              lastOutput: sess.workspace.lastOutput,
            };
          }
        } else if (isInterviewer && focusedCandidateId) {
          const sess = db.getCandidateSession(roomId, focusedCandidateId);
          if (sess) {
            focusedWs = sess.workspace;
            evalPayload = sess.evaluation;
            roomPayload = {
              ...roomPayload,
              language: sess.workspace.language,
              code: sess.workspace.code,
              strokes: sess.workspace.strokes,
              lastOutput: sess.workspace.lastOutput,
            };
          }
        }

        socket.emit('room:state', {
          room: roomPayload,
          isInterviewer,
          isDemoShowcase,
          candidateId,
          activeCandidateId: focusedCandidateId,
          workspace: focusedWs,
          candidates: isInterviewer
            ? db.listCandidateSummaries(roomId, getOnlineCandidateIds(roomId))
            : [],
          evaluation: evalPayload,
        });

        io.to(roomId).emit('room:participants', getParticipants(roomId));
        emitCandidateList(roomId);
      }
    );

    socket.on('interviewer:focus', (payload: { candidateId: string | null }) => {
      if (!joinedRoomId || !isInterviewer) return;
      const cid = payload?.candidateId ? String(payload.candidateId) : null;
      focusedCandidateId = cid;
      if (!cid) {
        const record = db.getRoom(joinedRoomId);
        if (record) {
          socket.emit('workspace:sync', {
            workspace: null,
            evaluation: record.evaluation,
            fallbackRoom: record.publicState,
          });
        }
        return;
      }
      emitWorkspaceStateToInterviewer(joinedRoomId, cid);
    });

    socket.on('code:update', (payload: { code: string }) => {
      if (!joinedRoomId || typeof payload?.code !== 'string') return;
      const cid = activeWorkspaceId();
      if (cid) {
        db.updateCandidateWorkspace(joinedRoomId, cid, { code: payload.code });
        socket.to(workspaceChannel(joinedRoomId, cid)).emit('code:sync', {
          code: payload.code,
          author: displayName,
          candidateId: cid,
        });
        // Relay to interviewer sockets viewing this candidate
        socket.to(`int:${joinedRoomId}`).emit('code:sync', {
          code: payload.code,
          author: displayName,
          candidateId: cid,
        });
      } else {
        db.updateRoomFields(joinedRoomId, { code: payload.code });
        socket.to(`int:${joinedRoomId}`).emit('code:sync', {
          code: payload.code,
          author: displayName,
        });
      }
    });

    socket.on('language:change', (payload: { language: Language; loadStarter?: boolean }) => {
      if (!joinedRoomId) return;
      const record = db.getRoom(joinedRoomId);
      if (!record) return;
      const lang: Language =
        payload.language === 'java' ||
        payload.language === 'python' ||
        payload.language === 'javascript'
          ? payload.language
          : 'javascript';
      const problem = findProblem(record.publicState.problemId);
      const cid = activeWorkspaceId();

      if (cid) {
        const sess = db.getCandidateSession(joinedRoomId, cid);
        const nextCode = payload.loadStarter
          ? problem.starterCode[lang]
          : sess?.workspace.code ?? problem.starterCode[lang];
        db.updateCandidateWorkspace(joinedRoomId, cid, { language: lang, code: nextCode });
        io.to(workspaceChannel(joinedRoomId, cid)).emit('language:sync', {
          language: lang,
          code: nextCode,
          candidateId: cid,
        });
        io.to(`int:${joinedRoomId}`).emit('language:sync', {
          language: lang,
          code: nextCode,
          candidateId: cid,
        });
        emitCandidateList(joinedRoomId);
      } else {
        const nextCode = payload.loadStarter ? problem.starterCode[lang] : record.publicState.code;
        db.updateRoomFields(joinedRoomId, { language: lang, code: nextCode });
        io.to(`int:${joinedRoomId}`).emit('language:sync', { language: lang, code: nextCode });
      }
    });

    socket.on(
      'problem:change',
      (payload: { problemId: string; customPrompt?: string | null; resetCode?: boolean }) => {
        if (!joinedRoomId) return;
        if (!isInterviewer) {
          socket.emit('action:denied', { message: 'Only the interviewer can change the problem.' });
          return;
        }
        const record = db.getRoom(joinedRoomId);
        if (!record) return;
        const problem = findProblem(payload.problemId);
        const nextCode = payload.resetCode
          ? problem.starterCode[record.publicState.language]
          : record.publicState.code;
        db.updateRoomFields(joinedRoomId, {
          problemId: problem.id,
          customPrompt: payload.customPrompt ?? null,
          code: nextCode,
        });
        if (payload.resetCode) {
          db.resetAllCandidateCodeForProblem(joinedRoomId, problem.id);
        }
        io.to(joinedRoomId).emit('problem:sync', {
          problemId: problem.id,
          customPrompt: payload.customPrompt ?? null,
          code: nextCode,
          resetAll: Boolean(payload.resetCode),
        });
        emitCandidateList(joinedRoomId);
      }
    );

    socket.on(
      'timer:update',
      (payload: { action: 'start' | 'pause' | 'reset'; durationSec?: number }) => {
        if (!joinedRoomId) return;
        if (!isInterviewer) {
          socket.emit('action:denied', { message: 'Only the interviewer can control the timer.' });
          return;
        }
        const record = db.getRoom(joinedRoomId);
        if (!record) return;
        const cur = record.publicState.timer;
        let next: TimerState;

        if (payload.action === 'start') {
          next = {
            ...cur,
            remainingSec: computeCurrentRemaining(cur),
            running: true,
            updatedAt: Date.now(),
          };
        } else if (payload.action === 'pause') {
          next = {
            ...cur,
            remainingSec: computeCurrentRemaining(cur),
            running: false,
            updatedAt: Date.now(),
          };
        } else {
          const dur = Math.max(60, Math.min(7200, payload.durationSec ?? cur.durationSec));
          next = {
            durationSec: dur,
            remainingSec: dur,
            running: false,
            updatedAt: Date.now(),
          };
        }

        db.updateRoomFields(joinedRoomId, { timer: next });
        io.to(joinedRoomId).emit('timer:sync', next);
      }
    );

    socket.on('whiteboard:stroke', (stroke: WhiteboardStroke) => {
      if (!joinedRoomId || !stroke?.id) return;
      const cid = activeWorkspaceId();
      if (cid) {
        const sess = db.getCandidateSession(joinedRoomId, cid);
        if (!sess) return;
        const next = [...sess.workspace.strokes, stroke].slice(-300);
        db.updateCandidateWorkspace(joinedRoomId, cid, { strokes: next });
        socket.to(workspaceChannel(joinedRoomId, cid)).emit('whiteboard:stroke', {
          stroke,
          candidateId: cid,
        });
        socket.to(`int:${joinedRoomId}`).emit('whiteboard:stroke', {
          stroke,
          candidateId: cid,
        });
      } else {
        const record = db.getRoom(joinedRoomId);
        if (!record) return;
        const next = [...record.publicState.strokes, stroke].slice(-300);
        db.updateRoomFields(joinedRoomId, { strokes: next });
        socket.to(`int:${joinedRoomId}`).emit('whiteboard:stroke', { stroke });
      }
    });

    socket.on('whiteboard:undo', () => {
      if (!joinedRoomId) return;
      const cid = activeWorkspaceId();
      if (cid) {
        const sess = db.getCandidateSession(joinedRoomId, cid);
        if (!sess) return;
        const next = sess.workspace.strokes.slice(0, -1);
        db.updateCandidateWorkspace(joinedRoomId, cid, { strokes: next });
        io.to(workspaceChannel(joinedRoomId, cid)).emit('whiteboard:replace', {
          strokes: next,
          candidateId: cid,
        });
        io.to(`int:${joinedRoomId}`).emit('whiteboard:replace', {
          strokes: next,
          candidateId: cid,
        });
      } else {
        const record = db.getRoom(joinedRoomId);
        if (!record) return;
        const next = record.publicState.strokes.slice(0, -1);
        db.updateRoomFields(joinedRoomId, { strokes: next });
        io.to(`int:${joinedRoomId}`).emit('whiteboard:replace', { strokes: next });
      }
    });

    socket.on('whiteboard:clear', () => {
      if (!joinedRoomId) return;
      if (!isInterviewer) {
        socket.emit('action:denied', { message: 'Only the interviewer can clear the entire board.' });
        return;
      }
      const cid = activeWorkspaceId();
      if (cid) {
        db.updateCandidateWorkspace(joinedRoomId, cid, { strokes: [] });
        io.to(workspaceChannel(joinedRoomId, cid)).emit('whiteboard:replace', {
          strokes: [],
          candidateId: cid,
        });
        io.to(`int:${joinedRoomId}`).emit('whiteboard:replace', {
          strokes: [],
          candidateId: cid,
        });
      } else {
        db.updateRoomFields(joinedRoomId, { strokes: [] });
        io.to(`int:${joinedRoomId}`).emit('whiteboard:replace', { strokes: [] });
      }
    });

    socket.on('output:share', (output: RunOutput) => {
      if (!joinedRoomId || !output) return;
      const cid = activeWorkspaceId();
      if (cid) {
        db.updateCandidateWorkspace(joinedRoomId, cid, { lastOutput: output });
        io.to(workspaceChannel(joinedRoomId, cid)).emit('output:sync', {
          output,
          candidateId: cid,
        });
        io.to(`int:${joinedRoomId}`).emit('output:sync', {
          output,
          candidateId: cid,
        });
        emitCandidateList(joinedRoomId);
      } else {
        db.updateRoomFields(joinedRoomId, { lastOutput: output });
        io.to(`int:${joinedRoomId}`).emit('output:sync', { output });
      }
    });

    socket.on('chat:send', (payload: { text: string }) => {
      if (!joinedRoomId) return;
      const text = String(payload?.text ?? '').trim().slice(0, 600);
      if (!text) return;
      const record = db.getRoom(joinedRoomId);
      if (!record) return;
      const msg: ChatMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        author: displayName,
        role: isInterviewer ? 'interviewer' : 'candidate',
        text,
        createdAt: new Date().toISOString(),
      };
      const next = [...record.publicState.messages, msg].slice(-200);
      db.updateRoomFields(joinedRoomId, { messages: next });
      io.to(joinedRoomId).emit('chat:message', msg);
    });

    socket.on('evaluation:update', (evalState: EvaluationState) => {
      if (!joinedRoomId || !isInterviewer || !evalState) return;
      const cid = focusedCandidateId;
      if (cid) {
        db.updateCandidateWorkspace(joinedRoomId, cid, { evaluation: evalState });
        emitCandidateList(joinedRoomId);
      } else {
        db.updateEvaluation(joinedRoomId, evalState);
      }
      socket.emit('evaluation:saved', { updatedAt: new Date().toISOString() });
    });

    socket.on('disconnect', () => {
      if (!joinedRoomId) return;
      const roomMap = presence.get(joinedRoomId);
      if (roomMap) {
        roomMap.delete(socket.id);
        io.to(joinedRoomId).emit('room:participants', getParticipants(joinedRoomId));
        emitCandidateList(joinedRoomId);
        if (roomMap.size === 0) presence.delete(joinedRoomId);
      }
    });
  });

  // Serve built frontend in production
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CodePair Studio API & Socket.IO listening on http://0.0.0.0:${PORT}`);
  });

  // Ensure pending SQLite writes flush on exit
  const shutdown = () => {
    db.flush();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
