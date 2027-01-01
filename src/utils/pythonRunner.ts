import type { Problem, RunOutput, TestCaseResult } from '../../shared/types';
import type { TraceFrame, TraceResult, TraceStep, TraceVarDiff } from '../visualizer/codeTracer';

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

/**
 * Traces real CPython 3 execution line-by-line inside browser Pyodide WASM
 * using sys.settrace (isolated client-side sandbox, zero backend execution).
 */
export async function tracePythonInBrowser(
  code: string,
  maxSteps = 300
): Promise<TraceResult> {
  const t0 = performance.now();
  const cappedSteps = Math.min(Math.max(maxSteps, 10), 600);

  try {
    const pyodide = await getPyodide();
    const execStart = performance.now();

    pyodide.globals.set('_cp_tr_code', code);
    pyodide.globals.set('_cp_tr_max', cappedSteps);

    const harness = `
import io, json, sys, types

class _CpTraceLimit(Exception):
    pass

_cp_tr_out = io.StringIO()
_cp_tr_old_out = sys.stdout
_cp_tr_steps = []
_cp_tr_trunc = False
_cp_tr_err = None
_cp_tr_prev = {}
_cp_tr_lines = _cp_tr_code.splitlines()

def _cp_tr_fmt(v, depth=0):
    try:
        if isinstance(v, (int, float, bool)) or v is None:
            return repr(v)
        if isinstance(v, str):
            return repr(v) if len(v) <= 60 else repr(v[:57] + "...")
        if depth >= 2:
            if isinstance(v, (list, tuple, set, dict)):
                return f"{type(v).__name__}({len(v)})"
            return repr(v)[:40]
        if isinstance(v, list):
            parts = [_cp_tr_fmt(x, depth + 1) for x in v[:20]]
            if len(v) > 20:
                parts.append(f"+{len(v) - 20}")
            return "[" + ", ".join(parts) + "]"
        if isinstance(v, tuple):
            parts = [_cp_tr_fmt(x, depth + 1) for x in v[:20]]
            return "(" + ", ".join(parts) + ")"
        if isinstance(v, set):
            parts = [_cp_tr_fmt(x, depth + 1) for x in list(v)[:12]]
            return "{" + ", ".join(parts) + "}"
        if isinstance(v, dict):
            parts = [f"{_cp_tr_fmt(k, depth+1)}: {_cp_tr_fmt(val, depth+1)}" for k, val in list(v.items())[:12]]
            if len(v) > 12:
                parts.append("...")
            return "{" + ", ".join(parts) + "}"
        return repr(v)[:80]
    except Exception:
        return "<unprintable>"

def _cp_tr_nums(v):
    if isinstance(v, (list, tuple)) and 0 < len(v) <= 20:
        out = []
        for x in v:
            if isinstance(x, bool) or not isinstance(x, (int, float)):
                return None
            if x != x or x == float("inf") or x == float("-inf"):
                return None
            out.append(float(x) if isinstance(x, float) else int(x))
        return out
    return None

def _cp_tr_locals(frame):
    out = {}
    nums = {}
    for k, v in frame.f_locals.items():
        if k.startswith("_") or k.startswith("__"):
            continue
        if isinstance(v, (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, type)):
            continue
        out[k] = _cp_tr_fmt(v)
        arr_n = _cp_tr_nums(v)
        if arr_n is not None:
            nums[k] = arr_n
    return out, nums

def _cp_tr_stack(frame):
    frames = []
    cur = frame
    while cur is not None:
        if cur.f_code.co_filename == "<user_code>":
            loc, _ = _cp_tr_locals(cur)
            name = "<global>" if cur.f_code.co_name == "<module>" else cur.f_code.co_name
            frames.append({"name": name, "line": cur.f_lineno, "locals": loc})
        cur = cur.f_back
    return frames

def _cp_tr_hook(frame, event, arg):
    global _cp_tr_trunc
    if frame.f_code.co_filename != "<user_code>":
        return None
    if len(_cp_tr_steps) >= _cp_tr_max:
        _cp_tr_trunc = True
        raise _CpTraceLimit()
    func = "<global>" if frame.f_code.co_name == "<module>" else frame.f_code.co_name
    line = max(1, frame.f_lineno)
    src_line = _cp_tr_lines[line - 1].strip() if 0 <= line - 1 < len(_cp_tr_lines) else f"Line {line}"
    loc, nums = _cp_tr_locals(frame)
    stack = _cp_tr_stack(frame)
    frame_key = f"{len(stack)}:{func}"
    prev_map = _cp_tr_prev.get(frame_key, {})
    vars_list = []
    for k, val in loc.items():
        entry = {"name": k, "value": val}
        if k in prev_map and prev_map[k] != val:
            entry["prev"] = prev_map[k]
        if k in nums:
            entry["isArray"] = True
            entry["arrayNums"] = nums[k]
        vars_list.append(entry)
    _cp_tr_prev[frame_key] = dict(loc)

    ev = event
    extra = {}
    if event == "call":
        expl = f"Enter {func}()"
    elif event == "return":
        ret_s = _cp_tr_fmt(arg)
        expl = f"Return {ret_s} from {func}()"
        extra["returnValue"] = ret_s
    elif event == "exception":
        exc_type, exc_val, _ = arg
        if exc_type is _CpTraceLimit:
            return None
        err_s = f"{exc_type.__name__}: {exc_val}"
        expl = err_s
        extra["error"] = err_s
    else:
        ev = "line"
        expl = f"Execute: {src_line}"

    step = {
        "stepIndex": len(_cp_tr_steps),
        "line": line,
        "event": ev,
        "func": func,
        "explanation": expl,
        "stack": stack,
        "vars": vars_list,
        "stdout": _cp_tr_out.getvalue(),
    }
    step.update(extra)
    _cp_tr_steps.append(step)
    return _cp_tr_hook

_cp_ns = {"__name__": "__main__"}
try:
    _cp_compiled = compile(_cp_tr_code, "<user_code>", "exec")
    sys.stdout = _cp_tr_out
    sys.settrace(_cp_tr_hook)
    exec(_cp_compiled, _cp_ns)
except _CpTraceLimit:
    _cp_tr_trunc = True
except SyntaxError as e:
    _cp_tr_err = f"SyntaxError (line {e.lineno or 1}): {e.msg}"
    _cp_tr_steps.append({
        "stepIndex": len(_cp_tr_steps),
        "line": int(e.lineno or 1),
        "event": "exception",
        "func": "<parse>",
        "explanation": _cp_tr_err,
        "stack": [{"name": "<global>", "line": int(e.lineno or 1), "locals": {}}],
        "vars": [],
        "stdout": _cp_tr_out.getvalue(),
        "error": _cp_tr_err,
    })
except Exception as e:
    _cp_tr_err = f"{type(e).__name__}: {e}"
finally:
    sys.settrace(None)
    sys.stdout = _cp_tr_old_out

json.dumps({
    "ok": _cp_tr_err is None,
    "steps": _cp_tr_steps,
    "stdout": _cp_tr_out.getvalue(),
    "error": _cp_tr_err,
    "truncated": _cp_tr_trunc,
})
`;

    try {
      const rawJson = String(await pyodide.runPythonAsync(harness));
      const parsed = JSON.parse(rawJson) as {
        ok: boolean;
        steps: Array<{
          stepIndex: number;
          line: number;
          event: TraceStep['event'];
          func: string;
          explanation: string;
          stack: TraceFrame[];
          vars: TraceVarDiff[];
          stdout: string;
          returnValue?: string;
          error?: string;
        }>;
        stdout: string;
        error: string | null;
        truncated: boolean;
      };
      return {
        ok: parsed.ok,
        language: 'python',
        steps: parsed.steps,
        stdout: parsed.stdout,
        error: parsed.error ?? undefined,
        truncated: parsed.truncated,
        runtimeLabel: 'Pyodide WASM (CPython sys.settrace)',
        durationMs: Math.round(performance.now() - execStart),
      };
    } finally {
      pyodide.globals.delete('_cp_tr_code');
      pyodide.globals.delete('_cp_tr_max');
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to trace Python 3 in browser.';
    return {
      ok: false,
      language: 'python',
      steps: [
        {
          stepIndex: 0,
          line: 1,
          event: 'exception',
          func: '<runtime>',
          explanation: message,
          stack: [{ name: '<global>', line: 1, locals: {} }],
          vars: [],
          stdout: '',
          error: message,
        },
      ],
      stdout: '',
      error: message,
      runtimeLabel: 'Pyodide WASM (CPython sys.settrace)',
      durationMs: Math.round(performance.now() - t0),
    };
  }
}
