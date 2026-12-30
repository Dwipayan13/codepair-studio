import type { Language, RunOutput } from '../../shared/types';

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
 */
export async function runCodeLocally(
  language: Language,
  code: string,
  ranBy: string
): Promise<RunOutput> {
  const ranAt = new Date().toISOString();

  if (language === 'javascript') {
    return new Promise((resolve) => {
      const workerCode = `
        self.onmessage = function(e) {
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
          try {
            const fn = new Function('console', e.data);
            const result = fn(fakeConsole);
            if (result !== undefined) logs.push('=> ' + (typeof result === 'string' ? result : JSON.stringify(result)));
            self.postMessage({ ok: true, stdout: logs.join('\\n'), stderr: errs.join('\\n'), durationMs: performance.now() - t0 });
          } catch (err) {
            self.postMessage({ ok: false, stdout: logs.join('\\n'), stderr: err && err.stack ? err.stack : String(err), durationMs: performance.now() - t0 });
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
        const { ok, stdout, stderr, durationMs } = event.data;
        resolve({
          language,
          stdout: stdout || (ok ? '(no console output)' : ''),
          stderr: stderr || '',
          durationMs: Math.round(durationMs * 100) / 100,
          ranBy,
          ranAt,
          status: ok ? 'ok' : 'error',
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

      worker.postMessage(code);
    });
  }

  // Static safety & structure check for Java/Python (no unsafe server eval!)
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
    `[${language.toUpperCase()} Syntax & Structure Check]`,
    `Lines: ${lines}  •  Loops: ${loopCount}  •  HashMap / Queue / Set: ${hasMap ? 'Yes' : 'Not yet'}`,
    issues.length === 0
      ? 'Brackets & delimiters look balanced.'
      : `Issues found:\n- ${issues.join('\n- ')}`,
    '',
    `Tip: ${language === 'java' ? 'Java' : 'Python'} runs as a static check here (no unsafe remote code execution).`,
    'Switch the language dropdown to "JavaScript (Live Run)" to execute code live in your browser.',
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
