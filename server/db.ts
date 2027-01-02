import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import initSqlJs, { Database } from 'sql.js';
import {
  AuthRole,
  CandidateSummary,
  CandidateWorkspace,
  ChatMessage,
  DashboardStats,
  Difficulty,
  EvaluationState,
  InterviewEvent,
  Language,
  PracticeSubmission,
  RoomPublicState,
  RoomStatus,
  RoomSummary,
  RunOutput,
  ScheduledInterview,
  TimerState,
  UserProfile,
  WhiteboardStroke,
  computeAverageScore,
} from '../shared/types.js';
import { PROBLEM_BANK, findProblem } from '../shared/problems.js';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'server', 'data');
const DB_FILE = path.join(DATA_DIR, 'codepair.sqlite');

export interface RoomRecord {
  publicState: Omit<RoomPublicState, 'participants'>;
  interviewerKey: string;
  ownerUserId: string | null;
  isSample: boolean;
  passwordHash: string | null;
  expiresAt: string | null;
  evaluation: EvaluationState;
}

const DEFAULT_EVAL = (): EvaluationState => ({
  scores: {
    problemSolving: 0,
    codeQuality: 0,
    complexity: 0,
    communication: 0,
    testing: 0,
  },
  verdict: 'pending',
  summary: '',
  notes: [],
  updatedAt: new Date().toISOString(),
});

const DEFAULT_TIMER = (min = 45): TimerState => ({
  durationSec: min * 60,
  remainingSec: min * 60,
  running: false,
  updatedAt: Date.now(),
});

class DatabaseService {
  private db!: Database;
  private saveTimer: NodeJS.Timeout | null = null;

  async init(): Promise<void> {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const SQL = await initSqlJs();

    if (fs.existsSync(DB_FILE)) {
      const buffer = fs.readFileSync(DB_FILE);
      this.db = new SQL.Database(buffer);
    } else {
      this.db = new SQL.Database();
    }

    this.createSchema();
    this.seedIfEmpty();
    this.flush();
  }

  private createSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY,
        interviewer_key TEXT NOT NULL,
        title TEXT NOT NULL,
        candidate_name TEXT NOT NULL,
        interviewer_name TEXT NOT NULL,
        problem_id TEXT NOT NULL,
        custom_prompt TEXT,
        language TEXT NOT NULL,
        code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        timer_json TEXT NOT NULL,
        strokes_json TEXT NOT NULL,
        messages_json TEXT NOT NULL DEFAULT '[]',
        last_output_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS evaluations (
        room_id TEXT PRIMARY KEY,
        scores_json TEXT NOT NULL,
        verdict TEXT NOT NULL,
        summary TEXT NOT NULL,
        notes_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS candidate_sessions (
        room_id TEXT NOT NULL,
        candidate_id TEXT NOT NULL,
        name TEXT NOT NULL,
        language TEXT NOT NULL,
        code TEXT NOT NULL,
        strokes_json TEXT NOT NULL DEFAULT '[]',
        last_output_json TEXT,
        scores_json TEXT NOT NULL,
        verdict TEXT NOT NULL DEFAULT 'pending',
        summary TEXT NOT NULL DEFAULT '',
        notes_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (room_id, candidate_id),
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'interviewer',
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS practice_submissions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        problem_id TEXT NOT NULL,
        language TEXT NOT NULL,
        passed_count INTEGER NOT NULL,
        total_count INTEGER NOT NULL,
        accepted INTEGER NOT NULL,
        duration_ms REAL NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS problem_bookmarks (
        user_id TEXT NOT NULL,
        problem_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, problem_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scheduled_interviews (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        candidate_name TEXT NOT NULL,
        candidate_email TEXT NOT NULL DEFAULT '',
        problem_id TEXT NOT NULL,
        language TEXT NOT NULL,
        scheduled_at TEXT NOT NULL,
        duration_min INTEGER NOT NULL,
        room_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS interview_events (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        candidate_id TEXT,
        event_type TEXT NOT NULL,
        language TEXT,
        code TEXT,
        summary TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS custom_problems (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        category TEXT NOT NULL,
        prompt TEXT NOT NULL,
        duration_min INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS user_module_progress (
        user_id TEXT NOT NULL,
        module TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, module),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS practice_sessions (
        user_id TEXT NOT NULL,
        problem_id TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'javascript',
        drafts_json TEXT NOT NULL DEFAULT '{}',
        notes TEXT NOT NULL DEFAULT '',
        timer_mode TEXT NOT NULL DEFAULT 'none',
        timer_duration_sec INTEGER NOT NULL DEFAULT 1800,
        elapsed_sec INTEGER NOT NULL DEFAULT 0,
        hints_used INTEGER NOT NULL DEFAULT 0,
        ai_assisted INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, problem_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS practice_history (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        problem_id TEXT NOT NULL,
        language TEXT NOT NULL,
        code TEXT NOT NULL,
        passed_count INTEGER NOT NULL,
        total_count INTEGER NOT NULL,
        accepted INTEGER NOT NULL,
        status_label TEXT NOT NULL,
        duration_ms REAL NOT NULL,
        active_sec INTEGER NOT NULL DEFAULT 0,
        hints_used INTEGER NOT NULL DEFAULT 0,
        ai_assisted INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    // Safe migrations for pre-existing SQLite files
    const migrations = [
      `ALTER TABLE rooms ADD COLUMN messages_json TEXT NOT NULL DEFAULT '[]'`,
      `ALTER TABLE rooms ADD COLUMN owner_user_id TEXT`,
      `ALTER TABLE rooms ADD COLUMN is_sample INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE rooms ADD COLUMN password_hash TEXT`,
      `ALTER TABLE rooms ADD COLUMN expires_at TEXT`,
      `ALTER TABLE rooms ADD COLUMN drafts_json TEXT NOT NULL DEFAULT '{}'`,
      `ALTER TABLE candidate_sessions ADD COLUMN drafts_json TEXT NOT NULL DEFAULT '{}'`,
    ];
    for (const sql of migrations) {
      try {
        this.db.run(sql);
      } catch {
        // column already exists
      }
    }
    // Ensure pre-existing seeded rooms are clearly flagged as samples
    this.db.run(`UPDATE rooms SET is_sample = 1 WHERE id IN ('DEMO42', 'SYS808')`);
  }

  private seedIfEmpty(): void {
    const res = this.db.exec('SELECT COUNT(*) FROM rooms');
    const count = Number(res[0]?.values[0]?.[0] ?? 0);
    if (count > 0) return;

    const now = Date.now();
    const t1 = new Date(now - 1000 * 60 * 60 * 36).toISOString();
    const t2 = new Date(now - 1000 * 60 * 60 * 12).toISOString();

    const p1 = findProblem('longest-unique-substring');
    const p2 = findProblem('lru-cache');

    this.insertRoomRaw({
      id: 'DEMO42',
      interviewerKey: 'demo-key-42',
      ownerUserId: null,
      isSample: true,
      title: 'Sample: SDE-1 Backend Screen',
      candidateName: 'Sample Candidate A',
      interviewerName: 'Sample Interviewer',
      problemId: p1.id,
      customPrompt: null,
      language: 'java',
      code: p1.referenceSolution.java,
      status: 'completed',
      timer: { durationSec: 2700, remainingSec: 420, running: false, updatedAt: now },
      strokes: [],
      messages: [
        { id: 'm1', author: 'Sample Interviewer', role: 'interviewer', text: 'Feel free to talk through brute force first, then optimize!', createdAt: t1 },
        { id: 'm2', author: 'Sample Candidate A', role: 'candidate', text: 'Sure — thinking of a sliding window with a last-seen index map for O(n).', createdAt: t1 },
      ],
      lastOutput: {
        language: 'java',
        stdout: 'Sample dry run output: "abcabcbb" -> 3, "pwwkew" -> 3, "" -> 0',
        stderr: '',
        durationMs: 0,
        ranBy: 'Sample Interviewer',
        ranAt: t1,
        status: 'info',
      },
      createdAt: t1,
      updatedAt: t1,
      evaluation: {
        scores: {
          problemSolving: 5,
          codeQuality: 4,
          complexity: 5,
          communication: 4,
          testing: 4,
        },
        verdict: 'strong_hire',
        summary:
          'Quickly moved from brute force to O(n) sliding window with last-seen map. Caught the empty string and single-character edge cases unprompted.',
        notes: [
          {
            id: 'n1',
            timestampSec: 260,
            category: 'problemSolving',
            text: 'Clarified ASCII vs Unicode character set right away.',
            createdAt: t1,
          },
          {
            id: 'n2',
            timestampSec: 1180,
            category: 'complexity',
            text: 'Accurately justified O(min(n, m)) space complexity.',
            createdAt: t1,
          },
        ],
        updatedAt: t1,
      },
    });

    this.insertRoomRaw({
      id: 'SYS808',
      interviewerKey: 'demo-key-808',
      ownerUserId: null,
      isSample: true,
      title: 'Sample: Full-Stack Design Round',
      candidateName: 'Sample Candidate B',
      interviewerName: 'Sample Interviewer',
      problemId: p2.id,
      customPrompt: null,
      language: 'javascript',
      code: p2.referenceSolution.javascript,
      status: 'completed',
      timer: { durationSec: 2700, remainingSec: 185, running: false, updatedAt: now },
      strokes: [],
      messages: [
        { id: 'm3', author: 'Sample Interviewer', role: 'interviewer', text: 'Aim for O(1) get and put. Walk me through eviction order.', createdAt: t2 },
        { id: 'm4', author: 'Sample Candidate B', role: 'candidate', text: 'Using JS Map insertion order so delete + set promotes keys in O(1).', createdAt: t2 },
      ],
      lastOutput: {
        language: 'javascript',
        stdout: 'get(1): 1\nget(2): -1',
        stderr: '',
        durationMs: 1.8,
        ranBy: 'Sample Candidate B',
        ranAt: t2,
        status: 'ok',
      },
      createdAt: t2,
      updatedAt: t2,
      evaluation: {
        scores: {
          problemSolving: 4,
          codeQuality: 4,
          complexity: 4,
          communication: 5,
          testing: 3,
        },
        verdict: 'hire',
        summary:
          'Clear walkthrough using JavaScript Map insertion ordering. Discussed thread-safety and TTL eviction trade-offs for distributed caches.',
        notes: [
          {
            id: 'n3',
            timestampSec: 540,
            category: 'communication',
            text: 'Explained doubly-linked-list fallback clearly.',
            createdAt: t2,
          },
        ],
        updatedAt: t2,
      },
    });
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.flush();
    }, 250);
  }

  flush(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const bytes = this.db.export();
    fs.writeFileSync(DB_FILE, Buffer.from(bytes));
  }

  generateRoomId(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let id = '';
    for (let i = 0; i < 6; i++) {
      id += chars[crypto.randomInt(0, chars.length)];
    }
    return this.getRoom(id) ? this.generateRoomId() : id;
  }

  private insertRoomRaw(data: {
    id: string;
    interviewerKey: string;
    ownerUserId: string | null;
    isSample: boolean;
    passwordHash?: string | null;
    expiresAt?: string | null;
    title: string;
    candidateName: string;
    interviewerName: string;
    problemId: string;
    customPrompt: string | null;
    language: Language;
    code: string;
    status: RoomStatus;
    timer: TimerState;
    strokes: WhiteboardStroke[];
    messages: ChatMessage[];
    lastOutput: RunOutput | null;
    createdAt: string;
    updatedAt: string;
    evaluation: EvaluationState;
  }): void {
    this.db.run(
      `INSERT INTO rooms (
        id, interviewer_key, owner_user_id, is_sample, password_hash, expires_at,
        title, candidate_name, interviewer_name,
        problem_id, custom_prompt, language, code, status,
        timer_json, strokes_json, messages_json, last_output_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.id,
        data.interviewerKey,
        data.ownerUserId,
        data.isSample ? 1 : 0,
        data.passwordHash ?? null,
        data.expiresAt ?? null,
        data.title,
        data.candidateName,
        data.interviewerName,
        data.problemId,
        data.customPrompt,
        data.language,
        data.code,
        data.status,
        JSON.stringify(data.timer),
        JSON.stringify(data.strokes),
        JSON.stringify(data.messages),
        data.lastOutput ? JSON.stringify(data.lastOutput) : null,
        data.createdAt,
        data.updatedAt,
      ]
    );

    this.db.run(
      `INSERT INTO evaluations (room_id, scores_json, verdict, summary, notes_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.id,
        JSON.stringify(data.evaluation.scores),
        data.evaluation.verdict,
        data.evaluation.summary,
        JSON.stringify(data.evaluation.notes),
        data.evaluation.updatedAt,
      ]
    );
  }

  createRoom(input: {
    title?: string;
    candidateName?: string;
    interviewerName?: string;
    problemId?: string;
    language?: Language;
    durationMin?: number;
    ownerUserId?: string | null;
    passwordHash?: string | null;
    expiresAt?: string | null;
  }): RoomRecord {
    const id = this.generateRoomId();
    const interviewerKey = crypto.randomBytes(16).toString('hex');
    const problem = findProblem(input.problemId ?? 'two-sum');
    const language: Language =
      input.language === 'java' || input.language === 'python' || input.language === 'javascript'
        ? input.language
        : 'javascript';
    const clampedMin = Math.max(5, Math.min(180, Math.round(Number(input.durationMin ?? problem.timeLimitMin) || problem.timeLimitMin)));
    const now = new Date().toISOString();
    const timer = DEFAULT_TIMER(clampedMin);
    const evaluation = DEFAULT_EVAL();

    const record = {
      id,
      interviewerKey,
      ownerUserId: input.ownerUserId ?? null,
      isSample: false,
      passwordHash: input.passwordHash ?? null,
      expiresAt: input.expiresAt ?? null,
      title: input.title?.trim() || `${problem.title} Interview`,
      candidateName: input.candidateName?.trim() || 'Candidate',
      interviewerName: input.interviewerName?.trim() || 'Interviewer',
      problemId: problem.id,
      customPrompt: null,
      language,
      code: problem.starterCode[language],
      status: 'active' as RoomStatus,
      timer,
      strokes: [] as WhiteboardStroke[],
      messages: [] as ChatMessage[],
      lastOutput: null,
      createdAt: now,
      updatedAt: now,
      evaluation,
    };

    this.insertRoomRaw(record);
    this.flush();

    return {
      publicState: {
        id: record.id,
        title: record.title,
        candidateName: record.candidateName,
        interviewerName: record.interviewerName,
        problemId: record.problemId,
        customPrompt: record.customPrompt,
        language: record.language,
        code: record.code,
        status: record.status,
        timer: record.timer,
        strokes: record.strokes,
        messages: record.messages,
        lastOutput: record.lastOutput,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      },
      interviewerKey,
      ownerUserId: record.ownerUserId,
      isSample: false,
      passwordHash: record.passwordHash,
      expiresAt: record.expiresAt,
      evaluation,
    };
  }

  getRoom(id: string): RoomRecord | null {
    const stmt = this.db.prepare(`
      SELECT r.id, r.interviewer_key, r.title, r.candidate_name, r.interviewer_name,
             r.problem_id, r.custom_prompt, r.language, r.code, r.status,
             r.timer_json, r.strokes_json, r.last_output_json, r.created_at, r.updated_at,
             e.scores_json, e.verdict, e.summary, e.notes_json, e.updated_at,
             r.messages_json, r.owner_user_id, r.is_sample, r.password_hash, r.expires_at
      FROM rooms r
      LEFT JOIN evaluations e ON e.room_id = r.id
      WHERE r.id = ?
    `);
    stmt.bind([id.toUpperCase()]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const row = stmt.get();
    stmt.free();

    const evalObj: EvaluationState = row[15]
      ? {
          scores: JSON.parse(String(row[15])),
          verdict: String(row[16]) as EvaluationState['verdict'],
          summary: String(row[17] ?? ''),
          notes: JSON.parse(String(row[18] ?? '[]')),
          updatedAt: String(row[19]),
        }
      : DEFAULT_EVAL();

    return {
      publicState: {
        id: String(row[0]),
        title: String(row[2]),
        candidateName: String(row[3]),
        interviewerName: String(row[4]),
        problemId: String(row[5]),
        customPrompt: row[6] ? String(row[6]) : null,
        language: String(row[7]) as Language,
        code: String(row[8]),
        status: String(row[9]) as RoomStatus,
        timer: JSON.parse(String(row[10])),
        strokes: JSON.parse(String(row[11])),
        messages: row[20] ? JSON.parse(String(row[20])) : [],
        lastOutput: row[12] ? JSON.parse(String(row[12])) : null,
        createdAt: String(row[13]),
        updatedAt: String(row[14]),
      },
      interviewerKey: String(row[1]),
      ownerUserId: row[21] ? String(row[21]) : null,
      isSample: Number(row[22] ?? 0) === 1,
      passwordHash: row[23] ? String(row[23]) : null,
      expiresAt: row[24] ? String(row[24]) : null,
      evaluation: evalObj,
    };
  }

  /**
   * Privacy-scoped room listing: returns only sample showcases plus rooms
   * owned by the authenticated user or matching browser-stored interviewer keys.
   */
  listRoomsForViewer(
    viewerUserId: string | null,
    ownedKeys: Record<string, string>
  ): RoomSummary[] {
    const res = this.db.exec(`
      SELECT r.id, r.title, r.candidate_name, r.interviewer_name,
             r.problem_id, r.language, r.status, r.created_at, r.updated_at,
             e.verdict, e.scores_json, r.interviewer_key, r.owner_user_id,
             r.is_sample, r.timer_json
      FROM rooms r
      LEFT JOIN evaluations e ON e.room_id = r.id
      ORDER BY r.updated_at DESC
      LIMIT 100
    `);
    if (!res[0]) return [];
    const list: RoomSummary[] = [];
    for (const row of res[0].values) {
      const id = String(row[0]);
      const roomKey = String(row[11]);
      const ownerId = row[12] ? String(row[12]) : null;
      const isSample = Number(row[13] ?? 0) === 1;
      const isOwner =
        Boolean(viewerUserId && ownerId && viewerUserId === ownerId) ||
        Boolean(ownedKeys[id] && ownedKeys[id] === roomKey);

      if (!isSample && !isOwner) continue;

      const problemId = String(row[4]);
      const status = String(row[6]) as RoomStatus;
      let effectiveLang = String(row[5]) as Language;
      let effectiveVerdict = (row[9] ? String(row[9]) : 'pending') as RoomSummary['verdict'];
      let roomScores = row[10] ? JSON.parse(String(row[10])) : DEFAULT_EVAL().scores;
      let effectiveAvg = computeAverageScore(roomScores);

      // BUG-004 & BUG-005: Pull authoritative evaluation and final language from
      // candidate_sessions when candidate workspaces exist (preferring evaluated sessions).
      const candStmt = this.db.prepare(`
        SELECT language, scores_json, verdict, updated_at
        FROM candidate_sessions
        WHERE room_id = ?
        ORDER BY updated_at DESC
      `);
      candStmt.bind([id]);
      let pickedCand: {
        lang: Language;
        verdict: RoomSummary['verdict'];
        avg: number | null;
      } | null = null;
      while (candStmt.step()) {
        const cr = candStmt.get();
        const cLang = String(cr[0]) as Language;
        const cScores = cr[1] ? JSON.parse(String(cr[1])) : DEFAULT_EVAL().scores;
        const cVerdict = String(cr[2] || 'pending') as RoomSummary['verdict'];
        const cAvg = computeAverageScore(cScores);
        if (!pickedCand) {
          pickedCand = { lang: cLang, verdict: cVerdict, avg: cAvg };
        } else if (
          pickedCand.avg === null &&
          pickedCand.verdict === 'pending' &&
          (cAvg !== null || cVerdict !== 'pending')
        ) {
          pickedCand = { lang: cLang, verdict: cVerdict, avg: cAvg };
        }
      }
      candStmt.free();

      if (pickedCand) {
        effectiveLang = pickedCand.lang;
        if (pickedCand.avg !== null || pickedCand.verdict !== 'pending') {
          effectiveVerdict = pickedCand.verdict;
          effectiveAvg = pickedCand.avg;
        }
      }

      const timer: TimerState = JSON.parse(String(row[14]));
      const actualDurationSec =
        status === 'completed'
          ? Math.max(0, Math.round(timer.durationSec - timer.remainingSec))
          : null;

      list.push({
        id,
        title: String(row[1]),
        candidateName: String(row[2]),
        interviewerName: String(row[3]),
        problemId,
        problemTitle: findProblem(problemId).title,
        language: effectiveLang,
        status,
        verdict: effectiveVerdict,
        averageScore: effectiveAvg,
        isSample,
        isOwner,
        actualDurationSec,
        createdAt: String(row[7]),
        updatedAt: String(row[8]),
      });
    }
    return list;
  }

  // --- Users & Sessions ---
  createUser(input: {
    email: string;
    name: string;
    role: AuthRole;
    passwordHash: string;
  }): UserProfile {
    const id = `u-${crypto.randomBytes(10).toString('hex')}`;
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim().slice(0, 60);
    const now = new Date().toISOString();
    this.db.run(
      `INSERT INTO users (id, email, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, email, name, input.role, input.passwordHash, now]
    );
    this.flush();
    return { id, email, name, role: input.role, createdAt: now };
  }

  getUserByEmail(email: string): (UserProfile & { passwordHash: string }) | null {
    const stmt = this.db.prepare(
      `SELECT id, email, name, role, password_hash, created_at FROM users WHERE email = ?`
    );
    stmt.bind([email.trim().toLowerCase()]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const row = stmt.get();
    stmt.free();
    return {
      id: String(row[0]),
      email: String(row[1]),
      name: String(row[2]),
      role: String(row[3]) as AuthRole,
      passwordHash: String(row[4]),
      createdAt: String(row[5]),
    };
  }

  getUserById(id: string): UserProfile | null {
    const stmt = this.db.prepare(
      `SELECT id, email, name, role, created_at FROM users WHERE id = ?`
    );
    stmt.bind([id]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const row = stmt.get();
    stmt.free();
    return {
      id: String(row[0]),
      email: String(row[1]),
      name: String(row[2]),
      role: String(row[3]) as AuthRole,
      createdAt: String(row[4]),
    };
  }

  updateUserProfile(id: string, name: string, role?: AuthRole): UserProfile | null {
    const existing = this.getUserById(id);
    if (!existing) return null;
    const nextRole = role ?? existing.role;
    const cleanName = name.trim().slice(0, 60) || existing.name;
    this.db.run(`UPDATE users SET name = ?, role = ? WHERE id = ?`, [cleanName, nextRole, id]);
    this.flush();
    return { ...existing, name: cleanName, role: nextRole };
  }

  createSession(tokenHash: string, userId: string, expiresAt: string): void {
    this.db.run(
      `INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
      [tokenHash, userId, expiresAt, new Date().toISOString()]
    );
    this.flush();
  }

  getSessionUser(tokenHash: string): UserProfile | null {
    const stmt = this.db.prepare(`
      SELECT u.id, u.email, u.name, u.role, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `);
    stmt.bind([tokenHash]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const row = stmt.get();
    stmt.free();
    if (Date.parse(String(row[5])) < Date.now()) {
      this.deleteSession(tokenHash);
      return null;
    }
    return {
      id: String(row[0]),
      email: String(row[1]),
      name: String(row[2]),
      role: String(row[3]) as AuthRole,
      createdAt: String(row[4]),
    };
  }

  deleteSession(tokenHash: string): void {
    this.db.run(`DELETE FROM sessions WHERE token_hash = ?`, [tokenHash]);
    this.flush();
  }

  // --- Practice Progress, Bookmarks & Analytics ---
  recordPracticeSubmission(input: {
    userId: string;
    problemId: string;
    language: Language;
    passedCount: number;
    totalCount: number;
    durationMs: number;
  }): PracticeSubmission {
    const id = `sub-${crypto.randomBytes(8).toString('hex')}`;
    const problem = findProblem(input.problemId);
    const total = Math.max(0, Math.round(input.totalCount));
    const passed = Math.max(0, Math.min(total, Math.round(input.passedCount)));
    const accepted = total > 0 && passed === total;
    const now = new Date().toISOString();

    this.db.run(
      `INSERT INTO practice_submissions (
        id, user_id, problem_id, language, passed_count, total_count, accepted, duration_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.userId, problem.id, input.language, passed, total, accepted ? 1 : 0, input.durationMs, now]
    );
    this.flush();

    return {
      id,
      problemId: problem.id,
      problemTitle: problem.title,
      difficulty: problem.difficulty,
      category: problem.category,
      language: input.language,
      passedCount: passed,
      totalCount: total,
      accepted,
      durationMs: input.durationMs,
      createdAt: now,
    };
  }

  getBookmarkedIds(userId: string): string[] {
    const stmt = this.db.prepare(
      `SELECT problem_id FROM problem_bookmarks WHERE user_id = ? ORDER BY created_at DESC`
    );
    stmt.bind([userId]);
    const ids: string[] = [];
    while (stmt.step()) ids.push(String(stmt.get()[0]));
    stmt.free();
    return ids;
  }

  toggleBookmark(userId: string, problemId: string): { bookmarked: boolean; bookmarkedIds: string[] } {
    const stmt = this.db.prepare(
      `SELECT 1 FROM problem_bookmarks WHERE user_id = ? AND problem_id = ?`
    );
    stmt.bind([userId, problemId]);
    const exists = stmt.step();
    stmt.free();

    if (exists) {
      this.db.run(`DELETE FROM problem_bookmarks WHERE user_id = ? AND problem_id = ?`, [
        userId,
        problemId,
      ]);
    } else {
      this.db.run(
        `INSERT INTO problem_bookmarks (user_id, problem_id, created_at) VALUES (?, ?, ?)`,
        [userId, problemId, new Date().toISOString()]
      );
    }
    this.flush();
    return { bookmarked: !exists, bookmarkedIds: this.getBookmarkedIds(userId) };
  }

  getDashboardStats(userId: string): DashboardStats {
    const stmt = this.db.prepare(`
      SELECT id, problem_id, language, passed_count, total_count, accepted, duration_ms, created_at
      FROM practice_submissions
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 200
    `);
    stmt.bind([userId]);

    const recent: PracticeSubmission[] = [];
    const solvedIds = new Set<string>();
    const activeDays = new Set<string>();
    const dayCounts = new Map<string, { count: number; accepted: number }>();
    const weeklySolvedIds = new Set<string>();
    const todaySolvedIds = new Set<string>();
    const failMap = new Map<string, { failCount: number; lastAttemptAt: string }>();
    let acceptedCount = 0;
    let acceptedDurationSum = 0;
    const nowDate = new Date();
    const todayKey = nowDate.toISOString().slice(0, 10);
    const weekAgoMs = nowDate.getTime() - 7 * 86400_000;

    while (stmt.step()) {
      const row = stmt.get();
      const pid = String(row[1]);
      const p = findProblem(pid);
      const accepted = Number(row[5]) === 1;
      const durationMs = Number(row[6]);
      const createdAt = String(row[7]);
      const dayKey = createdAt.slice(0, 10);
      const ts = Date.parse(createdAt);

      const dc = dayCounts.get(dayKey) ?? { count: 0, accepted: 0 };
      dc.count++;
      if (accepted) {
        dc.accepted++;
        solvedIds.add(pid);
        acceptedCount++;
        acceptedDurationSum += Number.isFinite(durationMs) ? durationMs : 0;
        if (dayKey === todayKey) todaySolvedIds.add(pid);
        if (Number.isFinite(ts) && ts >= weekAgoMs) weeklySolvedIds.add(pid);
      } else {
        const fm = failMap.get(pid) ?? { failCount: 0, lastAttemptAt: createdAt };
        fm.failCount++;
        if (createdAt > fm.lastAttemptAt) fm.lastAttemptAt = createdAt;
        failMap.set(pid, fm);
      }
      dayCounts.set(dayKey, dc);
      activeDays.add(dayKey);
      recent.push({
        id: String(row[0]),
        problemId: pid,
        problemTitle: p.title,
        difficulty: p.difficulty,
        category: p.category,
        language: String(row[2]) as Language,
        passedCount: Number(row[3]),
        totalCount: Number(row[4]),
        accepted,
        durationMs,
        createdAt,
      });
    }
    stmt.free();

    // Compute consecutive-day streak ending today or yesterday
    let streakDays = 0;
    const keyOf = (d: Date) => d.toISOString().slice(0, 10);
    const cursor = new Date(nowDate);
    if (!activeDays.has(keyOf(cursor))) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    while (activeDays.has(keyOf(cursor))) {
      streakDays++;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }

    // Compute longest streak across all recorded days
    let longestStreakDays = 0;
    const sortedDays = Array.from(activeDays).sort();
    let run = 0;
    let prevMs = 0;
    for (const day of sortedDays) {
      const ms = Date.parse(`${day}T00:00:00Z`);
      if (prevMs && ms - prevMs === 86400_000) {
        run++;
      } else {
        run = 1;
      }
      if (run > longestStreakDays) longestStreakDays = run;
      prevMs = ms;
    }

    // 12-week (84-day) daily activity heatmap
    const activityHeatmap: Array<{ date: string; count: number; accepted: number }> = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(nowDate);
      d.setUTCDate(d.getUTCDate() - i);
      const dk = keyOf(d);
      const entry = dayCounts.get(dk) ?? { count: 0, accepted: 0 };
      activityHeatmap.push({ date: dk, count: entry.count, accepted: entry.accepted });
    }

    // Canonical topic normalization (eliminates Stack/Stacks, Greedy/Greedy Algorithms, Graphs/Graphs (DFS, Prefix/Prefix Sum!)
    const normalizeTopic = (rawCategory: string): string => {
      const c = rawCategory.toLowerCase();
      if (c.includes('dynamic programming')) return 'Dynamic Programming';
      if (c.includes('sliding window')) return 'Sliding Window';
      if (c.includes('two pointers')) return 'Two Pointers';
      if (c.includes('binary search')) return 'Binary Search';
      if (c.includes('linked list')) return 'Linked Lists';
      if (c.includes('prefix')) return 'Prefix Sums';
      if (c.includes('stack')) return 'Stacks';
      if (c.includes('heap')) return 'Heaps';
      if (c.includes('graph') || c.includes('topological')) return 'Graphs';
      if (c.includes('tree')) return 'Trees';
      if (c.includes('backtracking') || c.includes('recursion')) return 'Backtracking';
      if (c.includes('greedy')) return 'Greedy Algorithms';
      if (c.includes('interval')) return 'Intervals';
      if (c.includes('bit manipulation')) return 'Bit Manipulation';
      if (c.includes('matrix')) return 'Matrix';
      if (c.includes('system design')) return 'System Design';
      if (c.includes('string')) return 'Strings';
      if (c.includes('hash')) return 'Arrays & Hashing';
      if (c.includes('array')) return 'Arrays & Hashing';
      if (c.includes('math')) return 'Math';
      return rawCategory.trim();
    };

    const difficulty: Record<Difficulty, { solved: number; total: number }> = {
      Easy: { solved: 0, total: 0 },
      Medium: { solved: 0, total: 0 },
      Hard: { solved: 0, total: 0 },
    };
    const topicMap = new Map<string, { solved: number; total: number; attempts: number; acceptedAttempts: number; firstUnsolved: string | null }>();
    const probTopicMap = new Map<string, string>();

    for (const p of PROBLEM_BANK) {
      difficulty[p.difficulty].total++;
      const isSolved = solvedIds.has(p.id);
      if (isSolved) difficulty[p.difficulty].solved++;
      const topTopic = normalizeTopic(p.category);
      probTopicMap.set(p.id, topTopic);
      const cur = topicMap.get(topTopic) ?? { solved: 0, total: 0, attempts: 0, acceptedAttempts: 0, firstUnsolved: null };
      cur.total++;
      if (isSolved) {
        cur.solved++;
      } else if (!cur.firstUnsolved) {
        cur.firstUnsolved = p.id;
      }
      topicMap.set(topTopic, cur);
    }

    for (const s of recent) {
      const topTopic = probTopicMap.get(s.problemId);
      if (!topTopic) continue;
      const cur = topicMap.get(topTopic);
      if (cur) {
        cur.attempts++;
        if (s.accepted) cur.acceptedAttempts++;
      }
    }

    const topics = Array.from(topicMap.entries())
      .map(([topic, v]) => ({ topic, solved: v.solved, total: v.total }))
      .sort((a, b) => b.total - a.total);

    const classifyMastery = (
      solved: number,
      total: number,
      attempts: number,
      acceptedAttempts: number
    ): 'unattempted' | 'insufficient_data' | 'needs_improvement' | 'developing' | 'proficient' | 'mastered' => {
      if (attempts === 0 && solved === 0) return 'unattempted';
      if (solved >= total && total > 0) return 'mastered';
      const solveRatio = total > 0 ? solved / total : 0;
      const acc = attempts > 0 ? acceptedAttempts / attempts : 0;
      if (attempts < 2) return 'insufficient_data';
      if (acc < 0.35 || solveRatio < 0.2) return 'needs_improvement';
      if (solveRatio < 0.5) return 'developing';
      return 'proficient';
    };

    const hasAnyActivity = recent.length > 0;
    const weakTopics = Array.from(topicMap.entries())
      .filter(([, v]) => v.solved < v.total && (hasAnyActivity ? v.attempts > 0 : true))
      .map(([topic, v]) => ({
        topic,
        solved: v.solved,
        total: v.total,
        attempted: v.attempts,
        masteryStatus: classifyMastery(v.solved, v.total, v.attempts, v.acceptedAttempts),
        recommendedProblemId: v.firstUnsolved,
        pct: v.total > 0 ? v.solved / v.total : 0,
      }))
      .sort((a, b) => {
        const rank = { needs_improvement: 0, developing: 1, insufficient_data: 2, unattempted: 3, proficient: 4, mastered: 5 };
        return rank[a.masteryStatus] - rank[b.masteryStatus] || a.pct - b.pct || b.total - a.total;
      })
      .slice(0, 5)
      .map(({ topic, solved, total, attempted, masteryStatus, recommendedProblemId }) => ({
        topic,
        solved,
        total,
        attempted,
        masteryStatus,
        recommendedProblemId,
      }));

    const frequentMistakes = Array.from(failMap.entries())
      .filter(([pid]) => !solvedIds.has(pid))
      .map(([pid, info]) => {
        const p = findProblem(pid);
        return {
          problemId: pid,
          problemTitle: p.title,
          difficulty: p.difficulty,
          failCount: info.failCount,
          lastAttemptAt: info.lastAttemptAt,
        };
      })
      .sort((a, b) => b.failCount - a.failCount || (a.lastAttemptAt < b.lastAttemptAt ? 1 : -1))
      .slice(0, 6);

    return {
      totalSolved: solvedIds.size,
      totalProblems: PROBLEM_BANK.length,
      totalAttempts: recent.length,
      accuracyPct: recent.length > 0 ? Math.round((acceptedCount / recent.length) * 100) : 0,
      streakDays,
      longestStreakDays,
      weeklySolved: weeklySolvedIds.size,
      todaySolved: todaySolvedIds.size,
      avgDurationMs: acceptedCount > 0 ? Math.round((acceptedDurationSum / acceptedCount) * 10) / 10 : 0,
      solvedIds: Array.from(solvedIds),
      bookmarkedIds: this.getBookmarkedIds(userId),
      difficulty,
      topics,
      weakTopics,
      frequentMistakes,
      activityHeatmap,
      recentSubmissions: recent.slice(0, 20),
    };
  }

  getModuleProgressMap(userId: string): Record<string, unknown> {
    const stmt = this.db.prepare(`SELECT module, payload_json FROM user_module_progress WHERE user_id = ?`);
    stmt.bind([userId]);
    const out: Record<string, unknown> = {};
    while (stmt.step()) {
      const r = stmt.get();
      try {
        out[String(r[0])] = JSON.parse(String(r[1]));
      } catch {
        // ignore corrupt row
      }
    }
    stmt.free();
    return out;
  }

  saveModuleProgress(userId: string, moduleName: string, payload: unknown): void {
    const now = new Date().toISOString();
    this.db.run(
      `INSERT INTO user_module_progress (user_id, module, payload_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, module) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
      [userId, moduleName, JSON.stringify(payload ?? {}), now]
    );
    this.scheduleSave();
  }

  // --- Scheduled Interviews & ICS Calendar Export ---
  createSchedule(input: {
    ownerUserId: string;
    title: string;
    candidateName: string;
    candidateEmail?: string;
    problemId: string;
    language: Language;
    scheduledAt: string;
    durationMin: number;
  }): ScheduledInterview {
    const id = `sch-${crypto.randomBytes(6).toString('hex')}`;
    const problem = findProblem(input.problemId);
    const now = new Date().toISOString();
    const dur = Math.max(15, Math.min(180, Math.round(Number(input.durationMin) || 45)));
    const lang: Language =
      input.language === 'java' || input.language === 'python' ? input.language : 'javascript';
    const item: ScheduledInterview = {
      id,
      ownerUserId: input.ownerUserId,
      title: input.title.trim().slice(0, 80) || `${problem.title} Interview`,
      candidateName: input.candidateName.trim().slice(0, 60) || 'Candidate',
      candidateEmail: (input.candidateEmail ?? '').trim().slice(0, 100),
      problemId: problem.id,
      problemTitle: problem.title,
      language: lang,
      scheduledAt: input.scheduledAt,
      durationMin: dur,
      roomId: null,
      createdAt: now,
    };

    this.db.run(
      `INSERT INTO scheduled_interviews (
        id, owner_user_id, title, candidate_name, candidate_email,
        problem_id, language, scheduled_at, duration_min, room_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.ownerUserId,
        item.title,
        item.candidateName,
        item.candidateEmail,
        item.problemId,
        item.language,
        item.scheduledAt,
        item.durationMin,
        null,
        now,
      ]
    );
    this.flush();
    return item;
  }

  listSchedules(ownerUserId: string): ScheduledInterview[] {
    const stmt = this.db.prepare(`
      SELECT id, owner_user_id, title, candidate_name, candidate_email,
             problem_id, language, scheduled_at, duration_min, room_id, created_at
      FROM scheduled_interviews
      WHERE owner_user_id = ?
      ORDER BY scheduled_at ASC
    `);
    stmt.bind([ownerUserId]);
    const list: ScheduledInterview[] = [];
    while (stmt.step()) {
      const row = stmt.get();
      const pid = String(row[5]);
      list.push({
        id: String(row[0]),
        ownerUserId: String(row[1]),
        title: String(row[2]),
        candidateName: String(row[3]),
        candidateEmail: String(row[4] ?? ''),
        problemId: pid,
        problemTitle: findProblem(pid).title,
        language: String(row[6]) as Language,
        scheduledAt: String(row[7]),
        durationMin: Number(row[8]),
        roomId: row[9] ? String(row[9]) : null,
        createdAt: String(row[10]),
      });
    }
    stmt.free();
    return list;
  }

  getSchedule(id: string): ScheduledInterview | null {
    const stmt = this.db.prepare(`
      SELECT id, owner_user_id, title, candidate_name, candidate_email,
             problem_id, language, scheduled_at, duration_min, room_id, created_at
      FROM scheduled_interviews WHERE id = ?
    `);
    stmt.bind([id]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const row = stmt.get();
    stmt.free();
    const pid = String(row[5]);
    return {
      id: String(row[0]),
      ownerUserId: String(row[1]),
      title: String(row[2]),
      candidateName: String(row[3]),
      candidateEmail: String(row[4] ?? ''),
      problemId: pid,
      problemTitle: findProblem(pid).title,
      language: String(row[6]) as Language,
      scheduledAt: String(row[7]),
      durationMin: Number(row[8]),
      roomId: row[9] ? String(row[9]) : null,
      createdAt: String(row[10]),
    };
  }

  attachRoomToSchedule(scheduleId: string, roomId: string): void {
    this.db.run(`UPDATE scheduled_interviews SET room_id = ? WHERE id = ?`, [roomId, scheduleId]);
    this.flush();
  }

  deleteSchedule(scheduleId: string, ownerUserId: string): boolean {
    const existing = this.getSchedule(scheduleId);
    if (!existing || existing.ownerUserId !== ownerUserId) return false;
    this.db.run(`DELETE FROM scheduled_interviews WHERE id = ? AND owner_user_id = ?`, [
      scheduleId,
      ownerUserId,
    ]);
    this.flush();
    return true;
  }

  // --- Interview Time Machine Events ---
  recordEvent(input: {
    roomId: string;
    candidateId?: string | null;
    eventType: InterviewEvent['eventType'];
    language?: Language | null;
    code?: string | null;
    summary: string;
  }): void {
    const id = `ev-${crypto.randomBytes(8).toString('hex')}`;
    this.db.run(
      `INSERT INTO interview_events (
        id, room_id, candidate_id, event_type, language, code, summary, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.roomId.toUpperCase(),
        input.candidateId ?? null,
        input.eventType,
        input.language ?? null,
        input.code ?? null,
        input.summary.slice(0, 180),
        new Date().toISOString(),
      ]
    );
    this.scheduleSave();
  }

  listEvents(roomId: string, candidateId?: string | null): InterviewEvent[] {
    const rid = roomId.toUpperCase();
    const stmt = candidateId
      ? this.db.prepare(
          `SELECT id, room_id, candidate_id, event_type, language, code, summary, created_at
           FROM interview_events WHERE room_id = ? AND candidate_id = ? ORDER BY created_at ASC LIMIT 250`
        )
      : this.db.prepare(
          `SELECT id, room_id, candidate_id, event_type, language, code, summary, created_at
           FROM interview_events WHERE room_id = ? ORDER BY created_at ASC LIMIT 250`
        );
    stmt.bind(candidateId ? [rid, candidateId] : [rid]);
    const list: InterviewEvent[] = [];
    while (stmt.step()) {
      const row = stmt.get();
      list.push({
        id: String(row[0]),
        roomId: String(row[1]),
        candidateId: row[2] ? String(row[2]) : null,
        eventType: String(row[3]) as InterviewEvent['eventType'],
        language: row[4] ? (String(row[4]) as Language) : null,
        code: row[5] ? String(row[5]) : null,
        summary: String(row[6]),
        createdAt: String(row[7]),
      });
    }
    stmt.free();
    return list;
  }

  updateRoomFields(
    id: string,
    patch: Partial<{
      code: string;
      language: Language;
      problemId: string;
      customPrompt: string | null;
      status: RoomStatus;
      timer: TimerState;
      strokes: WhiteboardStroke[];
      messages: ChatMessage[];
      lastOutput: RunOutput | null;
      candidateName: string;
      interviewerName: string;
    }>
  ): void {
    const sets: string[] = ['updated_at = ?'];
    const params: (string | null)[] = [new Date().toISOString()];

    if (patch.code !== undefined) {
      sets.push('code = ?');
      params.push(patch.code);
    }
    if (patch.language !== undefined) {
      sets.push('language = ?');
      params.push(patch.language);
    }
    if (patch.problemId !== undefined) {
      sets.push('problem_id = ?');
      params.push(patch.problemId);
    }
    if (patch.customPrompt !== undefined) {
      sets.push('custom_prompt = ?');
      params.push(patch.customPrompt);
    }
    if (patch.status !== undefined) {
      sets.push('status = ?');
      params.push(patch.status);
    }
    if (patch.timer !== undefined) {
      sets.push('timer_json = ?');
      params.push(JSON.stringify(patch.timer));
    }
    if (patch.strokes !== undefined) {
      sets.push('strokes_json = ?');
      params.push(JSON.stringify(patch.strokes));
    }
    if (patch.messages !== undefined) {
      sets.push('messages_json = ?');
      params.push(JSON.stringify(patch.messages));
    }
    if (patch.lastOutput !== undefined) {
      sets.push('last_output_json = ?');
      params.push(patch.lastOutput ? JSON.stringify(patch.lastOutput) : null);
    }
    if (patch.candidateName !== undefined) {
      sets.push('candidate_name = ?');
      params.push(patch.candidateName);
    }
    if (patch.interviewerName !== undefined) {
      sets.push('interviewer_name = ?');
      params.push(patch.interviewerName);
    }

    params.push(id.toUpperCase());
    this.db.run(`UPDATE rooms SET ${sets.join(', ')} WHERE id = ?`, params);
    this.scheduleSave();
  }

  updateEvaluation(id: string, evalState: EvaluationState): void {
    const updatedAt = new Date().toISOString();
    this.db.run(
      `INSERT INTO evaluations (room_id, scores_json, verdict, summary, notes_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(room_id) DO UPDATE SET
         scores_json = excluded.scores_json,
         verdict = excluded.verdict,
         summary = excluded.summary,
         notes_json = excluded.notes_json,
         updated_at = excluded.updated_at`,
      [
        id.toUpperCase(),
        JSON.stringify(evalState.scores),
        evalState.verdict,
        evalState.summary,
        JSON.stringify(evalState.notes),
        updatedAt,
      ]
    );
    this.db.run('UPDATE rooms SET updated_at = ? WHERE id = ?', [updatedAt, id.toUpperCase()]);
    this.scheduleSave();
  }

  deleteRoom(id: string): boolean {
    const existing = this.getRoom(id);
    if (!existing) return false;
    this.db.run('DELETE FROM candidate_sessions WHERE room_id = ?', [id.toUpperCase()]);
    this.db.run('DELETE FROM evaluations WHERE room_id = ?', [id.toUpperCase()]);
    this.db.run('DELETE FROM rooms WHERE id = ?', [id.toUpperCase()]);
    this.flush();
    return true;
  }

  getOrCreateCandidateSession(
    roomId: string,
    candidateId: string,
    name: string
  ): { workspace: CandidateWorkspace; evaluation: EvaluationState } {
    const rid = roomId.toUpperCase();
    const cid = candidateId.slice(0, 64);
    const existing = this.getCandidateSession(rid, cid);
    if (existing) {
      if (name && existing.workspace.name !== name && name !== 'Candidate') {
        this.db.run(
          'UPDATE candidate_sessions SET name = ?, updated_at = ? WHERE room_id = ? AND candidate_id = ?',
          [name, new Date().toISOString(), rid, cid]
        );
        existing.workspace.name = name;
        this.scheduleSave();
      }
      return existing;
    }

    const room = this.getRoom(rid);
    const problem = findProblem(room?.publicState.problemId ?? 'two-sum');
    const lang: Language = room?.publicState.language ?? 'javascript';
    const now = new Date().toISOString();
    const evalInit = DEFAULT_EVAL();
    const workspace: CandidateWorkspace = {
      candidateId: cid,
      name: name || 'Candidate',
      language: lang,
      code: problem.starterCode[lang],
      strokes: [],
      lastOutput: null,
      updatedAt: now,
    };

    this.db.run(
      `INSERT INTO candidate_sessions (
        room_id, candidate_id, name, language, code, strokes_json, last_output_json,
        scores_json, verdict, summary, notes_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        rid,
        cid,
        workspace.name,
        workspace.language,
        workspace.code,
        '[]',
        null,
        JSON.stringify(evalInit.scores),
        evalInit.verdict,
        evalInit.summary,
        '[]',
        now,
        now,
      ]
    );
    this.scheduleSave();
    return { workspace, evaluation: evalInit };
  }

  getCandidateSession(
    roomId: string,
    candidateId: string
  ): { workspace: CandidateWorkspace; evaluation: EvaluationState } | null {
    const stmt = this.db.prepare(`
      SELECT candidate_id, name, language, code, strokes_json, last_output_json,
             scores_json, verdict, summary, notes_json, updated_at
      FROM candidate_sessions
      WHERE room_id = ? AND candidate_id = ?
    `);
    stmt.bind([roomId.toUpperCase(), candidateId]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const row = stmt.get();
    stmt.free();
    return {
      workspace: {
        candidateId: String(row[0]),
        name: String(row[1]),
        language: String(row[2]) as Language,
        code: String(row[3]),
        strokes: JSON.parse(String(row[4] ?? '[]')),
        lastOutput: row[5] ? JSON.parse(String(row[5])) : null,
        updatedAt: String(row[10]),
      },
      evaluation: {
        scores: JSON.parse(String(row[6])),
        verdict: String(row[7]) as EvaluationState['verdict'],
        summary: String(row[8] ?? ''),
        notes: JSON.parse(String(row[9] ?? '[]')),
        updatedAt: String(row[10]),
      },
    };
  }

  updateCandidateWorkspace(
    roomId: string,
    candidateId: string,
    patch: Partial<{
      code: string;
      language: Language;
      strokes: WhiteboardStroke[];
      lastOutput: RunOutput | null;
      evaluation: EvaluationState;
    }>
  ): void {
    const sets: string[] = ['updated_at = ?'];
    const params: (string | null)[] = [new Date().toISOString()];
    if (patch.code !== undefined) {
      sets.push('code = ?');
      params.push(patch.code);
    }
    if (patch.language !== undefined) {
      sets.push('language = ?');
      params.push(patch.language);
    }
    if (patch.strokes !== undefined) {
      sets.push('strokes_json = ?');
      params.push(JSON.stringify(patch.strokes));
    }
    if (patch.lastOutput !== undefined) {
      sets.push('last_output_json = ?');
      params.push(patch.lastOutput ? JSON.stringify(patch.lastOutput) : null);
    }
    if (patch.evaluation !== undefined) {
      sets.push('scores_json = ?', 'verdict = ?', 'summary = ?', 'notes_json = ?');
      params.push(
        JSON.stringify(patch.evaluation.scores),
        patch.evaluation.verdict,
        patch.evaluation.summary,
        JSON.stringify(patch.evaluation.notes)
      );
    }
    params.push(roomId.toUpperCase(), candidateId);
    this.db.run(
      `UPDATE candidate_sessions SET ${sets.join(', ')} WHERE room_id = ? AND candidate_id = ?`,
      params
    );
    if (patch.evaluation !== undefined || patch.language !== undefined) {
      // Keep room updated_at fresh for accurate history sorting
      this.db.run(`UPDATE rooms SET updated_at = ? WHERE id = ?`, [
        new Date().toISOString(),
        roomId.toUpperCase(),
      ]);
    }
    this.scheduleSave();
  }

  getDrafts(roomId: string, candidateId?: string | null): Record<string, string> {
    const rid = roomId.toUpperCase();
    const stmt = candidateId
      ? this.db.prepare('SELECT drafts_json FROM candidate_sessions WHERE room_id = ? AND candidate_id = ?')
      : this.db.prepare('SELECT drafts_json FROM rooms WHERE id = ?');
    stmt.bind(candidateId ? [rid, candidateId] : [rid]);
    let raw = '{}';
    if (stmt.step()) {
      raw = String(stmt.get()[0] ?? '{}');
    }
    stmt.free();
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  saveDraft(roomId: string, key: string, code: string, candidateId?: string | null): void {
    const rid = roomId.toUpperCase();
    const drafts = this.getDrafts(rid, candidateId);
    drafts[key] = code;
    const json = JSON.stringify(drafts);
    if (candidateId) {
      this.db.run(
        'UPDATE candidate_sessions SET drafts_json = ?, updated_at = ? WHERE room_id = ? AND candidate_id = ?',
        [json, new Date().toISOString(), rid, candidateId]
      );
    } else {
      this.db.run('UPDATE rooms SET drafts_json = ?, updated_at = ? WHERE id = ?', [
        json,
        new Date().toISOString(),
        rid,
      ]);
    }
    this.scheduleSave();
  }

  syncFinalSnapshotFromLatestCandidate(roomId: string): void {
    const rid = roomId.toUpperCase();
    const stmt = this.db.prepare(`
      SELECT candidate_id, language, code, last_output_json, scores_json, verdict, summary, notes_json
      FROM candidate_sessions
      WHERE room_id = ?
      ORDER BY updated_at DESC
      LIMIT 1
    `);
    stmt.bind([rid]);
    if (!stmt.step()) {
      stmt.free();
      return;
    }
    const r = stmt.get();
    stmt.free();
    const now = new Date().toISOString();
    const lang = String(r[1]) as Language;
    const code = String(r[2]);
    const lastOut = r[3] ? String(r[3]) : null;
    const scoresJson = String(r[4]);
    const verdict = String(r[5] || 'pending');
    const summary = String(r[6] || '');
    const notesJson = String(r[7] || '[]');
    this.db.run(
      'UPDATE rooms SET language = ?, code = ?, last_output_json = ?, updated_at = ? WHERE id = ?',
      [lang, code, lastOut, now, rid]
    );
    const hasEvalData = verdict !== 'pending' || summary.length > 0 || computeAverageScore(JSON.parse(scoresJson)) !== null;
    if (hasEvalData) {
      this.db.run(
        `UPDATE evaluations SET scores_json = ?, verdict = ?, summary = ?, notes_json = ?, updated_at = ? WHERE room_id = ?`,
        [scoresJson, verdict, summary, notesJson, now, rid]
      );
    }
    this.recordEvent({
      roomId: rid,
      candidateId: String(r[0]),
      eventType: 'final_submission',
      language: lang,
      code,
      summary: `Final submission locked (${lang.toUpperCase()})`,
    });
  }

  resetAllCandidateCodeForProblem(roomId: string, problemId: string, oldProblemId?: string): void {
    const rid = roomId.toUpperCase();
    const problem = findProblem(problemId);
    const sessions = this.listCandidateSummaries(rid, new Set());
    for (const s of sessions) {
      const full = this.getCandidateSession(rid, s.candidateId);
      if (full && oldProblemId) {
        this.saveDraft(rid, `${oldProblemId}:${full.workspace.language}`, full.workspace.code, s.candidateId);
      }
      const drafts = this.getDrafts(rid, s.candidateId);
      const restored = drafts[`${problem.id}:${s.language}`] ?? problem.starterCode[s.language];
      this.db.run(
        'UPDATE candidate_sessions SET code = ?, last_output_json = NULL, updated_at = ? WHERE room_id = ? AND candidate_id = ?',
        [restored, new Date().toISOString(), rid, s.candidateId]
      );
    }
    this.scheduleSave();
  }

  listCandidateSummaries(roomId: string, onlineIds: Set<string>): CandidateSummary[] {
    const stmt = this.db.prepare(`
      SELECT candidate_id, name, language, last_output_json, scores_json, verdict, updated_at
      FROM candidate_sessions
      WHERE room_id = ?
      ORDER BY created_at ASC
    `);
    stmt.bind([roomId.toUpperCase()]);
    const list: CandidateSummary[] = [];
    while (stmt.step()) {
      const row = stmt.get();
      const cid = String(row[0]);
      const out: RunOutput | null = row[3] ? JSON.parse(String(row[3])) : null;
      const scores = JSON.parse(String(row[4]));
      list.push({
        candidateId: cid,
        name: String(row[1]),
        language: String(row[2]) as Language,
        online: onlineIds.has(cid),
        passedCount: typeof out?.passedCount === 'number' ? out.passedCount : null,
        totalCount: typeof out?.totalCount === 'number' ? out.totalCount : null,
        verdict: String(row[5]) as CandidateSummary['verdict'],
        averageScore: computeAverageScore(scores),
        updatedAt: String(row[6]),
      });
    }
    stmt.free();
    return list;
  }

  // --- Private Custom Problem Bank ---
  listCustomProblems(ownerUserId: string): Array<{
    id: string;
    ownerUserId: string;
    title: string;
    difficulty: Difficulty;
    category: string;
    prompt: string;
    durationMin: number;
    createdAt: string;
  }> {
    const stmt = this.db.prepare(
      `SELECT id, owner_user_id, title, difficulty, category, prompt, duration_min, created_at
       FROM custom_problems
       WHERE owner_user_id = ?
       ORDER BY created_at DESC`
    );
    stmt.bind([ownerUserId]);
    const out: Array<{
      id: string;
      ownerUserId: string;
      title: string;
      difficulty: Difficulty;
      category: string;
      prompt: string;
      durationMin: number;
      createdAt: string;
    }> = [];
    while (stmt.step()) {
      const r = stmt.get();
      out.push({
        id: String(r[0]),
        ownerUserId: String(r[1]),
        title: String(r[2]),
        difficulty: String(r[3]) as Difficulty,
        category: String(r[4]),
        prompt: String(r[5]),
        durationMin: Number(r[6]),
        createdAt: String(r[7]),
      });
    }
    stmt.free();
    return out;
  }

  createCustomProblem(input: {
    ownerUserId: string;
    title: string;
    difficulty: Difficulty;
    category: string;
    prompt: string;
    durationMin: number;
  }) {
    const id = `cp-${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const diff: Difficulty =
      input.difficulty === 'Easy' || input.difficulty === 'Hard' ? input.difficulty : 'Medium';
    const dur = Math.max(5, Math.min(180, Math.round(Number(input.durationMin) || 30)));
    this.db.run(
      `INSERT INTO custom_problems (id, owner_user_id, title, difficulty, category, prompt, duration_min, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.ownerUserId, input.title, diff, input.category, input.prompt, dur, createdAt]
    );
    this.scheduleSave();
    return {
      id,
      ownerUserId: input.ownerUserId,
      title: input.title,
      difficulty: diff,
      category: input.category,
      prompt: input.prompt,
      durationMin: dur,
      createdAt,
    };
  }

  getCustomProblem(id: string) {
    const stmt = this.db.prepare(
      `SELECT id, owner_user_id, title, difficulty, category, prompt, duration_min, created_at
       FROM custom_problems WHERE id = ?`
    );
    stmt.bind([id]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const r = stmt.get();
    stmt.free();
    return {
      id: String(r[0]),
      ownerUserId: String(r[1]),
      title: String(r[2]),
      difficulty: String(r[3]) as Difficulty,
      category: String(r[4]),
      prompt: String(r[5]),
      durationMin: Number(r[6]),
      createdAt: String(r[7]),
    };
  }

  updateCustomProblem(
    id: string,
    ownerUserId: string,
    patch: {
      title: string;
      difficulty: Difficulty;
      category: string;
      prompt: string;
      durationMin: number;
    }
  ) {
    const existing = this.getCustomProblem(id);
    if (!existing || existing.ownerUserId !== ownerUserId) return null;
    this.db.run(
      `UPDATE custom_problems
       SET title = ?, difficulty = ?, category = ?, prompt = ?, duration_min = ?
       WHERE id = ? AND owner_user_id = ?`,
      [
        patch.title,
        patch.difficulty,
        patch.category,
        patch.prompt,
        patch.durationMin,
        id,
        ownerUserId,
      ]
    );
    this.scheduleSave();
    return this.getCustomProblem(id);
  }

  deleteCustomProblem(id: string, ownerUserId: string): boolean {
    const existing = this.getCustomProblem(id);
    if (!existing || existing.ownerUserId !== ownerUserId) return false;
    this.db.run('DELETE FROM custom_problems WHERE id = ? AND owner_user_id = ?', [id, ownerUserId]);
    this.scheduleSave();
    return true;
  }

  // --- Independent Solo Practice Sessions & Immutable Submissions (Separate from Rooms!) ---
  getPracticeSession(userId: string, problemId: string) {
    const stmt = this.db.prepare(
      `SELECT problem_id, language, drafts_json, notes, timer_mode, timer_duration_sec,
              elapsed_sec, hints_used, ai_assisted, updated_at
       FROM practice_sessions WHERE user_id = ? AND problem_id = ?`
    );
    stmt.bind([userId, problemId]);
    if (!stmt.step()) {
      stmt.free();
      return null;
    }
    const r = stmt.get();
    stmt.free();
    let drafts: Record<string, string> = {};
    try {
      const parsed = JSON.parse(String(r[2] ?? '{}'));
      if (parsed && typeof parsed === 'object') drafts = parsed;
    } catch {
      drafts = {};
    }
    return {
      problemId: String(r[0]),
      language: (String(r[1]) === 'python' || String(r[1]) === 'java'
        ? String(r[1])
        : 'javascript') as Language,
      drafts,
      notes: String(r[3] ?? ''),
      timerMode: (String(r[4]) === 'stopwatch' || String(r[4]) === 'countdown'
        ? String(r[4])
        : 'none') as 'none' | 'stopwatch' | 'countdown',
      timerDurationSec: Number(r[5] ?? 1800),
      elapsedSec: Number(r[6] ?? 0),
      hintsUsed: Number(r[7] ?? 0),
      aiAssisted: Number(r[8] ?? 0) === 1,
      updatedAt: String(r[9]),
    };
  }

  upsertPracticeSession(
    userId: string,
    problemId: string,
    patch: {
      language?: Language;
      drafts?: Record<string, string>;
      notes?: string;
      timerMode?: 'none' | 'stopwatch' | 'countdown';
      timerDurationSec?: number;
      elapsedSec?: number;
      hintsUsed?: number;
      aiAssisted?: boolean;
    }
  ) {
    const existing = this.getPracticeSession(userId, problemId);
    const problem = findProblem(problemId);
    const now = new Date().toISOString();
    const next = {
      problemId: problem.id,
      language: patch.language ?? existing?.language ?? 'javascript',
      drafts: patch.drafts ?? existing?.drafts ?? {},
      notes: typeof patch.notes === 'string' ? patch.notes.slice(0, 8000) : existing?.notes ?? '',
      timerMode: patch.timerMode ?? existing?.timerMode ?? 'none',
      timerDurationSec: Math.max(
        60,
        Math.min(10800, Math.round(Number(patch.timerDurationSec ?? existing?.timerDurationSec ?? problem.timeLimitMin * 60)))
      ),
      elapsedSec: Math.max(0, Math.round(Number(patch.elapsedSec ?? existing?.elapsedSec ?? 0))),
      hintsUsed: Math.max(0, Math.round(Number(patch.hintsUsed ?? existing?.hintsUsed ?? 0))),
      aiAssisted: patch.aiAssisted !== undefined ? Boolean(patch.aiAssisted) : existing?.aiAssisted ?? false,
      updatedAt: now,
    };

    if (existing) {
      this.db.run(
        `UPDATE practice_sessions
         SET language = ?, drafts_json = ?, notes = ?, timer_mode = ?,
             timer_duration_sec = ?, elapsed_sec = ?, hints_used = ?, ai_assisted = ?, updated_at = ?
         WHERE user_id = ? AND problem_id = ?`,
        [
          next.language,
          JSON.stringify(next.drafts),
          next.notes,
          next.timerMode,
          next.timerDurationSec,
          next.elapsedSec,
          next.hintsUsed,
          next.aiAssisted ? 1 : 0,
          now,
          userId,
          problem.id,
        ]
      );
    } else {
      this.db.run(
        `INSERT INTO practice_sessions (
          user_id, problem_id, language, drafts_json, notes, timer_mode,
          timer_duration_sec, elapsed_sec, hints_used, ai_assisted, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          problem.id,
          next.language,
          JSON.stringify(next.drafts),
          next.notes,
          next.timerMode,
          next.timerDurationSec,
          next.elapsedSec,
          next.hintsUsed,
          next.aiAssisted ? 1 : 0,
          now,
        ]
      );
    }
    this.flush();
    return next;
  }

  recordPracticeHistory(input: {
    userId: string;
    problemId: string;
    language: Language;
    code: string;
    passedCount: number;
    totalCount: number;
    statusLabel: string;
    durationMs: number;
    activeSec: number;
    hintsUsed: number;
    aiAssisted: boolean;
  }) {
    const id = `sub-${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const accepted = input.totalCount > 0 && input.passedCount === input.totalCount;
    this.db.run(
      `INSERT INTO practice_history (
        id, user_id, problem_id, language, code, passed_count, total_count,
        accepted, status_label, duration_ms, active_sec, hints_used, ai_assisted, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.userId,
        input.problemId,
        input.language,
        input.code.slice(0, 50_000),
        input.passedCount,
        input.totalCount,
        accepted ? 1 : 0,
        input.statusLabel,
        input.durationMs,
        Math.max(0, Math.round(input.activeSec)),
        Math.max(0, Math.round(input.hintsUsed)),
        input.aiAssisted ? 1 : 0,
        now,
      ]
    );
    this.flush();
    return {
      id,
      problemId: input.problemId,
      language: input.language,
      code: input.code,
      passedCount: input.passedCount,
      totalCount: input.totalCount,
      accepted,
      statusLabel: input.statusLabel,
      durationMs: input.durationMs,
      activeSec: Math.max(0, Math.round(input.activeSec)),
      hintsUsed: Math.max(0, Math.round(input.hintsUsed)),
      aiAssisted: input.aiAssisted,
      createdAt: now,
    };
  }

  listPracticeHistory(userId: string, problemId?: string) {
    const stmt = problemId
      ? this.db.prepare(
          `SELECT id, problem_id, language, code, passed_count, total_count,
                  accepted, status_label, duration_ms, active_sec, hints_used, ai_assisted, created_at
           FROM practice_history WHERE user_id = ? AND problem_id = ?
           ORDER BY created_at DESC LIMIT 40`
        )
      : this.db.prepare(
          `SELECT id, problem_id, language, code, passed_count, total_count,
                  accepted, status_label, duration_ms, active_sec, hints_used, ai_assisted, created_at
           FROM practice_history WHERE user_id = ?
           ORDER BY created_at DESC LIMIT 50`
        );
    stmt.bind(problemId ? [userId, problemId] : [userId]);
    const list: Array<{
      id: string;
      problemId: string;
      language: Language;
      code: string;
      passedCount: number;
      totalCount: number;
      accepted: boolean;
      statusLabel: string;
      durationMs: number;
      activeSec: number;
      hintsUsed: number;
      aiAssisted: boolean;
      createdAt: string;
    }> = [];
    while (stmt.step()) {
      const r = stmt.get();
      list.push({
        id: String(r[0]),
        problemId: String(r[1]),
        language: String(r[2]) as Language,
        code: String(r[3]),
        passedCount: Number(r[4]),
        totalCount: Number(r[5]),
        accepted: Number(r[6]) === 1,
        statusLabel: String(r[7]),
        durationMs: Number(r[8]),
        activeSec: Number(r[9]),
        hintsUsed: Number(r[10]),
        aiAssisted: Number(r[11]) === 1,
        createdAt: String(r[12]),
      });
    }
    stmt.free();
    return list;
  }
  /** Exposes underlying sql.js Database instance for modular feature tables (e.g. Classroom). */
  getRawDb(): Database {
    return this.db;
  }

  /** Executes a single SQL statement without returning rows (helper for modular DB modules). */
  runRaw(sql: string, params: (string | number | null)[] = []): void {
    this.db.run(sql, params);
  }
}

export const db = new DatabaseService();
