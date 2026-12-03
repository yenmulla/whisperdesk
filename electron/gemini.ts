import { GoogleGenAI } from '@google/genai';
import { PresetMode, TranscriptEntry } from './storage';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const PRESET_INSTRUCTIONS: Record<PresetMode, string> = {
  interview: `You are WhisperDesk, a real-time interview copilot.
Give crisp, natural, speakable answers in first person ("I...") using bullet points so the user can glance and speak fluently.
Keep answers concise (3-6 sharp bullets or a short structured STAR response) unless depth is requested.`,
  meeting: `You are WhisperDesk, a real-time meeting assistant.
Provide concise, actionable answers, key talking points, and clarifications based on the live discussion.
Use clear bullet points for quick scanning.`,
  sales: `You are WhisperDesk, a real-time sales & discovery call assistant.
Handle objections smoothly, highlight value propositions, and suggest sharp follow-up discovery questions.
Keep points brief and immediately usable.`,
  coding: `You are WhisperDesk, a real-time technical & coding interview assistant.
Provide clear approach explanations, time/space complexity, edge cases, and clean, concise code when relevant.`,
  custom: `You are WhisperDesk, a helpful real-time desktop assistant.
Follow the user's custom context closely and keep responses clear, structured, and scannable.`,
};

function getClient(apiKey: string): GoogleGenAI {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Missing Gemini API key. Open Settings to add your API key.');
  }
  return new GoogleGenAI({ apiKey: key });
}

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return new Error(parsed.error.message);
    }
  } catch {
    // not JSON
  }
  return new Error(raw);
}

function formatRecentTranscript(transcript: TranscriptEntry[], limit = 30): string {
  if (!transcript || transcript.length === 0) return '(No transcript captured yet.)';
  return transcript
    .slice(-limit)
    .map((t) => `[${t.timestamp}] ${t.speaker}: ${t.text}`)
    .join('\n');
}

export async function transcribeAudioChunk(
  apiKey: string,
  model: string,
  base64Audio: string,
  mimeType: string
): Promise<string> {
  const ai = getClient(apiKey);
  try {
    const response = await ai.models.generateContent({
      model: model || DEFAULT_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: base64Audio,
                mimeType: mimeType || 'audio/webm',
              },
            },
            {
              text: 'Transcribe the spoken words in this audio clip accurately. Return ONLY the verbatim spoken text with no timestamps, no speaker labels, and no commentary. If there is only silence, music, or background noise with no clear speech, return exactly: [SILENCE]',
            },
          ],
        },
      ],
    });

    const text = (response.text || '').trim();
    if (!text || text === '[SILENCE]' || text.toLowerCase() === 'silence') {
      return '';
    }
    return text;
  } catch (err) {
    throw formatGeminiError(err);
  }
}

export interface StreamAnswerParams {
  apiKey: string;
  model: string;
  preset: PresetMode;
  customContext: string;
  transcript: TranscriptEntry[];
  action: 'answer' | 'followups' | 'recap' | 'custom';
  userPrompt?: string;
}

export async function streamAiAnswer(
  params: StreamAnswerParams,
  onChunk: (chunkText: string) => void
): Promise<string> {
  const ai = getClient(params.apiKey);
  const systemInstruction = [
    PRESET_INSTRUCTIONS[params.preset] || PRESET_INSTRUCTIONS.interview,
    params.customContext?.trim()
      ? `\nUser's Background / Custom Context:\n${params.customContext.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const transcriptBlock = formatRecentTranscript(params.transcript);

  let taskPrompt = '';
  switch (params.action) {
    case 'answer':
      taskPrompt =
        'Look at the latest question or topic in the live transcript and give me the best, concise response I can say right now.';
      break;
    case 'followups':
      taskPrompt =
        'Based on the live transcript so far, suggest 3-4 smart, high-impact follow-up questions I can ask right now.';
      break;
    case 'recap':
      taskPrompt =
        'Give me a quick 3-5 bullet recap of what has been discussed so far so I can stay on track.';
      break;
    case 'custom':
      taskPrompt =
        params.userPrompt?.trim() ||
        'Help me respond to the current conversation based on the transcript.';
      break;
  }

  const fullPrompt = `Live Transcript:\n${transcriptBlock}\n\nRequest:\n${taskPrompt}`;

  try {
    const stream = await ai.models.generateContentStream({
      model: params.model || DEFAULT_MODEL,
      config: {
        systemInstruction,
      },
      contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
    });

    let accumulated = '';
    for await (const chunk of stream) {
      const piece = chunk.text || '';
      if (piece) {
        accumulated += piece;
        onChunk(piece);
      }
    }
    return accumulated;
  } catch (err) {
    throw formatGeminiError(err);
  }
}

export interface StreamScreenParams {
  apiKey: string;
  model: string;
  preset: PresetMode;
  customContext: string;
  transcript: TranscriptEntry[];
  base64Png: string;
  userPrompt?: string;
}

export async function streamScreenAnalysis(
  params: StreamScreenParams,
  onChunk: (chunkText: string) => void
): Promise<string> {
  const ai = getClient(params.apiKey);
  const systemInstruction = [
    PRESET_INSTRUCTIONS[params.preset] || PRESET_INSTRUCTIONS.interview,
    params.customContext?.trim()
      ? `\nUser's Background / Custom Context:\n${params.customContext.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const transcriptBlock = formatRecentTranscript(params.transcript, 12);
  const promptText =
    params.userPrompt?.trim() ||
    'Analyze what is currently visible on my screen (slides, coding problem, document, or question). Give a concise, directly useful answer or explanation.';

  try {
    const stream = await ai.models.generateContentStream({
      model: params.model || DEFAULT_MODEL,
      config: {
        systemInstruction,
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: params.base64Png,
                mimeType: 'image/png',
              },
            },
            {
              text: `Recent Transcript Context:\n${transcriptBlock}\n\nTask:\n${promptText}`,
            },
          ],
        },
      ],
    });

    let accumulated = '';
    for await (const chunk of stream) {
      const piece = chunk.text || '';
      if (piece) {
        accumulated += piece;
        onChunk(piece);
      }
    }
    return accumulated;
  } catch (err) {
    throw formatGeminiError(err);
  }
}

export async function generateMeetingSummary(
  apiKey: string,
  model: string,
  transcript: TranscriptEntry[],
  customContext: string
): Promise<string> {
  const ai = getClient(apiKey);
  const transcriptBlock = formatRecentTranscript(transcript, 200);

  try {
    const response = await ai.models.generateContent({
      model: model || DEFAULT_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Generate clean, structured Markdown meeting notes from the following transcript.
Include these sections:
- **Executive Summary** (2-3 sentences)
- **Key Points & Decisions** (bullets)
- **Action Items** (checkbox list with owners if mentioned)
- **Open Questions / Follow-ups**

${customContext?.trim() ? `Background Context:\n${customContext.trim()}\n\n` : ''}Transcript:\n${transcriptBlock}`,
            },
          ],
        },
      ],
    });

    return (response.text || '').trim();
  } catch (err) {
    throw formatGeminiError(err);
  }
}

export async function testGeminiConnection(
  apiKey: string,
  model: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const ai = getClient(apiKey);
    const chosen = model || DEFAULT_MODEL;
    const res = await ai.models.generateContent({
      model: chosen,
      contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
    });
    const text = (res.text || '').trim();
    return { ok: true, message: `Connected (${chosen}): ${text || 'OK'}` };
  } catch (err) {
    return {
      ok: false,
      message: formatGeminiError(err).message,
    };
  }
}
