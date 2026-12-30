export interface AiReviewResult {
  configured: boolean;
  provider: string | null;
  model: string | null;
  review?: string;
  message?: string;
}

export function getAiStatus(): {
  configured: boolean;
  provider: string | null;
  model: string | null;
} {
  const provider = (process.env.AI_PROVIDER ?? '').trim().toLowerCase();
  const apiKey = (process.env.AI_API_KEY ?? '').trim();
  const model =
    (process.env.AI_MODEL ?? '').trim() ||
    (provider === 'gemini' ? 'gemini-2.0-flash' : provider === 'openai' ? 'gpt-4o-mini' : '');
  const configured = Boolean((provider === 'gemini' || provider === 'openai') && apiKey);
  return {
    configured,
    provider: configured ? provider : null,
    model: configured ? model : null,
  };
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

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);

  try {
    if (status.provider === 'gemini') {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(status.model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
          }),
        }
      );
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return { configured: true, provider: 'gemini', model: status.model, review: text };
    }

    // OpenAI Chat Completions
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: status.model,
        messages: [{ role: 'user', content: promptText }],
        temperature: 0.3,
      }),
    });
    if (!resp.ok) throw new Error(`OpenAI HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    return { configured: true, provider: 'openai', model: status.model, review: text };
  } catch (err) {
    return {
      configured: true,
      provider: status.provider,
      model: status.model,
      message: err instanceof Error ? err.message : 'AI provider request failed',
    };
  } finally {
    clearTimeout(timeout);
  }
}
