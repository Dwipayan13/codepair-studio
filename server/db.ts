import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import initSqlJs, { Database } from 'sql.js';
import { findProblem } from '../shared/problems.js';
import {
  CandidateSummary,
  CandidateWorkspace,
  ChatMessage,
  EvaluationState,
  Language,
  RoomPublicState,
  RoomStatus,
  RoomSummary,
  RunOutput,
  TimerState,
  WhiteboardStroke,
  computeAverageScore,
} from '../shared/types.js';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'server', 'data');
const DB_FILE = path.join(DATA_DIR, 'codepair.sqlite');

export interface RoomRecord {
  publicState: Omit<RoomPublicState, 'participants'>;
  interviewerKey: string;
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
    `);

    // Safe migration for pre-existing SQLite files
    try {
      this.db.run(`ALTER TABLE rooms ADD COLUMN messages_json TEXT NOT NULL DEFAULT '[]'`);
    } catch {
      // column already exists
    }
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
      title: 'SDE-1 Backend Screen',
      candidateName: 'Aarav Sen',
      interviewerName: 'Dwipayan',
      problemId: p1.id,
      customPrompt: null,
      language: 'java',
      code: p1.referenceSolution.java,
      status: 'completed',
      timer: { durationSec: 2700, remainingSec: 420, running: false, updatedAt: now },
      strokes: [],
      messages: [
        { id: 'm1', author: 'Dwipayan', role: 'interviewer', text: 'Feel free to talk through brute force first, then optimize!', createdAt: t1 },
        { id: 'm2', author: 'Aarav Sen', role: 'candidate', text: 'Sure — thinking of a sliding window with a last-seen index map for O(n).', createdAt: t1 },
      ],
      lastOutput: {
        language: 'java',
        stdout: 'Dry run verified: "abcabcbb" -> 3, "pwwkew" -> 3, "" -> 0',
        stderr: '',
        durationMs: 0,
        ranBy: 'Dwipayan',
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
      title: 'Full-Stack Design Round',
      candidateName: 'Meera Das',
      interviewerName: 'Dwipayan',
      problemId: p2.id,
      customPrompt: null,
      language: 'javascript',
      code: p2.referenceSolution.javascript,
      status: 'completed',
      timer: { durationSec: 2700, remainingSec: 185, running: false, updatedAt: now },
      strokes: [],
      messages: [
        { id: 'm3', author: 'Dwipayan', role: 'interviewer', text: 'Aim for O(1) get and put. Walk me through eviction order.', createdAt: t2 },
        { id: 'm4', author: 'Meera Das', role: 'candidate', text: 'Using JS Map insertion order so delete + set promotes keys in O(1).', createdAt: t2 },
      ],
      lastOutput: {
        language: 'javascript',
        stdout: 'get(1): 1\nget(2): -1',
        stderr: '',
        durationMs: 1.8,
        ranBy: 'Meera Das',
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
        id, interviewer_key, title, candidate_name, interviewer_name,
        problem_id, custom_prompt, language, code, status,
        timer_json, strokes_json, messages_json, last_output_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.id,
        data.interviewerKey,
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
  }): RoomRecord {
    const id = this.generateRoomId();
    const interviewerKey = crypto.randomBytes(16).toString('hex');
    const problem = findProblem(input.problemId ?? 'two-sum');
    const language: Language =
      input.language === 'java' || input.language === 'python' || input.language === 'javascript'
        ? input.language
        : 'java';
    const now = new Date().toISOString();
    const timer = DEFAULT_TIMER(input.durationMin ?? problem.timeLimitMin);
    const evaluation = DEFAULT_EVAL();

    const record = {
      id,
      interviewerKey,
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
      evaluation,
    };
  }

  getRoom(id: string): RoomRecord | null {
    const stmt = this.db.prepare(`
      SELECT r.id, r.interviewer_key, r.title, r.candidate_name, r.interviewer_name,
             r.problem_id, r.custom_prompt, r.language, r.code, r.status,
             r.timer_json, r.strokes_json, r.last_output_json, r.created_at, r.updated_at,
             e.scores_json, e.verdict, e.summary, e.notes_json, e.updated_at,
             r.messages_json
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
      evaluation: evalObj,
    };
  }

  listRooms(): RoomSummary[] {
    const res = this.db.exec(`
      SELECT r.id, r.title, r.candidate_name, r.interviewer_name,
             r.problem_id, r.language, r.status, r.created_at, r.updated_at,
             e.verdict, e.scores_json
      FROM rooms r
      LEFT JOIN evaluations e ON e.room_id = r.id
      ORDER BY r.updated_at DESC
      LIMIT 50
    `);
    if (!res[0]) return [];
    return res[0].values.map((row) => {
      const problemId = String(row[4]);
      const scores = row[10] ? JSON.parse(String(row[10])) : DEFAULT_EVAL().scores;
      return {
        id: String(row[0]),
        title: String(row[1]),
        candidateName: String(row[2]),
        interviewerName: String(row[3]),
        problemId,
        problemTitle: findProblem(problemId).title,
        language: String(row[5]) as Language,
        status: String(row[6]) as RoomStatus,
        verdict: (row[9] ? String(row[9]) : 'pending') as RoomSummary['verdict'],
        averageScore: computeAverageScore(scores),
        createdAt: String(row[7]),
        updatedAt: String(row[8]),
      };
    });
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
    this.scheduleSave();
  }

  resetAllCandidateCodeForProblem(roomId: string, problemId: string): void {
    const rid = roomId.toUpperCase();
    const problem = findProblem(problemId);
    const sessions = this.listCandidateSummaries(rid, new Set());
    for (const s of sessions) {
      this.db.run(
        'UPDATE candidate_sessions SET code = ?, last_output_json = NULL, updated_at = ? WHERE room_id = ? AND candidate_id = ?',
        [problem.starterCode[s.language], new Date().toISOString(), rid, s.candidateId]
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
}

export const db = new DatabaseService();
