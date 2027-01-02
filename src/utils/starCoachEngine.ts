// Pure, deterministic engine for CodePair Studio AI Communication & STAR Coach (Phase 09).
// Zero invented facts, zero fake statistics, zero side effects outside explicit storage helpers.

export type CoachTab =
  | 'practice'
  | 'builder'
  | 'speaking'
  | 'stories'
  | 'library'
  | 'history';

export type CoachCategory =
  | 'Behavioral & STAR'
  | 'Introduction & HR'
  | 'Technical & Projects'
  | 'Speaking & Discussion'
  | 'Custom';

export const COACH_CATEGORIES: CoachCategory[] = [
  'Behavioral & STAR',
  'Introduction & HR',
  'Technical & Projects',
  'Speaking & Discussion',
  'Custom',
];

export type FrameworkKey = 'star' | 'intro' | 'technical' | 'project' | 'failure' | 'gd' | 'general';

export interface CoachModeDef {
  id: string;
  label: string;
  category: CoachCategory;
  framework: FrameworkKey;
  desc: string;
  original?: boolean;
}

/** Preserves all 3 original modes verbatim + 21 expanded practice modes */
export const COACH_MODES: CoachModeDef[] = [
  // Original 3 modes (exact IDs preserved!)
  { id: 'Behavioral (STAR Method)', label: 'Behavioral (STAR Method)', category: 'Behavioral & STAR', framework: 'star', desc: 'Structure real experiences using Situation, Task, Action & Result', original: true },
  { id: 'Technical Explanation', label: 'Technical Explanation', category: 'Technical & Projects', framework: 'technical', desc: 'Explain algorithms, complexity, trade-offs & edge cases clearly', original: true },
  { id: 'Project Deep-Dive', label: 'Project Deep-Dive', category: 'Technical & Projects', framework: 'project', desc: 'Present architecture, personal contribution, challenges & outcomes', original: true },

  // Expanded modes
  { id: 'Self Introduction', label: 'Self Introduction', category: 'Introduction & HR', framework: 'intro', desc: '30s–2m concise introduction grounded in your real background' },
  { id: 'Tell Me About Yourself', label: 'Tell Me About Yourself', category: 'Introduction & HR', framework: 'intro', desc: 'Tailored opening pitch for campus or lateral interviews' },
  { id: 'Fresher HR Interview', label: 'Fresher HR Interview', category: 'Introduction & HR', framework: 'general', desc: 'Beginner-friendly HR questions using college & project life' },
  { id: 'Experienced HR Interview', label: 'Experienced HR Interview', category: 'Introduction & HR', framework: 'star', desc: 'Ownership, collaboration, career direction & impact' },
  { id: 'Project Viva', label: 'Project Viva', category: 'Technical & Projects', framework: 'project', desc: 'Defend academic projects clearly for internal/external examiners' },
  { id: 'Resume-Based Practice', label: 'Resume-Based Practice', category: 'Introduction & HR', framework: 'project', desc: 'Practice speaking naturally about items on your resume' },
  { id: 'Leadership', label: 'Leadership', category: 'Behavioral & STAR', framework: 'star', desc: 'Initiative, decision ownership & guiding peers' },
  { id: 'Teamwork', label: 'Teamwork', category: 'Behavioral & STAR', framework: 'star', desc: 'Collaboration, shared goals & helping teammates' },
  { id: 'Conflict Resolution', label: 'Conflict Resolution', category: 'Behavioral & STAR', framework: 'star', desc: 'Handling disagreements calmly & constructively' },
  { id: 'Failure and Learning', label: 'Failure and Learning', category: 'Behavioral & STAR', framework: 'failure', desc: 'Accountability, corrective action & genuine lessons' },
  { id: 'Problem Solving', label: 'Problem Solving', category: 'Behavioral & STAR', framework: 'star', desc: 'Debugging, diagnosis & structured reasoning' },
  { id: 'Time Management', label: 'Time Management', category: 'Behavioral & STAR', framework: 'star', desc: 'Competing deadlines & honest prioritization' },
  { id: 'Adaptability', label: 'Adaptability', category: 'Behavioral & STAR', framework: 'star', desc: 'Adjusting when requirements or tools change' },
  { id: 'Decision Making', label: 'Decision Making', category: 'Behavioral & STAR', framework: 'star', desc: 'Weighing options, trade-offs & responsibility' },
  { id: 'Customer Communication', label: 'Customer Communication', category: 'Speaking & Discussion', framework: 'star', desc: 'Explaining technical limits politely to non-technical users' },
  { id: 'English Speaking', label: 'English Speaking', category: 'Speaking & Discussion', framework: 'general', desc: 'Fluency, clear phrasing & reduced filler words' },
  { id: 'Group Discussion', label: 'Group Discussion', category: 'Speaking & Discussion', framework: 'gd', desc: 'Main point, evidence, counterpoint & balanced summary' },
  { id: 'Extempore', label: 'Extempore', category: 'Speaking & Discussion', framework: 'gd', desc: 'Impromptu structured speaking under a timer' },
  { id: 'Elevator Pitch', label: 'Elevator Pitch', category: 'Introduction & HR', framework: 'intro', desc: 'Crisp 30–45 second summary of who you are & what you build' },
  { id: 'Managerial Round', label: 'Managerial Round', category: 'Behavioral & STAR', framework: 'star', desc: 'Priorities, feedback, conflict & long-term growth' },
  { id: 'Custom Question', label: 'Custom Question', category: 'Custom', framework: 'general', desc: 'Paste any interview question and practice your answer' },
];

export interface FrameworkSection {
  key: string;
  label: string;
  hint: string;
}

export const FRAMEWORKS: Record<FrameworkKey, { title: string; sections: FrameworkSection[] }> = {
  star: {
    title: 'STAR Method (Behavioral)',
    sections: [
      { key: 'situation', label: 'Situation', hint: 'Where/when did it happen and what problem existed?' },
      { key: 'task', label: 'Task', hint: 'What was your specific responsibility or goal?' },
      { key: 'action', label: 'Action', hint: 'What steps did YOU personally take?' },
      { key: 'result', label: 'Result', hint: 'What actually happened afterwards, and what did you learn?' },
    ],
  },
  intro: {
    title: 'Self-Introduction Framework',
    sections: [
      { key: 'background', label: 'Background', hint: 'Name, current study/role & field.' },
      { key: 'skills', label: 'Relevant Skills', hint: 'Core languages, tools or strengths.' },
      { key: 'projects', label: 'Projects / Experience', hint: '1–2 genuine projects or internships.' },
      { key: 'goal', label: 'Career Direction', hint: 'What role you are preparing for and why.' },
    ],
  },
  technical: {
    title: 'Technical Explanation Framework',
    sections: [
      { key: 'definition', label: 'Problem Definition', hint: 'Restate the problem and constraints clearly.' },
      { key: 'approach', label: 'Approach', hint: 'Explain brute force and your optimized idea.' },
      { key: 'complexity', label: 'Complexity', hint: 'State Big-O time & space honestly.' },
      { key: 'edge_cases', label: 'Edge Cases & Limits', hint: 'Cover empty, duplicate, boundary or error cases.' },
    ],
  },
  project: {
    title: 'Project Explanation Framework',
    sections: [
      { key: 'problem', label: 'Problem & Motivation', hint: 'What user/academic problem did it solve?' },
      { key: 'architecture', label: 'Stack & Architecture', hint: 'Technologies chosen and why.' },
      { key: 'contribution', label: 'Personal Contribution', hint: 'Exactly what YOU built or fixed.' },
      { key: 'outcome', label: 'Outcome & Limitations', hint: 'Real results, testing & what you would improve.' },
    ],
  },
  failure: {
    title: 'Failure & Learning Framework',
    sections: [
      { key: 'context', label: 'Context', hint: 'What were you trying to accomplish?' },
      { key: 'mistake', label: 'Mistake & Ownership', hint: 'Take honest responsibility without blaming others.' },
      { key: 'corrective', label: 'Corrective Action', hint: 'What did you do to recover or fix it?' },
      { key: 'learning', label: 'Learning', hint: 'What habit or check changed afterwards?' },
    ],
  },
  gd: {
    title: 'Discussion & Extempore Framework',
    sections: [
      { key: 'point', label: 'Main Point', hint: 'State your clear position up front.' },
      { key: 'reason', label: 'Supporting Reasoning', hint: 'Explain 1–2 concrete reasons or examples.' },
      { key: 'counter', label: 'Alternative View', hint: 'Acknowledge another perspective fairly.' },
      { key: 'conclusion', label: 'Conclusion', hint: 'Summarize your takeaway cleanly.' },
    ],
  },
  general: {
    title: 'Clear Communication Checklist',
    sections: [
      { key: 'direct', label: 'Direct Answer', hint: 'Address the question right away.' },
      { key: 'support', label: 'Concrete Details', hint: 'Back claims with real examples.' },
      { key: 'clarity', label: 'Structure & Flow', hint: 'Keep sentences crisp and logical.' },
      { key: 'takeaway', label: 'Takeaway', hint: 'End with relevance or reflection.' },
    ],
  },
};

export function getModeDef(modeId: string): CoachModeDef {
  return COACH_MODES.find((m) => m.id === modeId || m.label === modeId) ?? COACH_MODES[0];
}

export function getFrameworkForMode(modeId: string) {
  return FRAMEWORKS[getModeDef(modeId).framework];
}

// ============================================================
// VERIFIED ORIGINAL QUESTION LIBRARY
// ============================================================

export interface CoachQuestion {
  id: string;
  text: string;
  category: string;
  modeId: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  level: 'Fresher' | 'Experienced' | 'Both';
  estSec: number;
  objective: string;
  commonMistake: string;
  followUp: string;
}

export const COACH_QUESTION_LIBRARY: CoachQuestion[] = [
  // Original 3 preserved defaults
  { id: 'q-star-orig', text: 'Tell me about a time you solved a difficult bug or disagreement while working on a project.', category: 'Problem Solving', modeId: 'Behavioral (STAR Method)', difficulty: 'Beginner', level: 'Both', estSec: 120, objective: 'Show systematic debugging or calm collaboration and a real outcome.', commonMistake: 'Spending 80% of the time on background and omitting your personal action or result.', followUp: 'What actually changed after you applied that fix?' },
  { id: 'q-tech-orig', text: 'Explain how you would solve Two Sum optimally, including edge cases and time/space complexity.', category: 'Technical', modeId: 'Technical Explanation', difficulty: 'Beginner', level: 'Both', estSec: 120, objective: 'Communicate brute force → hash map optimization, Big-O, and duplicates.', commonMistake: 'Jumping straight to code without stating the O(n) vs O(n²) trade-off.', followUp: 'What if the input array is already sorted and memory is constrained?' },
  { id: 'q-proj-orig', text: 'Walk me through the architecture of your best software project and one trade-off you made.', category: 'Project Discussion', modeId: 'Project Deep-Dive', difficulty: 'Intermediate', level: 'Both', estSec: 150, objective: 'Explain design rationale, personal ownership, and honest limitations.', commonMistake: 'Listing technologies without explaining why you chose them.', followUp: 'What bottleneck would appear first if traffic grew 10×?' },

  // Self Introduction
  { id: 'q-intro-1', text: 'Tell me about yourself.', category: 'Self Introduction', modeId: 'Self Introduction', difficulty: 'Beginner', level: 'Both', estSec: 90, objective: 'Summarize background, relevant skills, 1–2 projects, and role interest.', commonMistake: 'Reciting your full resume line by line or sharing unrelated personal history.', followUp: 'Which project on your resume best matches this role?' },
  { id: 'q-intro-2', text: 'Walk me through your resume in two minutes.', category: 'Self Introduction', modeId: 'Tell Me About Yourself', difficulty: 'Beginner', level: 'Both', estSec: 120, objective: 'Highlight progression and concrete contributions cleanly.', commonMistake: 'Reading dates without mentioning what you learned or built.', followUp: 'Why did you choose your most recent project or internship?' },
  { id: 'q-intro-3', text: 'Give a 30-second elevator pitch about your engineering strengths.', category: 'Self Introduction', modeId: 'Elevator Pitch', difficulty: 'Beginner', level: 'Both', estSec: 30, objective: 'Deliver a crisp, natural hook without buzzwords.', commonMistake: 'Overstuffing claims you cannot defend with examples.', followUp: 'Can you share one example proving that strength?' },

  // Teamwork & Conflict
  { id: 'q-team-1', text: 'Describe a successful team project you worked on and your specific role.', category: 'Teamwork', modeId: 'Teamwork', difficulty: 'Beginner', level: 'Both', estSec: 120, objective: 'Clarify "I" vs "we" while crediting teammates.', commonMistake: 'Saying only "we built" so the interviewer cannot tell your contribution.', followUp: 'What would have gone differently without your contribution?' },
  { id: 'q-team-2', text: 'Tell me about a disagreement with a teammate and how you handled it.', category: 'Teamwork', modeId: 'Conflict Resolution', difficulty: 'Intermediate', level: 'Both', estSec: 120, objective: 'Demonstrate respectful listening, evidence-based compromise, and professionalism.', commonMistake: 'Blaming or criticizing the teammate harshly.', followUp: 'How did the team decide which option to move forward with?' },
  { id: 'q-team-3', text: 'How did you support a teammate or classmate who was stuck or struggling?', category: 'Teamwork', modeId: 'Teamwork', difficulty: 'Beginner', level: 'Fresher', estSec: 90, objective: 'Show empathy, patience, and clear explanation.', commonMistake: 'Doing all their work instead of helping them understand.', followUp: 'How did you verify they understood the concept?' },

  // Leadership & Decisions
  { id: 'q-lead-1', text: 'Describe a time you took initiative without being asked.', category: 'Leadership', modeId: 'Leadership', difficulty: 'Intermediate', level: 'Both', estSec: 120, objective: 'Show ownership, judgment, and follow-through.', commonMistake: 'Picking a trivial task with no meaningful problem.', followUp: 'What risk did you consider before stepping in?' },
  { id: 'q-lead-2', text: 'Tell me about a tough decision you had to make with incomplete information.', category: 'Leadership', modeId: 'Decision Making', difficulty: 'Advanced', level: 'Both', estSec: 150, objective: 'Show structured trade-off reasoning under uncertainty.', commonMistake: 'Pretending there were zero downsides to your choice.', followUp: 'What signal would have made you reverse that decision?' },

  // Problem Solving
  { id: 'q-prob-1', text: 'Describe a bug that took significant effort to diagnose and fix.', category: 'Problem Solving', modeId: 'Problem Solving', difficulty: 'Intermediate', level: 'Both', estSec: 120, objective: 'Walk through hypotheses, isolation steps, root cause, and verification.', commonMistake: 'Skipping how you tested the fix or omitting the actual outcome.', followUp: 'What check did you add so it would not happen again?' },
  { id: 'q-prob-2', text: 'Tell me about a time your first technical approach failed and you had to pivot.', category: 'Problem Solving', modeId: 'Adaptability', difficulty: 'Intermediate', level: 'Both', estSec: 120, objective: 'Show openness to feedback, adaptability, and calm troubleshooting.', commonMistake: 'Sounding defensive about why the first idea did not work.', followUp: 'How did you recognize early that you needed a different approach?' },

  // Failure & Learning
  { id: 'q-fail-1', text: 'Tell me about a mistake you made on a project or assignment and what you learned.', category: 'Failure & Learning', modeId: 'Failure and Learning', difficulty: 'Intermediate', level: 'Both', estSec: 120, objective: 'Demonstrate accountability, remediation, and lasting growth.', commonMistake: 'Giving a disguised humble-brag like "I work too hard."', followUp: 'How has that lesson changed how you work today?' },
  { id: 'q-fail-2', text: 'Describe a time you missed a target or received critical feedback.', category: 'Failure & Learning', modeId: 'Failure and Learning', difficulty: 'Intermediate', level: 'Both', estSec: 120, objective: 'Show maturity and action after feedback.', commonMistake: 'Focusing on excuses rather than corrective steps.', followUp: 'How did you follow up with the person who gave feedback?' },

  // Time Management
  { id: 'q-time-1', text: 'How have you handled competing academic, project, or work deadlines?', category: 'Time Management', modeId: 'Time Management', difficulty: 'Beginner', level: 'Both', estSec: 90, objective: 'Explain prioritization criteria, communication, and trade-offs.', commonMistake: 'Giving only abstract advice instead of one real situation.', followUp: 'Which task did you consciously deprioritize and why?' },

  // Common HR
  { id: 'q-hr-1', text: 'Why should we hire you for this role?', category: 'Common HR', modeId: 'Fresher HR Interview', difficulty: 'Beginner', level: 'Both', estSec: 90, objective: 'Connect 2 genuine strengths/skills directly to role needs.', commonMistake: 'Using generic clichés ("I am passionate and hard-working") with zero evidence.', followUp: 'Which project best demonstrates the skills you just mentioned?' },
  { id: 'q-hr-2', text: 'What are your key strengths and one area you are actively improving?', category: 'Common HR', modeId: 'Fresher HR Interview', difficulty: 'Beginner', level: 'Both', estSec: 90, objective: 'Balance honest self-awareness with concrete improvement actions.', commonMistake: 'Naming a fake weakness or one that disqualifies you from the role.', followUp: 'What concrete step are you taking this month to improve that area?' },
  { id: 'q-hr-3', text: 'Where do you see yourself in the next two to three years?', category: 'Common HR', modeId: 'Fresher HR Interview', difficulty: 'Beginner', level: 'Both', estSec: 60, objective: 'Show realistic growth orientation aligned with engineering learning.', commonMistake: 'Sounding unrealistic or unrelated to the position.', followUp: 'Which skills do you want to deepen first?' },
  { id: 'q-hr-4', text: 'Why are you interested in this role and what motivates you as a developer?', category: 'Common HR', modeId: 'Fresher HR Interview', difficulty: 'Beginner', level: 'Both', estSec: 60, objective: 'Share genuine curiosity backed by learning actions.', commonMistake: 'Saying only salary or brand prestige.', followUp: 'What type of technical problem excites you most?' },
  { id: 'q-hr-5', text: 'Do you have any questions for the interviewer?', category: 'Common HR', modeId: 'Fresher HR Interview', difficulty: 'Beginner', level: 'Both', estSec: 60, objective: 'Ask thoughtful questions about engineering workflow, mentorship, or impact.', commonMistake: 'Saying "No, everything is clear."', followUp: 'Why is that topic important to you when choosing a team?' },

  // Project Viva & Deep-Dive
  { id: 'q-proj-1', text: 'Explain your final-year or main personal project to a technical interviewer.', category: 'Project Discussion', modeId: 'Project Viva', difficulty: 'Intermediate', level: 'Fresher', estSec: 150, objective: 'Cover problem, stack, architecture, personal contribution, real outcome & limitations.', commonMistake: 'Describing UI screens instead of data flow and technical choices.', followUp: 'What is one limitation of your current implementation?' },
  { id: 'q-proj-2', text: 'What was your exact individual contribution in your latest team project?', category: 'Project Discussion', modeId: 'Project Deep-Dive', difficulty: 'Beginner', level: 'Fresher', estSec: 90, objective: 'Distinguish what you personally built, tested, and debugged.', commonMistake: 'Staying vague about shared modules.', followUp: 'How did your component integrate with the rest of the system?' },

  // Technical Explanation
  { id: 'q-tech-1', text: 'Explain how a database index speeds up queries and when it can slow down writes.', category: 'Technical', modeId: 'Technical Explanation', difficulty: 'Intermediate', level: 'Both', estSec: 120, objective: 'Explain B-Tree/Hash lookup vs table scan and write/storage overhead.', commonMistake: 'Saying "indexes make everything faster" with zero caveats.', followUp: 'What is the leftmost-prefix rule for composite indexes?' },
  { id: 'q-tech-2', text: 'Explain the difference between a process and a thread with a real example.', category: 'Technical', modeId: 'Technical Explanation', difficulty: 'Beginner', level: 'Both', estSec: 90, objective: 'Clarify memory isolation, shared heap vs private stack, and switch cost.', commonMistake: 'Memorizing textbook phrases without an intuitive example.', followUp: 'What happens if one thread corrupts shared memory?' },

  // Group Discussion & Extempore
  { id: 'q-gd-1', text: 'Should AI coding assistants be allowed in university programming exams?', category: 'Group Discussion', modeId: 'Group Discussion', difficulty: 'Intermediate', level: 'Fresher', estSec: 120, objective: 'Present a balanced thesis, supporting points, counterpoint, and conclusion.', commonMistake: 'Giving a one-sided rant with no consideration of alternatives.', followUp: 'How could assessments adapt instead of banning tools outright?' },
  { id: 'q-ext-1', text: 'Extempore: One technology habit that improved how I learn.', category: 'Extempore', modeId: 'Extempore', difficulty: 'Beginner', level: 'Both', estSec: 90, objective: 'Organize an impromptu talk into opening, example, and takeaway.', commonMistake: 'Rambling without a closing summary.', followUp: 'How would you recommend a beginner start that habit?' },
];

export const FRESHER_DISCOVERY_PROMPTS = [
  'Have you built a college or personal project that broke right before a demo?',
  'Have you ever worked with classmates where tasks were uneven or requirements changed?',
  'Have you debugged a tricky error by reading docs, logs, or testing hypotheses?',
  'Have you learned a new language, framework, or tool independently?',
  'Have you helped a friend or junior understand a difficult concept before an exam?',
  'Have you balanced exam prep, labs, clubs, or hackathon deadlines in the same week?',
];

export const FRESHER_EXPERIENCE_SOURCES = [
  'College projects', 'Final-year projects', 'Personal projects', 'Group assignments',
  'Internships', 'Hackathons', 'College exhibitions', 'Programming competitions',
  'Technical clubs', 'Event organization', 'Volunteering', 'Helping classmates', 'Self-learning',
];

export const COMM_LEARNING_PATHS = [
  { id: 'cp-7d-hr', title: '7-Day HR Interview Preparation', days: 7, href: '#/roadmap', focus: 'Self-intro, strengths, goals & common HR answers' },
  { id: 'cp-14d-eng', title: '14-Day English Speaking Practice', days: 14, href: '#/coach', focus: 'Daily 60–90s spoken answers reducing fillers cleanly' },
  { id: 'cp-15d-campus', title: '15-Day Campus Placement Communication', days: 15, href: '#/roadmap', focus: 'Mix of HR, project explanation & technical clarity' },
  { id: 'cp-viva', title: 'Project Viva Preparation', days: 5, href: '#/ai-interview?mode=Project%20Viva', focus: 'Problem statement, personal role, limitations & Q&A' },
];

// ============================================================
// INDEPENDENT ANSWER DRAFTS & STALE FEEDBACK PROTECTION
// ============================================================

export interface StarFields {
  situation: string;
  task: string;
  action: string;
  result: string;
}

export interface BoundFeedbackReport {
  id: string;
  mode: string;
  questionId: string;
  submittedQuestion: string;
  submittedAnswer: string;
  answerVersion: number;
  analyzedAt: string;
  providerTag: string | null;
  reportText: string;
  potentialInventions: string[];
  confirmedAccurate: boolean;
}

export interface CoachDraft {
  key: string; // `${mode}::${questionId}`
  mode: string;
  questionId: string;
  questionText: string;
  answer: string;
  star: StarFields;
  notes: string;
  version: number;
  updatedAt: string;
  lastReport: BoundFeedbackReport | null;
}

export function makeDraftKey(mode: string, questionId: string): string {
  return `${mode}::${questionId}`;
}

export function isReportStale(
  report: BoundFeedbackReport | null,
  currentMode: string,
  currentQuestion: string,
  currentAnswer: string
): boolean {
  if (!report) return false;
  return (
    report.mode !== currentMode ||
    report.submittedQuestion.trim() !== currentQuestion.trim() ||
    report.submittedAnswer.trim() !== currentAnswer.trim()
  );
}

const DRAFTS_KEY = 'codepair:coach-drafts-v2';

export function loadCoachDrafts(): Record<string, CoachDraft> {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CoachDraft>) : {};
  } catch {
    return {};
  }
}

export function saveCoachDrafts(drafts: Record<string, CoachDraft>): void {
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  } catch { /* ignore quota */ }
}

// ============================================================
// FACT-PRESERVING STAR COMBINER & INVENTION DETECTOR
// ============================================================

export function combineStarFields(star: StarFields): { text: string; missingSections: string[] } {
  const s = star.situation.trim();
  const t = star.task.trim();
  const a = star.action.trim();
  const r = star.result.trim();
  const missingSections: string[] = [];

  const parts: string[] = [];
  if (s) parts.push(s.endsWith('.') ? s : `${s}.`);
  else {
    missingSections.push('Situation');
    parts.push('[Describe the brief context and problem].');
  }
  if (t) parts.push(t.endsWith('.') ? t : `${t}.`);
  else {
    missingSections.push('Task');
    parts.push('[State your specific responsibility or goal].');
  }
  if (a) parts.push(a.endsWith('.') ? a : `${a}.`);
  else {
    missingSections.push('Action');
    parts.push('[Explain what you personally implemented or decided].');
  }
  if (r) parts.push(r.endsWith('.') ? r : `${r}.`);
  else {
    missingSections.push('Result');
    parts.push('After implementing the change, [describe the actual outcome or what you learned].');
  }

  return { text: parts.join(' '), missingSections };
}

/**
 * Flags concrete metrics or high-risk technical claims in an AI rewrite
 * that were NOT explicitly mentioned in the user's original answer!
 */
export function detectPotentialInventions(original: string, suggested: string): string[] {
  const origLower = original.toLowerCase();
  const flags: string[] = [];

  // Numbers / percentages introduced in the suggested rewrite (no trailing \b after %!)
  const numsInSug = suggested.match(/\b\d+(?:\.\d+)?(?:%|(?=\b))/g) ?? [];
  const origNums = new Set(origLower.match(/\b\d+(?:\.\d+)?(?:%|(?=\b))/g) ?? []);
  for (const num of Array.from(new Set(numsInSug))) {
    if (!origNums.has(num) && !['1', '2', '3', '4', '30', '60', '90'].includes(num)) {
      flags.push(`Unconfirmed number/metric "${num}"`);
    }
  }

  // High-risk invented outcomes/mechanisms when omitted in original
  const riskyTerms = [
    'transaction lock',
    'pessimistic lock',
    'optimistic lock',
    'double booking',
    'before the deadline',
    'before the presentation',
    'zero downtime',
    'reduced latency',
    'increased revenue',
    'won first place',
    'award',
    'promoted',
    'managed a team',
    'production outage',
    'million users',
    'successfully prevented',
  ];
  const sugLower = suggested.toLowerCase();
  for (const term of riskyTerms) {
    if (sugLower.includes(term) && !origLower.includes(term)) {
      flags.push(`Unconfirmed claim "${term}"`);
    }
  }
  return flags;
}

// ============================================================
// SELF-INTRODUCTION BUILDER (ZERO INVENTED FACTS)
// ============================================================

export function buildSelfIntroDraft(opts: {
  name: string;
  education: string;
  skills: string;
  projects: string;
  goal: string;
  lengthSec: 30 | 60 | 90 | 120;
  tone: 'simple' | 'professional' | 'conversational';
}): string {
  const name = opts.name.trim() || '[Your Name]';
  const edu = opts.education.trim() || '[your degree/department]';
  const skills = opts.skills.trim() || '[your core technical skills]';
  const projects = opts.projects.trim() || '[a real project or assignment you worked on]';
  const goal = opts.goal.trim() || '[your target role]';

  if (opts.lengthSec === 30) {
    return opts.tone === 'conversational'
      ? `Hi, I'm ${name}, currently completing ${edu}. I mostly work with ${skills}, and recently focused on ${projects}. I'm now preparing for ${goal}.`
      : `Hello, my name is ${name}. I am pursuing ${edu} with hands-on practice in ${skills}. Most recently, I worked on ${projects}, and I am looking forward to contributing in a ${goal} role.`;
  }

  const lines = [
    opts.tone === 'simple'
      ? `Hello, I am ${name}. I am studying ${edu}.`
      : opts.tone === 'conversational'
        ? `Hi, I'm ${name}, currently focused on ${edu}.`
        : `Good day, my name is ${name}, and I am completing ${edu}.`,
    `My core technical foundation includes ${skills}.`,
    `One experience I can speak to in detail is ${projects}.`,
  ];
  if (opts.lengthSec >= 90) {
    lines.push('Through that work, I learned [add one genuine technical lesson or challenge you faced].');
  }
  if (opts.lengthSec >= 120) {
    lines.push('Outside coursework, I practice consistently by [add your real study habit, coding practice, or club activity].');
  }
  lines.push(`Going forward, I am aiming to grow as a ${goal}.`);
  return lines.join(' ');
}

// ============================================================
// CONTEXT-AWARE COMMUNICATION METRICS & WORD DIFF
// ============================================================

export const FILLER_DEFS: Array<{ id: string; label: string; regex: RegExp; tip: string }> = [
  { id: 'um', label: 'um', regex: /\bum+\b/gi, tip: 'Replace with a brief silent pause.' },
  { id: 'uh', label: 'uh', regex: /\buh+\b/gi, tip: 'Take a breath instead of filling silence.' },
  { id: 'basically', label: 'basically', regex: /\bbasically\b/gi, tip: 'Usually removable without changing meaning.' },
  { id: 'actually', label: 'actually', regex: /\bactually\b/gi, tip: 'Check if it adds real contrast.' },
  { id: 'you_know', label: 'you know', regex: /\byou know\b/gi, tip: 'Pause briefly to let the point land.' },
  { id: 'i_mean', label: 'i mean', regex: /\bi mean\b/gi, tip: 'State the clearer phrasing directly.' },
  { id: 'like', label: 'like', regex: /\blike\b/gi, tip: 'Keep only when comparing or meaning "such as".' },
  { id: 'kind_of', label: 'kind of', regex: /\bkind of\b/gi, tip: 'Use a more specific verb or adjective.' },
  { id: 'sort_of', label: 'sort of', regex: /\bsort of\b/gi, tip: 'Clarify exact behavior where possible.' },
];

export interface FillerHit {
  id: string;
  label: string;
  count: number;
  tip: string;
}

export interface CoachMetrics {
  words: number;
  sentences: number;
  avgSentenceLen: number;
  longSentences: number;
  fillerTotal: number;
  fillers: FillerHit[];
  repeatedPhrases: string[];
  /** Calculated strictly from measured speech/recording duration (never typing!) */
  wpm: number | null;
  starPresence: Record<'situation' | 'task' | 'action' | 'result', boolean>;
}

export function computeCoachMetrics(
  answer: string,
  measuredSpeechSec: number,
  dismissedFillerIds: string[] = []
): CoachMetrics {
  const trimmed = answer.trim();
  const wordTokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const words = wordTokens.length;
  const rawSentences = trimmed ? trimmed.split(/[.!?।]+/).map((s) => s.trim()).filter(Boolean) : [];
  const sentences = rawSentences.length;
  const avgSentenceLen = sentences > 0 ? Math.round(words / sentences) : 0;
  const longSentences = rawSentences.filter((s) => s.split(/\s+/).length >= 28).length;

  const dismissed = new Set(dismissedFillerIds);
  const fillers: FillerHit[] = [];
  let fillerTotal = 0;
  for (const f of FILLER_DEFS) {
    if (dismissed.has(f.id)) continue;
    const matches = trimmed.match(f.regex);
    if (matches && matches.length > 0) {
      fillers.push({ id: f.id, label: f.label, count: matches.length, tip: f.tip });
      fillerTotal += matches.length;
    }
  }

  // Detect repeated 2-word phrases (>= 3 occurrences)
  const bigrams = new Map<string, number>();
  const lowerWords = wordTokens.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean);
  for (let i = 0; i < lowerWords.length - 1; i++) {
    const bg = `${lowerWords[i]} ${lowerWords[i + 1]}`;
    if (bg.length >= 6 && !['in the', 'of the', 'to the', 'and i', 'i was', 'it was'].includes(bg)) {
      bigrams.set(bg, (bigrams.get(bg) ?? 0) + 1);
    }
  }
  const repeatedPhrases = Array.from(bigrams.entries())
    .filter(([, count]) => count >= 3)
    .map(([p, c]) => `"${p}" (${c}×)`)
    .slice(0, 4);

  const wpm = measuredSpeechSec >= 5 && words > 0 ? Math.round((words / measuredSpeechSec) * 60) : null;

  const low = trimmed.toLowerCase();
  const starPresence = {
    situation: /\b(during|when|while|project|internship|semester|college|team|last year|encountered|faced|problem|issue)\b/.test(low) && words >= 10,
    task: /\b(responsible|responsibility|goal|task|asked|assigned|needed to|expected|my role|objective)\b/.test(low),
    action: /\b(i implemented|i built|i fixed|i wrote|i added|i changed|i checked|i tested|i refactored|i decided|i debugged|i used|i updated|i created|i asked|i discussed|i worked)\b/.test(low),
    result: /\b(result|outcome|afterwards|after that|eventually|improved|reduced|resolved|fixed the|passed|learned|verified|completed|prevented|worked correctly)\b/.test(low),
  };

  return { words, sentences, avgSentenceLen, longSentences, fillerTotal, fillers, repeatedPhrases, wpm, starPresence };
}

export interface DiffToken {
  text: string;
  kind: 'same' | 'added' | 'removed';
}

export function diffWords(before: string, after: string): DiffToken[] {
  const a = before.trim().split(/\s+/).filter(Boolean);
  const b = after.trim().split(/\s+/).filter(Boolean);
  const setA = new Set(a.map((w) => w.toLowerCase()));
  const setB = new Set(b.map((w) => w.toLowerCase()));
  const out: DiffToken[] = [];
  for (const w of a) {
    if (!setB.has(w.toLowerCase())) out.push({ text: w, kind: 'removed' });
  }
  for (const w of b) {
    out.push({ text: w, kind: setA.has(w.toLowerCase()) ? 'same' : 'added' });
  }
  return out;
}

// ============================================================
// PERSONAL STORY BANK, HISTORY & MOCK INTERVIEW HANDOFF
// ============================================================

export interface PersonalStory {
  id: string;
  title: string;
  category: string;
  project: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  lessons: string;
  tags: string[];
  bookmarked: boolean;
  archived: boolean;
  updatedAt: string;
}

export interface CoachHistoryItem {
  id: string;
  date: string;
  mode: string;
  questionId: string;
  questionText: string;
  answer: string;
  version: number;
  inputType: 'text' | 'spoken';
  durationSec: number;
  words: number;
  fillers: number;
  wpm: number | null;
  reportText: string | null;
}

const STORIES_KEY = 'codepair:coach-stories-v1';
const COACH_HIST_KEY = 'codepair:coach-history-v1';
const COACH_HANDOFF_KEY = 'codepair:coach-handoff';
const COACH_BM_KEY = 'codepair:coach-bookmarks';

export function loadStories(): PersonalStory[] {
  try {
    const r = localStorage.getItem(STORIES_KEY);
    return r ? (JSON.parse(r) as PersonalStory[]) : [];
  } catch { return []; }
}

export function saveStories(stories: PersonalStory[]): void {
  try { localStorage.setItem(STORIES_KEY, JSON.stringify(stories)); } catch { /* ignore */ }
}

export function loadCoachHistory(): CoachHistoryItem[] {
  try {
    const r = localStorage.getItem(COACH_HIST_KEY);
    return r ? (JSON.parse(r) as CoachHistoryItem[]) : [];
  } catch { return []; }
}

export function appendCoachHistory(item: CoachHistoryItem): CoachHistoryItem[] {
  const next = [item, ...loadCoachHistory()].slice(0, 60);
  try { localStorage.setItem(COACH_HIST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function loadCoachBookmarks(): string[] {
  try {
    const r = localStorage.getItem(COACH_BM_KEY);
    return r ? (JSON.parse(r) as string[]) : [];
  } catch { return []; }
}

export function saveCoachBookmarks(ids: string[]): void {
  try { localStorage.setItem(COACH_BM_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
}

export interface CoachHandoff {
  mode?: string;
  question: string;
  answer: string;
  savedAt: number;
}

export function saveCoachHandoff(h: Omit<CoachHandoff, 'savedAt'>): void {
  try {
    sessionStorage.setItem(COACH_HANDOFF_KEY, JSON.stringify({ ...h, savedAt: Date.now() }));
  } catch { /* ignore */ }
}

export function consumeCoachHandoff(): CoachHandoff | null {
  try {
    const raw = sessionStorage.getItem(COACH_HANDOFF_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(COACH_HANDOFF_KEY);
    const parsed = JSON.parse(raw) as CoachHandoff;
    return parsed?.question ? parsed : null;
  } catch {
    return null;
  }
}
