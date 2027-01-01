import type { Language, Problem, RunOutput, TestCaseResult } from '../../shared/types';

function formatValue(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

/**
 * Executes JavaScript inside a disposable Blob Web Worker with a hard timeout
 * so infinite loops never freeze the interview room UI.
 * When a Problem with testCases is provided, also grades every test case!
 */
export async function runCodeLocally(
  language: Language,
  code: string,
  ranBy: string,
  problem?: Problem
): Promise<RunOutput> {
  const ranAt = new Date().toISOString();

  if (language === 'javascript') {
    const runTests = Boolean(problem && problem.testCases.length > 0);
    return new Promise((resolve) => {
      const workerCode = `
        function deepEqual(a, b, mode) {
          if (mode === 'unordered_array' && Array.isArray(a) && Array.isArray(b)) {
            if (a.length !== b.length) return false;
            const sa = [...a].sort((x, y) => x - y);
            const sb = [...b].sort((x, y) => x - y);
            return sa.every((v, i) => v === sb[i]);
          }
          try {
            return JSON.stringify(a) === JSON.stringify(b);
          } catch {
            return Object.is(a, b);
          }
        }

        function clone(v) {
          try { return JSON.parse(JSON.stringify(v)); } catch { return v; }
        }

        function safeStr(v) {
          if (v === undefined) return 'undefined';
          if (v === null) return 'null';
          if (typeof v === 'string') return JSON.stringify(v);
          try { return JSON.stringify(v); } catch { return String(v); }
        }

        self.onmessage = function(e) {
          const { code, entryFunction, testCases } = e.data;
          const logs = [];
          const errs = [];
          const fakeConsole = {
            log: (...args) => logs.push(args.map(a => {
              if (typeof a === 'string') return a;
              try { return JSON.stringify(a); } catch { return String(a); }
            }).join(' ')),
            warn: (...args) => logs.push('[warn] ' + args.map(String).join(' ')),
            error: (...args) => errs.push(args.map(String).join(' ')),
          };

          const t0 = performance.now();
          let tests = undefined;
          let passedCount = 0;
          let totalCount = 0;

          try {
            // Execute user code once to capture console output
            const fn = new Function('console', code);
            fn(fakeConsole);

            // If structured test cases are provided, grade the target symbol
            if (entryFunction && Array.isArray(testCases) && testCases.length > 0) {
              const extract = new Function(
                'console',
                code + '\\n;return (typeof ' + entryFunction + ' !== "undefined") ? ' + entryFunction + ' : null;'
              );
              const silentConsole = { log: () => {}, warn: () => {}, error: () => {} };
              const target = extract(silentConsole);
              tests = [];
              totalCount = testCases.length;

              if (!target) {
                for (const tc of testCases) {
                  tests.push({
                    label: tc.label,
                    passed: false,
                    argsText: tc.args.map(safeStr).join(', '),
                    expectedText: safeStr(tc.expected),
                    actualText: 'missing',
                    durationMs: 0,
                    error: 'Function or class "' + entryFunction + '" was not found.',
                  });
                }
              } else {
                for (const tc of testCases) {
                  const ts = performance.now();
                  try {
                    let actual;
                    if (entryFunction === 'LRUCache') {
                      const [cap, ops] = tc.args;
                      const inst = new target(cap);
                      actual = ops.map(([op, k, v]) => {
                        if (op === 'put') { inst.put(k, v); return null; }
                        return inst.get(k);
                      });
                    } else {
                      actual = target(...clone(tc.args));
                    }
                    const passed = deepEqual(actual, tc.expected, tc.compareMode);
                    if (passed) passedCount++;
                    tests.push({
                      label: tc.label,
                      passed,
                      argsText: tc.args.map(safeStr).join(', '),
                      expectedText: safeStr(tc.expected),
                      actualText: safeStr(actual),
                      durationMs: Math.round((performance.now() - ts) * 100) / 100,
                    });
                  } catch (caseErr) {
                    tests.push({
                      label: tc.label,
                      passed: false,
                      argsText: tc.args.map(safeStr).join(', '),
                      expectedText: safeStr(tc.expected),
                      actualText: 'error',
                      durationMs: Math.round((performance.now() - ts) * 100) / 100,
                      error: caseErr && caseErr.message ? caseErr.message : String(caseErr),
                    });
                  }
                }
              }
            }

            const allOk = !tests || passedCount === totalCount;
            self.postMessage({
              ok: allOk && errs.length === 0,
              stdout: logs.join('\\n'),
              stderr: errs.join('\\n'),
              durationMs: performance.now() - t0,
              tests,
              passedCount,
              totalCount,
            });
          } catch (err) {
            self.postMessage({
              ok: false,
              stdout: logs.join('\\n'),
              stderr: err && err.stack ? err.stack : String(err),
              durationMs: performance.now() - t0,
            });
          }
        };
      `;

      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);

      const timer = window.setTimeout(() => {
        worker.terminate();
        URL.revokeObjectURL(url);
        resolve({
          language,
          stdout: '',
          stderr: 'Execution timed out after 2000 ms (possible infinite loop).',
          durationMs: 2000,
          ranBy,
          ranAt,
          status: 'error',
        });
      }, 2000);

      worker.onmessage = (event) => {
        window.clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        const { ok, stdout, stderr, durationMs, tests, passedCount, totalCount } = event.data as {
          ok: boolean;
          stdout: string;
          stderr: string;
          durationMs: number;
          tests?: TestCaseResult[];
          passedCount?: number;
          totalCount?: number;
        };
        resolve({
          language,
          stdout: stdout || (tests ? '' : ok ? '(no console output)' : ''),
          stderr: stderr || '',
          durationMs: Math.round(durationMs * 100) / 100,
          ranBy,
          ranAt,
          status: ok ? 'ok' : 'error',
          tests,
          passedCount,
          totalCount,
        });
      };

      worker.onerror = (err) => {
        window.clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        resolve({
          language,
          stdout: '',
          stderr: formatValue(err.message || 'Worker execution error'),
          durationMs: 0,
          ranBy,
          ranAt,
          status: 'error',
        });
      };

      worker.postMessage({
        code,
        entryFunction: runTests ? problem?.entryFunction : undefined,
        testCases: runTests ? problem?.testCases : undefined,
      });
    });
  }

  // Static syntax & structure check for Java/Python (no unsafe server eval!)
  const issues: string[] = [];
  const pairs: Array<[string, string]> = [
    ['(', ')'],
    ['{', '}'],
    ['[', ']'],
  ];
  for (const [open, close] of pairs) {
    const oCount = code.split(open).length - 1;
    const cCount = code.split(close).length - 1;
    if (oCount !== cCount) {
      issues.push(`Unbalanced '${open}${close}' (${oCount} open, ${cCount} close)`);
    }
  }

  const lines = code.trim().split('\n').length;
  const hasMap = /HashMap|Map<|dict\b|set\b|OrderedDict|PriorityQueue|heapq/.test(code);
  const loopCount = (code.match(/\b(for|while)\b/g) ?? []).length;

  const summary = [
    `[Basic ${language === 'java' ? 'Java' : 'Python'} Structure Check]`,
    `Lines: ${lines}  •  Loops: ${loopCount}  •  HashMap / Queue / Set: ${hasMap ? 'Yes' : 'Not yet'}`,
    issues.length === 0
      ? 'Delimiters ((), {}, []) are balanced.'
      : `Delimiter issues found:\n- ${issues.join('\n- ')}`,
    '',
    'Note: This is a basic bracket & structure check only — it does NOT compile or validate full Java syntax.',
    'Switch to "JavaScript (Live Run)" or "Python 3 (Live Run)" for live automated test-case grading.',
  ].join('\n');

  return {
    language,
    stdout: summary,
    stderr: issues.length > 0 ? issues.join('\n') : '',
    durationMs: 0,
    ranBy,
    ranAt,
    status: issues.length > 0 ? 'error' : 'info',
  };
}
