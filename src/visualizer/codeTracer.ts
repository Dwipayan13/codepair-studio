/**
 * Algorithm Visualizer 2.0 — Phase 4: Visualize My Code
 *
 * Pure TypeScript JavaScript-subset step tracer (Lexer -> Parser -> Tree-Walking Interpreter).
 * - Zero eval(), zero new Function(), zero DOM/network/Node access.
 * - Prototype-safe property access (blocks __proto__, constructor, prototype).
 * - Strict step & call-depth limits prevent infinite loops and stack overflows.
 * - Works identically in browser and Node.js (fully unit-testable).
 *
 * Python tracing reuses the browser's Pyodide WASM runtime via sys.settrace
 * (see src/utils/pythonRunner.ts -> tracePythonInBrowser).
 */

export type TraceLang = 'javascript' | 'python';
export type TraceEvent = 'line' | 'call' | 'return' | 'exception';

export interface TraceFrame {
  name: string;
  line: number;
  locals: Record<string, string>;
}

export interface TraceVarDiff {
  name: string;
  value: string;
  prev?: string;
  isArray?: boolean;
  arrayNums?: number[];
}

export interface TraceStep {
  stepIndex: number;
  line: number; // 1-indexed
  event: TraceEvent;
  func: string;
  explanation: string;
  stack: TraceFrame[];
  vars: TraceVarDiff[];
  stdout: string;
  returnValue?: string;
  error?: string;
}

export interface TraceResult {
  ok: boolean;
  language: TraceLang;
  steps: TraceStep[];
  stdout: string;
  error?: string;
  truncated?: boolean;
  runtimeLabel: string;
  durationMs: number;
}

export interface TracePreset {
  id: string;
  title: string;
  language: TraceLang;
  description: string;
  code: string;
}

export const TRACE_PRESETS: TracePreset[] = [
  {
    id: 'js-two-sum',
    title: 'Two Sum (Map)',
    language: 'javascript',
    description: 'Single-pass hash map lookup showing Map updates and index return.',
    code: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
    seen.set(nums[i], i);
  }
  return [-1, -1];
}

const nums = [2, 7, 11, 15];
const ans = twoSum(nums, 9);
console.log("Result:", ans);`,
  },
  {
    id: 'js-binary-search',
    title: 'Binary Search',
    language: 'javascript',
    description: 'Watch lo, mid, and hi narrow over a sorted array.',
    code: `function binarySearch(arr, target) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (arr[mid] === target) {
      return mid;
    } else if (arr[mid] < target) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return -1;
}

const arr = [-5, 1, 4, 8, 12, 19, 25];
const idx = binarySearch(arr, 12);
console.log("Found at index:", idx);`,
  },
  {
    id: 'js-factorial',
    title: 'Recursion: Factorial',
    language: 'javascript',
    description: 'Inspect the call stack growing downward and unwinding return values.',
    code: `function factorial(n) {
  if (n <= 1) {
    return 1;
  }
  const sub = factorial(n - 1);
  return n * sub;
}

const out = factorial(4);
console.log("4! =", out);`,
  },
  {
    id: 'js-bubble-step',
    title: 'Array Sort (Swaps)',
    language: 'javascript',
    description: 'Watch the live array bars swap in real time using destructuring.',
    code: `const arr = [6, 2, 8, 1, 5];
for (let i = 0; i < arr.length; i++) {
  for (let j = 0; j < arr.length - i - 1; j++) {
    if (arr[j] > arr[j + 1]) {
      [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
    }
  }
}
console.log("Sorted:", arr);`,
  },
  {
    id: 'py-two-sum',
    title: 'Two Sum (Dict)',
    language: 'python',
    description: 'Real CPython sys.settrace execution using a dictionary.',
    code: `def two_sum(nums, target):
    seen = {}
    for i, val in enumerate(nums):
        need = target - val
        if need in seen:
            return [seen[need], i]
        seen[val] = i
    return [-1, -1]

nums = [3, 8, 2, 7, 11]
ans = two_sum(nums, 10)
print("Result:", ans)`,
  },
  {
    id: 'py-fib-memo',
    title: 'Fibonacci + Memo',
    language: 'python',
    description: 'Trace recursive calls and cache hits inside the memo dict.',
    code: `def fib(n, memo=None):
    if memo is None:
        memo = {}
    if n in memo:
        return memo[n]
    if n <= 1:
        return n
    memo[n] = fib(n - 1, memo) + fib(n - 2, memo)
    return memo[n]

res = fib(5)
print("fib(5) =", res)`,
  },
  {
    id: 'py-sliding-window',
    title: 'Sliding Window Sum',
    language: 'python',
    description: 'Track the running window sum across an array.',
    code: `arr = [2, 1, 5, 1, 3, 2]
k = 3
window = sum(arr[:k])
best = window

for i in range(k, len(arr)):
    window = window + arr[i] - arr[i - k]
    if window > best:
        best = window

print("Max window sum:", best)`,
  },
];

// ============================================================
// 1. LEXER
// ============================================================

type TokType =
  | 'num'
  | 'str'
  | 'tpl'
  | 'id'
  | 'kw'
  | 'op'
  | 'punc'
  | 'eof';

interface Tok {
  type: TokType;
  value: string;
  line: number;
}

const KEYWORDS = new Set([
  'let', 'const', 'var', 'function', 'return', 'if', 'else',
  'for', 'while', 'do', 'break', 'continue', 'of', 'in',
  'true', 'false', 'null', 'undefined', 'new', 'typeof', 'throw',
  'try', 'catch', 'finally', 'class', 'async', 'await',
  'import', 'export', 'switch', 'case', 'default', 'delete',
]);

const UNSUPPORTED_KWS = new Set([
  'class', 'async', 'await', 'import', 'export', 'switch', 'delete',
]);

const MULTI_OPS = [
  '===', '!==', '...', '**', '??', '&&', '||', '<=', '>=',
  '==', '!=', '++', '--', '+=', '-=', '*=', '/=', '%=', '=>',
];

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  const n = src.length;

  while (i < n) {
    const ch = src[i];
    if (ch === '\n') { line++; i++; continue; }
    if (ch === ' ' || ch === '\t' || ch === '\r') { i++; continue; }

    // Line comment
    if (ch === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    // Block comment
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }

    // String literal
    if (ch === '"' || ch === "'") {
      const q = ch;
      const startLine = line;
      i++;
      let out = '';
      while (i < n && src[i] !== q) {
        if (src[i] === '\\' && i + 1 < n) {
          i++;
          const e = src[i];
          if (e === 'n') out += '\n';
          else if (e === 't') out += '\t';
          else if (e === 'r') out += '\r';
          else out += e;
        } else {
          if (src[i] === '\n') line++;
          out += src[i];
        }
        i++;
      }
      if (i >= n) throw new TraceUserError(`Unterminated string literal at line ${startLine}.`, startLine);
      i++;
      toks.push({ type: 'str', value: out, line: startLine });
      continue;
    }

    // Template literal (simple: supports ${...} via runtime rewrite? keep raw chunks simple)
    if (ch === '`') {
      const startLine = line;
      i++;
      let raw = '';
      while (i < n && src[i] !== '`') {
        if (src[i] === '\\' && i + 1 < n) {
          i++;
          const e = src[i];
          if (e === 'n') raw += '\n';
          else if (e === 't') raw += '\t';
          else raw += e;
        } else {
          if (src[i] === '\n') line++;
          raw += src[i];
        }
        i++;
      }
      if (i >= n) throw new TraceUserError(`Unterminated template literal at line ${startLine}.`, startLine);
      i++;
      toks.push({ type: 'tpl', value: raw, line: startLine });
      continue;
    }

    // Number literal
    if ((ch >= '0' && ch <= '9') || (ch === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      let raw = '';
      while (i < n && ((src[i] >= '0' && src[i] <= '9') || src[i] === '.' || src[i] === '_')) {
        if (src[i] !== '_') raw += src[i];
        i++;
      }
      toks.push({ type: 'num', value: raw, line });
      continue;
    }

    // Identifier / keyword
    if (/[a-zA-Z_$]/.test(ch)) {
      let raw = '';
      while (i < n && /[a-zA-Z0-9_$]/.test(src[i])) {
        raw += src[i];
        i++;
      }
      if (UNSUPPORTED_KWS.has(raw)) {
        throw new TraceUserError(
          `Unsupported keyword "${raw}" at line ${line}. The JS subset tracer supports functions, loops, arrays, objects, Map/Set, and recursion.`,
          line
        );
      }
      toks.push({ type: KEYWORDS.has(raw) ? 'kw' : 'id', value: raw, line });
      continue;
    }

    // Multi-char operators
    let matched = false;
    for (const op of MULTI_OPS) {
      if (src.startsWith(op, i)) {
        toks.push({ type: 'op', value: op, line });
        i += op.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // Single-char ops / punc
    if ('+-*/%<>=!&|?:'.includes(ch)) {
      toks.push({ type: 'op', value: ch, line });
      i++;
      continue;
    }
    if ('(){}[],.;'.includes(ch)) {
      toks.push({ type: 'punc', value: ch, line });
      i++;
      continue;
    }

    throw new TraceUserError(`Unexpected character "${ch}" at line ${line}.`, line);
  }

  toks.push({ type: 'eof', value: '', line });
  return toks;
}

class TraceUserError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.line = line;
  }
}

// ============================================================
// 2. AST & RECURSIVE-DESCENT PARSER
// ============================================================

type Stmt =
  | { kind: 'VarDecl'; line: number; decls: Array<{ target: Pattern; init: Expr | null }> }
  | { kind: 'FnDecl'; line: number; name: string; params: string[]; body: Stmt }
  | { kind: 'Block'; line: number; body: Stmt[] }
  | { kind: 'Expr'; line: number; expr: Expr }
  | { kind: 'If'; line: number; test: Expr; cons: Stmt; alt: Stmt | null }
  | { kind: 'While'; line: number; test: Expr; body: Stmt }
  | { kind: 'DoWhile'; line: number; body: Stmt; test: Expr }
  | { kind: 'For'; line: number; init: Stmt | null; test: Expr | null; update: Expr | null; body: Stmt }
  | { kind: 'ForOf'; line: number; target: Pattern; iterable: Expr; body: Stmt; isIn: boolean }
  | { kind: 'Return'; line: number; arg: Expr | null }
  | { kind: 'Break'; line: number }
  | { kind: 'Continue'; line: number }
  | { kind: 'Throw'; line: number; arg: Expr }
  | { kind: 'Try'; line: number; block: Stmt; catchParam: string | null; handler: Stmt | null; finalizer: Stmt | null }
  | { kind: 'Empty'; line: number };

type Pattern =
  | { kind: 'Id'; name: string }
  | { kind: 'ArrayPat'; elements: Array<Pattern | null> }
  | { kind: 'ObjectPat'; props: Array<{ key: string; target: Pattern }> };

type Expr =
  | { kind: 'Lit'; line: number; value: unknown }
  | { kind: 'Tpl'; line: number; raw: string }
  | { kind: 'Id'; line: number; name: string }
  | { kind: 'Array'; line: number; elements: Array<Expr | { spread: Expr }> }
  | { kind: 'Object'; line: number; props: Array<{ key: string; value: Expr; spread?: boolean }> }
  | { kind: 'Fn'; line: number; name: string; params: string[]; body: Stmt; exprBody?: boolean }
  | { kind: 'Unary'; line: number; op: string; arg: Expr }
  | { kind: 'Update'; line: number; op: string; prefix: boolean; arg: Expr }
  | { kind: 'Binary'; line: number; op: string; left: Expr; right: Expr }
  | { kind: 'Logical'; line: number; op: string; left: Expr; right: Expr }
  | { kind: 'Assign'; line: number; op: string; left: Expr | Pattern; right: Expr }
  | { kind: 'Cond'; line: number; test: Expr; cons: Expr; alt: Expr }
  | { kind: 'Member'; line: number; object: Expr; prop: Expr | string; computed: boolean }
  | { kind: 'Call'; line: number; callee: Expr; args: Array<Expr | { spread: Expr }>; isNew?: boolean };

const FORBIDDEN_IDS = new Set(['eval', 'Function', 'window', 'document', 'globalThis', 'fetch', 'XMLHttpRequest', 'process', 'require']);
const FORBIDDEN_PROPS = new Set(['__proto__', 'constructor', 'prototype']);

class Parser {
  private toks: Tok[];
  private pos = 0;

  constructor(toks: Tok[]) {
    this.toks = toks;
  }

  private peek(offset = 0): Tok {
    return this.toks[Math.min(this.pos + offset, this.toks.length - 1)];
  }

  private next(): Tok {
    const t = this.peek();
    if (this.pos < this.toks.length - 1) this.pos++;
    return t;
  }

  private match(type: TokType, value?: string): boolean {
    const t = this.peek();
    if (t.type === type && (value === undefined || t.value === value)) {
      this.next();
      return true;
    }
    return false;
  }

  private expect(type: TokType, value?: string): Tok {
    const t = this.peek();
    if (t.type === type && (value === undefined || t.value === value)) {
      return this.next();
    }
    throw new TraceUserError(
      `Expected ${value ?? type} but got "${t.value || t.type}" at line ${t.line}.`,
      t.line
    );
  }

  private eatSemi(): void {
    this.match('punc', ';');
  }

  parseProgram(): Stmt[] {
    const body: Stmt[] = [];
    while (this.peek().type !== 'eof') {
      body.push(this.parseStmt());
    }
    return body;
  }

  private parseStmt(): Stmt {
    const t = this.peek();
    if (t.type === 'punc' && t.value === ';') {
      this.next();
      return { kind: 'Empty', line: t.line };
    }
    if (t.type === 'punc' && t.value === '{') {
      return this.parseBlock();
    }
    if (t.type === 'kw') {
      switch (t.value) {
        case 'let':
        case 'const':
        case 'var':
          return this.parseVarDecl(true);
        case 'function':
          return this.parseFnDecl();
        case 'if':
          return this.parseIf();
        case 'while':
          return this.parseWhile();
        case 'do':
          return this.parseDoWhile();
        case 'for':
          return this.parseFor();
        case 'return': {
          const line = this.next().line;
          if (this.peek().type === 'punc' && (this.peek().value === ';' || this.peek().value === '}')) {
            this.eatSemi();
            return { kind: 'Return', line, arg: null };
          }
          // Check newline ASI
          if (this.peek().line > line) {
            return { kind: 'Return', line, arg: null };
          }
          const arg = this.parseExpr();
          this.eatSemi();
          return { kind: 'Return', line, arg };
        }
        case 'break':
          this.next();
          this.eatSemi();
          return { kind: 'Break', line: t.line };
        case 'continue':
          this.next();
          this.eatSemi();
          return { kind: 'Continue', line: t.line };
        case 'throw': {
          const line = this.next().line;
          const arg = this.parseExpr();
          this.eatSemi();
          return { kind: 'Throw', line, arg };
        }
        case 'try':
          return this.parseTry();
      }
    }
    const line = t.line;
    const expr = this.parseExpr();
    this.eatSemi();
    return { kind: 'Expr', line, expr };
  }

  private parseBlock(): Stmt {
    const start = this.expect('punc', '{');
    const body: Stmt[] = [];
    while (!(this.peek().type === 'punc' && this.peek().value === '}') && this.peek().type !== 'eof') {
      body.push(this.parseStmt());
    }
    this.expect('punc', '}');
    return { kind: 'Block', line: start.line, body };
  }

  private parsePattern(): Pattern {
    const t = this.peek();
    if (t.type === 'punc' && t.value === '[') {
      this.next();
      const elements: Array<Pattern | null> = [];
      while (!(this.peek().type === 'punc' && this.peek().value === ']')) {
        if (this.match('punc', ',')) {
          elements.push(null);
          continue;
        }
        elements.push(this.parsePattern());
        this.match('punc', ',');
      }
      this.expect('punc', ']');
      return { kind: 'ArrayPat', elements };
    }
    if (t.type === 'punc' && t.value === '{') {
      this.next();
      const props: Array<{ key: string; target: Pattern }> = [];
      while (!(this.peek().type === 'punc' && this.peek().value === '}')) {
        const keyTok = this.expect('id');
        if (this.match('op', ':')) {
          props.push({ key: keyTok.value, target: this.parsePattern() });
        } else {
          props.push({ key: keyTok.value, target: { kind: 'Id', name: keyTok.value } });
        }
        if (!this.match('punc', ',')) break;
      }
      this.expect('punc', '}');
      return { kind: 'ObjectPat', props };
    }
    const id = this.expect('id');
    return { kind: 'Id', name: id.value };
  }

  private parseVarDecl(eatSemicolon: boolean): Stmt {
    const kw = this.next();
    const decls: Array<{ target: Pattern; init: Expr | null }> = [];
    do {
      const target = this.parsePattern();
      let init: Expr | null = null;
      if (this.match('op', '=')) {
        init = this.parseAssign();
      }
      decls.push({ target, init });
    } while (this.match('punc', ','));
    if (eatSemicolon) this.eatSemi();
    return { kind: 'VarDecl', line: kw.line, decls };
  }

  private parseParamList(): string[] {
    this.expect('punc', '(');
    const params: string[] = [];
    while (!(this.peek().type === 'punc' && this.peek().value === ')')) {
      const p = this.expect('id');
      params.push(p.value);
      // Skip default value expressions safely if omitted, or throw clearly
      if (this.match('op', '=')) {
        throw new TraceUserError(
          `Default parameter values aren't supported yet at line ${p.line}. Use: if (${p.value} === undefined) ${p.value} = ...;`,
          p.line
        );
      }
      if (!this.match('punc', ',')) break;
    }
    this.expect('punc', ')');
    return params;
  }

  private parseFnDecl(): Stmt {
    const kw = this.expect('kw', 'function');
    const nameTok = this.expect('id');
    const params = this.parseParamList();
    const body = this.parseBlock();
    return { kind: 'FnDecl', line: kw.line, name: nameTok.value, params, body };
  }

  private parseIf(): Stmt {
    const kw = this.expect('kw', 'if');
    this.expect('punc', '(');
    const test = this.parseExpr();
    this.expect('punc', ')');
    const cons = this.parseStmt();
    let alt: Stmt | null = null;
    if (this.match('kw', 'else')) {
      alt = this.parseStmt();
    }
    return { kind: 'If', line: kw.line, test, cons, alt };
  }

  private parseWhile(): Stmt {
    const kw = this.expect('kw', 'while');
    this.expect('punc', '(');
    const test = this.parseExpr();
    this.expect('punc', ')');
    const body = this.parseStmt();
    return { kind: 'While', line: kw.line, test, body };
  }

  private parseDoWhile(): Stmt {
    const kw = this.expect('kw', 'do');
    const body = this.parseStmt();
    this.expect('kw', 'while');
    this.expect('punc', '(');
    const test = this.parseExpr();
    this.expect('punc', ')');
    this.eatSemi();
    return { kind: 'DoWhile', line: kw.line, body, test };
  }

  private parseFor(): Stmt {
    const kw = this.expect('kw', 'for');
    this.expect('punc', '(');
    // Check for-of / for-in
    if (this.peek().type === 'kw' && (this.peek().value === 'let' || this.peek().value === 'const' || this.peek().value === 'var')) {
      const save = this.pos;
      this.next();
      try {
        const target = this.parsePattern();
        if (this.peek().type === 'kw' && (this.peek().value === 'of' || this.peek().value === 'in')) {
          const isIn = this.next().value === 'in';
          const iterable = this.parseExpr();
          this.expect('punc', ')');
          const body = this.parseStmt();
          return { kind: 'ForOf', line: kw.line, target, iterable, body, isIn };
        }
      } catch {
        // Fallback to classic C-style for
      }
      this.pos = save;
    }

    let init: Stmt | null = null;
    if (!this.match('punc', ';')) {
      if (this.peek().type === 'kw' && (this.peek().value === 'let' || this.peek().value === 'const' || this.peek().value === 'var')) {
        init = this.parseVarDecl(false);
      } else {
        const expr = this.parseExpr();
        init = { kind: 'Expr', line: expr.line, expr };
      }
      this.expect('punc', ';');
    }
    let test: Expr | null = null;
    if (!this.match('punc', ';')) {
      test = this.parseExpr();
      this.expect('punc', ';');
    }
    let update: Expr | null = null;
    if (!(this.peek().type === 'punc' && this.peek().value === ')')) {
      update = this.parseExpr();
    }
    this.expect('punc', ')');
    const body = this.parseStmt();
    return { kind: 'For', line: kw.line, init, test, update, body };
  }

  private parseTry(): Stmt {
    const kw = this.expect('kw', 'try');
    const block = this.parseBlock();
    let catchParam: string | null = null;
    let handler: Stmt | null = null;
    let finalizer: Stmt | null = null;
    if (this.match('kw', 'catch')) {
      if (this.match('punc', '(')) {
        catchParam = this.expect('id').value;
        this.expect('punc', ')');
      }
      handler = this.parseBlock();
    }
    if (this.match('kw', 'finally')) {
      finalizer = this.parseBlock();
    }
    return { kind: 'Try', line: kw.line, block, catchParam, handler, finalizer };
  }

  private parseExpr(): Expr {
    return this.parseAssign();
  }

  private isArrowAhead(): boolean {
    const t = this.peek();
    if (t.type === 'id' && this.peek(1).type === 'op' && this.peek(1).value === '=>') return true;
    if (t.type === 'punc' && t.value === '(') {
      let depth = 0;
      let idx = 0;
      while (this.pos + idx < this.toks.length) {
        const cur = this.peek(idx);
        if (cur.type === 'punc' && cur.value === '(') depth++;
        else if (cur.type === 'punc' && cur.value === ')') {
          depth--;
          if (depth === 0) {
            return this.peek(idx + 1).type === 'op' && this.peek(idx + 1).value === '=>';
          }
        } else if (cur.type === 'eof') return false;
        idx++;
      }
    }
    return false;
  }

  private parseArrow(): Expr {
    const line = this.peek().line;
    let params: string[] = [];
    if (this.peek().type === 'id') {
      params = [this.next().value];
    } else {
      params = this.parseParamList();
    }
    this.expect('op', '=>');
    if (this.peek().type === 'punc' && this.peek().value === '{') {
      const body = this.parseBlock();
      return { kind: 'Fn', line, name: '(arrow)', params, body };
    }
    const expr = this.parseAssign();
    return { kind: 'Fn', line, name: '(arrow)', params, body: { kind: 'Return', line: expr.line, arg: expr }, exprBody: true };
  }

  private parseAssign(): Expr {
    if (this.isArrowAhead()) return this.parseArrow();

    // Destructuring assignment: [a, b] = [b, a]
    if (this.peek().type === 'punc' && this.peek().value === '[') {
      const save = this.pos;
      try {
        const pat = this.parseDestructAssignTarget();
        if (this.peek().type === 'op' && this.peek().value === '=') {
          const op = this.next();
          const right = this.parseAssign();
          return { kind: 'Assign', line: op.line, op: '=', left: pat, right };
        }
      } catch {
        // Fallback to normal array literal
      }
      this.pos = save;
    }

    const left = this.parseCond();
    const t = this.peek();
    if (t.type === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].includes(t.value)) {
      this.next();
      const right = this.parseAssign();
      return { kind: 'Assign', line: t.line, op: t.value, left, right };
    }
    return left;
  }

  private parseDestructAssignTarget(): Pattern {
    this.expect('punc', '[');
    const elements: Array<Pattern | null> = [];
    while (!(this.peek().type === 'punc' && this.peek().value === ']')) {
      const expr = this.parseMemberOrId();
      if (expr.kind === 'Id') {
        elements.push({ kind: 'Id', name: expr.name });
      } else if (expr.kind === 'Member') {
        // Wrap member target inside a synthetic pattern key by encoding specially — handled cleanly below
        throw new Error('member-destruct');
      } else {
        throw new Error('non-target');
      }
      if (!this.match('punc', ',')) break;
    }
    this.expect('punc', ']');
    return { kind: 'ArrayPat', elements };
  }

  private parseMemberOrId(): Expr {
    let expr: Expr = { kind: 'Id', line: this.peek().line, name: this.expect('id').value };
    while (true) {
      if (this.match('punc', '[')) {
        const prop = this.parseExpr();
        this.expect('punc', ']');
        expr = { kind: 'Member', line: prop.line, object: expr, prop, computed: true };
      } else if (this.match('punc', '.')) {
        const id = this.expect('id');
        expr = { kind: 'Member', line: id.line, object: expr, prop: id.value, computed: false };
      } else break;
    }
    return expr;
  }

  private parseCond(): Expr {
    const test = this.parseBinary(0);
    if (this.match('op', '?')) {
      const cons = this.parseAssign();
      this.expect('op', ':');
      const alt = this.parseAssign();
      return { kind: 'Cond', line: test.line, test, cons, alt };
    }
    return test;
  }

  private static PREC: Record<string, number> = {
    '??': 1,
    '||': 2,
    '&&': 3,
    '==': 4, '!=': 4, '===': 4, '!==': 4,
    '<': 5, '<=': 5, '>': 5, '>=': 5, 'in': 5,
    '+': 6, '-': 6,
    '*': 7, '/': 7, '%': 7,
    '**': 8,
  };

  private parseBinary(minPrec: number): Expr {
    let left = this.parseUnary();
    while (true) {
      const t = this.peek();
      const op = t.type === 'op' || (t.type === 'kw' && t.value === 'in') ? t.value : '';
      const prec = Parser.PREC[op];
      if (!prec || prec < minPrec) break;
      this.next();
      const right = this.parseBinary(op === '**' ? prec : prec + 1);
      if (op === '&&' || op === '||' || op === '??') {
        left = { kind: 'Logical', line: t.line, op, left, right };
      } else {
        left = { kind: 'Binary', line: t.line, op, left, right };
      }
    }
    return left;
  }

  private parseUnary(): Expr {
    const t = this.peek();
    if (t.type === 'op' && (t.value === '!' || t.value === '-' || t.value === '+')) {
      this.next();
      return { kind: 'Unary', line: t.line, op: t.value, arg: this.parseUnary() };
    }
    if (t.type === 'kw' && t.value === 'typeof') {
      this.next();
      return { kind: 'Unary', line: t.line, op: 'typeof', arg: this.parseUnary() };
    }
    if (t.type === 'op' && (t.value === '++' || t.value === '--')) {
      this.next();
      return { kind: 'Update', line: t.line, op: t.value, prefix: true, arg: this.parseUnary() };
    }
    if (t.type === 'kw' && t.value === 'new') {
      this.next();
      const callee = this.parsePostfix(false);
      const args: Array<Expr | { spread: Expr }> = [];
      if (this.match('punc', '(')) {
        while (!(this.peek().type === 'punc' && this.peek().value === ')')) {
          if (this.match('op', '...')) args.push({ spread: this.parseAssign() });
          else args.push(this.parseAssign());
          if (!this.match('punc', ',')) break;
        }
        this.expect('punc', ')');
      }
      return { kind: 'Call', line: t.line, callee, args, isNew: true };
    }
    return this.parsePostfix(true);
  }

  private parsePostfix(allowCalls: boolean): Expr {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match('punc', '.')) {
        const id = this.expect('id');
        if (FORBIDDEN_PROPS.has(id.value)) {
          throw new TraceUserError(`Access to "${id.value}" is blocked for safety at line ${id.line}.`, id.line);
        }
        expr = { kind: 'Member', line: id.line, object: expr, prop: id.value, computed: false };
      } else if (this.match('punc', '[')) {
        const prop = this.parseExpr();
        this.expect('punc', ']');
        expr = { kind: 'Member', line: prop.line, object: expr, prop, computed: true };
      } else if (allowCalls && this.match('punc', '(')) {
        const args: Array<Expr | { spread: Expr }> = [];
        while (!(this.peek().type === 'punc' && this.peek().value === ')')) {
          if (this.match('op', '...')) {
            args.push({ spread: this.parseAssign() });
          } else {
            args.push(this.parseAssign());
          }
          if (!this.match('punc', ',')) break;
        }
        this.expect('punc', ')');
        expr = { kind: 'Call', line: expr.line, callee: expr, args };
      } else if (this.peek().type === 'op' && (this.peek().value === '++' || this.peek().value === '--')) {
        const op = this.next();
        expr = { kind: 'Update', line: op.line, op: op.value, prefix: false, arg: expr };
      } else {
        break;
      }
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const t = this.peek();
    if (t.type === 'num') {
      this.next();
      return { kind: 'Lit', line: t.line, value: Number(t.value) };
    }
    if (t.type === 'str') {
      this.next();
      return { kind: 'Lit', line: t.line, value: t.value };
    }
    if (t.type === 'tpl') {
      this.next();
      return { kind: 'Tpl', line: t.line, raw: t.value };
    }
    if (t.type === 'kw') {
      if (t.value === 'true') { this.next(); return { kind: 'Lit', line: t.line, value: true }; }
      if (t.value === 'false') { this.next(); return { kind: 'Lit', line: t.line, value: false }; }
      if (t.value === 'null') { this.next(); return { kind: 'Lit', line: t.line, value: null }; }
      if (t.value === 'undefined') { this.next(); return { kind: 'Lit', line: t.line, value: undefined }; }
      if (t.value === 'function') {
        this.next();
        const name = this.peek().type === 'id' ? this.next().value : '(anon)';
        const params = this.parseParamList();
        const body = this.parseBlock();
        return { kind: 'Fn', line: t.line, name, params, body };
      }
    }
    if (t.type === 'id') {
      this.next();
      if (FORBIDDEN_IDS.has(t.value)) {
        throw new TraceUserError(`Identifier "${t.value}" is blocked in the isolated tracer at line ${t.line}.`, t.line);
      }
      return { kind: 'Id', line: t.line, name: t.value };
    }
    if (this.match('punc', '(')) {
      const expr = this.parseExpr();
      this.expect('punc', ')');
      return expr;
    }
    if (this.match('punc', '[')) {
      const elements: Array<Expr | { spread: Expr }> = [];
      while (!(this.peek().type === 'punc' && this.peek().value === ']')) {
        if (this.match('op', '...')) elements.push({ spread: this.parseAssign() });
        else elements.push(this.parseAssign());
        if (!this.match('punc', ',')) break;
      }
      this.expect('punc', ']');
      return { kind: 'Array', line: t.line, elements };
    }
    if (this.match('punc', '{')) {
      const props: Array<{ key: string; value: Expr; spread?: boolean }> = [];
      while (!(this.peek().type === 'punc' && this.peek().value === '}')) {
        if (this.match('op', '...')) {
          props.push({ key: '', value: this.parseAssign(), spread: true });
        } else {
          const k = this.peek();
          let key = '';
          if (k.type === 'id' || k.type === 'str' || k.type === 'num' || k.type === 'kw') {
            key = this.next().value;
          } else {
            throw new TraceUserError(`Expected object key at line ${k.line}.`, k.line);
          }
          if (FORBIDDEN_PROPS.has(key)) {
            throw new TraceUserError(`Key "${key}" is blocked for safety at line ${k.line}.`, k.line);
          }
          if (this.match('op', ':')) {
            props.push({ key, value: this.parseAssign() });
          } else {
            props.push({ key, value: { kind: 'Id', line: k.line, name: key } });
          }
        }
        if (!this.match('punc', ',')) break;
      }
      this.expect('punc', '}');
      return { kind: 'Object', line: t.line, props };
    }

    throw new TraceUserError(`Unexpected token "${t.value || t.type}" at line ${t.line}.`, t.line);
  }
}

// ============================================================
// 3. INTERPRETER WITH STEP TRACING
// ============================================================

type Env = {
  vars: Map<string, unknown>;
  parent: Env | null;
};

interface UserFn {
  __userFn: true;
  name: string;
  params: string[];
  body: Stmt;
  closure: Env;
}

function isUserFn(v: unknown): v is UserFn {
  return Boolean(v && typeof v === 'object' && (v as UserFn).__userFn === true);
}

class ControlSignal {
  type: 'return' | 'break' | 'continue' | 'throw';
  value?: unknown;
  constructor(type: 'return' | 'break' | 'continue' | 'throw', value?: unknown) {
    this.type = type;
    this.value = value;
  }
}

class StepLimitError extends Error {
  constructor() {
    super('Step limit reached');
  }
}

function formatVal(v: unknown, depth = 0): string {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'string') return depth === 0 ? JSON.stringify(v) : JSON.stringify(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'function' || isUserFn(v)) return `fn ${isUserFn(v) ? v.name : v.name || ''}`.trim();
  if (depth >= 2) return Array.isArray(v) ? `[${v.length}]` : '{...}';
  if (v instanceof Map) {
    const entries: string[] = [];
    let c = 0;
    for (const [k, val] of v.entries()) {
      if (c++ >= 12) { entries.push('…'); break; }
      entries.push(`${formatVal(k, depth + 1)} => ${formatVal(val, depth + 1)}`);
    }
    return `Map { ${entries.join(', ')} }`;
  }
  if (v instanceof Set) {
    const vals: string[] = [];
    let c = 0;
    for (const val of v.values()) {
      if (c++ >= 12) { vals.push('…'); break; }
      vals.push(formatVal(val, depth + 1));
    }
    return `Set { ${vals.join(', ')} }`;
  }
  if (Array.isArray(v)) {
    const shown = v.slice(0, 20).map((x) => formatVal(x, depth + 1));
    if (v.length > 20) shown.push(`+${v.length - 20}`);
    return `[${shown.join(', ')}]`;
  }
  if (typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>);
    const shown = keys.slice(0, 12).map((k) => `${k}: ${formatVal((v as Record<string, unknown>)[k], depth + 1)}`);
    if (keys.length > 12) shown.push('…');
    return `{ ${shown.join(', ')} }`;
  }
  return String(v);
}

function stdoutText(v: unknown): string {
  if (typeof v === 'string') return v;
  return formatVal(v);
}

function extractArrayNums(v: unknown): number[] | undefined {
  if (!Array.isArray(v) || v.length === 0 || v.length > 20) return undefined;
  if (v.every((x) => typeof x === 'number' && Number.isFinite(x))) return v as number[];
  return undefined;
}

function collectFrameLocals(env: Env, stopEnv: Env | null): { locals: Record<string, string>; raw: Record<string, unknown> } {
  const locals: Record<string, string> = {};
  const raw: Record<string, unknown> = {};
  const chain: Env[] = [];
  let cur: Env | null = env;
  while (cur && cur !== stopEnv) {
    chain.push(cur);
    cur = cur.parent;
  }
  for (let i = chain.length - 1; i >= 0; i--) {
    for (const [k, v] of chain[i].vars.entries()) {
      if (isUserFn(v) || typeof v === 'function') continue;
      locals[k] = formatVal(v);
      raw[k] = v;
    }
  }
  return { locals, raw };
}

function handleDestructAssign(src: string, tokens: Tok[], pos: number): null {
  void src; void tokens; void pos;
  return null;
}

/**
 * Parses destructuring swap lines like `[arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];`
 * safely by rewriting them into a temp assignment inside the source before lexing.
 */
function splitTopLevelComma(inner: string): [string, string] | null {
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ',' && depth === 0) {
      return [inner.slice(0, i).trim(), inner.slice(i + 1).trim()];
    }
  }
  return null;
}

function findMatchingBracket(s: string, start: number): number {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '[') depth++;
    else if (s[i] === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Rewrites 2-element destructuring swap lines such as
 * `[arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];`
 * into temp-variable assignments on the same line number so tracing stays exact.
 */
function preprocessMemberSwaps(code: string): string {
  return code
    .split('\n')
    .map((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('[')) return line;
      const lhsEnd = findMatchingBracket(trimmed, 0);
      if (lhsEnd === -1) return line;
      const rest = trimmed.slice(lhsEnd + 1).trimStart();
      if (!rest.startsWith('=') || rest.startsWith('==')) return line;
      const rhsRaw = rest.slice(1).trim().replace(/;$/, '').trim();
      if (!rhsRaw.startsWith('[') || findMatchingBracket(rhsRaw, 0) !== rhsRaw.length - 1) return line;
      const lhsParts = splitTopLevelComma(trimmed.slice(1, lhsEnd));
      const rhsParts = splitTopLevelComma(rhsRaw.slice(1, -1));
      if (!lhsParts || !rhsParts) return line;
      if (!lhsParts[0].includes('[') && !lhsParts[1].includes('[')) return line;
      const indent = line.slice(0, line.indexOf('['));
      const t1 = `__swA${idx}`;
      const t2 = `__swB${idx}`;
      return `${indent}const ${t1} = ${rhsParts[0]}; const ${t2} = ${rhsParts[1]}; ${lhsParts[0]} = ${t1}; ${lhsParts[1]} = ${t2};`;
    })
    .join('\n');
}

export function traceJavaScript(
  code: string,
  opts: { maxSteps?: number; maxDepth?: number } = {}
): TraceResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const maxSteps = Math.min(Math.max(opts.maxSteps ?? 400, 10), 1000);
  const maxDepth = Math.min(Math.max(opts.maxDepth ?? 40, 5), 60);
  const steps: TraceStep[] = [];
  const stdoutLines: string[] = [];
  let truncated = false;
  let fatalError: string | undefined;

  const processedCode = preprocessMemberSwaps(code);
  const sourceLines = code.split('\n');

  let ast: Stmt[];
  try {
    const tokens = tokenize(processedCode);
    const parser = new Parser(tokens);
    ast = parser.parseProgram();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const errLine = err instanceof TraceUserError ? err.line : 1;
    const step: TraceStep = {
      stepIndex: 0,
      line: errLine,
      event: 'exception',
      func: '<parse>',
      explanation: message,
      stack: [{ name: '<global>', line: errLine, locals: {} }],
      vars: [],
      stdout: '',
      error: message,
    };
    return {
      ok: false,
      language: 'javascript',
      steps: [step],
      stdout: '',
      error: message,
      runtimeLabel: 'Isolated JS AST Tracer (no eval)',
      durationMs: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
    };
  }

  // Root built-in environment (strictly isolated — zero DOM/network/Node access)
  const builtinEnv: Env = { vars: new Map(), parent: null };
  builtinEnv.vars.set('console', {
    log: (...args: unknown[]) => {
      stdoutLines.push(args.map(stdoutText).join(' '));
    },
    warn: (...args: unknown[]) => {
      stdoutLines.push(args.map(stdoutText).join(' '));
    },
    error: (...args: unknown[]) => {
      stdoutLines.push(args.map(stdoutText).join(' '));
    },
  });
  builtinEnv.vars.set('Math', Math);
  builtinEnv.vars.set('Number', Number);
  builtinEnv.vars.set('String', String);
  builtinEnv.vars.set('Boolean', Boolean);
  builtinEnv.vars.set('parseInt', parseInt);
  builtinEnv.vars.set('parseFloat', parseFloat);
  builtinEnv.vars.set('isNaN', isNaN);
  builtinEnv.vars.set('isFinite', isFinite);
  builtinEnv.vars.set('Infinity', Infinity);
  builtinEnv.vars.set('NaN', NaN);
  builtinEnv.vars.set('Array', {
    isArray: Array.isArray,
    from: Array.from,
  });
  builtinEnv.vars.set('Object', {
    keys: Object.keys,
    values: Object.values,
    entries: Object.entries,
  });
  builtinEnv.vars.set('JSON', {
    stringify: JSON.stringify,
    parse: JSON.parse,
  });
  builtinEnv.vars.set('Map', Map);
  builtinEnv.vars.set('Set', Set);

  const globalEnv: Env = { vars: new Map(), parent: builtinEnv };

  const callStack: Array<{ name: string; line: number; env: Env; baseEnv: Env }> = [
    { name: '<global>', line: 1, env: globalEnv, baseEnv: builtinEnv },
  ];
  let prevVarsByFrame: Record<string, Record<string, string>> = {};

  function snapshot(line: number, event: TraceEvent, explanation: string, extra?: { returnValue?: string; error?: string }) {
    if (steps.length >= maxSteps) {
      truncated = true;
      throw new StepLimitError();
    }
    const top = callStack[callStack.length - 1];
    top.line = line;

    const stack: TraceFrame[] = [];
    let topRaw: Record<string, unknown> = {};
    let topLocals: Record<string, string> = {};
    for (let i = callStack.length - 1; i >= 0; i--) {
      const f = callStack[i];
      const { locals, raw } = collectFrameLocals(f.env, f.baseEnv);
      // Hide synthetic swap temps
      const cleanLocals: Record<string, string> = {};
      for (const [k, v] of Object.entries(locals)) {
        if (!k.startsWith('__sw')) cleanLocals[k] = v;
      }
      stack.push({ name: f.name, line: f.line, locals: cleanLocals });
      if (i === callStack.length - 1) {
        topLocals = cleanLocals;
        topRaw = raw;
      }
    }

    const frameKey = `${callStack.length}:${top.name}`;
    const prevMap = prevVarsByFrame[frameKey] ?? {};
    const vars: TraceVarDiff[] = Object.entries(topLocals).map(([name, value]) => {
      const prev = prevMap[name];
      const arrayNums = extractArrayNums(topRaw[name]);
      return {
        name,
        value,
        prev: prev !== undefined && prev !== value ? prev : undefined,
        isArray: Array.isArray(topRaw[name]),
        arrayNums,
      };
    });
    prevVarsByFrame = { ...prevVarsByFrame, [frameKey]: { ...topLocals } };

    steps.push({
      stepIndex: steps.length,
      line: Math.min(Math.max(1, line), Math.max(1, sourceLines.length)),
      event,
      func: top.name,
      explanation,
      stack,
      vars,
      stdout: stdoutLines.join('\n'),
      ...extra,
    });
  }

  function lookup(env: Env, name: string, line: number): unknown {
    let cur: Env | null = env;
    while (cur) {
      if (cur.vars.has(name)) return cur.vars.get(name);
      cur = cur.parent;
    }
    throw new TraceUserError(`ReferenceError: "${name}" is not defined at line ${line}.`, line);
  }

  function assignVar(env: Env, name: string, val: unknown, line: number): void {
    let cur: Env | null = env;
    while (cur && cur !== builtinEnv) {
      if (cur.vars.has(name)) {
        cur.vars.set(name, val);
        return;
      }
      cur = cur.parent;
    }
    throw new TraceUserError(`ReferenceError: Cannot assign to undeclared "${name}" at line ${line}.`, line);
  }

  function bindPattern(env: Env, pat: Pattern, val: unknown, line: number): void {
    if (pat.kind === 'Id') {
      env.vars.set(pat.name, val);
    } else if (pat.kind === 'ArrayPat') {
      if (!Array.isArray(val)) throw new TraceUserError(`Cannot destructure non-array value at line ${line}.`, line);
      pat.elements.forEach((el, i) => {
        if (el) bindPattern(env, el, val[i], line);
      });
    } else {
      if (!val || typeof val !== 'object') throw new TraceUserError(`Cannot destructure non-object at line ${line}.`, line);
      for (const prop of pat.props) {
        bindPattern(env, prop.target, (val as Record<string, unknown>)[prop.key], line);
      }
    }
  }

  function assignPattern(env: Env, pat: Pattern, val: unknown, line: number): void {
    if (pat.kind === 'Id') {
      assignVar(env, pat.name, val, line);
    } else if (pat.kind === 'ArrayPat') {
      if (!Array.isArray(val)) throw new TraceUserError(`Cannot destructure non-array value at line ${line}.`, line);
      pat.elements.forEach((el, i) => {
        if (el) assignPattern(env, el, val[i], line);
      });
    } else {
      if (!val || typeof val !== 'object') throw new TraceUserError(`Cannot destructure non-object at line ${line}.`, line);
      for (const prop of pat.props) {
        assignPattern(env, prop.target, (val as Record<string, unknown>)[prop.key], line);
      }
    }
  }

  function evalTpl(raw: string, env: Env, line: number): string {
    return raw.replace(/\$\{([^}]+)\}/g, (_, exprSrc: string) => {
      try {
        const subToks = tokenize(exprSrc);
        const subExpr = new Parser(subToks).parseProgram()[0];
        if (subExpr && subExpr.kind === 'Expr') {
          return stdoutText(evalExpr(subExpr.expr, env));
        }
      } catch {
        // Fallback to raw text
      }
      return `\${${exprSrc}}`;
    });
    void line;
  }

  function callValue(fn: unknown, thisArg: unknown, args: unknown[], line: number): unknown {
    if (isUserFn(fn)) {
      if (callStack.length >= maxDepth) {
        throw new TraceUserError(`Max call stack depth (${maxDepth}) exceeded at line ${line}.`, line);
      }
      const fnEnv: Env = { vars: new Map(), parent: fn.closure };
      fn.params.forEach((p, idx) => fnEnv.vars.set(p, args[idx]));
      callStack.push({ name: fn.name, line, env: fnEnv, baseEnv: fn.closure });
      snapshot(
        fn.body.line,
        'call',
        `Enter ${fn.name}(${fn.params.map((p, i) => `${p}=${formatVal(args[i])}`).join(', ')})`
      );
      try {
        execStmt(fn.body, fnEnv);
        snapshot(fn.body.line, 'return', `Return undefined from ${fn.name}()`, { returnValue: 'undefined' });
        callStack.pop();
        return undefined;
      } catch (sig) {
        if (sig instanceof ControlSignal && sig.type === 'return') {
          const retStr = formatVal(sig.value);
          snapshot(callStack[callStack.length - 1].line, 'return', `Return ${retStr} from ${fn.name}()`, {
            returnValue: retStr,
          });
          callStack.pop();
          return sig.value;
        }
        callStack.pop();
        throw sig;
      }
    }
    if (typeof fn === 'function') {
      // Allow higher-order array methods (map/filter/reduce/forEach/sort/find/some/every) to accept user functions
      const wrappedArgs = args.map((a) =>
        isUserFn(a) ? (...cbArgs: unknown[]) => callValue(a, undefined, cbArgs, line) : a
      );
      return (fn as (...a: unknown[]) => unknown).apply(thisArg, wrappedArgs);
    }
    throw new TraceUserError(`TypeError: Value is not callable at line ${line}.`, line);
  }

  function evalExpr(expr: Expr, env: Env): unknown {
    switch (expr.kind) {
      case 'Lit': return expr.value;
      case 'Tpl': return evalTpl(expr.raw, env, expr.line);
      case 'Id': return lookup(env, expr.name, expr.line);
      case 'Array': {
        const out: unknown[] = [];
        for (const el of expr.elements) {
          if ('spread' in el) {
            const v = evalExpr(el.spread, env);
            if (Array.isArray(v)) out.push(...v);
          } else {
            out.push(evalExpr(el, env));
          }
        }
        return out;
      }
      case 'Object': {
        const obj: Record<string, unknown> = {};
        for (const p of expr.props) {
          if (p.spread) {
            const v = evalExpr(p.value, env);
            if (v && typeof v === 'object') Object.assign(obj, v);
          } else {
            obj[p.key] = evalExpr(p.value, env);
          }
        }
        return obj;
      }
      case 'Fn':
        return { __userFn: true, name: expr.name, params: expr.params, body: expr.body, closure: env } as UserFn;
      case 'Unary': {
        const v = evalExpr(expr.arg, env);
        if (expr.op === '!') return !v;
        if (expr.op === '-') return -Number(v);
        if (expr.op === '+') return +Number(v);
        if (expr.op === 'typeof') return isUserFn(v) ? 'function' : typeof v;
        return v;
      }
      case 'Update': {
        const delta = expr.op === '++' ? 1 : -1;
        if (expr.arg.kind === 'Id') {
          const oldVal = Number(lookup(env, expr.arg.name, expr.line));
          const newVal = oldVal + delta;
          assignVar(env, expr.arg.name, newVal, expr.line);
          return expr.prefix ? newVal : oldVal;
        }
        if (expr.arg.kind === 'Member') {
          const obj = evalExpr(expr.arg.object, env) as Record<string | number, unknown>;
          const key = expr.arg.computed ? evalExpr(expr.arg.prop as Expr, env) : expr.arg.prop;
          const k = String(key);
          if (FORBIDDEN_PROPS.has(k)) throw new TraceUserError(`Blocked property "${k}" at line ${expr.line}.`, expr.line);
          const oldVal = Number(obj[k]);
          const newVal = oldVal + delta;
          obj[k] = newVal;
          return expr.prefix ? newVal : oldVal;
        }
        throw new TraceUserError(`Invalid update target at line ${expr.line}.`, expr.line);
      }
      case 'Binary': {
        const l = evalExpr(expr.left, env);
        const r = evalExpr(expr.right, env);
        switch (expr.op) {
          case '+': return (l as number) + (r as number);
          case '-': return Number(l) - Number(r);
          case '*': return Number(l) * Number(r);
          case '/': return Number(l) / Number(r);
          case '%': return Number(l) % Number(r);
          case '**': return Number(l) ** Number(r);
          case '===': return l === r;
          case '!==': return l !== r;
          // eslint-disable-next-line eqeqeq
          case '==': return l == r;
          // eslint-disable-next-line eqeqeq
          case '!=': return l != r;
          case '<': return (l as number) < (r as number);
          case '<=': return (l as number) <= (r as number);
          case '>': return (l as number) > (r as number);
          case '>=': return (l as number) >= (r as number);
          case 'in': return r !== null && typeof r === 'object' && String(l) in (r as object);
          default: return undefined;
        }
      }
      case 'Logical': {
        const l = evalExpr(expr.left, env);
        if (expr.op === '&&') return l ? evalExpr(expr.right, env) : l;
        if (expr.op === '||') return l ? l : evalExpr(expr.right, env);
        return l !== null && l !== undefined ? l : evalExpr(expr.right, env);
      }
      case 'Cond':
        return evalExpr(expr.test, env) ? evalExpr(expr.cons, env) : evalExpr(expr.alt, env);
      case 'Assign': {
        const r = evalExpr(expr.right, env);
        if (expr.left.kind === 'ArrayPat' || expr.left.kind === 'ObjectPat') {
          assignPattern(env, expr.left, r, expr.line);
          return r;
        }
        if (expr.left.kind === 'Id') {
          const curVal = expr.op === '=' ? r : applyCompound(expr.op, lookup(env, expr.left.name, expr.line), r);
          assignVar(env, expr.left.name, curVal, expr.line);
          return curVal;
        }
        if (expr.left.kind === 'Member') {
          const obj = evalExpr(expr.left.object, env) as Record<string | number, unknown>;
          const key = expr.left.computed ? evalExpr(expr.left.prop as Expr, env) : expr.left.prop;
          const k = String(key);
          if (FORBIDDEN_PROPS.has(k)) throw new TraceUserError(`Blocked property "${k}" at line ${expr.line}.`, expr.line);
          const curVal = expr.op === '=' ? r : applyCompound(expr.op, obj[k], r);
          obj[k] = curVal;
          return curVal;
        }
        throw new TraceUserError(`Invalid assignment target at line ${expr.line}.`, expr.line);
      }
      case 'Member': {
        const obj = evalExpr(expr.object, env);
        if (obj === null || obj === undefined) {
          throw new TraceUserError(`TypeError: Cannot read property of ${obj} at line ${expr.line}.`, expr.line);
        }
        const key = expr.computed ? evalExpr(expr.prop as Expr, env) : expr.prop;
        const k = String(key);
        if (FORBIDDEN_PROPS.has(k)) throw new TraceUserError(`Blocked property "${k}" at line ${expr.line}.`, expr.line);
        return (obj as Record<string, unknown>)[k];
      }
      case 'Call': {
        const args: unknown[] = [];
        for (const a of expr.args) {
          if ('spread' in a) {
            const v = evalExpr(a.spread, env);
            if (Array.isArray(v)) args.push(...v);
          } else {
            args.push(evalExpr(a, env));
          }
        }
        if (expr.isNew) {
          const ctor = evalExpr(expr.callee, env);
          if (ctor === Map) return new Map(args[0] as Iterable<readonly [unknown, unknown]> | undefined);
          if (ctor === Set) return new Set(args[0] as Iterable<unknown> | undefined);
          throw new TraceUserError(`"new" only supports Map and Set in the JS subset tracer (line ${expr.line}).`, expr.line);
        }
        if (expr.callee.kind === 'Member') {
          const obj = evalExpr(expr.callee.object, env);
          if (obj === null || obj === undefined) {
            throw new TraceUserError(`TypeError: Cannot call method on ${obj} at line ${expr.line}.`, expr.line);
          }
          const key = expr.callee.computed ? evalExpr(expr.callee.prop as Expr, env) : expr.callee.prop;
          const k = String(key);
          if (FORBIDDEN_PROPS.has(k)) throw new TraceUserError(`Blocked method "${k}" at line ${expr.line}.`, expr.line);
          const fn = (obj as Record<string, unknown>)[k];
          return callValue(fn, obj, args, expr.line);
        }
        const fn = evalExpr(expr.callee, env);
        return callValue(fn, undefined, args, expr.line);
      }
    }
  }

  function applyCompound(op: string, l: unknown, r: unknown): unknown {
    switch (op) {
      case '+=': return (l as number) + (r as number);
      case '-=': return Number(l) - Number(r);
      case '*=': return Number(l) * Number(r);
      case '/=': return Number(l) / Number(r);
      case '%=': return Number(l) % Number(r);
      default: return r;
    }
  }

  function lineText(line: number): string {
    return (sourceLines[line - 1] ?? '').trim() || `Line ${line}`;
  }

  function execStmt(stmt: Stmt, env: Env): void {
    switch (stmt.kind) {
      case 'Empty':
        return;
      case 'FnDecl': {
        const fnObj: UserFn = { __userFn: true, name: stmt.name, params: stmt.params, body: stmt.body, closure: env };
        env.vars.set(stmt.name, fnObj);
        return;
      }
      case 'Block': {
        const blockEnv: Env = { vars: new Map(), parent: env };
        const prevEnv = callStack[callStack.length - 1].env;
        callStack[callStack.length - 1].env = blockEnv;
        // Hoist nested function declarations
        for (const s of stmt.body) {
          if (s.kind === 'FnDecl') execStmt(s, blockEnv);
        }
        try {
          for (const s of stmt.body) {
            if (s.kind !== 'FnDecl') execStmt(s, blockEnv);
          }
        } finally {
          callStack[callStack.length - 1].env = prevEnv;
        }
        return;
      }
      case 'VarDecl':
        for (const d of stmt.decls) {
          const val = d.init ? evalExpr(d.init, env) : undefined;
          bindPattern(env, d.target, val, stmt.line);
        }
        snapshot(stmt.line, 'line', `Execute: ${lineText(stmt.line)}`);
        return;
      case 'Expr':
        evalExpr(stmt.expr, env);
        snapshot(stmt.line, 'line', `Execute: ${lineText(stmt.line)}`);
        return;
      case 'If': {
        const cond = Boolean(evalExpr(stmt.test, env));
        snapshot(stmt.line, 'line', `Condition ${cond ? 'true' : 'false'}: ${lineText(stmt.line)}`);
        if (cond) execStmt(stmt.cons, env);
        else if (stmt.alt) execStmt(stmt.alt, env);
        return;
      }
      case 'While': {
        while (true) {
          const cond = Boolean(evalExpr(stmt.test, env));
          snapshot(stmt.line, 'line', `While condition ${cond ? 'true' : 'false'}: ${lineText(stmt.line)}`);
          if (!cond) break;
          try {
            execStmt(stmt.body, env);
          } catch (sig) {
            if (sig instanceof ControlSignal && sig.type === 'break') break;
            if (sig instanceof ControlSignal && sig.type === 'continue') continue;
            throw sig;
          }
        }
        return;
      }
      case 'DoWhile': {
        do {
          try {
            execStmt(stmt.body, env);
          } catch (sig) {
            if (sig instanceof ControlSignal && sig.type === 'break') break;
            if (sig instanceof ControlSignal && sig.type === 'continue') {
              // fall through to condition check
            } else throw sig;
          }
          const cond = Boolean(evalExpr(stmt.test, env));
          snapshot(stmt.test.line, 'line', `Do-while condition ${cond ? 'true' : 'false'}`);
          if (!cond) break;
        } while (true);
        return;
      }
      case 'For': {
        const loopEnv: Env = { vars: new Map(), parent: env };
        const prevEnv = callStack[callStack.length - 1].env;
        callStack[callStack.length - 1].env = loopEnv;
        try {
          if (stmt.init) {
            if (stmt.init.kind === 'VarDecl') {
              for (const d of stmt.init.decls) {
                bindPattern(loopEnv, d.target, d.init ? evalExpr(d.init, loopEnv) : undefined, stmt.line);
              }
            } else if (stmt.init.kind === 'Expr') {
              evalExpr(stmt.init.expr, loopEnv);
            }
          }
          while (true) {
            const cond = stmt.test ? Boolean(evalExpr(stmt.test, loopEnv)) : true;
            snapshot(stmt.line, 'line', `Loop check (${cond ? 'continue' : 'exit'}): ${lineText(stmt.line)}`);
            if (!cond) break;
            try {
              execStmt(stmt.body, loopEnv);
            } catch (sig) {
              if (sig instanceof ControlSignal && sig.type === 'break') break;
              if (sig instanceof ControlSignal && sig.type === 'continue') {
                // proceed to update
              } else throw sig;
            }
            if (stmt.update) evalExpr(stmt.update, loopEnv);
          }
        } finally {
          callStack[callStack.length - 1].env = prevEnv;
        }
        return;
      }
      case 'ForOf': {
        const iterable = evalExpr(stmt.iterable, env);
        const items: unknown[] = stmt.isIn
          ? iterable && typeof iterable === 'object' ? Object.keys(iterable as object) : []
          : iterable && typeof (iterable as Iterable<unknown>)[Symbol.iterator] === 'function'
            ? Array.from(iterable as Iterable<unknown>)
            : [];
        const loopEnv: Env = { vars: new Map(), parent: env };
        const prevEnv = callStack[callStack.length - 1].env;
        callStack[callStack.length - 1].env = loopEnv;
        try {
          for (const item of items) {
            bindPattern(loopEnv, stmt.target, item, stmt.line);
            snapshot(stmt.line, 'line', `Iteration item = ${formatVal(item)}`);
            try {
              execStmt(stmt.body, loopEnv);
            } catch (sig) {
              if (sig instanceof ControlSignal && sig.type === 'break') break;
              if (sig instanceof ControlSignal && sig.type === 'continue') continue;
              throw sig;
            }
          }
        } finally {
          callStack[callStack.length - 1].env = prevEnv;
        }
        return;
      }
      case 'Return': {
        const val = stmt.arg ? evalExpr(stmt.arg, env) : undefined;
        callStack[callStack.length - 1].line = stmt.line;
        throw new ControlSignal('return', val);
      }
      case 'Break':
        throw new ControlSignal('break');
      case 'Continue':
        throw new ControlSignal('continue');
      case 'Throw':
        throw new ControlSignal('throw', evalExpr(stmt.arg, env));
      case 'Try': {
        try {
          execStmt(stmt.block, env);
        } catch (err) {
          if (err instanceof StepLimitError) throw err;
          if (stmt.handler) {
            const cEnv: Env = { vars: new Map(), parent: env };
            if (stmt.catchParam) {
              const val = err instanceof ControlSignal ? err.value : err instanceof Error ? err.message : String(err);
              cEnv.vars.set(stmt.catchParam, val);
            }
            const prevEnv = callStack[callStack.length - 1].env;
            callStack[callStack.length - 1].env = cEnv;
            try {
              execStmt(stmt.handler, cEnv);
            } finally {
              callStack[callStack.length - 1].env = prevEnv;
            }
          } else {
            throw err;
          }
        } finally {
          if (stmt.finalizer) execStmt(stmt.finalizer, env);
        }
        return;
      }
    }
  }

  // Run program (hoist top-level function declarations first)
  try {
    for (const s of ast) {
      if (s.kind === 'FnDecl') execStmt(s, globalEnv);
    }
    for (const s of ast) {
      if (s.kind !== 'FnDecl') execStmt(s, globalEnv);
    }
  } catch (err) {
    if (err instanceof StepLimitError) {
      truncated = true;
    } else if (err instanceof TraceUserError) {
      fatalError = err.message;
      steps.push({
        stepIndex: steps.length,
        line: err.line,
        event: 'exception',
        func: callStack[callStack.length - 1]?.name ?? '<global>',
        explanation: err.message,
        stack: callStack.slice().reverse().map((f) => ({ name: f.name, line: f.line, locals: {} })),
        vars: [],
        stdout: stdoutLines.join('\n'),
        error: err.message,
      });
    } else if (err instanceof ControlSignal && err.type === 'throw') {
      fatalError = `Uncaught exception: ${formatVal(err.value)}`;
      steps.push({
        stepIndex: steps.length,
        line: callStack[callStack.length - 1]?.line ?? 1,
        event: 'exception',
        func: callStack[callStack.length - 1]?.name ?? '<global>',
        explanation: fatalError,
        stack: callStack.slice().reverse().map((f) => ({ name: f.name, line: f.line, locals: {} })),
        vars: [],
        stdout: stdoutLines.join('\n'),
        error: fatalError,
      });
    } else {
      fatalError = err instanceof Error ? err.message : String(err);
    }
  }

  void handleDestructAssign;

  return {
    ok: !fatalError,
    language: 'javascript',
    steps,
    stdout: stdoutLines.join('\n'),
    error: fatalError,
    truncated,
    runtimeLabel: 'Isolated JS AST Tracer (no eval)',
    durationMs: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
  };
}
