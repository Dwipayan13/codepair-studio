export interface AiReviewResult {
  configured: boolean;
  provider: string | null;
  model: string | null;
  review?: string;
  message?: string;
}

export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

let cachedGeminiModels: { fetchedAt: number; keyPrefix: string; models: string[] } | null = null;
const GEMINI_CACHE_MS = 10 * 60 * 1000;

export function getAiStatus(): {
  configured: boolean;
  provider: string | null;
  model: string | null;
} {
  const provider = (process.env.AI_PROVIDER ?? '').trim().toLowerCase();
  const apiKey = (process.env.AI_API_KEY ?? '').trim();
  const model =
    (process.env.AI_MODEL ?? '').trim() ||
    (provider === 'gemini' ? 'gemini-2.5-flash' : provider === 'openai' ? 'gpt-4o-mini' : '');
  const configured = Boolean((provider === 'gemini' || provider === 'openai') && apiKey);
  return {
    configured,
    provider: configured ? provider : null,
    model: configured ? model : null,
  };
}

export async function listAvailableAiModels(): Promise<{
  configured: boolean;
  provider: string | null;
  models: string[];
  error?: string;
}> {
  const status = getAiStatus();
  if (!status.configured || !status.provider) {
    return { configured: false, provider: null, models: [] };
  }
  if (status.provider !== 'gemini') {
    return { configured: true, provider: status.provider, models: status.model ? [status.model] : [] };
  }
  const apiKey = (process.env.AI_API_KEY ?? '').trim();
  try {
    const models = await fetchGeminiGenerateModels(apiKey);
    return { configured: true, provider: 'gemini', models };
  } catch (err) {
    return {
      configured: true,
      provider: 'gemini',
      models: [],
      error: err instanceof Error ? err.message : 'Failed to list Gemini models',
    };
  }
}

async function fetchGeminiGenerateModels(apiKey: string): Promise<string[]> {
  const keyPrefix = apiKey.slice(0, 8);
  if (
    cachedGeminiModels &&
    cachedGeminiModels.keyPrefix === keyPrefix &&
    Date.now() - cachedGeminiModels.fetchedAt < GEMINI_CACHE_MS
  ) {
    return cachedGeminiModels.models;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal: controller.signal }
    );
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      throw new Error(`Model list HTTP ${resp.status}${body ? `: ${body.slice(0, 120)}` : ''}`);
    }
    const data = (await resp.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const filtered = (data.models ?? [])
      .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(
        (n) =>
          Boolean(n) &&
          n.includes('gemini') &&
          !/(tts|image|audio|embedding|live|robotics|computer-use|veo|imagen|transcribe)/i.test(n)
      );
    cachedGeminiModels = { fetchedAt: Date.now(), keyPrefix, models: filtered };
    return filtered;
  } finally {
    clearTimeout(timer);
  }
}

function rankGeminiCandidates(liveModels: string[], preferredModel: string): string[] {
  const set = new Set(liveModels);
  const ranked: string[] = [];
  const addIfLive = (m: string) => {
    if (m && set.has(m) && !ranked.includes(m)) ranked.push(m);
  };

  // Prefer fast flash-lite and current flash models first if available on this key
  const preferenceOrder = [
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    preferredModel,
  ];
  for (const m of preferenceOrder) addIfLive(m);

  // Then any other live flash model (newest version names sort later in ASCII, so reverse sort)
  const extraFlash = liveModels
    .filter((n) => n.includes('flash') && !ranked.includes(n))
    .sort()
    .reverse();
  for (const m of extraFlash) ranked.push(m);

  // Fallback static list only if model listing itself failed
  if (ranked.length === 0) {
    return Array.from(
      new Set([
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-flash-latest',
        preferredModel,
      ].filter(Boolean))
    );
  }
  return ranked.slice(0, 5);
}

async function callGeminiOnce(
  apiKey: string,
  modelName: string,
  promptText: string,
  useThinkingOff: boolean
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const body = useThinkingOff
      ? {
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: { thinkingConfig: { thinkingBudget: 0 } },
        }
      : { contents: [{ parts: [{ text: promptText }] }] };
    return await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(body),
      }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiWithFallback(
  apiKey: string,
  preferredModel: string,
  promptText: string
): Promise<AiReviewResult> {
  let liveModels: string[] = [];
  let listErr = '';
  try {
    liveModels = await fetchGeminiGenerateModels(apiKey);
  } catch (err) {
    listErr = err instanceof Error ? err.message : 'model list failed';
  }

  const candidates = rankGeminiCandidates(liveModels, preferredModel);
  const attempts: string[] = [];

  for (const modelName of candidates) {
    const t0 = Date.now();
    try {
      let resp = await callGeminiOnce(apiKey, modelName, promptText, true);
      if (resp.status === 400) {
        const b = await resp.clone().text().catch(() => '');
        if (/thinking|generationconfig|unknown name/i.test(b)) {
          resp = await callGeminiOnce(apiKey, modelName, promptText, false);
        }
      }
      const ms = Date.now() - t0;
      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? '')
            .join('')
            .trim() ?? '';
        if (text) {
          return { configured: true, provider: 'gemini', model: modelName, review: text };
        }
        attempts.push(`${modelName}: empty text (${ms}ms)`);
        continue;
      }
      const errBody = await resp.text().catch(() => '');
      const snippet = errBody.replace(/\s+/g, ' ').slice(0, 120);
      attempts.push(`${modelName}: HTTP ${resp.status} (${ms}ms)${snippet ? ` ${snippet}` : ''}`);
      // Auth/billing error won't improve on another model
      if (resp.status === 401 || resp.status === 403) {
        break;
      }
    } catch (err) {
      const ms = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'request error';
      attempts.push(`${modelName}: ${msg} (${ms}ms)`);
    }
  }

  return {
    configured: true,
    provider: 'gemini',
    model: preferredModel,
    message: [listErr ? `List: ${listErr}` : '', ...attempts].filter(Boolean).join(' | '),
  };
}

async function callOpenAi(
  apiKey: string,
  model: string,
  promptText: string,
  temperature: number
): Promise<AiReviewResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: promptText }],
        temperature,
      }),
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      throw new Error(`OpenAI HTTP ${resp.status}${body ? `: ${body.slice(0, 120)}` : ''}`);
    }
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    return { configured: true, provider: 'openai', model, review: text };
  } catch (err) {
    return {
      configured: true,
      provider: 'openai',
      model,
      message: err instanceof Error ? err.message : 'OpenAI request failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Real configurable AI code review adapter (Gemini or OpenAI).
 * Never returns fabricated/mock AI responses when no API key is configured.
 */
export async function generateAiCodeReview(input: {
  problemTitle: string;
  language: string;
  code: string;
  passedCount?: number;
  totalCount?: number;
}): Promise<AiReviewResult> {
  const status = getAiStatus();
  if (!status.configured || !status.provider || !status.model) {
    return {
      configured: false,
      provider: null,
      model: null,
      message:
        'AI Code Review is not configured on this server. Add AI_PROVIDER (gemini or openai) and AI_API_KEY environment variables on Render to enable real AI feedback.',
    };
  }

  const apiKey = (process.env.AI_API_KEY ?? '').trim();
  const promptText = [
    `You are a concise, constructive senior software engineer reviewing an interview solution.`,
    `Problem: ${input.problemTitle}`,
    `Language: ${input.language}`,
    typeof input.totalCount === 'number' && typeof input.passedCount === 'number'
      ? `Automated tests passed: ${input.passedCount}/${input.totalCount}`
      : '',
    '',
    'Review the code below covering:',
    '1. Correctness & missed edge cases',
    '2. Time & space complexity (Big-O)',
    '3. Readability & concrete improvements',
    'Keep feedback clear, honest, and under 220 words. Do not give final hiring decisions.',
    '',
    `\`\`\`${input.language}\n${input.code.slice(0, 12000)}\n\`\`\``,
  ]
    .filter(Boolean)
    .join('\n');

  if (status.provider === 'gemini') {
    return callGeminiWithFallback(apiKey, status.model, promptText);
  }
  return callOpenAi(apiKey, status.model, promptText, 0.3);
}

export async function generateAiInterviewTurn(input: {
  mode: string;
  personality: string;
  difficulty: string;
  targetRole: string;
  history: AiChatTurn[];
  codeContext?: string;
  requestSummary?: boolean;
}): Promise<AiReviewResult> {
  const status = getAiStatus();
  if (!status.configured || !status.provider || !status.model) {
    return {
      configured: false,
      provider: null,
      model: null,
      message:
        'AI Mock Interviewer is not configured on this server. Add AI_PROVIDER and AI_API_KEY environment variables.',
    };
  }

  const apiKey = (process.env.AI_API_KEY ?? '').trim();
  const systemPrompt = input.requestSummary
    ? [
        `You are wrapping up a ${input.difficulty} ${input.mode} mock interview for a ${input.targetRole || 'Software Engineer'} role.`,
        'Based strictly on the conversation above, provide a concise, constructive learning report with:',
        '1. Key Strengths observed',
        '2. Specific Areas to Improve',
        '3. Next 3 Concrete Study Actions',
        'Keep it under 240 words. Stay encouraging and advisory (never make hiring decisions).',
      ].join('\n')
    : [
        `You are a ${input.personality} ${input.mode} interviewer conducting a ${input.difficulty} mock interview for a ${input.targetRole || 'Software Engineer'} role.`,
        'Rules:',
        '- Keep every reply focused, realistic, and concise (under 130 words).',
        '- Ask ONE clear question or follow-up at a time.',
        '- Encourage the candidate to explain reasoning, trade-offs, edge cases, and Big-O complexity.',
        '- Give gentle progressive hints if stuck; do NOT immediately reveal complete solutions.',
        input.history.length === 0
          ? '- Start by welcoming the candidate warmly and asking your first question.'
          : '- Respond naturally to their latest answer before moving to the next follow-up.',
      ].join('\n');

  const transcript = input.history
    .slice(-16)
    .map((m) => `${m.role === 'user' ? 'Candidate' : 'Interviewer'}: ${m.content.slice(0, 1800)}`)
    .join('\n\n');

  const combinedPrompt = [
    systemPrompt,
    input.codeContext
      ? `\nCandidate Code Snapshot:\n\`\`\`\n${input.codeContext.slice(0, 3000)}\n\`\`\``
      : '',
    transcript ? `\nConversation So Far:\n${transcript}` : '',
    input.requestSummary ? '\nNow write the final learning report.' : '\nRespond as the Interviewer:',
  ]
    .filter(Boolean)
    .join('\n');

  if (status.provider === 'gemini') {
    return callGeminiWithFallback(apiKey, status.model, combinedPrompt);
  }
  return callOpenAi(apiKey, status.model, combinedPrompt, 0.5);
}
