import type { Problem, RunOutput, TestCaseResult } from '../../shared/types';

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (key: string, val: unknown) => void;
    get: (key: string) => unknown;
    delete: (key: string) => void;
  };
}

let pyodidePromise: Promise<PyodideInstance> | null = null;
const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

function loadPyodideScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Pyodide requires a browser environment.'));
  }
  if ((window as unknown as { loadPyodide?: unknown }).loadPyodide) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${PYODIDE_CDN}pyodide.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Could not load Python 3 (Pyodide) from jsDelivr CDN.'));
    document.head.appendChild(script);
  });
}

async function getPyodide(): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      await loadPyodideScript();
      const loader = (
        window as unknown as {
          loadPyodide: (opts: { indexURL: string }) => Promise<PyodideInstance>;
        }
      ).loadPyodide;
      return loader({ indexURL: PYODIDE_CDN });
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

export function isPyodideLoaded(): boolean {
  return pyodidePromise !== null;
}

/**
 * Matches Python starter/reference naming conventions from JS entryFunction.
 * E.g. twoSum -> two_sum, isValidBST -> is_valid_bst, lengthOfLIS -> length_of_lis
 */
function toSnakeCase(name: string): string {
  return name
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();
}

/**
 * Executes real CPython 3 inside the browser via Pyodide WebAssembly ($0, no API key).
 * Captures real stdout/stderr and runs structured test cases when available.
 */
export async function runPythonInBrowser(
  code: string,
  ranBy: string,
  problem?: Problem
): Promise<RunOutput> {
  const ranAt = new Date().toISOString();
  const t0 = performance.now();

  try {
    const hadLoaded = pyodidePromise !== null;
    const pyodide = await getPyodide();
    const runtimeLoadMs = hadLoaded ? 0 : Math.round(performance.now() - t0);
    const execStart = performance.now();
    const pyFuncName = problem?.entryFunction ? toSnakeCase(problem.entryFunction) : '';
    const testCasesJson = problem?.testCases?.length ? JSON.stringify(problem.testCases) : '[]';
    const isLru = problem?.entryFunction === 'LRUCache';

    pyodide.globals.set('_cp_user_code', code);
    pyodide.globals.set('_cp_entry_js', problem?.entryFunction ?? '');
    pyodide.globals.set('_cp_entry_py', pyFuncName);
    pyodide.globals.set('_cp_is_lru', isLru);
    pyodide.globals.set('_cp_cases_json', testCasesJson);

    const harness = `
import io, json, sys, time, traceback

_cp_out = io.StringIO()
_cp_err = io.StringIO()
_cp_old_out, _cp_old_err = sys.stdout, sys.stderr
_cp_ns = {"__name__": "__main__"}
_cp_tests = []
_cp_passed = 0
_cp_total = 0
_cp_exec_error = ""

def _cp_deep_eq(a, b, mode):
    if mode == "unordered_array" and isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return False
        try:
            return sorted(a) == sorted(b)
        except Exception:
            return sorted(map(str, a)) == sorted(map(str, b))
    try:
        return json.dumps(a) == json.dumps(b)
    except Exception:
        return a == b

def _cp_safe_str(v):
    try:
        return json.dumps(v)
    except Exception:
        return str(v)

try:
    sys.stdout = _cp_out
    sys.stderr = _cp_err
    exec(_cp_user_code, _cp_ns)
except Exception:
    _cp_exec_error = traceback.format_exc()
finally:
    sys.stdout = _cp_old_out
    sys.stderr = _cp_old_err

_cp_cases = json.loads(_cp_cases_json)
if _cp_exec_error == "" and len(_cp_cases) > 0 and (_cp_entry_py or _cp_entry_js):
    _cp_total = len(_cp_cases)
    _cp_target = _cp_ns.get(_cp_entry_py) or _cp_ns.get(_cp_entry_js)
    if _cp_target is None:
        for _tc in _cp_cases:
            _cp_tests.append({
                "label": _tc.get("label", "Test"),
                "passed": False,
                "argsText": ", ".join(_cp_safe_str(a) for a in _tc.get("args", [])),
                "expectedText": _cp_safe_str(_tc.get("expected")),
                "actualText": "missing",
                "durationMs": 0,
                "error": f'Function or class "{_cp_entry_py}" not found.'
            })
    else:
        for _tc in _cp_cases:
            _ts = time.perf_counter()
            try:
                _args = json.loads(json.dumps(_tc.get("args", [])))
                if _cp_is_lru:
                    _cap, _ops = _args[0], _args[1]
                    _inst = _cp_target(_cap)
                    _actual = []
                    for _op in _ops:
                        if _op[0] == "put":
                            _inst.put(_op[1], _op[2])
                            _actual.append(None)
                        else:
                            _actual.append(_inst.get(_op[1]))
                else:
                    _actual = _cp_target(*_args)
                _ok = _cp_deep_eq(_actual, _tc.get("expected"), _tc.get("compareMode"))
                if _ok:
                    _cp_passed += 1
                _cp_tests.append({
                    "label": _tc.get("label", "Test"),
                    "passed": _ok,
                    "argsText": ", ".join(_cp_safe_str(a) for a in _tc.get("args", [])),
                    "expectedText": _cp_safe_str(_tc.get("expected")),
                    "actualText": _cp_safe_str(_actual),
                    "durationMs": round((time.perf_counter() - _ts) * 1000, 2)
                })
            except Exception as _ce:
                _cp_tests.append({
                    "label": _tc.get("label", "Test"),
                    "passed": False,
                    "argsText": ", ".join(_cp_safe_str(a) for a in _tc.get("args", [])),
                    "expectedText": _cp_safe_str(_tc.get("expected")),
                    "actualText": "error",
                    "durationMs": round((time.perf_counter() - _ts) * 1000, 2),
                    "error": str(_ce)
                })

json.dumps({
    "stdout": _cp_out.getvalue(),
    "stderr": (_cp_err.getvalue() + ("\\n" if _cp_err.getvalue() and _cp_exec_error else "") + _cp_exec_error).strip(),
    "tests": _cp_tests if _cp_total > 0 else None,
    "passedCount": _cp_passed,
    "totalCount": _cp_total
})
`;

    const rawJson = String(await pyodide.runPythonAsync(harness));
    const parsed = JSON.parse(rawJson) as {
      stdout: string;
      stderr: string;
      tests: TestCaseResult[] | null;
      passedCount: number;
      totalCount: number;
    };

    const durationMs = Math.round((performance.now() - execStart) * 100) / 100;
    const startupNote =
      runtimeLoadMs > 0 ? `[Python 3 runtime initialized in ${runtimeLoadMs}ms]\n` : '';
    const allOk =
      !parsed.stderr &&
      (!parsed.tests || parsed.passedCount === parsed.totalCount);

    return {
      language: 'python',
      stdout:
        startupNote +
        (parsed.stdout.trim() ||
          (parsed.tests ? '' : allOk ? '(no console output)' : '')),
      stderr: parsed.stderr || '',
      durationMs,
      ranBy,
      ranAt,
      status: allOk ? 'ok' : 'error',
      tests: parsed.tests ?? undefined,
      passedCount: parsed.totalCount > 0 ? parsed.passedCount : undefined,
      totalCount: parsed.totalCount > 0 ? parsed.totalCount : undefined,
    };
  } catch (err) {
    return {
      language: 'python',
      stdout: '',
      stderr:
        err instanceof Error
          ? err.message
          : 'Failed to run Python 3 in browser.',
      durationMs: Math.round((performance.now() - t0) * 100) / 100,
      ranBy,
      ranAt,
      status: 'error',
    };
  }
}
