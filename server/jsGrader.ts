import { spawn } from 'node:child_process';
import type { Problem, RunOutput, TestCaseResult } from '../shared/types.js';

/**
 * Evaluates a frozen JavaScript submission in an isolated short-lived Node subprocess
 * using node:vm with stripped env, zero fs/net/require globals, and a hard timeout.
 * NEVER runs untrusted candidate code inside the main server process!
 */
export async function gradeJavaScriptSubmission(
  code: string,
  problem: Problem,
  timeoutMs = 2500
): Promise<RunOutput> {
  const ranAt = new Date().toISOString();
  const cases = problem.testCases ?? [];
  if (!code || !code.trim()) {
    return {
      language: 'javascript',
      status: 'error',
      stdout: '',
      stderr: 'Empty submission.',
      durationMs: 0,
      ranBy: 'Server Grader',
      ranAt,
      tests: [],
      passedCount: 0,
      totalCount: cases.length,
    };
  }

  const payload = JSON.stringify({
    code,
    entryFunction: problem.entryFunction ?? '',
    testCases: cases,
  });

  const runnerScript = `
const vm = require('node:vm');
const chunks = [];
process.stdin.on('data', (c) => chunks.push(c));
process.stdin.on('end', () => {
  const t0 = Date.now();
  try {
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const logs = [];
    const sandbox = Object.create(null);
    sandbox.console = Object.freeze({
      log: (...args) => logs.push(args.map((a) => {
        try { return typeof a === 'string' ? a : JSON.stringify(a); } catch { return String(a); }
      }).join(' ')),
      warn: () => {},
      error: () => {},
    });
    sandbox.Math = Math;
    sandbox.Array = Array;
    sandbox.Object = Object;
    sandbox.Map = Map;
    sandbox.Set = Set;
    sandbox.Number = Number;
    sandbox.String = String;
    sandbox.Boolean = Boolean;
    sandbox.JSON = JSON;
    sandbox.parseInt = parseInt;
    sandbox.parseFloat = parseFloat;
    sandbox.isNaN = isNaN;
    sandbox.isFinite = isFinite;
    sandbox.Infinity = Infinity;
    sandbox.NaN = NaN;
    const ctx = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
    vm.runInContext(input.code, ctx, { timeout: 1200 });

    const deepEqual = (a, b, mode) => {
      if (mode === 'unordered_array' && Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) return false;
        const sa = [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
        const sb = [...b].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
        return JSON.stringify(sa) === JSON.stringify(sb);
      }
      if (mode === 'nested_unordered' && Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) return false;
        const norm = (arr) => arr.map((item) => Array.isArray(item) ? [...item].sort((x, y) => String(x).localeCompare(String(y))) : item)
          .map((item) => JSON.stringify(item)).sort();
        return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
      }
      return JSON.stringify(a) === JSON.stringify(b);
    };

    const fmt = (v) => {
      if (typeof v === 'string') return v;
      if (v === undefined) return 'undefined';
      if (v === null) return 'null';
      try { return JSON.stringify(v); } catch { return String(v); }
    };

    const entry = input.entryFunction;
    const isLru = entry === 'LRUCache';
    const results = [];
    let passedCount = 0;

    for (const tc of input.testCases) {
      const tcStart = Date.now();
      try {
        let actual;
        if (isLru) {
          const LruCls = vm.runInContext('typeof LRUCache === "function" ? LRUCache : null', ctx, { timeout: 200 });
          if (!LruCls) throw new Error('Class LRUCache is not defined.');
          const [ops, argsList] = tc.args;
          const out = [];
          let obj = null;
          for (let i = 0; i < ops.length; i++) {
            const op = ops[i];
            const a = argsList[i];
            if (op === 'LRUCache') { obj = new LruCls(...a); out.push(null); }
            else if (op === 'put') { obj.put(...a); out.push(null); }
            else if (op === 'get') { out.push(obj.get(...a)); }
          }
          actual = out;
        } else {
          const fn = entry ? vm.runInContext('typeof ' + entry + ' === "function" ? ' + entry + ' : null', ctx, { timeout: 200 }) : null;
          if (!fn) throw new Error('Function ' + entry + ' is not defined.');
          const clonedArgs = JSON.parse(JSON.stringify(tc.args));
          actual = fn(...clonedArgs);
        }
        const ok = deepEqual(actual, tc.expected, tc.compareMode);
        if (ok) passedCount++;
        results.push({
          label: tc.label,
          passed: ok,
          argsText: fmt(tc.args),
          expectedText: fmt(tc.expected),
          actualText: fmt(actual),
          durationMs: Date.now() - tcStart,
        });
      } catch (e) {
        results.push({
          label: tc.label,
          passed: false,
          argsText: fmt(tc.args),
          expectedText: fmt(tc.expected),
          actualText: 'Error',
          durationMs: Date.now() - tcStart,
          error: e && e.message ? String(e.message) : String(e),
        });
      }
    }

    process.stdout.write(JSON.stringify({
      ok: true,
      stdout: logs.join('\\n'),
      stderr: '',
      durationMs: Date.now() - t0,
      tests: results,
      passedCount,
      totalCount: input.testCases.length,
    }));
  } catch (e) {
    process.stdout.write(JSON.stringify({
      ok: false,
      stdout: '',
      stderr: e && e.message ? String(e.message) : String(e),
      durationMs: Date.now() - t0,
      tests: [],
      passedCount: 0,
      totalCount: 0,
    }));
  }
});
`;

  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--max-old-space-size=64', '-e', runnerScript], {
      env: {},
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      resolve({
        language: 'javascript',
        status: 'error',
        stdout: '',
        stderr: 'Time Limit Exceeded during server-side grading.',
        durationMs: timeoutMs,
        ranBy: 'Server Grader',
        ranAt,
        tests: [],
        passedCount: 0,
        totalCount: cases.length,
      });
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      if (out.length < 200_000) out += d.toString();
    });
    child.stderr.on('data', (d) => {
      if (err.length < 20_000) err += d.toString();
    });
    child.on('close', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(out) as {
          ok: boolean;
          stdout: string;
          stderr: string;
          durationMs: number;
          tests: TestCaseResult[];
          passedCount: number;
          totalCount: number;
        };
        resolve({
          language: 'javascript',
          status: parsed.ok && parsed.passedCount === parsed.totalCount ? 'ok' : 'error',
          stdout: parsed.stdout,
          stderr: parsed.stderr,
          durationMs: parsed.durationMs,
          ranBy: 'Server Grader',
          ranAt,
          tests: parsed.tests,
          passedCount: parsed.passedCount,
          totalCount: parsed.totalCount || cases.length,
        });
      } catch {
        resolve({
          language: 'javascript',
          status: 'error',
          stdout: '',
          stderr: err || 'Grading subprocess failed unexpectedly.',
          durationMs: 0,
          ranBy: 'Server Grader',
          ranAt,
          tests: [],
          passedCount: 0,
          totalCount: cases.length,
        });
      }
    });

    child.stdin.write(payload);
    child.stdin.end();
  });
}
