import type { Language } from '../shared/types.js';

export type ExecutionVerdict =
  | 'Accepted'
  | 'Wrong Answer'
  | 'Compilation Error'
  | 'Runtime Error'
  | 'Time Limit Exceeded'
  | 'Memory Limit Exceeded'
  | 'Execution Service Unavailable';

export interface RemoteExecutionResult {
  configured: boolean;
  provider: string | null;
  verdict: ExecutionVerdict;
  stdout: string;
  stderr: string;
  durationMs: number;
  message?: string;
}

const PISTON_RUNTIMES: Record<string, { language: string; version: string }> = {
  javascript: { language: 'javascript', version: '*' },
  typescript: { language: 'typescript', version: '*' },
  python: { language: 'python', version: '*' },
  java: { language: 'java', version: '*' },
  c: { language: 'c', version: '*' },
  cpp: { language: 'c++', version: '*' },
  go: { language: 'go', version: '*' },
  rust: { language: 'rust', version: '*' },
};

const JUDGE0_IDS: Record<string, number> = {
  javascript: 63,
  typescript: 74,
  python: 71,
  java: 62,
  c: 50,
  cpp: 54,
  go: 60,
  rust: 73,
};

const JDOODLE_LANGS: Record<string, { language: string; versionIndex: string }> = {
  javascript: { language: 'nodejs', versionIndex: '4' },
  python: { language: 'python3', versionIndex: '4' },
  java: { language: 'java', versionIndex: '4' },
  c: { language: 'c', versionIndex: '5' },
  cpp: { language: 'cpp17', versionIndex: '1' },
  go: { language: 'go', versionIndex: '4' },
  rust: { language: 'rust', versionIndex: '4' },
};

export function getExecutionStatus(): {
  configured: boolean;
  provider: string | null;
  remoteLanguages: string[];
} {
  const provider = (process.env.EXECUTION_PROVIDER ?? '').trim().toLowerCase();
  const url = (process.env.EXECUTION_API_URL ?? '').trim();
  const apiKey = (process.env.EXECUTION_API_KEY ?? '').trim();
  const configured =
    provider === 'jdoodle'
      ? Boolean(apiKey.includes(':'))
      : Boolean((provider === 'piston' || provider === 'judge0') && url);
  return {
    configured,
    provider: configured ? provider : null,
    remoteLanguages: Object.keys(PISTON_RUNTIMES),
  };
}

/**
 * Proxies non-JS code execution to a configured, isolated external runner
 * (Piston, Judge0, or JDoodle). Never executes untrusted code on the main app server.
 */
export async function executeRemotely(input: {
  language: Language;
  code: string;
  stdin?: string;
}): Promise<RemoteExecutionResult> {
  const provider = (process.env.EXECUTION_PROVIDER ?? '').trim().toLowerCase();
  const baseUrl = (process.env.EXECUTION_API_URL ?? '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.EXECUTION_API_KEY ?? '').trim();

  const isJdoodle = provider === 'jdoodle' && apiKey.includes(':');
  const isHttpRunner = (provider === 'piston' || provider === 'judge0') && Boolean(baseUrl);

  if (!isJdoodle && !isHttpRunner) {
    return {
      configured: false,
      provider: null,
      verdict: 'Execution Service Unavailable',
      stdout: '',
      stderr: '',
      durationMs: 0,
      message:
        'Remote execution for ' +
        input.language.toUpperCase() +
        ' is not configured on this server. Set EXECUTION_PROVIDER (piston, judge0, or jdoodle) and matching credentials to enable live compilation & execution.',
    };
  }

  const t0 = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    if (provider === 'jdoodle') {
      const rt = JDOODLE_LANGS[input.language];
      if (!rt) {
        return {
          configured: true,
          provider,
          verdict: 'Execution Service Unavailable',
          stdout: '',
          stderr: `Unsupported language for JDoodle: ${input.language}`,
          durationMs: 0,
        };
      }
      const sepIdx = apiKey.indexOf(':');
      const clientId = apiKey.slice(0, sepIdx).trim();
      const clientSecret = apiKey.slice(sepIdx + 1).trim();
      const endpoint = baseUrl || 'https://api.jdoodle.com/v1/execute';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          clientId,
          clientSecret,
          script: input.code,
          stdin: input.stdin ?? '',
          language: rt.language,
          versionIndex: rt.versionIndex,
        }),
      });
      if (!resp.ok) {
        throw new Error(`JDoodle HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        output?: string;
        statusCode?: number;
        cpuTime?: string | null;
        isExecutionSuccess?: boolean;
        isCompiled?: boolean;
        error?: string;
      };
      const out = String(data.output ?? '');
      const hasErr = Boolean(data.error) || data.isCompiled === false || data.isExecutionSuccess === false;
      const verdict: ExecutionVerdict =
        data.isCompiled === false
          ? 'Compilation Error'
          : hasErr
            ? 'Runtime Error'
            : 'Accepted';
      return {
        configured: true,
        provider,
        verdict,
        stdout: hasErr ? '' : out,
        stderr: hasErr ? data.error || out : '',
        durationMs: data.cpuTime ? Math.round(parseFloat(data.cpuTime) * 1000) : Date.now() - t0,
      };
    }

    if (provider === 'piston') {
      const rt = PISTON_RUNTIMES[input.language];
      if (!rt) {
        return {
          configured: true,
          provider,
          verdict: 'Execution Service Unavailable',
          stdout: '',
          stderr: `Unsupported language: ${input.language}`,
          durationMs: 0,
        };
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = apiKey;

      const resp = await fetch(`${baseUrl}/api/v2/piston/execute`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          language: rt.language,
          version: rt.version,
          files: [{ content: input.code }],
          stdin: input.stdin ?? '',
          run_timeout: 5000,
          compile_timeout: 8000,
        }),
      });
      if (!resp.ok) {
        throw new Error(`Execution service HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        compile?: { stdout?: string; stderr?: string; code?: number };
        run?: { stdout?: string; stderr?: string; code?: number; signal?: string | null };
      };
      const durationMs = Date.now() - t0;
      if (data.compile && data.compile.code !== 0) {
        return {
          configured: true,
          provider,
          verdict: 'Compilation Error',
          stdout: data.compile.stdout ?? '',
          stderr: data.compile.stderr ?? '',
          durationMs,
        };
      }
      const runOut = data.run ?? {};
      const timedOut = runOut.signal === 'SIGKILL';
      const failed = typeof runOut.code === 'number' && runOut.code !== 0;
      return {
        configured: true,
        provider,
        verdict: timedOut ? 'Time Limit Exceeded' : failed ? 'Runtime Error' : 'Accepted',
        stdout: runOut.stdout ?? '',
        stderr: runOut.stderr ?? '',
        durationMs,
      };
    }

    // Judge0 CE compatible endpoint
    const langId = JUDGE0_IDS[input.language];
    if (!langId) {
      return {
        configured: true,
        provider,
        verdict: 'Execution Service Unavailable',
        stdout: '',
        stderr: `Unsupported language: ${input.language}`,
        durationMs: 0,
      };
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) {
      if (baseUrl.includes('rapidapi.com')) {
        headers['X-RapidAPI-Key'] = apiKey;
        headers['X-RapidAPI-Host'] = new URL(baseUrl).host;
      } else {
        headers['X-Auth-Token'] = apiKey;
      }
    }

    const resp = await fetch(`${baseUrl}/submissions?base64_encoded=false&wait=true`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        language_id: langId,
        source_code: input.code,
        stdin: input.stdin ?? '',
      }),
    });
    if (!resp.ok) {
      throw new Error(`Execution service HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      stdout?: string | null;
      stderr?: string | null;
      compile_output?: string | null;
      status?: { id?: number; description?: string };
      time?: string | null;
    };
    const statusId = data.status?.id ?? 0;
    const verdict: ExecutionVerdict =
      statusId === 3
        ? 'Accepted'
        : statusId === 5
          ? 'Time Limit Exceeded'
          : statusId === 6
            ? 'Compilation Error'
            : statusId === 4
              ? 'Wrong Answer'
              : 'Runtime Error';

    return {
      configured: true,
      provider,
      verdict,
      stdout: data.stdout ?? '',
      stderr: data.compile_output ?? data.stderr ?? '',
      durationMs: data.time ? Math.round(parseFloat(data.time) * 1000) : Date.now() - t0,
    };
  } catch (err) {
    return {
      configured: true,
      provider,
      verdict: 'Execution Service Unavailable',
      stdout: '',
      stderr: '',
      durationMs: Date.now() - t0,
      message: err instanceof Error ? err.message : 'Unable to reach execution service',
    };
  } finally {
    clearTimeout(timeout);
  }
}
