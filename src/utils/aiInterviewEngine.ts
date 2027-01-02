export type InterviewStatus =
  | 'configuration'
  | 'preparing'
  | 'asking'
  | 'awaiting_answer'
  | 'processing'
  | 'follow_up'
  | 'completed'
  | 'generating_feedback'
  | 'feedback_ready'
  | 'interrupted'
  | 'error';

export type ExperienceLevel =
  | 'College Student'
  | 'Fresher'
  | 'Internship Candidate'
  | 'Entry Level'
  | '1–2 Years'
  | '3–5 Years'
  | '5+ Years';

export type DifficultyOption = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert' | 'Adaptive';

export type CommMode =
  | 'text'
  | 'voice'
  | 'voice_text'
  | 'coding'
  | 'sql'
  | 'system_design'
  | 'camera';

export type FeedbackPref = 'after_answer' | 'after_round' | 'after_completion';

export type InterviewCategory =
  | 'Programming'
  | 'Core Computer Science'
  | 'Software Development'
  | 'Data and AI'
  | 'Career Preparation'
  | 'Academic Preparation'
  | 'Behavioral Interviews'
  | 'Custom';

export interface InterviewModeDef {
  id: string;
  label: string;
  category: InterviewCategory;
  desc: string;
  skills: string[];
  recommendedComm?: CommMode;
  original?: boolean;
}

export const INTERVIEW_CATEGORIES: InterviewCategory[] = [
  'Programming',
  'Core Computer Science',
  'Software Development',
  'Data and AI',
  'Career Preparation',
  'Academic Preparation',
  'Behavioral Interviews',
  'Custom',
];

/** Preserves all 8 original modes verbatim + progressive expansion */
export const INTERVIEW_MODES: InterviewModeDef[] = [
  // Original 8 modes (exact labels preserved for history compatibility!)
  { id: 'Technical DSA', label: 'Technical DSA', category: 'Core Computer Science', desc: 'Arrays, trees, graphs, DP & complexity', skills: ['Algorithms', 'Data Structures', 'Complexity', 'Edge Cases'], recommendedComm: 'coding', original: true },
  { id: 'Resume-Based Interview', label: 'Resume-Based Interview', category: 'Career Preparation', desc: 'Tailored questions from your uploaded resume', skills: ['Projects', 'Architecture', 'Decisions', 'Impact'], original: true },
  { id: 'Java & OOP Fundamentals', label: 'Java & OOP Fundamentals', category: 'Programming', desc: 'Collections, JVM, OOP & multithreading', skills: ['Java', 'Collections', 'OOP', 'Concurrency'], original: true },
  { id: 'Python & Backend', label: 'Python & Backend', category: 'Programming', desc: 'APIs, backend design, async & databases', skills: ['Python', 'REST APIs', 'Async', 'ORM'], original: true },
  { id: 'DBMS & SQL', label: 'DBMS & SQL', category: 'Core Computer Science', desc: 'Joins, indexing, ACID & normalization', skills: ['SQL', 'Indexing', 'ACID', 'Normalization'], recommendedComm: 'sql', original: true },
  { id: 'System Design', label: 'System Design', category: 'Software Development', desc: 'Scaling, caching, trade-offs & reliability', skills: ['Architecture', 'Scalability', 'Caching', 'Consistency'], recommendedComm: 'system_design', original: true },
  { id: 'Behavioral / HR', label: 'Behavioral / HR', category: 'Behavioral Interviews', desc: 'STAR teamwork, conflict & leadership', skills: ['STAR Structure', 'Ownership', 'Teamwork', 'Communication'], original: true },
  { id: 'Campus Placement Round', label: 'Campus Placement Round', category: 'Career Preparation', desc: 'Intro, core CS, project & HR mix', skills: ['Fundamentals', 'Projects', 'Problem Solving', 'HR'], original: true },

  // Expanded modes
  { id: 'C Programming', label: 'C Programming', category: 'Programming', desc: 'Pointers, memory layout, structs &UB', skills: ['Pointers', 'Memory', 'C Standard', 'Debugging'] },
  { id: 'C++', label: 'C++', category: 'Programming', desc: 'STL, RAII, smart pointers & OOP', skills: ['STL', 'RAII', 'Templates', 'Performance'] },
  { id: 'JavaScript', label: 'JavaScript', category: 'Programming', desc: 'Closures, event loop, promises & prototypes', skills: ['Event Loop', 'Closures', 'Async', 'ES6+'] },
  { id: 'TypeScript', label: 'TypeScript', category: 'Programming', desc: 'Generics, narrowing, utility types & safety', skills: ['Types', 'Generics', 'Narrowing', 'Architecture'] },
  { id: 'React Developer', label: 'React Developer', category: 'Software Development', desc: 'Hooks, rendering, state & performance', skills: ['Hooks', 'State', 'Rendering', 'Accessibility'] },
  { id: 'Frontend Developer', label: 'Frontend Developer', category: 'Software Development', desc: 'HTML/CSS, browser perf, web APIs & UI', skills: ['DOM', 'CSS Layout', 'Performance', 'A11y'] },
  { id: 'Backend Developer', label: 'Backend Developer', category: 'Software Development', desc: 'APIs, auth, caching, queues & reliability', skills: ['REST/gRPC', 'Auth', 'Caching', 'DB Design'] },
  { id: 'Full Stack Developer', label: 'Full Stack Developer', category: 'Software Development', desc: 'End-to-end architecture & debugging', skills: ['Frontend', 'Backend', 'DB', 'Deployment'] },
  { id: 'MERN Stack Developer', label: 'MERN Stack Developer', category: 'Software Development', desc: 'MongoDB, Express, React & Node.js', skills: ['MongoDB', 'Express', 'React', 'Node.js'] },
  { id: 'Java Spring Boot', label: 'Java Spring Boot', category: 'Software Development', desc: 'DI, JPA, security, REST & testing', skills: ['Spring IoC', 'JPA', 'Security', 'Microservices'] },
  { id: 'Python Developer', label: 'Python Developer', category: 'Programming', desc: 'Data model, typing, testing & stdlib', skills: ['Idioms', 'OOP', 'Testing', 'Performance'] },
  { id: 'Data Analyst', label: 'Data Analyst', category: 'Data and AI', desc: 'SQL analytics, metrics, BI & storytelling', skills: ['SQL', 'Metrics', 'Statistics', 'Storytelling'] },
  { id: 'Data Scientist', label: 'Data Scientist', category: 'Data and AI', desc: 'Experiments, modeling, stats & evaluation', skills: ['Statistics', 'Modeling', 'A/B Tests', 'Python'] },
  { id: 'Machine Learning', label: 'Machine Learning', category: 'Data and AI', desc: 'Bias-variance, features, training & deployment', skills: ['ML Theory', 'Evaluation', 'Features', 'MLOps'] },
  { id: 'Cloud Engineering', label: 'Cloud Engineering', category: 'Software Development', desc: 'IAM, VPC, containers, serverless & FinOps', skills: ['Networking', 'IAM', 'Containers', 'Reliability'] },
  { id: 'DevOps', label: 'DevOps', category: 'Software Development', desc: 'CI/CD, IaC, observability & incident response', skills: ['CI/CD', 'Docker/K8s', 'IaC', 'Monitoring'] },
  { id: 'Operating Systems', label: 'Operating Systems', category: 'Core Computer Science', desc: 'Processes, scheduling, deadlocks & memory', skills: ['Scheduling', 'Sync', 'Deadlocks', 'Paging'] },
  { id: 'Computer Networks', label: 'Computer Networks', category: 'Core Computer Science', desc: 'TCP/UDP, HTTP/TLS, DNS & routing', skills: ['TCP/IP', 'HTTP/TLS', 'DNS', 'Security'] },
  { id: 'Software Engineering', label: 'Software Engineering', category: 'Core Computer Science', desc: 'SDLC, design patterns, SOLID & testing', skills: ['SOLID', 'Patterns', 'Testing', 'Reviews'] },
  { id: 'QA & Testing', label: 'QA & Testing', category: 'Software Development', desc: 'Test strategy, automation & edge cases', skills: ['Test Plans', 'Automation', 'E2E', 'Bug Triage'] },
  { id: 'Android Development', label: 'Android Development', category: 'Software Development', desc: 'Kotlin, lifecycle, Compose & architecture', skills: ['Lifecycle', 'Compose', 'Coroutines', 'MVVM'] },
  { id: 'Project Viva', label: 'Project Viva', category: 'Academic Preparation', desc: 'Defend your college project architecture', skills: ['Problem', 'Architecture', 'Contribution', 'Limitations'] },
  { id: 'Semester Viva', label: 'Semester Viva', category: 'Academic Preparation', desc: 'Subject-wise oral exam practice', skills: ['Definitions', 'Concepts', 'Applications', 'Numericals'] },
  { id: 'Internship Preparation', label: 'Internship Preparation', category: 'Career Preparation', desc: 'Fundamentals, curiosity & fast learning', skills: ['Basics', 'Debugging', 'Projects', 'Teamwork'] },
  { id: 'Live Coding', label: 'Live Coding', category: 'Core Computer Science', desc: 'Solve a real problem with live test runs', skills: ['Approach', 'Coding', 'Testing', 'Optimization'], recommendedComm: 'coding' },
  { id: 'SQL Interview', label: 'SQL Interview', category: 'Data and AI', desc: 'Write real SQLite queries with AI probing', skills: ['Queries', 'JOINs', 'NULL Handling', 'Optimization'], recommendedComm: 'sql' },
  { id: 'AI Panel Interview', label: 'AI Panel Interview', category: 'Behavioral Interviews', desc: 'Multi-interviewer panel with shared budget', skills: ['Depth', 'Breadth', 'Communication', 'Trade-offs'] },
  { id: 'Custom Interview', label: 'Custom Interview', category: 'Custom', desc: 'Define your own topics & expectations', skills: ['Custom Topics', 'Problem Solving', 'Clarity'] },
];

// ============================================================
// INTERVIEWER PROFILES (5 ORIGINAL + 10 SPECIALIZED)
// ============================================================

export interface InterviewerProfile {
  id: string;
  displayName: string;
  roleTitle: string;
  initials: string;
  accent: string;
  tone: string;
  style: string;
  expertise: string[];
  original?: boolean;
}

export const INTERVIEWER_PROFILES: InterviewerProfile[] = [
  { id: 'Friendly', displayName: 'Friendly', roleTitle: 'Supportive Mentor', initials: 'FR', accent: '#10b981', tone: 'Warm, encouraging & calm', style: 'Guides you thoughtfully without stress', expertise: ['Clarity', 'Confidence'] , original: true },
  { id: 'Professional', displayName: 'Professional', roleTitle: 'Structured Interviewer', initials: 'PR', accent: '#6366f1', tone: 'Balanced, clear & neutral', style: 'Follows a realistic interview rubric', expertise: ['Fundamentals', 'Trade-offs'], original: true },
  { id: 'Strict', displayName: 'Strict', roleTitle: 'Deep-Dive Evaluator', initials: 'ST', accent: '#f43f5e', tone: 'Direct, rigorous & respectful', style: 'Challenges assumptions and edge cases', expertise: ['Edge Cases', 'Precision'], original: true },
  { id: 'Senior Software Engineer', displayName: 'Senior Software Engineer', roleTitle: 'Senior Engineer', initials: 'SE', accent: '#8b5cf6', tone: 'Pragmatic & systems-minded', style: 'Asks production reliability & complexity follow-ups', expertise: ['Scalability', 'Clean Code'], original: true },
  { id: 'Campus Placement', displayName: 'Campus Placement', roleTitle: 'Placement Officer', initials: 'CP', accent: '#06b6d4', tone: 'Structured & fresher-friendly', style: 'Checks CS basics, projects & motivation', expertise: ['Core CS', 'Communication'], original: true },
  { id: 'Technical Lead', displayName: 'Technical Lead', roleTitle: 'Tech Lead', initials: 'TL', accent: '#3b82f6', tone: 'Collaborative & architectural', style: 'Focuses on maintainability & team trade-offs', expertise: ['Design', 'Code Quality'] },
  { id: 'Engineering Manager', displayName: 'Engineering Manager', roleTitle: 'Eng. Manager', initials: 'EM', accent: '#a855f7', tone: 'Thoughtful & impact-focused', style: 'Explores ownership, prioritization & collaboration', expertise: ['Leadership', 'Delivery'] },
  { id: 'HR Recruiter', displayName: 'HR Recruiter', roleTitle: 'Talent Partner', initials: 'HR', accent: '#ec4899', tone: 'Empathetic & conversational', style: 'Evaluates culture alignment & STAR stories', expertise: ['STAR Stories', 'Goals'] },
  { id: 'Database Engineer', displayName: 'Database Engineer', roleTitle: 'Data Systems Eng.', initials: 'DB', accent: '#14b8a6', tone: 'Analytical & detail-oriented', style: 'Probes indexes, isolation & query plans', expertise: ['SQL', 'Transactions'] },
  { id: 'Frontend Engineer', displayName: 'Frontend Engineer', roleTitle: 'UI Specialist', initials: 'FE', accent: '#f59e0b', tone: 'User-centric & precise', style: 'Checks rendering, state & accessibility', expertise: ['React', 'A11y', 'Perf'] },
  { id: 'Backend Engineer', displayName: 'Backend Engineer', roleTitle: 'API & Infra Eng.', initials: 'BE', accent: '#0ea5e9', tone: 'Reliability-focused', style: 'Probes API contracts, queues & failure modes', expertise: ['APIs', 'Databases'] },
  { id: 'Project Examiner', displayName: 'Project Examiner', roleTitle: 'Academic Reviewer', initials: 'PX', accent: '#6366f1', tone: 'Inquisitive & fair', style: 'Verifies individual contribution & design rationale', expertise: ['Design', 'Results'] },
  { id: 'College Viva Examiner', displayName: 'College Viva Examiner', roleTitle: 'University Faculty', initials: 'CV', accent: '#22c55e', tone: 'Clear & syllabus-aligned', style: 'Progresses from definitions to applications', expertise: ['Theory', 'Numericals'] },
  { id: 'Startup Interviewer', displayName: 'Startup Interviewer', roleTitle: 'Founding Engineer', initials: 'SU', accent: '#f97316', tone: 'Fast-paced & pragmatic', style: 'Values shipping speed, debugging & ownership', expertise: ['Execution', 'Trade-offs'] },
  { id: 'System Design Interviewer', displayName: 'System Design Interviewer', roleTitle: 'Staff Architect', initials: 'SD', accent: '#8b5cf6', tone: 'Structured & holistic', style: 'Walks through requirements, scale & bottlenecks', expertise: ['HLD', 'Bottlenecks'] },
];

export function getInterviewerProfile(id: string): InterviewerProfile {
  return INTERVIEWER_PROFILES.find((p) => p.id === id) ?? INTERVIEWER_PROFILES[1];
}

export function getModeDef(modeId: string): InterviewModeDef {
  return (
    INTERVIEW_MODES.find((m) => m.id === modeId || m.label === modeId) ??
    INTERVIEW_MODES[0]
  );
}

// ============================================================
// AUTHORITATIVE QUESTION LIMIT & STATE MACHINE GUARDS
// ============================================================

export interface InterviewTurn {
  id: string;
  questionId?: string;
  role: 'user' | 'assistant';
  content: string;
  speaker?: string;
  kind?: 'question' | 'follow_up' | 'clarification' | 'answer' | 'skipped' | 'hint';
  counted?: boolean;
  timestamp: string;
  durationSec?: number;
}

export interface QuestionCounters {
  askedCount: number;
  answeredCount: number;
  skippedCount: number;
  followUpCount: number;
  clarificationCount: number;
  /** Display current question number — strictly capped at [1, questionLimit]! */
  displayCurrent: number;
  limit: number;
  remainingToAnswer: number;
  limitReached: boolean;
  progressPct: number;
}

export function computeQuestionCounters(turns: InterviewTurn[], questionLimit: number): QuestionCounters {
  const limit = Math.max(1, Math.min(50, Math.floor(questionLimit || 5)));
  const countedQuestions = turns.filter(
    (t) => t.role === 'assistant' && t.counted !== false && t.kind !== 'clarification' && t.kind !== 'hint'
  );
  const followUps = countedQuestions.filter((t) => t.kind === 'follow_up');
  const clarifications = turns.filter((t) => t.kind === 'clarification');
  const countedAnswers = turns.filter(
    (t) => t.role === 'user' && t.counted !== false && t.kind !== 'clarification' && t.kind !== 'hint'
  );
  const skipped = turns.filter((t) => t.kind === 'skipped');

  const askedCount = countedQuestions.length;
  const answeredCount = countedAnswers.length;
  const limitReached = answeredCount >= limit;
  const displayCurrent = Math.max(1, Math.min(limit, askedCount === 0 ? 1 : askedCount));
  const remainingToAnswer = Math.max(0, limit - answeredCount);
  const progressPct = Math.round((Math.min(answeredCount, limit) / limit) * 100);

  return {
    askedCount,
    answeredCount,
    skippedCount: skipped.length,
    followUpCount: followUps.length,
    clarificationCount: clarifications.length,
    displayCurrent,
    limit,
    remainingToAnswer,
    limitReached,
    progressPct,
  };
}

/**
 * Hard gate checked before every AI question generation request.
 * Prevents Q 4/3, Q 6/5, Q 11/10 regardless of AI model text!
 */
export function canAskNextQuestion(
  turns: InterviewTurn[],
  questionLimit: number,
  isClarification = false
): boolean {
  if (isClarification) return true;
  const c = computeQuestionCounters(turns, questionLimit);
  return !c.limitReached && c.askedCount < c.limit;
}

/** Allocates total question budget across 2–5 panel interviewers without multiplying! */
export function allocatePanelBudget(
  panelRoles: string[],
  totalLimit: number
): Array<{ role: string; count: number }> {
  const safeRoles = panelRoles.slice(0, 5).filter(Boolean);
  if (safeRoles.length === 0) return [];
  const limit = Math.max(1, Math.floor(totalLimit || 5));
  const base = Math.floor(limit / safeRoles.length);
  let rem = limit % safeRoles.length;
  return safeRoles.map((role) => {
    const extra = rem > 0 ? 1 : 0;
    if (rem > 0) rem -= 1;
    return { role, count: base + extra };
  });
}

export function pickNextPanelSpeaker(panelRoles: string[], askedCount: number): string {
  const safe = panelRoles.filter(Boolean);
  if (safe.length === 0) return 'Professional';
  return safe[askedCount % safe.length];
}

/** Plan realistic topic coverage matched strictly to the question budget */
export function planCoverageAreas(modeId: string, questionLimit: number): string[] {
  const limit = Math.max(1, Math.min(20, Math.floor(questionLimit || 5)));
  const skills = getModeDef(modeId).skills;
  if (limit <= skills.length) return skills.slice(0, limit);
  const extras = ['Edge Cases & Trade-offs', 'Debugging & Testing', 'Real-World Scenarios', 'Deep Follow-Up'];
  const combined = [...skills, ...extras];
  return combined.slice(0, Math.min(limit, combined.length));
}

// ============================================================
// RESUME PII REDACTION & JOB DESCRIPTION ANALYZER
// ============================================================

export function redactPiiText(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email redacted]')
    .replace(/(?:\+?\d[\d\s\-()]{7,}\d)/g, '[phone redacted]')
    .replace(/https?:\/\/(?:www\.)?(?:linkedin\.com|github\.com)\/\S+/gi, '[profile link redacted]');
}

const KNOWN_TECH_TERMS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'SQL',
  'React', 'Next.js', 'Node.js', 'Express', 'Spring Boot', 'Django', 'FastAPI', 'Flask',
  'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQLite', 'Kafka', 'RabbitMQ', 'GraphQL',
  'REST', 'gRPC', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'CI/CD', 'Git',
  'System Design', 'Microservices', 'Testing', 'Jest', 'Pytest', 'OOP', 'DSA',
  'Machine Learning', 'NLP', 'PyTorch', 'TensorFlow', 'Pandas', 'Linux', 'Networking',
];

export interface JdAnalysis {
  mentionedSkills: string[];
  matchedInResume: string[];
  practiceFocus: string[];
  note: string;
}

export function analyzeJobDescription(jdText: string, resumeSkillsText = ''): JdAnalysis {
  const jdLower = jdText.toLowerCase();
  const resLower = resumeSkillsText.toLowerCase();
  const mentionedSkills = KNOWN_TECH_TERMS.filter((term) => {
    const t = term.toLowerCase();
    return t.length <= 2
      ? new RegExp(`\\b${t.replace(/[+#]/g, '\\$&')}\\b`, 'i').test(jdText)
      : jdLower.includes(t);
  });
  const matchedInResume = mentionedSkills.filter((s) => resLower.includes(s.toLowerCase()));
  const practiceFocus = mentionedSkills.filter((s) => !resLower.includes(s.toLowerCase()));
  return {
    mentionedSkills,
    matchedInResume,
    practiceFocus,
    note: 'Skills not listed in your resume are marked for optional preparation — this never assumes you lack them.',
  };
}

// ============================================================
// SYSTEM DESIGN SCENARIOS & VIVA SUBJECT PRESETS
// ============================================================

export const SYSTEM_DESIGN_SCENARIOS = [
  { id: 'url-shortener', title: 'URL Shortening Service', prompt: 'Design a service that converts long URLs into short aliases with high read throughput and analytics.' },
  { id: 'ecommerce', title: 'E-Commerce Platform', prompt: 'Design product catalog, cart, inventory locking, and order checkout at scale.' },
  { id: 'coding-platform', title: 'Online Coding Platform', prompt: 'Design isolated code execution, test grading queues, and live leaderboards.' },
  { id: 'food-delivery', title: 'Food Delivery Application', prompt: 'Design restaurant discovery, order dispatch, and live rider location tracking.' },
  { id: 'chat-app', title: 'Real-Time Chat Application', prompt: 'Design 1:1 & group messaging, online presence, delivery receipts, and message history.' },
  { id: 'file-storage', title: 'Cloud File Storage', prompt: 'Design chunked upload, deduplication, sharing permissions, and CDN downloads.' },
  { id: 'online-exam', title: 'Online Examination System', prompt: 'Design synchronized exam timers, autosave, anti-loss submission, and automated grading.' },
];

export const VIVA_SUBJECTS = [
  'C Programming', 'Java', 'Python', 'Data Structures', 'DBMS',
  'Operating Systems', 'Computer Networks', 'Software Engineering',
  'Computer Organization', 'Compiler Design', 'Machine Learning',
];

export const PLACEMENT_SIM_ROUNDS = [
  { id: 'aptitude', label: 'Aptitude & Logical Reasoning', defaultMin: 15, target: '#/quiz?topic=Aptitude%20%26%20Reasoning' },
  { id: 'mcq', label: 'Technical MCQs', defaultMin: 15, target: '#/quiz?topic=DSA' },
  { id: 'coding', label: 'Coding Assessment', defaultMin: 30, target: '#/problems' },
  { id: 'sql', label: 'SQL Assessment', defaultMin: 20, target: '#/sql' },
  { id: 'tech', label: 'Technical Interview', defaultMin: 20, target: 'ai:Technical DSA' },
  { id: 'project', label: 'Project Discussion', defaultMin: 15, target: 'ai:Project Viva' },
  { id: 'hr', label: 'HR Interview', defaultMin: 10, target: 'ai:Behavioral / HR' },
];

// ============================================================
// INTERVIEW HISTORY, RUBRIC VERSIONING & IMPROVEMENT PLAN
// ============================================================

export const RUBRIC_VERSION = 'v2.0-advisory';
const HISTORY_KEY = 'codepair:ai-interview-history-v2';

export interface SavedInterviewRecord {
  id: string;
  date: string;
  mode: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  difficulty: DifficultyOption;
  personality: string;
  language: 'en-US' | 'hi-IN' | 'bn-IN';
  questionLimit: number;
  questionsAnswered: number;
  questionsSkipped: number;
  durationSec: number;
  status: 'completed' | 'interrupted';
  rubricVersion: string;
  providerTag: string | null;
  turns: InterviewTurn[];
  report: string | null;
}

export function loadInterviewHistory(): SavedInterviewRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SavedInterviewRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveInterviewRecord(rec: SavedInterviewRecord): SavedInterviewRecord[] {
  const existing = loadInterviewHistory().filter((r) => r.id !== rec.id);
  const next = [rec, ...existing].slice(0, 40);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch { /* ignore quota */ }
  return next;
}

export function deleteInterviewRecord(id: string): SavedInterviewRecord[] {
  const next = loadInterviewHistory().filter((r) => r.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
  return next;
}

export interface ImprovementPlanDay {
  day: number;
  title: string;
  action: string;
  href: string;
}

export function buildImprovementPlan(
  mode: string,
  days: 3 | 7 | 14,
  weakHint = ''
): ImprovementPlanDay[] {
  const lower = `${mode} ${weakHint}`.toLowerCase();
  const baseSql = lower.includes('sql') || lower.includes('dbms');
  const baseBehav = lower.includes('behavioral') || lower.includes('hr');
  const baseSys = lower.includes('system design');

  const pool: Array<{ title: string; action: string; href: string }> = baseSql
    ? [
        { title: 'Review JOINs & NULL Handling', action: 'Walk through LEFT vs INNER JOIN differences in SQL Lab.', href: '#/sql' },
        { title: 'Practice Aggregation & HAVING', action: 'Complete 3 GROUP BY / HAVING SQLite challenges.', href: '#/sql' },
        { title: 'Check DBMS Theory', action: 'Take the DBMS & SQL Quiz covering ACID & indexing.', href: '#/quiz?topic=DBMS%20%26%20SQL' },
        { title: 'Explore Normalization Visuals', action: 'Inspect 1NF–BCNF dependencies in CS Systems Visualizer.', href: '#/visualizer?view=cs&csTopic=normalization' },
        { title: 'Retake SQL Mock Interview', action: 'Explain query trade-offs and index choices aloud.', href: '#/ai-interview?mode=DBMS%20%26%20SQL' },
      ]
    : baseBehav
      ? [
          { title: 'Draft 3 Core STAR Stories', action: 'Write Situation, Task, Action & Result stories in STAR Coach.', href: '#/coach' },
          { title: 'Tighten Impact & Ownership', action: 'Emphasize what YOU built, measured, and learned.', href: '#/coach' },
          { title: 'Practice Aloud with Voice', action: 'Run a 5-question voice Behavioral mock interview.', href: '#/ai-interview?mode=Behavioral%20%2F%20HR' },
        ]
      : baseSys
        ? [
            { title: 'Review Caching & Scaling', action: 'Study System Design roadmap modules.', href: '#/roadmap?track=system-design' },
            { title: 'Implement LRU Cache', action: 'Build O(1) LRU Cache in Solo Practice.', href: '#/practice/lru-cache' },
            { title: 'Retake Architecture Mock', action: 'Sketch components on the System Design whiteboard.', href: '#/ai-interview?mode=System%20Design' },
          ]
        : [
            { title: 'Revisit Core Patterns', action: 'Solve 2 focused problems in Problem Center.', href: '#/problems' },
            { title: 'Visualize Bottlenecks', action: 'Step through Binary Search / Sorting / Graphs visually.', href: '#/visualizer?algo=binary' },
            { title: 'Verify CS Fundamentals', action: 'Take a targeted DSA MCQ check.', href: '#/quiz?topic=DSA' },
            { title: 'Retake Mock Interview', action: 'Focus on explaining complexity and edge cases clearly.', href: '#/ai-interview' },
          ];

  const out: ImprovementPlanDay[] = [];
  for (let d = 1; d <= days; d++) {
    const picked = pool[(d - 1) % pool.length];
    out.push({ day: d, ...picked });
  }
  return out;
}

const FAV_MODES_KEY = 'codepair:ai-fav-modes';
const RECENT_MODES_KEY = 'codepair:ai-recent-modes';

export function loadFavoriteModes(): string[] {
  try {
    const r = localStorage.getItem(FAV_MODES_KEY);
    return r ? (JSON.parse(r) as string[]) : [];
  } catch { return []; }
}

export function saveFavoriteModes(ids: string[]): void {
  try { localStorage.setItem(FAV_MODES_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
}

export function loadRecentModes(): string[] {
  try {
    const r = localStorage.getItem(RECENT_MODES_KEY);
    return r ? (JSON.parse(r) as string[]) : [];
  } catch { return []; }
}

export function recordRecentMode(id: string): string[] {
  const next = [id, ...loadRecentModes().filter((x) => x !== id)].slice(0, 6);
  try { localStorage.setItem(RECENT_MODES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}
