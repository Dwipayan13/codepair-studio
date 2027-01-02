import { PROBLEM_BANK } from '../../shared/problems.js';
import { SQL_PROBLEMS } from '../../shared/sqlProblems.js';
import type { McqTopic } from '../../shared/mcqs.js';
import type { RoadmapItem, RoadmapTrack } from '../../shared/roadmaps.js';

export type TrackDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type TrackPurpose = 'Placement' | 'Career' | 'Academic' | 'Language' | 'Interview';
export type RoadmapDisplayMode = 'tree' | 'checklist' | 'calendar';
export type RoadmapMainTab = 'my' | 'explore' | 'builder' | 'calendar' | 'revision' | 'progress';

export interface RoadmapMeta {
  difficulty: TrackDifficulty;
  purpose: TrackPurpose;
  tags: string[];
  bestFor: string;
}

export const TRACK_META: Record<string, RoadmapMeta> = {
  'beginner-dsa': { difficulty: 'Beginner', purpose: 'Placement', tags: ['DSA', 'Foundations', 'Arrays'], bestFor: 'First-time coders building core patterns' },
  'intermediate-dsa': { difficulty: 'Intermediate', purpose: 'Interview', tags: ['DSA', 'Medium', 'Trees & Graphs'], bestFor: 'Candidates preparing for product-company rounds' },
  'advanced-dsa': { difficulty: 'Advanced', purpose: 'Interview', tags: ['DSA', 'Hard', 'DP & Heaps'], bestFor: 'Engineers targeting senior/tier-1 coding interviews' },
  'java-placement': { difficulty: 'Intermediate', purpose: 'Language', tags: ['Java', 'Collections', 'OOP'], bestFor: 'Java campus placement & backend rounds' },
  'python-placement': { difficulty: 'Intermediate', purpose: 'Language', tags: ['Python', 'Pyodide', 'Data Structures'], bestFor: 'Python-first placement & interview prep' },
  'js-interview': { difficulty: 'Intermediate', purpose: 'Language', tags: ['JavaScript', 'ES6+', 'Mock'], bestFor: 'Frontend & full-stack JS interviews' },
  'sql-dbms': { difficulty: 'Beginner', purpose: 'Academic', tags: ['SQL', 'DBMS', 'Normalization'], bestFor: 'Data, backend & CS fundamentals exams' },
  'operating-systems': { difficulty: 'Intermediate', purpose: 'Academic', tags: ['OS', 'Scheduling', 'Deadlocks'], bestFor: 'University exams & technical MCQs' },
  'computer-networks': { difficulty: 'Intermediate', purpose: 'Academic', tags: ['CN', 'TCP/IP', 'HTTP'], bestFor: 'Systems, backend & campus placement CS rounds' },
  'system-design': { difficulty: 'Advanced', purpose: 'Career', tags: ['Architecture', 'Scaling', 'Caching'], bestFor: 'Mid/senior engineers & HLD discussions' },
  'aptitude-prep': { difficulty: 'Beginner', purpose: 'Placement', tags: ['Aptitude', 'Math', 'Bits'], bestFor: 'Online screening tests & warmups' },
};

export function getTrackMeta(track: RoadmapTrack): RoadmapMeta {
  return (
    TRACK_META[track.id] ?? {
      difficulty: track.level === 'Placement' ? 'Intermediate' : track.level,
      purpose: track.level === 'Placement' ? 'Placement' : 'Career',
      tags: ['Custom'],
      bestFor: 'Personalized learning goal',
    }
  );
}

// ============================================================
// RICH CONCEPT LESSONS FOR THEORETICAL ('guide') STEPS
// ============================================================

export interface ConceptLesson {
  summary: string;
  keyPoints: string[];
  exampleTitle: string;
  exampleBody: string;
  interviewQs: Array<{ q: string; a: string }>;
}

export const CONCEPT_LESSONS: Record<string, ConceptLesson> = {
  'sq-2': {
    summary: 'Normalization structures relational tables to minimize redundant data and prevent insert, update, and delete anomalies.',
    keyPoints: [
      '1NF (First Normal Form): Atomic cell values, no repeating groups or comma-separated lists.',
      '2NF: In 1NF + every non-key attribute depends on the ENTIRE composite primary key (no partial dependency).',
      '3NF: In 2NF + no transitive dependency (non-key → non-key).',
      'BCNF: Stricter 3NF — for every functional dependency X → Y, X must be a superkey.',
    ],
    exampleTitle: 'Breaking a 2NF Violation',
    exampleBody: 'Orders(order_id, product_id, qty, product_name) violates 2NF because product_name depends only on product_id. Split into OrderItems(order_id, product_id, qty) and Products(product_id, product_name).',
    interviewQs: [
      { q: 'When would you intentionally denormalize?', a: 'Read-heavy analytics or dashboards where avoiding expensive JOINs outweighs storage and write-sync cost.' },
      { q: 'Can a table be in 3NF but not BCNF?', a: 'Yes, when a candidate key overlaps with another composite key and a non-superkey determines a prime attribute.' },
    ],
  },
  'sq-3': {
    summary: 'ACID guarantees reliable database transactions even under concurrency, crashes, and partial failures.',
    keyPoints: [
      'Atomicity: All operations succeed together or roll back entirely (undo logs).',
      'Consistency: Transactions move the database from one valid constraint state to another.',
      'Isolation: Concurrent transactions do not corrupt each other (locks / MVCC).',
      'Durability: Committed changes survive crashes (write-ahead log / WAL).',
    ],
    exampleTitle: 'Bank Transfer Isolation',
    exampleBody: 'Read Committed prevents dirty reads; Repeatable Read prevents non-repeatable reads; Serializable prevents phantom reads (highest safety, lower concurrency).',
    interviewQs: [
      { q: 'Difference between dirty read and phantom read?', a: 'Dirty read sees uncommitted edits from another tx. Phantom read sees newly inserted/deleted rows matching a WHERE range inside the same tx.' },
    ],
  },
  'sq-4': {
    summary: 'Indexes trade extra disk space and slightly slower writes for dramatically faster read lookups using balanced search trees or hash buckets.',
    keyPoints: [
      'B-Tree Index: Default in Postgres/MySQL/SQLite; supports equality (=), range (<, >, BETWEEN), ORDER BY, and prefix LIKE.',
      'Hash Index: O(1) equality lookups only — no range scans or sorting.',
      'Leftmost-Prefix Rule: Composite index (a, b, c) accelerates queries on (a), (a, b), or (a, b, c), NOT (b) alone.',
      'Covering Index: Includes all SELECT/WHERE columns to serve queries directly from the index without table lookup.',
    ],
    exampleTitle: 'Reading EXPLAIN Output',
    exampleBody: 'A FULL TABLE SCAN inspects every row (O(N)). Adding an index on a selective filter turns it into SEARCH USING INDEX (O(log N)).',
    interviewQs: [
      { q: 'Why not index every column?', a: 'Every INSERT, UPDATE, and DELETE must maintain all indexes, increasing write latency and memory footprint.' },
    ],
  },
  'os-1': {
    summary: 'A process is an executing program with isolated virtual memory; threads are lighter execution units inside a process sharing its heap and open files.',
    keyPoints: [
      'Each process owns its own address space, page table, PID, and file descriptors.',
      'Threads share code, heap, and global data — each keeps its own stack, registers, and program counter.',
      'Process context switch flushes TLB / switches page tables (more expensive than switching threads in the same process).',
    ],
    exampleTitle: 'Web Server Concurrency',
    exampleBody: 'Handling requests with a thread pool avoids duplicating gigabytes of shared config/cache per connection, though race conditions must be guarded with locks.',
    interviewQs: [
      { q: 'What happens if one thread crashes with a segfault?', a: 'Because threads share an address space, the entire parent process typically terminates.' },
    ],
  },
  'os-2': {
    summary: 'The CPU scheduler decides which ready process runs next to balance throughput, waiting time, response time, and fairness.',
    keyPoints: [
      'FCFS: Simple FIFO queue; suffers from convoy effect behind long jobs.',
      'SJF / SRTF: Minimizes average waiting time; risks starving long jobs.',
      'Round Robin (RR): Time-quantum preemption guarantees fair interactive response.',
      'Priority Scheduling: Uses aging to prevent indefinite starvation of low-priority tasks.',
    ],
    exampleTitle: 'Choosing Time Quantum',
    exampleBody: 'Too large → RR degenerates into FCFS. Too small → excessive context-switch overhead lowers useful CPU throughput.',
    interviewQs: [
      { q: 'Why is SJF impractical directly in real OS kernels?', a: 'Exact future CPU burst length is unknown beforehand; kernels estimate it with exponential averaging.' },
    ],
  },
  'os-3': {
    summary: 'Synchronization primitives coordinate concurrent threads accessing shared mutable state without race conditions.',
    keyPoints: [
      'Critical Section requirements: Mutual exclusion, Progress, Bounded waiting.',
      'Mutex: Binary ownership lock — only the thread that locked it should unlock it.',
      'Counting Semaphore: Tracks N available resource slots via atomic wait (P) and signal (V).',
      'Producer-Consumer uses a mutex plus two semaphores (empty slots, filled slots).',
    ],
    exampleTitle: 'Lost Update Race Condition',
    exampleBody: 'Two threads executing count++ without synchronization both read 5, add 1, and write 6 instead of 7.',
    interviewQs: [
      { q: 'Mutex vs Binary Semaphore?', a: 'Mutex enforces ownership (and supports priority inheritance); any thread can signal a semaphore.' },
    ],
  },
  'os-4': {
    summary: 'A deadlock occurs when a group of processes blocks forever waiting for resources held by each other.',
    keyPoints: [
      '4 Coffman Conditions (ALL required): Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait.',
      'Prevention: Break any one condition (most common: strict global lock ordering to break Circular Wait).',
      "Avoidance: Banker's Algorithm checks if granting a request leaves a safe execution sequence.",
      'Detection & Recovery: Cycle detection in wait-for graph followed by rollback or termination.',
    ],
    exampleTitle: 'Breaking Circular Wait',
    exampleBody: 'If Thread A locks (R1 → R2) and Thread B locks (R2 → R1), deadlock can occur. Requiring both to lock lower ID first (R1 → R2) eliminates cycles.',
    interviewQs: [
      { q: 'Does deadlock automatically mean starvation?', a: 'Deadlocked processes never proceed; starvation can happen even without deadlock when a scheduler repeatedly favors others.' },
    ],
  },
  'os-5': {
    summary: 'Virtual memory gives every process the illusion of contiguous private RAM by mapping virtual pages to physical frames via page tables.',
    keyPoints: [
      'TLB (Translation Lookaside Buffer): Fast hardware cache for recent virtual→physical mappings.',
      'Page Fault: Triggered when a referenced page is not in RAM; OS loads it from disk swap.',
      'Replacement policies: FIFO (Belady anomaly), LRU (practical favorite), Optimal (theoretical lower bound).',
      'Thrashing: CPU spends more time swapping pages than executing instructions.',
    ],
    exampleTitle: 'Effective Access Time (EAT)',
    exampleBody: 'With TLB hit rate 95%, TLB=10ns, RAM=100ns → EAT = 0.95×(10+100) + 0.05×(10+200) = 115ns.',
    interviewQs: [
      { q: 'How does LRU prevent thrashing better than FIFO?', a: 'LRU exploits temporal locality by keeping actively referenced working-set pages resident in RAM.' },
    ],
  },
  'cn-1': {
    summary: 'Layered networking models isolate responsibilities so protocols like HTTP can evolve independently of Wi-Fi or fiber optics.',
    keyPoints: [
      'OSI (7 layers): Physical, Data Link (Frames), Network (Packets/IP), Transport (Segments/TCP-UDP), Session, Presentation, Application.',
      'TCP/IP (4 layers): Link, Internet, Transport, Application.',
      'Encapsulation wraps data with headers going down the sender stack and strips them going up the receiver stack.',
    ],
    exampleTitle: 'Protocol Mapping',
    exampleBody: 'App: HTTP/DNS/SMTP · Transport: TCP/UDP · Network: IP/ICMP · Data Link: Ethernet/ARP.',
    interviewQs: [
      { q: 'Which layer do routers vs switches operate at?', a: 'L2 switches forward frames using MAC addresses; L3 routers route packets using IP addresses.' },
    ],
  },
  'cn-2': {
    summary: 'TCP provides reliable, ordered, congestion-controlled byte streams; UDP trades reliability for minimal latency and overhead.',
    keyPoints: [
      '3-Way Handshake: Client SYN → Server SYN-ACK → Client ACK.',
      'Flow Control: Receiver advertises available buffer via Window Size.',
      'Congestion Control: Slow Start, Congestion Avoidance, Fast Retransmit.',
      'UDP fits DNS lookups, live voice/video, and fast gaming packets where old data loses value.',
    ],
    exampleTitle: '4-Way Teardown & TIME_WAIT',
    exampleBody: 'Closing TCP sends FIN/ACK in each direction; TIME_WAIT catches delayed stray packets from the old connection.',
    interviewQs: [
      { q: 'Why 3-way and not 2-way handshake?', a: 'Both sides must confirm they can send AND receive, and synchronize initial sequence numbers reliably.' },
    ],
  },
  'cn-3': {
    summary: 'HTTP carries structured web requests over TCP/QUIC; HTTPS encrypts and authenticates that channel using TLS.',
    keyPoints: [
      'HTTP/1.1: Persistent connections but head-of-line blocking per connection.',
      'HTTP/2: Binary framing, header compression (HPACK), multiplexed streams on one TCP connection.',
      'TLS Handshake: Verifies server certificate (CA trust chain) and negotiates symmetric session keys via ECDHE.',
      'CORS protects browsers from unauthorized cross-origin reads using response headers.',
    ],
    exampleTitle: 'Essential Status Codes',
    exampleBody: '200 OK · 201 Created · 301/302 Redirect · 304 Not Modified · 400 Bad Request · 401 Unauthorized · 403 Forbidden · 429 Rate Limited · 503 Unavailable.',
    interviewQs: [
      { q: '401 Unauthorized vs 403 Forbidden?', a: '401 means missing/invalid authentication; 403 means authenticated identity lacks permission.' },
    ],
  },
  'cn-4': {
    summary: 'DNS translates human-readable domain names into IP addresses hierarchically, while CDNs cache content close to users.',
    keyPoints: [
      'Lookup path: Browser cache → OS cache → Recursive Resolver → Root (.) → TLD (.com) → Authoritative NS.',
      'Record types: A (IPv4), AAAA (IPv6), CNAME (alias), MX (mail), TXT (verification/SPF).',
      'TTL controls caching duration — low TTL speeds failover, high TTL lowers DNS traffic.',
    ],
    exampleTitle: 'CDN Edge Routing',
    exampleBody: 'Anycast BGP / DNS geo-routing sends static assets (JS, images, video) to the geographically nearest Point of Presence (PoP).',
    interviewQs: [
      { q: 'Why does DNS usually use UDP port 53?', a: 'Most queries fit in one fast packet without TCP 3-way handshake overhead; large responses/zone transfers fall back to TCP.' },
    ],
  },
  'sd-2': {
    summary: 'Horizontal scaling adds stateless servers behind a load balancer so traffic grows linearly and single failures do not take the service offline.',
    keyPoints: [
      'L4 Load Balancer: Routes by IP/port (very fast, protocol-agnostic).',
      'L7 Load Balancer: Inspects HTTP path, headers, cookies (smart routing & TLS termination).',
      'Strategies: Round Robin, Weighted RR, Least Connections, Consistent Hashing.',
      'Active health checks automatically drain unhealthy instances from rotation.',
    ],
    exampleTitle: 'Stateless Design',
    exampleBody: 'Store sessions/JWT state in Redis or DB rather than local server RAM so any replica can handle any request.',
    interviewQs: [
      { q: 'When are sticky sessions risky?', a: 'If one hot user or corporate NAT pins too much traffic to one node, load skews unevenly and deploys drop sessions.' },
    ],
  },
  'sd-3': {
    summary: 'Caching stores frequently read results in fast memory (e.g., Redis) to cut database load and lower p99 latency.',
    keyPoints: [
      'Cache-Aside (Lazy): App reads cache; on miss reads DB and populates cache.',
      'Write-Through: Writes hit cache and DB synchronously (consistent, higher write latency).',
      'Write-Back: Writes hit cache first and flush async (fastest, risk of data loss).',
      'Cache Stampede fix: Request coalescing (singleflight), jittered TTLs, or early refresh.',
    ],
    exampleTitle: 'Eviction Policies',
    exampleBody: 'LRU (Least Recently Used) works well for hot working sets; LFU favors persistently popular keys.',
    interviewQs: [
      { q: 'Cache penetration vs cache avalanche?', a: 'Penetration hits non-existent keys repeatedly (fix: Bloom filter / negative caching). Avalanche expires many keys at once (fix: jitter TTLs).' },
    ],
  },
  'sd-4': {
    summary: 'Replication copies data across nodes for availability and read scaling; sharding splits data horizontally to scale writes and storage.',
    keyPoints: [
      'Leader-Follower replication: Writes go to leader, reads scale across followers (accept replication lag).',
      'Sharding keys must distribute evenly to avoid hot partitions.',
      'Consistent Hashing maps keys & nodes onto a ring so adding/removing nodes moves only ~K/N keys.',
      'CAP Theorem: Under a Network Partition (P), distributed systems trade off Consistency (C) vs Availability (A).',
    ],
    exampleTitle: 'Choosing a Shard Key',
    exampleBody: 'Sharding orders by user_id spreads traffic across users; sharding by date creates a hot partition on "today".',
    interviewQs: [
      { q: 'CP vs AP real-world examples?', a: 'CP: banking ledgers / etcd / ZooKeeper. AP: DNS / social feeds / Dynamo-style shopping carts.' },
    ],
  },
};

// ============================================================
// STRUCTURED MODULE GROUPING (PRESERVES ALL ORIGINAL STEP IDs)
// ============================================================

export interface RoadmapModule {
  id: string;
  title: string;
  items: RoadmapItem[];
}

export function groupTrackIntoModules(track: RoadmapTrack): RoadmapModule[] {
  const n = track.items.length;
  if (n <= 4) {
    return [{ id: `${track.id}-m1`, title: 'Core Milestones', items: track.items }];
  }
  const chunkSize = n <= 6 ? 3 : 4;
  const labelsByTrack: Record<string, string[]> = {
    'beginner-dsa': ['Hashing & Frequency Basics', 'Two Pointers & Linear Scans', 'Stacks, Binary Search & DP Intro'],
    'intermediate-dsa': ['Sliding Window & Prefix Patterns', 'Two Pointers & Intervals', 'Stacks, Grids, Trees & DP'],
    'advanced-dsa': ['Heaps & Sliding Window Hard', '2D DP & Topological Graphs', 'Backtracking & System Coding'],
    'java-placement': ['Collections & Heaps', 'Strings, Lists & Verification'],
    'python-placement': ['Hash Maps, Windows & BFS', 'Backtracking, Matrices & DP'],
    'js-interview': ['Core Arrays & Strings', 'Greedy, DP & AI Mock'],
    'sql-dbms': ['Hands-On SQL & Normalization', 'Transactions, Indexing & Quiz'],
    'operating-systems': ['Processes, Scheduling & Sync', 'Deadlocks, Memory & Quiz'],
    'computer-networks': ['Layers, TCP & HTTP/TLS', 'DNS, CDN & Quiz'],
    'system-design': ['Core Architecture & Implementation', 'Scale, Resilience & Mock'],
  };
  const customLabels = labelsByTrack[track.id];
  const modules: RoadmapModule[] = [];
  for (let i = 0; i < n; i += chunkSize) {
    const idx = Math.floor(i / chunkSize);
    modules.push({
      id: `${track.id}-m${idx + 1}`,
      title: customLabels?.[idx] ?? `Module ${idx + 1}`,
      items: track.items.slice(i, i + chunkSize),
    });
  }
  return modules;
}

// ============================================================
// VISUAL SKILL TREE LAYOUT & CYCLE VALIDATION
// ============================================================

export interface SkillNode {
  id: string;
  item: RoadmapItem;
  index: number;
  x: number;
  y: number;
  prereqIds: string[];
}

export interface SkillEdge {
  from: string;
  to: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function hasPrerequisiteCycle(nodes: Array<{ id: string; prereqIds: string[] }>): boolean {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const state = new Map<string, 0 | 1 | 2>(); // 0 unvisited, 1 visiting, 2 done
  const dfs = (id: string): boolean => {
    const s = state.get(id) ?? 0;
    if (s === 1) return true;
    if (s === 2) return false;
    state.set(id, 1);
    const node = byId.get(id);
    if (node) {
      for (const p of node.prereqIds) {
        if (byId.has(p) && dfs(p)) return true;
      }
    }
    state.set(id, 2);
    return false;
  };
  for (const n of nodes) {
    if (dfs(n.id)) return true;
  }
  return false;
}

export function buildSkillTreeLayout(track: RoadmapTrack): {
  nodes: SkillNode[];
  edges: SkillEdge[];
  width: number;
  height: number;
} {
  const cols = 3;
  const xGap = 240;
  const yGap = 118;
  const padX = 135;
  const padY = 66;

  const nodes: SkillNode[] = track.items.map((item, i) => {
    const row = Math.floor(i / cols);
    const rawCol = i % cols;
    // Snake layout so consecutive prerequisite lines stay crisp and readable
    const col = row % 2 === 0 ? rawCol : cols - 1 - rawCol;
    return {
      id: item.id,
      item,
      index: i,
      x: padX + col * xGap,
      y: padY + row * yGap,
      prereqIds: i > 0 ? [track.items[i - 1].id] : [],
    };
  });

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges: SkillEdge[] = [];
  for (const n of nodes) {
    for (const pid of n.prereqIds) {
      const from = byId.get(pid);
      if (from) {
        edges.push({ from: from.id, to: n.id, x1: from.x, y1: from.y, x2: n.x, y2: n.y });
      }
    }
  }

  const totalRows = Math.max(1, Math.ceil(nodes.length / cols));
  return {
    nodes,
    edges,
    width: padX * 2 + (cols - 1) * xGap,
    height: padY * 2 + (totalRows - 1) * yGap,
  };
}

// ============================================================
// CONTEXTUAL RETURN TOKEN & PERSISTED ROADMAP STATE
// ============================================================

export interface RoadmapReturnContext {
  trackId: string;
  trackTitle: string;
  stepId: string;
  stepLabel: string;
  savedAt: number;
}

export interface PersistedRoadmapState {
  selectedId: string;
  activeTab: RoadmapMainTab;
  displayMode: RoadmapDisplayMode;
  difficultyFilter: 'All' | TrackDifficulty;
  purposeFilter: 'All' | TrackPurpose;
  statusFilter: 'All' | 'In Progress' | 'Completed' | 'Not Started';
  search: string;
  expandedModules: Record<string, boolean>;
  scrollY: number;
}

const RETURN_KEY = 'codepair:roadmap-return';
const STATE_KEY = 'codepair:roadmap-state';
const REVISION_KEY = 'codepair:roadmap-revision';

export function saveRoadmapReturn(ctx: Omit<RoadmapReturnContext, 'savedAt'>): void {
  try {
    sessionStorage.setItem(RETURN_KEY, JSON.stringify({ ...ctx, savedAt: Date.now() }));
  } catch { /* ignore */ }
}

export function loadRoadmapReturn(): RoadmapReturnContext | null {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoadmapReturnContext;
    if (!parsed?.trackId || !parsed?.trackTitle) return null;
    // Expire return banners after 3 hours
    if (Date.now() - (parsed.savedAt ?? 0) > 3 * 3600_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearRoadmapReturn(): void {
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch { /* ignore */ }
}

export function saveRoadmapNavState(state: PersistedRoadmapState): void {
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch { /* ignore */ }
}

export function loadRoadmapNavState(): Partial<PersistedRoadmapState> {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as Partial<PersistedRoadmapState>) : {};
  } catch {
    return {};
  }
}

export function loadRevisionIds(): string[] {
  try {
    const raw = localStorage.getItem(REVISION_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveRevisionIds(ids: string[]): void {
  try {
    localStorage.setItem(REVISION_KEY, JSON.stringify(ids));
  } catch { /* ignore */ }
}

// ============================================================
// SMART STUDY PLANNER & MISSED-DAY RECOVERY
// ============================================================

export interface StudyTask {
  date: string; // YYYY-MM-DD
  stepId: string;
  label: string;
  kind: RoadmapItem['kind'];
  estMinutes: number;
  done: boolean;
  overdue: boolean;
}

export interface StudyPlanResult {
  tasks: StudyTask[];
  totalMinutes: number;
  availableDays: number;
  availableMinutes: number;
  feasible: boolean;
  warning: string | null;
  missedCount: number;
}

function addDaysIso(baseIso: string, delta: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateStudyPlan(opts: {
  items: RoadmapItem[];
  doneIds: Set<string>;
  startDate: string; // YYYY-MM-DD
  targetDate: string; // YYYY-MM-DD
  dailyMinutes: number;
  weekdaysOnly?: boolean;
  todayIso?: string;
}): StudyPlanResult {
  const today = opts.todayIso ?? new Date().toISOString().slice(0, 10);
  const dailyCap = Math.max(15, opts.dailyMinutes || 45);
  const start = new Date(`${opts.startDate}T00:00:00`);
  const end = new Date(`${opts.targetDate}T00:00:00`);
  const spanDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);

  const studyDates: string[] = [];
  for (let i = 0; i < spanDays; i++) {
    const iso = addDaysIso(opts.startDate, i);
    if (opts.weekdaysOnly) {
      const dow = new Date(`${iso}T00:00:00`).getDay();
      if (dow === 0 || dow === 6) continue;
    }
    studyDates.push(iso);
  }
  if (studyDates.length === 0) studyDates.push(opts.startDate);

  const tasks: StudyTask[] = [];
  let totalMinutes = 0;
  let dayIdx = 0;
  let dayUsed = 0;

  for (const item of opts.items) {
    const est = item.estMinutes ?? (item.kind === 'sql' ? 60 : item.kind === 'problem' ? 30 : 20);
    totalMinutes += est;
    if (dayIdx < studyDates.length - 1 && dayUsed > 0 && dayUsed + est > dailyCap) {
      dayIdx += 1;
      dayUsed = 0;
    }
    const date = studyDates[dayIdx] ?? studyDates[studyDates.length - 1];
    dayUsed += est;
    const done = opts.doneIds.has(item.id);
    tasks.push({
      date,
      stepId: item.id,
      label: item.label,
      kind: item.kind,
      estMinutes: est,
      done,
      overdue: !done && date < today,
    });
  }

  const availableMinutes = studyDates.length * dailyCap;
  const feasible = totalMinutes <= availableMinutes;
  const missedCount = tasks.filter((t) => t.overdue).length;
  const warning = feasible
    ? null
    : `Estimated ${Math.round(totalMinutes / 60 * 10) / 10}h exceeds your ${Math.round(availableMinutes / 60 * 10) / 10}h capacity. Increase daily time or extend your target date.`;

  return {
    tasks,
    totalMinutes,
    availableDays: studyDates.length,
    availableMinutes,
    feasible,
    warning,
    missedCount,
  };
}

export function rescheduleMissedTasks(
  tasks: StudyTask[],
  dailyMinutes: number,
  todayIso?: string
): StudyTask[] {
  const today = todayIso ?? new Date().toISOString().slice(0, 10);
  const dailyCap = Math.max(15, dailyMinutes || 45);
  let cursorOffset = 0;
  let usedToday = 0;

  return tasks.map((t) => {
    if (t.done || t.date >= today) return { ...t, overdue: false };
    if (usedToday > 0 && usedToday + t.estMinutes > dailyCap) {
      cursorOffset += 1;
      usedToday = 0;
    }
    const newDate = addDaysIso(today, cursorOffset);
    usedToday += t.estMinutes;
    return { ...t, date: newDate, overdue: false };
  });
}

// ============================================================
// FALLBACK DETERMINISTIC ROADMAP BUILDER (VERIFIED IDs ONLY!)
// ============================================================

export function buildFallbackRoadmap(opts: {
  title: string;
  goal: 'Placement' | 'Interview' | 'Academic' | 'Career';
  level: TrackDifficulty;
  weeks: number;
  language: 'javascript' | 'python' | 'java';
  focusTopics: string[];
}): RoadmapTrack {
  const wantedDiff = opts.level === 'Beginner' ? ['Easy'] : opts.level === 'Intermediate' ? ['Easy', 'Medium'] : ['Medium', 'Hard'];
  const lowered = opts.focusTopics.map((f) => f.toLowerCase());

  const matches = PROBLEM_BANK.filter((p) => {
    const diffOk = wantedDiff.includes(p.difficulty);
    if (!diffOk) return false;
    if (lowered.length === 0) return true;
    return lowered.some((f) => p.category.toLowerCase().includes(f) || p.title.toLowerCase().includes(f));
  });

  const pool = matches.length >= 4 ? matches : PROBLEM_BANK.filter((p) => wantedDiff.includes(p.difficulty));
  const picked = pool.slice(0, Math.min(8, Math.max(4, opts.weeks * 2)));
  const slug = `custom-${Date.now().toString(36)}`;

  const items: RoadmapItem[] = picked.map((p, i) => ({
    id: `${slug}-s${i + 1}`,
    label: p.title,
    kind: 'problem',
    problemId: p.id,
    preferredLang: opts.language,
    estMinutes: p.timeLimitMin || 25,
    revisionNote: `${p.category} · ${p.difficulty} (${opts.language.toUpperCase()})`,
  }));

  if (lowered.some((f) => f.includes('sql') || f.includes('dbms'))) {
    items.push({
      id: `${slug}-sql`,
      label: `Practice SQL Lab (${SQL_PROBLEMS.length} Challenges)`,
      kind: 'sql',
      estMinutes: 60,
      revisionNote: 'In-browser SQLite queries with live row diff',
    });
    items.push({
      id: `${slug}-sqlq`,
      label: 'DBMS & SQL Placement Quiz',
      kind: 'quiz',
      quizTopic: 'DBMS & SQL',
      estMinutes: 20,
      revisionNote: 'Verify normalization, ACID & indexing',
    });
  } else {
    const quizTopic: McqTopic = lowered.some((f) => f.includes('os'))
      ? 'Operating Systems'
      : lowered.some((f) => f.includes('network'))
        ? 'Computer Networks'
        : 'DSA';
    items.push({
      id: `${slug}-q`,
      label: `${quizTopic} Verification Quiz`,
      kind: 'quiz',
      quizTopic,
      estMinutes: 20,
      revisionNote: `Check conceptual mastery on ${quizTopic}`,
    });
  }

  return {
    id: slug,
    title: opts.title.trim() || `${opts.level} ${opts.goal} Plan`,
    level: opts.goal === 'Placement' ? 'Placement' : opts.level,
    estWeeks: Math.max(1, opts.weeks),
    prerequisites: [`Basic ${opts.language} syntax`],
    summary: `Custom ${opts.weeks}-week ${opts.level.toLowerCase()} roadmap using verified CodePair Studio challenges.`,
    milestone: `Complete ${items.length} curated steps (${picked.length} coding problems + verification).`,
    items,
  };
}

export function loadCustomRoadmaps(userId?: string): RoadmapTrack[] {
  try {
    const raw = localStorage.getItem(`codepair:custom-roadmaps:${userId || 'guest'}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as RoadmapTrack[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomRoadmaps(tracks: RoadmapTrack[], userId?: string): void {
  try {
    localStorage.setItem(`codepair:custom-roadmaps:${userId || 'guest'}`, JSON.stringify(tracks));
  } catch { /* ignore */ }
}

/** Format contextual hash URL for a roadmap item without auto-starting timed exams */
export function getContextualItemUrl(item: RoadmapItem): string {
  if (item.kind === 'problem' && item.problemId) {
    return item.preferredLang
      ? `#/practice/${encodeURIComponent(item.problemId)}?lang=${encodeURIComponent(item.preferredLang)}`
      : `#/practice/${encodeURIComponent(item.problemId)}`;
  }
  if (item.kind === 'sql') return '#/sql';
  if (item.kind === 'quiz') {
    return item.quizTopic ? `#/quiz?topic=${encodeURIComponent(item.quizTopic)}` : '#/quiz';
  }
  if (item.kind === 'visualizer' || (item.kind === 'guide' && item.visualizerCsTopic)) {
    const p = new URLSearchParams();
    if (item.visualizerView ?? item.visualizerCsTopic) p.set('view', item.visualizerView ?? 'cs');
    if (item.visualizerAlgo) p.set('algo', item.visualizerAlgo);
    if (item.visualizerCsTopic) p.set('csTopic', item.visualizerCsTopic);
    const qs = p.toString();
    return qs ? `#/visualizer?${qs}` : '#/visualizer';
  }
  if (item.kind === 'ai-interview') {
    return item.aiMode ? `#/ai-interview?mode=${encodeURIComponent(item.aiMode)}` : '#/ai-interview';
  }
  return '#/roadmap';
}
