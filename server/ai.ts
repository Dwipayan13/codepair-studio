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
    (provider === 'gemini' ? 'gemini-2.5-flash' : provider === 'openai' ? 'gpt-4o-mini' : '');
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
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    if (status.provider === 'gemini') {
      const candidates = Array.from(
        new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite', status.model, 'gemini-flash-latest'])
      );
      let lastErr = '';
      for (const modelName of candidates) {
        let resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: { thinkingConfig: { thinkingBudget: 0 } },
            }),
          }
        );
        if (resp.status === 400) {
          const b = await resp.clone().text().catch(() => '');
          if (b.toLowerCase().includes('thinking')) {
            resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] }),
              }
            );
          }
        }
        if (resp.status === 404) {
          lastErr = `Gemini model "${modelName}" returned 404`;
          continue;
        }
        if (!resp.ok) {
          const errBody = await resp.text().catch(() => '');
          throw new Error(`Gemini HTTP ${resp.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`);
        }
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        return { configured: true, provider: 'gemini', model: modelName, review: text };
      }
      throw new Error(lastErr || 'No compatible Gemini model available');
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

export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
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
    input.codeContext ? `\nCandidate Code Snapshot:\n\`\`\`\n${input.codeContext.slice(0, 3000)}\n\`\`\`` : '',
    transcript ? `\nConversation So Far:\n${transcript}` : '',
    input.requestSummary ? '\nNow write the final learning report.' : '\nRespond as the Interviewer:',
  ]
    .filter(Boolean)
    .join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    if (status.provider === 'gemini') {
      const candidates = Array.from(
        new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite', status.model, 'gemini-flash-latest'])
      );
      let lastErr = '';
      for (const modelName of candidates) {
        let resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: combinedPrompt }] }],
              generationConfig: { thinkingConfig: { thinkingBudget: 0 } },
            }),
          }
        );
        if (resp.status === 400) {
          const b = await resp.clone().text().catch(() => '');
          if (b.toLowerCase().includes('thinking')) {
            resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({ contents: [{ parts: [{ text: combinedPrompt }] }] }),
              }
            );
          }
        }
        if (resp.status === 404) {
          lastErr = `Gemini model "${modelName}" returned 404`;
          continue;
        }
        if (!resp.ok) {
          const errBody = await resp.text().catch(() => '');
          throw new Error(`Gemini HTTP ${resp.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`);
        }
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        return { configured: true, provider: 'gemini', model: modelName, review: text };
      }
      throw new Error(lastErr || 'No compatible Gemini model available');
    }

    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: status.model,
        messages: [{ role: 'user', content: combinedPrompt }],
        temperature: 0.5,
      }),
    });
    if (!resp.ok) throw new Error(`OpenAI HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return {
      configured: true,
      provider: 'openai',
      model: status.model,
      review: data.choices?.[0]?.message?.content ?? '',
    };
  } catch (err) {
    return {
      configured: true,
      provider: status.provider,
      model: status.model,
      message: err instanceof Error ? err.message : 'AI interview request failed',
    };
  } finally {
    clearTimeout(timeout);
  }
}
