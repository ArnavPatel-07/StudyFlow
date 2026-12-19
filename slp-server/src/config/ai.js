// Open-source LLMs via Hugging Face Inference Providers (OpenAI-compatible API).
// Same `openai` SDK, different baseURL + token => no vendor lock-in; swap models with one env var.
const OpenAI = require('openai');

class AIUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.status = 503;
    this.code = 'AI_UNAVAILABLE';
  }
}

let client = null;
const model = () => process.env.HF_MODEL || 'meta-llama/Llama-3.1-8B-Instruct';
const isConfigured = () => Boolean(process.env.HF_TOKEN);

function getClient() {
  if (!isConfigured()) throw new AIUnavailableError('AI is not configured. Set HF_TOKEN in .env');
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.HF_TOKEN,
      baseURL: process.env.HF_BASE_URL || 'https://router.huggingface.co/v1',
      timeout: 30000,
      maxRetries: 1,
    });
  }
  return client;
}

async function chat(messages, { maxTokens = 500, temperature = 0.3 } = {}) {
  try {
    const r = await getClient().chat.completions.create({
      model: model(),
      messages,
      max_tokens: maxTokens,
      temperature,
    });
    const text = (r.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new AIUnavailableError('Model returned an empty response');
    return text;
  } catch (err) {
    if (err instanceof AIUnavailableError) throw err;
    throw new AIUnavailableError(`AI request failed: ${err.status || ''} ${err.message}`.trim());
  }
}

// LLMs wrap JSON in ```json fences or add chatter. Pull out the first balanced JSON value.
function extractJSON(text) {
  if (!text) throw new Error('empty');
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(cleaned); } catch { /* fall through */ }
  const start = cleaned.search(/[\[{]/);
  if (start === -1) throw new Error('no JSON found');
  const open = cleaned[start];
  const close = open === '[' ? ']' : '}';
  const end = cleaned.lastIndexOf(close);
  if (end <= start) throw new Error('unbalanced JSON');
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function chatJSON(messages, opts) {
  const first = await chat(messages, opts);
  try { return extractJSON(first); } catch { /* retry once, stricter */ }
  const second = await chat(
    [...messages, { role: 'user', content: 'Return ONLY valid JSON. No explanation, no markdown fences.' }],
    { ...opts, temperature: 0 }
  );
  return extractJSON(second);
}

// ---------- Rule-based fallbacks: the demo keeps working even if the model is down ----------
const STOP = new Set('the a an and or of to in on for with is are was were be as at by from that this it its into than then so such can will not no but if'.split(' '));

function splitSentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25);
}

function fallbackSummary(text, n = 4) {
  const sentences = splitSentences(text);
  if (!sentences.length) return `• ${text.trim().slice(0, 200)}`;
  const freq = {};
  for (const w of text.toLowerCase().match(/[a-z]{3,}/g) || []) if (!STOP.has(w)) freq[w] = (freq[w] || 0) + 1;
  const scored = sentences.map((s, i) => ({
    s, i,
    score: (s.toLowerCase().match(/[a-z]{3,}/g) || []).reduce((a, w) => a + (freq[w] || 0), 0) / Math.sqrt(s.length),
  }));
  return scored.sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map((x) => `• ${x.s}`).join('\n');
}

function fallbackFlashcards(text, n = 5) {
  const cards = [];
  for (const s of splitSentences(text)) {
    const m = s.match(/^(.{3,60}?)\s+(?:is|are|means|refers to|is defined as)\s+(.{10,})$/i) || s.match(/^(.{3,60}?):\s+(.{10,})$/);
    if (m) cards.push({ front: `What ${/are/i.test(s) ? 'are' : 'is'} ${m[1].replace(/^(the|a|an)\s+/i, '').trim()}?`, back: m[2].trim() });
    if (cards.length >= n) break;
  }
  return cards;
}

const _reset = () => { client = null; }; // tests: pick up a changed HF_BASE_URL / HF_TOKEN

module.exports = { _reset, chat, chatJSON, extractJSON, isConfigured, model, AIUnavailableError, fallbackSummary, fallbackFlashcards };
