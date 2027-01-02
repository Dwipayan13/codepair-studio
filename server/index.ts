import dns from 'node:dns';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
dns.setDefaultResultOrder('ipv4first');
import express, { type Request } from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { PROBLEM_BANK, findProblem } from '../shared/problems.js';
import type {
  AuthRole,
  ChatMessage,
  EvaluationState,
  Language,
  Participant,
  Role,
  RunOutput,
  TimerState,
  UserProfile,
  WhiteboardStroke,
} from '../shared/types.js';
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  generateSessionToken,
  getSessionExpiryIso,
  hashPassword,
  hashToken,
  parseCookies,
  setSessionCookie,
  verifyPassword,
} from './auth.js';
import { db } from './db.js';
import {
  extractResumeProfile,
  generateAiCodeReview,
  generateAiInterviewTurn,
  generateCodingQuestionDraft,
  generateCommunicationFeedback,
  generatePersonalizedCoachPlan,
  generatePracticeMentorReply,
  generateSqlMentorReply,
  generateVisualizerTutorReply,
  getAiStatus,
  listAvailableAiModels,
  sanitizeResumeProfile,
  type AiChatTurn,
} from './ai.js';
import { MAX_RESUME_BYTES, isSupportedResumeFile, parseResumeBuffer } from './resume.js';
import { executeRemotely, getExecutionStatus } from './executor.js';
import { buildMarkdownReport } from './report.js';
import { registerClassroomModule } from './classroomRoutes.js';
import { registerAssessmentModule } from './assessmentRoutes.js';
import { getAssessmentByCode } from './assessmentDb.js';
import { getClassroomByCode } from './classroomDb.js';

function getSessionUserFromReq(req: Request): UserProfile | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  return db.getSessionUser(hashToken(rawToken));
}

function parseOwnedKeys(req: Request): Record<string, string> {
  const header = req.headers['x-owned-keys'];
  if (typeof header !== 'string' || !header.trim()) return {};
  try {
    const parsed = JSON.parse(header) as unknown;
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
  app.set('trust proxy', 1);
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '4mb' }));

  // Simple in-memory rate limit for code execution endpoint (20 req/min per IP)
  const execHits = new Map<string, { count: number; resetAt: number }>();
  const allowExecRequest = (ip: string): boolean => {
    const now = Date.now();
    const cur = execHits.get(ip);
    if (!cur || now > cur.resetAt) {
      execHits.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (cur.count >= 20) return false;
    cur.count += 1;
    return true;
  };

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  });

  // Mount CodePair Classroom (multi-candidate assessments & proctored exams)
  registerClassroomModule(app, io, getSessionUserFromReq);

  // Mount Timed Multi-Question Assessments (waiting lobby, per-question timers, auto-advance, leaderboard)
  registerAssessmentModule(app, io, getSessionUserFromReq);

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
    const ai = getAiStatus();
    const exec = getExecutionStatus();
    const turnConfigured = Boolean(
      (process.env.TURN_URL ?? '').trim() &&
        (process.env.TURN_USERNAME ?? '').trim() &&
        (process.env.TURN_CREDENTIAL ?? '').trim()
    );
    res.json({
      ok: true,
      service: 'codepair-studio',
      uptimeSec: Math.floor(process.uptime()),
      problemCount: PROBLEM_BANK.length,
      dbReady: true,
      aiConfigured: ai.configured,
      executionConfigured: exec.configured,
      turnConfigured,
      execution: exec,
      timestamp: new Date().toISOString(),
    });
  });

  // --- Authentication ---
  app.get('/api/auth/me', (req, res) => {
    const user = getSessionUserFromReq(req);
    res.json({ user });
  });

  app.post('/api/auth/register', (req, res) => {
    const { email, password, name, role } = req.body ?? {};
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const cleanName = String(name ?? '').trim();
    const rawPw = String(password ?? '');
    const cleanRole: AuthRole =
      role === 'interviewer' || role === 'both' ? role : 'candidate';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }
    if (rawPw.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (db.getUserByEmail(cleanEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user = db.createUser({
      email: cleanEmail,
      name: cleanName,
      role: cleanRole,
      passwordHash: hashPassword(rawPw),
    });
    const token = generateSessionToken();
    db.createSession(hashToken(token), user.id, getSessionExpiryIso(true));
    setSessionCookie(req, res, token, true);
    res.status(201).json({ user });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password, rememberMe } = req.body ?? {};
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const rawPw = String(password ?? '');
    const found = db.getUserByEmail(cleanEmail);
    if (!found || !verifyPassword(rawPw, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = generateSessionToken();
    const remember = rememberMe !== false;
    db.createSession(hashToken(token), found.id, getSessionExpiryIso(remember));
    setSessionCookie(req, res, token, remember);
    res.json({
      user: {
        id: found.id,
        email: found.email,
        name: found.name,
        role: found.role,
        createdAt: found.createdAt,
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) db.deleteSession(hashToken(rawToken));
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { name, role } = req.body ?? {};
    const cleanRole: AuthRole | undefined =
      role === 'candidate' || role === 'interviewer' || role === 'both' ? role : undefined;
    const updated = db.updateUserProfile(user.id, String(name ?? user.name), cleanRole);
    res.json({ user: updated });
  });

  // --- Remote Code Execution (Judge0 / Piston adapter) ---
  app.get('/api/execute/status', (_req, res) => {
    res.json(getExecutionStatus());
  });

  // --- WebRTC ICE Configuration (Free Google STUN + optional TURN env vars) ---
  app.get('/api/rtc/config', (_req, res) => {
    const stunUrl = (process.env.STUN_URL ?? '').trim() || 'stun:stun.l.google.com:19302';
    const turnUrl = (process.env.TURN_URL ?? '').trim();
    const turnUsername = (process.env.TURN_USERNAME ?? '').trim();
    const turnCredential = (process.env.TURN_CREDENTIAL ?? '').trim();
    const hasTurn = Boolean(turnUrl && turnUsername && turnCredential);
    const iceServers: Array<{ urls: string; username?: string; credential?: string }> = [
      { urls: stunUrl },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];
    if (hasTurn) {
      iceServers.push({
        urls: turnUrl,
        username: turnUsername,
        credential: turnCredential,
      });
    }
    res.json({ iceServers, turnConfigured: hasTurn });
  });

  // --- AI Code Review Adapter (Gemini / OpenAI — never mocked) ---
  app.get('/api/ai/status', (_req, res) => {
    res.json(getAiStatus());
  });

  app.get('/api/ai/models', async (_req, res) => {
    res.json(await listAvailableAiModels());
  });

  app.post('/api/ai/review', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const { problemId, language, code, passedCount, totalCount } = req.body ?? {};
    if (typeof code !== 'string' || !code.trim()) {
      res.status(400).json({ error: 'Code is required for review.' });
      return;
    }
    const problem = findProblem(String(problemId ?? 'two-sum'));
    const result = await generateAiCodeReview({
      problemTitle: problem.title,
      language: String(language ?? 'javascript'),
      code,
      passedCount: typeof passedCount === 'number' ? passedCount : undefined,
      totalCount: typeof totalCount === 'number' ? totalCount : undefined,
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  app.post('/api/ai/resume/parse', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const { fileName, base64, rawText } = req.body ?? {};
    if (typeof rawText === 'string' && rawText.trim()) {
      const cleaned = rawText.trim().slice(0, 16_000);
      res.json({ text: cleaned, charCount: cleaned.length });
      return;
    }
    if (typeof fileName !== 'string' || typeof base64 !== 'string' || !base64.trim()) {
      res.status(400).json({ error: 'Provide a PDF, DOCX, TXT, or MD file or paste resume text.' });
      return;
    }
    if (!isSupportedResumeFile(fileName)) {
      res.status(400).json({ error: 'Unsupported file type. Upload a PDF, DOCX, TXT, or MD resume.' });
      return;
    }
    try {
      const payload = base64.includes(',') ? base64.split(',').pop() ?? '' : base64;
      const buf = Buffer.from(payload, 'base64');
      if (buf.length > MAX_RESUME_BYTES) {
        res.status(413).json({ error: 'Resume file exceeds the 2 MB size limit.' });
        return;
      }
      const text = await parseResumeBuffer(fileName, buf);
      res.json({ text, charCount: text.length });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse resume file.',
      });
    }
  });

  app.post('/api/ai/resume/extract', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const { text } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length < 20) {
      res.status(400).json({ error: 'Resume text is too short to analyze (min 20 characters).' });
      return;
    }
    const result = await extractResumeProfile(text.slice(0, 16_000));
    res.status(result.configured ? 200 : 503).json(result);
  });

  app.post('/api/ai/coach', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const {
      mode,
      question,
      answer,
      durationSec,
      fillerCount,
      wordCount,
      consent,
      actionType,
      rewriteStyle,
      explanationLanguage,
      targetLanguage,
    } = req.body ?? {};
    if (consent !== true) {
      res.status(400).json({ error: 'Explicit user consent is required before analyzing your answer.' });
      return;
    }
    if (typeof answer !== 'string' || answer.trim().length < 20) {
      res.status(400).json({ error: 'Please provide at least 20 characters of your spoken or typed answer.' });
      return;
    }
    const allowedActions = new Set(['analyze', 'rewrite', 'translate', 'follow_up']);
    const result = await generateCommunicationFeedback({
      mode: String(mode ?? 'Behavioral (STAR Method)').slice(0, 60),
      question: typeof question === 'string' ? question.slice(0, 500) : '',
      answer: answer.trim().slice(0, 6000),
      durationSec: typeof durationSec === 'number' && durationSec > 0 ? durationSec : undefined,
      fillerCount: typeof fillerCount === 'number' && fillerCount >= 0 ? Math.floor(fillerCount) : 0,
      wordCount: typeof wordCount === 'number' && wordCount >= 0 ? Math.floor(wordCount) : answer.trim().split(/\s+/).length,
      actionType: allowedActions.has(actionType) ? actionType : 'analyze',
      rewriteStyle: typeof rewriteStyle === 'string' ? rewriteStyle.slice(0, 80) : undefined,
      explanationLanguage: typeof explanationLanguage === 'string' ? explanationLanguage.slice(0, 30) : 'English',
      targetLanguage: typeof targetLanguage === 'string' ? targetLanguage.slice(0, 30) : 'English',
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  app.post('/api/ai/mentor', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const {
      problemId,
      language,
      code,
      question,
      helpLevel,
      personality,
      explanationLanguage,
      lastError,
      failedTests,
    } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Ask a question or pick a quick action.' });
      return;
    }
    const problem = findProblem(String(problemId ?? 'two-sum'));
    const result = await generatePracticeMentorReply({
      problemTitle: problem.title,
      problemPrompt: problem.prompt,
      language: String(language ?? 'javascript').slice(0, 30),
      code: typeof code === 'string' ? code.slice(0, 10_000) : '',
      question: question.trim().slice(0, 800),
      helpLevel: Number(helpLevel) || 1,
      personality: String(personality ?? 'Friendly Senior Developer').slice(0, 60),
      explanationLanguage: String(explanationLanguage ?? 'English').slice(0, 40),
      lastError: typeof lastError === 'string' ? lastError.slice(0, 1000) : undefined,
      failedTests: typeof failedTests === 'string' ? failedTests.slice(0, 1000) : undefined,
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  // --- Phase 5: Personalized AI Coding Coach & AI Question Generator ---
  app.post('/api/ai/coach-plan', async (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to generate your personalized AI study plan.' });
      return;
    }
    const stats = db.getDashboardStats(user.id);
    const dailyGoal = Math.max(1, Math.min(10, Number(req.body?.dailyGoal) || 2));
    const result = await generatePersonalizedCoachPlan({
      userName: user.name,
      totalSolved: stats.totalSolved,
      totalProblems: stats.totalProblems,
      accuracyPct: stats.accuracyPct,
      streakDays: stats.streakDays,
      weakTopics: stats.weakTopics,
      frequentMistakes: stats.frequentMistakes,
      dailyGoal,
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  app.post('/api/ai/generate-question', async (req, res) => {
    const { topic, difficulty, roleFocus, language } = req.body ?? {};
    if (typeof topic !== 'string' || !topic.trim()) {
      res.status(400).json({ error: 'Please specify a topic (e.g. Sliding Window, Graphs, DP).' });
      return;
    }
    const result = await generateCodingQuestionDraft({
      topic: topic.trim(),
      difficulty: typeof difficulty === 'string' && difficulty.trim() ? difficulty.trim() : 'Medium',
      roleFocus: typeof roleFocus === 'string' && roleFocus.trim() ? roleFocus.trim() : 'Software Engineer',
      language: typeof language === 'string' && language.trim() ? language.trim() : 'javascript',
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  app.post('/api/ai/visualizer-tutor', async (req, res) => {
    const { algoName, question, stepExplanation, stepWhy, variables, language, codeSnippet, tutorLang } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Enter a question for the AI Tutor.' });
      return;
    }
    const result = await generateVisualizerTutorReply({
      algoName: String(algoName ?? 'Algorithm').slice(0, 80),
      question: question.trim(),
      stepExplanation: String(stepExplanation ?? '').slice(0, 500),
      stepWhy: String(stepWhy ?? '').slice(0, 500),
      variables: String(variables ?? '').slice(0, 500),
      language: String(language ?? 'javascript').slice(0, 30),
      codeSnippet: String(codeSnippet ?? '').slice(0, 1600),
      tutorLang: typeof tutorLang === 'string' && tutorLang.trim() ? tutorLang.trim().slice(0, 40) : undefined,
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  app.post('/api/ai/sql-mentor', async (req, res) => {
    const { prompt, schemaSummary, query, mode, errorText } = req.body ?? {};
    if (typeof query !== 'string' || !query.trim()) {
      res.status(400).json({ error: 'Write a SQL query before asking the mentor.' });
      return;
    }
    const safeMode: 'explain' | 'hint' | 'optimize' =
      mode === 'explain' || mode === 'optimize' ? mode : 'hint';
    const result = await generateSqlMentorReply({
      prompt: String(prompt ?? '').slice(0, 600),
      schemaSummary: String(schemaSummary ?? '').slice(0, 400),
      query: query.slice(0, 3000),
      mode: safeMode,
      errorText: typeof errorText === 'string' ? errorText.slice(0, 400) : undefined,
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  // Cross-device progress sync (quiz, sql, roadmap) for authenticated users
  app.get('/api/progress', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to sync progress across devices.' });
      return;
    }
    res.json({ progress: db.getModuleProgressMap(user.id) });
  });

  app.put('/api/progress/:module', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to save progress.' });
      return;
    }
    const mod = String(req.params.module ?? '').toLowerCase();
    if (!['quiz', 'sql', 'roadmap', 'visualizer'].includes(mod)) {
      res.status(400).json({ error: 'Unsupported progress module.' });
      return;
    }
    db.saveModuleProgress(user.id, mod, req.body?.payload ?? {});
    res.json({ ok: true, module: mod });
  });

  // --- Independent Solo Practice Sessions & Submissions (Zero Room Creation!) ---
  app.get('/api/practice/:problemId', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to sync your solo practice session.' });
      return;
    }
    const problem = findProblem(req.params.problemId);
    const session = db.getPracticeSession(user.id, problem.id);
    res.json({ session });
  });

  app.put('/api/practice/:problemId', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to save your solo practice session.' });
      return;
    }
    const problem = findProblem(req.params.problemId);
    const {
      language,
      drafts,
      notes,
      timerMode,
      timerDurationSec,
      elapsedSec,
      hintsUsed,
      aiAssisted,
    } = req.body ?? {};
    const safeLang: Language | undefined =
      language === 'javascript' || language === 'python' || language === 'java'
        ? language
        : undefined;
    const safeDrafts =
      drafts && typeof drafts === 'object'
        ? (Object.fromEntries(
            Object.entries(drafts as Record<string, unknown>)
              .filter(([, v]) => typeof v === 'string')
              .slice(0, 20)
              .map(([k, v]) => [k.slice(0, 80), String(v).slice(0, 50_000)])
          ) as Record<string, string>)
        : undefined;
    const safeTimerMode =
      timerMode === 'stopwatch' || timerMode === 'countdown' || timerMode === 'none'
        ? timerMode
        : undefined;
    const session = db.upsertPracticeSession(user.id, problem.id, {
      language: safeLang,
      drafts: safeDrafts,
      notes: typeof notes === 'string' ? notes : undefined,
      timerMode: safeTimerMode,
      timerDurationSec: typeof timerDurationSec === 'number' ? timerDurationSec : undefined,
      elapsedSec: typeof elapsedSec === 'number' ? elapsedSec : undefined,
      hintsUsed: typeof hintsUsed === 'number' ? hintsUsed : undefined,
      aiAssisted: typeof aiAssisted === 'boolean' ? aiAssisted : undefined,
    });
    res.json({ session });
  });

  app.post('/api/practice/:problemId/submit', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to submit and save your solution.' });
      return;
    }
    const problem = findProblem(req.params.problemId);
    const {
      language,
      code,
      passedCount,
      totalCount,
      statusLabel,
      durationMs,
      activeSec,
      hintsUsed,
      aiAssisted,
    } = req.body ?? {};
    const lang: Language =
      language === 'python' || language === 'java' ? language : 'javascript';
    const safeCode = typeof code === 'string' ? code : '';
    const passed = Math.max(0, Math.floor(Number(passedCount) || 0));
    const total = Math.max(0, Math.floor(Number(totalCount) || 0));
    const dur = Math.max(0, Number(durationMs) || 0);
    const sub = db.recordPracticeHistory({
      userId: user.id,
      problemId: problem.id,
      language: lang,
      code: safeCode,
      passedCount: passed,
      totalCount: total,
      statusLabel: String(statusLabel ?? (total > 0 && passed === total ? 'Accepted' : 'Needs Review')).slice(0, 40),
      durationMs: dur,
      activeSec: Number(activeSec) || 0,
      hintsUsed: Number(hintsUsed) || 0,
      aiAssisted: Boolean(aiAssisted),
    });
    // Also update dashboard stats (never counts duplicates toward unique solved)
    if (total > 0) {
      db.recordPracticeSubmission({
        userId: user.id,
        problemId: problem.id,
        language: lang,
        passedCount: passed,
        totalCount: total,
        durationMs: dur,
      });
    }
    res.status(201).json({ submission: sub });
  });

  app.get('/api/practice/:problemId/submissions', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to view your submissions.' });
      return;
    }
    const problem = findProblem(req.params.problemId);
    res.json({ submissions: db.listPracticeHistory(user.id, problem.id) });
  });

  app.post('/api/ai/interview', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const {
      mode,
      personality,
      difficulty,
      targetRole,
      history,
      codeContext,
      sqlContext,
      designSummary,
      resumeContext,
      jobDescription,
      projectContext,
      vivaSubject,
      experienceLevel,
      language,
      questionNumber,
      questionLimit,
      panelRoles,
      activeSpeaker,
      isClarification,
      requestSummary,
    } = req.body ?? {};
    const safeHistory: AiChatTurn[] = Array.isArray(history)
      ? history
          .filter(
            (m): m is AiChatTurn =>
              Boolean(m) &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string'
          )
          .slice(-24)
      : [];
    const safeResume = sanitizeResumeProfile(resumeContext);
    const modeStr = String(mode ?? 'Technical DSA').slice(0, 60);
    if (modeStr.toLowerCase().includes('resume') && !safeResume) {
      res.status(400).json({
        error: 'Resume-Based Interview requires attaching or pasting your resume first (or switch to a general interview mode).',
      });
      return;
    }
    const result = await generateAiInterviewTurn({
      mode: modeStr,
      personality: String(personality ?? 'Professional').slice(0, 40),
      difficulty: String(difficulty ?? 'Intermediate').slice(0, 30),
      targetRole: String(targetRole ?? 'Software Engineer').slice(0, 60),
      history: safeHistory,
      codeContext: typeof codeContext === 'string' ? codeContext.slice(0, 4000) : undefined,
      sqlContext: typeof sqlContext === 'string' ? sqlContext.slice(0, 2600) : undefined,
      designSummary: typeof designSummary === 'string' ? designSummary.slice(0, 2600) : undefined,
      resumeContext: safeResume,
      jobDescription: typeof jobDescription === 'string' ? jobDescription.slice(0, 2600) : undefined,
      projectContext: typeof projectContext === 'string' ? projectContext.slice(0, 2600) : undefined,
      vivaSubject: typeof vivaSubject === 'string' ? vivaSubject.slice(0, 60) : undefined,
      experienceLevel: typeof experienceLevel === 'string' ? experienceLevel.slice(0, 40) : undefined,
      language: language === 'hi-IN' || language === 'bn-IN' ? language : 'en-US',
      questionNumber: typeof questionNumber === 'number' && Number.isFinite(questionNumber) ? questionNumber : undefined,
      questionLimit: typeof questionLimit === 'number' && Number.isFinite(questionLimit) ? questionLimit : undefined,
      panelRoles: Array.isArray(panelRoles) ? panelRoles.slice(0, 5).map((r) => String(r).slice(0, 40)) : undefined,
      activeSpeaker: typeof activeSpeaker === 'string' ? activeSpeaker.slice(0, 40) : undefined,
      isClarification: Boolean(isClarification),
      requestSummary: Boolean(requestSummary),
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  // --- Candidate Practice Progress & Bookmarks ---
  app.get('/api/dashboard', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to view your personal dashboard.' });
      return;
    }
    res.json({ stats: db.getDashboardStats(user.id) });
  });

  // --- Phase 8: Unified Real Notification Feed (zero fake alerts!) ---
  app.get('/api/notifications', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to view notifications.' });
      return;
    }
    const items: Array<{
      id: string;
      kind: 'schedule_soon' | 'mistake_reminder' | 'daily_goal' | 'assessment_active';
      title: string;
      detail: string;
      href: string;
      createdAt: string;
    }> = [];
    const now = Date.now();

    // 1. Scheduled interviews within the next 48 hours
    for (const s of db.listSchedules(user.id)) {
      const ts = Date.parse(s.scheduledAt);
      if (Number.isFinite(ts) && ts >= now - 3600_000 && ts <= now + 48 * 3600_000) {
        items.push({
          id: `sch-${s.id}`,
          kind: 'schedule_soon',
          title: `Upcoming: ${s.title}`,
          detail: `${new Date(s.scheduledAt).toLocaleString()} • ${s.durationMin}m (${s.language})`,
          href: '#/schedule',
          createdAt: s.scheduledAt,
        });
      }
    }

    // 2. Real unresolved failed attempts from SQLite
    const stats = db.getDashboardStats(user.id);
    for (const m of stats.frequentMistakes.slice(0, 3)) {
      items.push({
        id: `mst-${m.problemId}`,
        kind: 'mistake_reminder',
        title: `Retry: ${m.problemTitle}`,
        detail: `${m.difficulty} • ${m.failCount} failed run(s) not yet accepted`,
        href: `#/practice/${m.problemId}`,
        createdAt: m.lastAttemptAt,
      });
    }

    // 3. Daily practice nudge if 0 accepted today
    if (stats.todaySolved === 0 && stats.totalProblems > stats.totalSolved) {
      const next = stats.weakTopics[0]?.recommendedProblemId;
      items.push({
        id: 'goal-today',
        kind: 'daily_goal',
        title: 'Keep your streak going today',
        detail: `No accepted solutions recorded today yet (current streak: ${stats.streakDays}d).`,
        href: next ? `#/practice/${next}` : '#/roadmap',
        createdAt: new Date().toISOString(),
      });
    }

    res.json({ notifications: items });
  });

  app.post('/api/submissions', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(200).json({ recorded: false });
      return;
    }
    const { problemId, language, passedCount, totalCount, durationMs } = req.body ?? {};
    if (typeof problemId !== 'string' || typeof totalCount !== 'number') {
      res.status(400).json({ error: 'Invalid submission payload.' });
      return;
    }
    const sub = db.recordPracticeSubmission({
      userId: user.id,
      problemId,
      language: (language === 'java' || language === 'python' ? language : 'javascript') as Language,
      passedCount: Number(passedCount ?? 0),
      totalCount: Number(totalCount ?? 0),
      durationMs: Number(durationMs ?? 0),
    });
    res.status(201).json({ recorded: true, submission: sub });
  });

  app.get('/api/bookmarks', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.json({ bookmarkedIds: [] });
      return;
    }
    res.json({ bookmarkedIds: db.getBookmarkedIds(user.id) });
  });

  app.post('/api/bookmarks/:problemId', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to bookmark problems.' });
      return;
    }
    const result = db.toggleBookmark(user.id, req.params.problemId);
    res.json(result);
  });

  // --- Interview Scheduling & ICS Calendar Export ---
  const formatIcsDate = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  app.get('/api/schedules', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to manage scheduled interviews.' });
      return;
    }
    res.json({ schedules: db.listSchedules(user.id) });
  });

  app.post('/api/schedules', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to schedule interviews.' });
      return;
    }
    const { title, candidateName, candidateEmail, problemId, language, scheduledAt, durationMin } =
      req.body ?? {};
    const dt = Date.parse(String(scheduledAt ?? ''));
    if (!Number.isFinite(dt)) {
      res.status(400).json({ error: 'Please select a valid date and time.' });
      return;
    }
    const schedule = db.createSchedule({
      ownerUserId: user.id,
      title: String(title ?? ''),
      candidateName: String(candidateName ?? 'Candidate'),
      candidateEmail: String(candidateEmail ?? ''),
      problemId: String(problemId ?? 'two-sum'),
      language: String(language ?? 'javascript') as Language,
      scheduledAt: new Date(dt).toISOString(),
      durationMin: Number(durationMin ?? 45),
    });
    res.status(201).json({ schedule });
  });

  app.post('/api/schedules/:id/launch', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const sch = db.getSchedule(req.params.id);
    if (!sch || sch.ownerUserId !== user.id) {
      res.status(404).json({ error: 'Scheduled interview not found.' });
      return;
    }
    const record = db.createRoom({
      title: sch.title,
      candidateName: sch.candidateName,
      interviewerName: user.name,
      problemId: sch.problemId,
      language: sch.language,
      durationMin: sch.durationMin,
      ownerUserId: user.id,
    });
    db.attachRoomToSchedule(sch.id, record.publicState.id);
    res.status(201).json({
      room: { ...record.publicState, participants: [] },
      interviewerKey: record.interviewerKey,
    });
  });

  app.get('/api/schedules/:id/ics', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const sch = db.getSchedule(req.params.id);
    if (!sch || sch.ownerUserId !== user.id) {
      res.status(404).json({ error: 'Scheduled interview not found.' });
      return;
    }
    const endIso = new Date(Date.parse(sch.scheduledAt) + sch.durationMin * 60_000).toISOString();
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CodePair Studio//Interview Scheduler//EN',
      'BEGIN:VEVENT',
      `UID:${sch.id}@codepair-studio`,
      `DTSTAMP:${formatIcsDate(new Date().toISOString())}`,
      `DTSTART:${formatIcsDate(sch.scheduledAt)}`,
      `DTEND:${formatIcsDate(endIso)}`,
      `SUMMARY:${sch.title.replace(/[\r\n,]/g, ' ')}`,
      `DESCRIPTION:Candidate: ${sch.candidateName} | Problem: ${sch.problemTitle} | Language: ${sch.language}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="codepair-${sch.id}.ics"`);
    res.send(ics);
  });

  app.delete('/api/schedules/:id', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const ok = db.deleteSchedule(req.params.id, user.id);
    if (!ok) {
      res.status(404).json({ error: 'Scheduled interview not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/execute', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Rate limit exceeded (max 20 runs/minute).' });
      return;
    }
    const { language, code, stdin } = req.body ?? {};
    if (typeof code !== 'string' || !code.trim()) {
      res.status(400).json({ error: 'Code cannot be empty.' });
      return;
    }
    const result = await executeRemotely({
      language: String(language ?? 'javascript') as Language,
      code: code.slice(0, 100_000),
      stdin: typeof stdin === 'string' ? stdin.slice(0, 16_000) : '',
    });
    res.status(result.configured ? 200 : 503).json(result);
  });

  app.get('/api/problems', (_req, res) => {
    res.json({ problems: PROBLEM_BANK });
  });

  // --- Private Custom Question Bank (Owner-Scoped) ---
  app.get('/api/custom-problems', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to manage your private question bank.' });
      return;
    }
    res.json({ items: db.listCustomProblems(user.id) });
  });

  app.post('/api/custom-problems', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const { title, difficulty, category, prompt, durationMin } = req.body ?? {};
    const cleanTitle = String(title ?? '').trim().slice(0, 100);
    const cleanPrompt = String(prompt ?? '').trim().slice(0, 4000);
    if (!cleanTitle || cleanPrompt.length < 10) {
      res.status(400).json({ error: 'Title and a detailed prompt (min 10 chars) are required.' });
      return;
    }
    const item = db.createCustomProblem({
      ownerUserId: user.id,
      title: cleanTitle,
      difficulty: String(difficulty ?? 'Medium') as 'Easy' | 'Medium' | 'Hard',
      category: String(category ?? 'Custom').trim().slice(0, 40) || 'Custom',
      prompt: cleanPrompt,
      durationMin: Number(durationMin) || 30,
    });
    res.status(201).json({ item });
  });

  app.post('/api/custom-problems/:id/launch', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const item = db.getCustomProblem(req.params.id);
    if (!item || item.ownerUserId !== user.id) {
      res.status(404).json({ error: 'Custom question not found.' });
      return;
    }
    const record = db.createRoom({
      title: item.title,
      candidateName: 'Candidate',
      interviewerName: user.name,
      problemId: 'two-sum',
      language: 'javascript',
      durationMin: item.durationMin,
      ownerUserId: user.id,
    });
    db.updateRoomFields(record.publicState.id, { customPrompt: item.prompt });
    res.status(201).json({
      room: { ...record.publicState, customPrompt: item.prompt, participants: [] },
      interviewerKey: record.interviewerKey,
    });
  });

  app.put('/api/custom-problems/:id', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const { title, difficulty, category, prompt, durationMin } = req.body ?? {};
    const cleanTitle = String(title ?? '').trim().slice(0, 100);
    const cleanPrompt = String(prompt ?? '').trim().slice(0, 4000);
    if (!cleanTitle || cleanPrompt.length < 10) {
      res.status(400).json({ error: 'Title and a detailed prompt (min 10 chars) are required.' });
      return;
    }
    const item = db.updateCustomProblem(req.params.id, user.id, {
      title: cleanTitle,
      difficulty: String(difficulty ?? 'Medium') as 'Easy' | 'Medium' | 'Hard',
      category: String(category ?? 'Custom').trim().slice(0, 40) || 'Custom',
      prompt: cleanPrompt,
      durationMin: Math.max(5, Math.min(180, Number(durationMin) || 30)),
    });
    if (!item) {
      res.status(404).json({ error: 'Custom question not found.' });
      return;
    }
    res.json({ item });
  });

  app.post('/api/custom-problems/:id/duplicate', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const existing = db.getCustomProblem(req.params.id);
    if (!existing || existing.ownerUserId !== user.id) {
      res.status(404).json({ error: 'Custom question not found.' });
      return;
    }
    const copy = db.createCustomProblem({
      ownerUserId: user.id,
      title: `${existing.title} (Copy)`.slice(0, 100),
      difficulty: existing.difficulty,
      category: existing.category,
      prompt: existing.prompt,
      durationMin: existing.durationMin,
    });
    res.status(201).json({ item: copy });
  });

  app.delete('/api/custom-problems/:id', (req, res) => {
    const user = getSessionUserFromReq(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const deleted = db.deleteCustomProblem(req.params.id, user.id);
    if (!deleted) {
      res.status(404).json({ error: 'Custom question not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/rooms', (req, res) => {
    const user = getSessionUserFromReq(req);
    const ownedKeys = parseOwnedKeys(req);
    res.json({ rooms: db.listRoomsForViewer(user?.id ?? null, ownedKeys) });
  });

  app.post('/api/rooms', (req, res) => {
    const user = getSessionUserFromReq(req);
    const {
      title,
      candidateName,
      interviewerName,
      problemId,
      language,
      durationMin,
      roomPassword,
      expiresInHours,
    } = req.body ?? {};
    const trimmedPw = typeof roomPassword === 'string' ? roomPassword.trim() : '';
    const passwordHash = trimmedPw ? hashPassword(trimmedPw.slice(0, 100)) : null;
    const hours = Number(expiresInHours);
    const expiresAt =
      Number.isFinite(hours) && hours > 0
        ? new Date(Date.now() + Math.min(720, Math.max(1, hours)) * 3_600_000).toISOString()
        : null;
    const record = db.createRoom({
      title,
      candidateName,
      interviewerName: user?.name ?? interviewerName,
      problemId,
      language,
      durationMin,
      ownerUserId: user?.id ?? null,
      passwordHash,
      expiresAt,
    });
    res.status(201).json({
      room: {
        ...record.publicState,
        participants: [],
        passwordProtected: Boolean(passwordHash),
        expiresAt,
      },
      interviewerKey: record.interviewerKey,
    });
  });

  // --- Unified Authoritative Join Resolver (zero confidential leaks!) ---
  app.get('/api/join/resolve', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!allowExecRequest(ip)) {
      res.status(429).json({ error: 'Too many lookup requests. Please wait a moment and try again.' });
      return;
    }
    const rawCode = String(req.query.code ?? '').trim();
    if (!rawCode) {
      res.status(400).json({ error: 'Please enter your interview or exam code.' });
      return;
    }
    const upperCode = rawCode.toUpperCase();

    // 1. Check Timed Multi-Question Assessments
    const asm = getAssessmentByCode(upperCode) ?? getAssessmentByCode(rawCode);
    if (asm) {
      const expired = Boolean(asm.expiresAt && new Date(asm.expiresAt).getTime() < Date.now());
      const status =
        expired ? 'expired'
          : asm.status === 'cancelled' ? 'cancelled'
            : asm.status === 'ended' ? 'completed'
              : asm.status === 'active' || asm.status === 'starting' ? 'live'
                : asm.status === 'draft' ? 'scheduled'
                  : 'lobby';
      const totalMin = asm.questions.reduce((s, q) => s + Math.max(1, q.timeLimitMin || 20), 0);
      res.json({
        session: {
          kind: 'assessment',
          code: asm.code,
          title: asm.title,
          sessionTypeLabel: 'Timed Coding Assessment',
          organization: asm.companyName || null,
          hostName: asm.instructorName || 'Host',
          status,
          scheduledStartAt: asm.scheduledStartAt,
          durationMin: totalMin,
          questionCount: asm.questions.length,
          allowedLanguages: asm.settings.allowedLanguages ?? ['javascript', 'python'],
          requiresPassword: Boolean(asm.passwordHash),
          requiresFullscreen: Boolean(asm.settings.requireFullscreen),
          requiresApproval: Boolean(asm.settings.requireApproval),
          lateJoinAllowed: Boolean(asm.settings.allowLateJoin),
          isDemo: false,
          targetRoute: `#/assessments/${encodeURIComponent(asm.code)}`,
        },
      });
      return;
    }

    // 2. Check Multi-Candidate Classrooms / Proctored Exams / Teaching / Contests
    const clsFound = getClassroomByCode(upperCode) ?? getClassroomByCode(rawCode);
    if (clsFound) {
      const cls = clsFound.record;
      const expired = Boolean(cls.expiresAt && new Date(cls.expiresAt).getTime() < Date.now());
      const typeLabel =
        cls.mode === 'proctored_exam' ? 'Proctored Examination'
          : cls.mode === 'teaching_classroom' ? 'Teaching Classroom'
            : cls.mode === 'coding_contest' ? 'Coding Contest'
              : 'Classroom Examination';
      const status =
        expired ? 'expired'
          : cls.status === 'ended' ? 'completed'
            : cls.status === 'active' || cls.status === 'paused' ? 'live'
              : cls.status === 'draft' ? 'scheduled'
                : 'lobby';
      res.json({
        session: {
          kind: 'classroom',
          code: cls.code,
          title: cls.title,
          sessionTypeLabel: typeLabel,
          organization: cls.institution || null,
          hostName: cls.instructorName || 'Instructor',
          status,
          scheduledStartAt: cls.scheduledStartAt,
          durationMin: cls.durationMin,
          questionCount: cls.questions?.length ?? 0,
          allowedLanguages: cls.rules?.allowedLanguages ?? ['javascript', 'python'],
          requiresPassword: Boolean(cls.hasPassword),
          requiresFullscreen: Boolean(cls.rules?.requireFullscreen),
          requiresApproval: Boolean(cls.rules?.requireApproval),
          lateJoinAllowed: true,
          isDemo: false,
          targetRoute: `#/classroom/${encodeURIComponent(cls.code)}`,
        },
      });
      return;
    }

    // 3. Check 1:1 Collaborative Interview Rooms
    const room = db.getRoom(upperCode) ?? db.getRoom(rawCode);
    if (room) {
      const ps = room.publicState;
      const expired = Boolean(room.expiresAt && new Date(room.expiresAt).getTime() < Date.now());
      const status =
        expired ? 'expired'
          : ps.status === 'completed' ? 'completed'
            : ps.status === 'active' ? 'live'
              : 'lobby';
      res.json({
        session: {
          kind: 'room',
          code: ps.id,
          title: ps.title,
          sessionTypeLabel: 'One-to-One Interview',
          organization: null,
          hostName: ps.interviewerName || 'Interviewer',
          status,
          scheduledStartAt: null,
          durationMin: Math.max(1, Math.round((ps.timer?.durationSec ?? 1800) / 60)),
          questionCount: 1,
          allowedLanguages: ['javascript', 'python', 'java'],
          requiresPassword: Boolean(room.passwordHash),
          requiresFullscreen: false,
          requiresApproval: false,
          lateJoinAllowed: true,
          isDemo: Boolean(room.isSample),
          targetRoute: `#/room/${encodeURIComponent(ps.id)}?as=candidate`,
        },
      });
      return;
    }

    res.status(404).json({
      error: 'No matching interview, assessment, or classroom was found for this code. Please verify it with your host.',
    });
  });

  app.get('/api/rooms/:id', (req, res) => {
    const record = db.getRoom(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Interview room not found' });
      return;
    }

    const user = getSessionUserFromReq(req);
    const providedKey = String(req.headers['x-interviewer-key'] ?? req.query.key ?? '');
    const isVerifiedInterviewer =
      (providedKey.length > 0 && providedKey === record.interviewerKey) ||
      Boolean(user && record.ownerUserId && user.id === record.ownerUserId);
    const isDemoShowcase = record.isSample && record.publicState.status === 'completed';

    res.json({
      room: {
        ...record.publicState,
        participants: getParticipants(record.publicState.id),
      },
      isInterviewer: isVerifiedInterviewer,
      isDemoShowcase,
      evaluation: isVerifiedInterviewer || isDemoShowcase ? record.evaluation : null,
    });
  });

  app.patch('/api/rooms/:id/complete', (req, res) => {
    const record = db.getRoom(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const user = getSessionUserFromReq(req);
    const providedKey = String(req.headers['x-interviewer-key'] ?? '');
    const isAuthorized =
      (providedKey.length > 0 && providedKey === record.interviewerKey) ||
      Boolean(user && record.ownerUserId && user.id === record.ownerUserId);
    if (!isAuthorized) {
      res.status(403).json({ error: 'Only the room owner can complete this interview.' });
      return;
    }
    const nextTimer: TimerState = {
      ...record.publicState.timer,
      remainingSec: computeCurrentRemaining(record.publicState.timer),
      running: false,
      updatedAt: Date.now(),
    };
    db.syncFinalSnapshotFromLatestCandidate(record.publicState.id);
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
    const user = getSessionUserFromReq(req);
    const providedKey = String(req.headers['x-interviewer-key'] ?? req.query.key ?? '');
    const isAuthorized =
      (providedKey.length > 0 && providedKey === record.interviewerKey) ||
      Boolean(user && record.ownerUserId && user.id === record.ownerUserId);
    if (!isAuthorized) {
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

  app.get('/api/rooms/:id/events', (req, res) => {
    const record = db.getRoom(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const user = getSessionUserFromReq(req);
    const providedKey = String(req.headers['x-interviewer-key'] ?? req.query.key ?? '');
    const isAuthorized =
      (providedKey.length > 0 && providedKey === record.interviewerKey) ||
      Boolean(user && record.ownerUserId && user.id === record.ownerUserId) ||
      (record.isSample && record.publicState.status === 'completed');
    if (!isAuthorized) {
      res.status(403).json({ error: 'Interviewer access required for replay timeline.' });
      return;
    }
    const cid = typeof req.query.candidateId === 'string' && req.query.candidateId ? req.query.candidateId : null;
    res.json({ events: db.listEvents(record.publicState.id, cid) });
  });

  app.delete('/api/rooms/:id', (req, res) => {
    const record = db.getRoom(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    if (record.isSample) {
      res.status(403).json({ error: 'Sample showcase rooms cannot be deleted.' });
      return;
    }
    const user = getSessionUserFromReq(req);
    const providedKey = String(req.headers['x-interviewer-key'] ?? '');
    const isOwner =
      (providedKey.length > 0 && providedKey === record.interviewerKey) ||
      Boolean(user && record.ownerUserId && user.id === record.ownerUserId);
    if (!isOwner) {
      res.status(403).json({ error: 'Only the room owner can delete this interview.' });
      return;
    }
    db.deleteRoom(req.params.id);
    res.json({ ok: true });
  });

  // --- Socket.IO Real-Time Collaboration (Per-Candidate Isolated Workspaces) ---
  const lastSnapshotAt = new Map<string, number>();
  type RtcPeerInfo = {
    socketId: string;
    name: string;
    role: Role;
    audio: boolean;
    video: boolean;
    screen: boolean;
  };
  const rtcPeers = new Map<string, Map<string, RtcPeerInfo>>();

  const leaveRtcRoom = (roomId: string | null, socketId: string) => {
    if (!roomId) return;
    const roomRtc = rtcPeers.get(roomId);
    if (!roomRtc || !roomRtc.has(socketId)) return;
    roomRtc.delete(socketId);
    io.to(roomId).emit('rtc:peer-left', { socketId });
    if (roomRtc.size === 0) rtcPeers.delete(roomId);
  };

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
        roomPassword?: string;
      }) => {
        const roomId = String(payload?.roomId ?? '').toUpperCase();
        const record = db.getRoom(roomId);
        if (!record) {
          socket.emit('room:error', { message: 'Room not found', code: 'not_found' });
          return;
        }

        const verifiedHost =
          payload.role === 'interviewer' &&
          Boolean(payload.interviewerKey) &&
          payload.interviewerKey === record.interviewerKey;

        if (!verifiedHost) {
          if (record.expiresAt && Date.parse(record.expiresAt) < Date.now()) {
            socket.emit('room:error', {
              message: 'This interview invite link has expired.',
              code: 'expired',
            });
            return;
          }
          if (record.passwordHash) {
            const supplied = typeof payload.roomPassword === 'string' ? payload.roomPassword.trim() : '';
            if (!supplied) {
              socket.emit('room:error', {
                message: 'This room is password-protected. Enter the room password to join.',
                code: 'password_required',
              });
              return;
            }
            if (!verifyPassword(supplied, record.passwordHash)) {
              socket.emit('room:error', {
                message: 'Incorrect room password. Please try again.',
                code: 'password_required',
              });
              return;
            }
          }
        }

        if (joinedRoomId) {
          leaveRtcRoom(joinedRoomId, socket.id);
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
          record.isSample && record.publicState.status === 'completed';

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

    const rejectIfCompleted = (roomId: string): boolean => {
      const rec = db.getRoom(roomId);
      if (rec && rec.publicState.status === 'completed') {
        socket.emit('action:denied', {
          message: 'This interview is completed and read-only.',
        });
        return true;
      }
      return false;
    };

    socket.on('code:update', (payload: { code: string }) => {
      if (!joinedRoomId || typeof payload?.code !== 'string') return;
      if (rejectIfCompleted(joinedRoomId)) return;
      const record = db.getRoom(joinedRoomId);
      if (!record) return;
      const cid = activeWorkspaceId();
      const snapKey = `${joinedRoomId}:${cid ?? 'room'}`;
      const nowMs = Date.now();
      const shouldSnap = nowMs - (lastSnapshotAt.get(snapKey) ?? 0) > 6000;
      if (cid) {
        const sess = db.getCandidateSession(joinedRoomId, cid);
        const lang = sess?.workspace.language ?? record.publicState.language;
        db.updateCandidateWorkspace(joinedRoomId, cid, { code: payload.code, lastOutput: null });
        db.saveDraft(joinedRoomId, `${record.publicState.problemId}:${lang}`, payload.code, cid);
        if (shouldSnap) {
          lastSnapshotAt.set(snapKey, nowMs);
          db.recordEvent({
            roomId: joinedRoomId,
            candidateId: cid,
            eventType: 'code_snapshot',
            language: lang,
            code: payload.code,
            summary: `Code edited by ${displayName}`,
          });
        }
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
        db.updateRoomFields(joinedRoomId, { code: payload.code, lastOutput: null });
        db.saveDraft(
          joinedRoomId,
          `${record.publicState.problemId}:${record.publicState.language}`,
          payload.code,
          null
        );
        if (shouldSnap) {
          lastSnapshotAt.set(snapKey, nowMs);
          db.recordEvent({
            roomId: joinedRoomId,
            eventType: 'code_snapshot',
            language: record.publicState.language,
            code: payload.code,
            summary: `Code edited by ${displayName}`,
          });
        }
        socket.to(`int:${joinedRoomId}`).emit('code:sync', {
          code: payload.code,
          author: displayName,
        });
      }
    });

    socket.on(
      'language:change',
      (payload: { language: Language; loadStarter?: boolean; forceStarter?: boolean }) => {
        if (!joinedRoomId) return;
        if (rejectIfCompleted(joinedRoomId)) return;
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
          const oldLang = sess?.workspace.language ?? record.publicState.language;
          // BUG-002: Save outgoing buffer before switching language
          if (sess) {
            db.saveDraft(joinedRoomId, `${problem.id}:${oldLang}`, sess.workspace.code, cid);
          }
          const drafts = db.getDrafts(joinedRoomId, cid);
          const savedNext = !payload.forceStarter ? drafts[`${problem.id}:${lang}`] : undefined;
          const nextCode =
            savedNext !== undefined ? savedNext : problem.starterCode[lang];
          db.updateCandidateWorkspace(joinedRoomId, cid, {
            language: lang,
            code: nextCode,
            lastOutput: null,
          });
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
          const oldLang = record.publicState.language;
          db.saveDraft(joinedRoomId, `${problem.id}:${oldLang}`, record.publicState.code, null);
          const drafts = db.getDrafts(joinedRoomId, null);
          const savedNext = !payload.forceStarter ? drafts[`${problem.id}:${lang}`] : undefined;
          const nextCode =
            savedNext !== undefined ? savedNext : problem.starterCode[lang];
          db.updateRoomFields(joinedRoomId, {
            language: lang,
            code: nextCode,
            lastOutput: null,
          });
          io.to(`int:${joinedRoomId}`).emit('language:sync', { language: lang, code: nextCode });
        }
      }
    );

    socket.on(
      'problem:change',
      (payload: { problemId: string; customPrompt?: string | null; resetCode?: boolean }) => {
        if (!joinedRoomId) return;
        if (rejectIfCompleted(joinedRoomId)) return;
        if (!isInterviewer) {
          socket.emit('action:denied', { message: 'Only the interviewer can change the problem.' });
          return;
        }
        const record = db.getRoom(joinedRoomId);
        if (!record) return;
        const oldProbId = record.publicState.problemId;
        const problem = findProblem(payload.problemId);
        db.saveDraft(
          joinedRoomId,
          `${oldProbId}:${record.publicState.language}`,
          record.publicState.code,
          null
        );
        const roomDrafts = db.getDrafts(joinedRoomId, null);
        const nextCode =
          roomDrafts[`${problem.id}:${record.publicState.language}`] ??
          problem.starterCode[record.publicState.language];
        db.updateRoomFields(joinedRoomId, {
          problemId: problem.id,
          customPrompt: payload.customPrompt ?? null,
          code: nextCode,
          lastOutput: null,
        });
        if (payload.resetCode) {
          db.resetAllCandidateCodeForProblem(joinedRoomId, problem.id, oldProbId);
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
        if (rejectIfCompleted(joinedRoomId)) return;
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
      if (rejectIfCompleted(joinedRoomId)) return;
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
      if (rejectIfCompleted(joinedRoomId)) return;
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
      if (rejectIfCompleted(joinedRoomId)) return;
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
      if (rejectIfCompleted(joinedRoomId)) return;
      const cid = activeWorkspaceId();
      const summary =
        typeof output.totalCount === 'number'
          ? `Test run by ${displayName}: ${output.passedCount ?? 0}/${output.totalCount} passed`
          : `Output run by ${displayName} (${output.language})`;
      if (cid) {
        const sess = db.getCandidateSession(joinedRoomId, cid);
        db.updateCandidateWorkspace(joinedRoomId, cid, { lastOutput: output });
        db.recordEvent({
          roomId: joinedRoomId,
          candidateId: cid,
          eventType: 'test_run',
          language: output.language,
          code: sess?.workspace.code ?? null,
          summary,
        });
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
        const rec = db.getRoom(joinedRoomId);
        db.updateRoomFields(joinedRoomId, { lastOutput: output });
        db.recordEvent({
          roomId: joinedRoomId,
          eventType: 'test_run',
          language: output.language,
          code: rec?.publicState.code ?? null,
          summary,
        });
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

    socket.on('typing:code', () => {
      if (!joinedRoomId) return;
      const cid = activeWorkspaceId();
      const payload = { author: displayName, candidateId: cid ?? undefined };
      if (cid) {
        socket.to(workspaceChannel(joinedRoomId, cid)).emit('typing:code', payload);
        socket.to(`int:${joinedRoomId}`).emit('typing:code', payload);
      } else {
        socket.to(joinedRoomId).emit('typing:code', payload);
      }
    });

    socket.on('typing:chat', () => {
      if (!joinedRoomId) return;
      socket.to(joinedRoomId).emit('typing:chat', { author: displayName });
    });

    socket.on('cursor:update', (pos: { line: number; col: number; offset: number }) => {
      if (!joinedRoomId || !pos) return;
      const cid = activeWorkspaceId();
      const payload = {
        socketId: socket.id,
        author: displayName,
        role: isInterviewer ? 'interviewer' : 'candidate',
        line: Math.max(1, Math.min(10000, Math.floor(Number(pos.line) || 1))),
        col: Math.max(1, Math.min(1000, Math.floor(Number(pos.col) || 1))),
        offset: Math.max(0, Math.min(200000, Math.floor(Number(pos.offset) || 0))),
        candidateId: cid ?? undefined,
      };
      if (cid) {
        socket.to(workspaceChannel(joinedRoomId, cid)).emit('cursor:sync', payload);
        socket.to(`int:${joinedRoomId}`).emit('cursor:sync', payload);
      } else {
        socket.to(joinedRoomId).emit('cursor:sync', payload);
      }
    });

    socket.on('evaluation:update', (evalState: EvaluationState) => {
      if (!joinedRoomId || !isInterviewer || !evalState) return;
      const cid = focusedCandidateId;
      if (cid) {
        db.updateCandidateWorkspace(joinedRoomId, cid, { evaluation: evalState });
        db.flush();
        emitCandidateList(joinedRoomId);
      } else {
        db.updateEvaluation(joinedRoomId, evalState);
        db.flush();
      }
      socket.emit('evaluation:saved', { updatedAt: new Date().toISOString() });
    });

    socket.on(
      'rtc:join',
      (payload?: { audio?: boolean; video?: boolean; screen?: boolean }) => {
        if (!joinedRoomId) return;
        if (!rtcPeers.has(joinedRoomId)) rtcPeers.set(joinedRoomId, new Map());
        const roomRtc = rtcPeers.get(joinedRoomId)!;
        const existing = Array.from(roomRtc.values()).filter((p) => p.socketId !== socket.id);
        const me: RtcPeerInfo = {
          socketId: socket.id,
          name: displayName,
          role: isInterviewer ? 'interviewer' : 'candidate',
          audio: Boolean(payload?.audio),
          video: Boolean(payload?.video),
          screen: Boolean(payload?.screen),
        };
        roomRtc.set(socket.id, me);
        socket.emit('rtc:peers', existing);
        socket.to(joinedRoomId).emit('rtc:peer-joined', me);
      }
    );

    socket.on('rtc:leave', () => {
      leaveRtcRoom(joinedRoomId, socket.id);
    });

    socket.on('rtc:media-state', (payload?: { audio?: boolean; video?: boolean; screen?: boolean }) => {
      if (!joinedRoomId) return;
      const roomRtc = rtcPeers.get(joinedRoomId);
      const me = roomRtc?.get(socket.id);
      if (!me) return;
      me.audio = Boolean(payload?.audio);
      me.video = Boolean(payload?.video);
      me.screen = Boolean(payload?.screen);
      socket.to(joinedRoomId).emit('rtc:media-state', {
        socketId: socket.id,
        audio: me.audio,
        video: me.video,
        screen: me.screen,
      });
    });

    socket.on('rtc:offer', (payload: { to: string; sdp: unknown }) => {
      if (!joinedRoomId || !payload?.to || !payload?.sdp) return;
      if (!rtcPeers.get(joinedRoomId)?.has(payload.to)) return;
      io.to(payload.to).emit('rtc:offer', {
        from: socket.id,
        name: displayName,
        role: isInterviewer ? 'interviewer' : 'candidate',
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:answer', (payload: { to: string; sdp: unknown }) => {
      if (!joinedRoomId || !payload?.to || !payload?.sdp) return;
      if (!rtcPeers.get(joinedRoomId)?.has(payload.to)) return;
      io.to(payload.to).emit('rtc:answer', {
        from: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:ice', (payload: { to: string; candidate: unknown }) => {
      if (!joinedRoomId || !payload?.to || !payload?.candidate) return;
      if (!rtcPeers.get(joinedRoomId)?.has(payload.to)) return;
      io.to(payload.to).emit('rtc:ice', {
        from: socket.id,
        candidate: payload.candidate,
      });
    });

    socket.on('disconnect', () => {
      if (!joinedRoomId) return;
      leaveRtcRoom(joinedRoomId, socket.id);
      const roomMap = presence.get(joinedRoomId);
      if (roomMap) {
        roomMap.delete(socket.id);
        io.to(joinedRoomId).emit('room:participants', getParticipants(joinedRoomId));
        emitCandidateList(joinedRoomId);
        if (roomMap.size === 0) presence.delete(joinedRoomId);
      }
    });
  });

  // Serve built frontend in production (never cache index.html so lazy chunks stay fresh across deploys)
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(express.static(distDir, { index: false }));
    app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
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
