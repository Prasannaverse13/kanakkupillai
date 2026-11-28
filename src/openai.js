// OpenAI features: conversation with ledger tools, natural voices, speech to text,
// notebook photo import and written insights. Every caller has a keyless fallback.

const base = () => (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const key = () => process.env.OPENAI_API_KEY || '';
const enabled = () => Boolean(key());

// Best models first. If a model is not available on this key, the next one is tried
// and the one that works is remembered. A value in .env always goes first, except the
// old defaults this app used to ship, which are treated as not set.
const OLD_DEFAULTS = new Set(['gpt-4o-mini', 'gpt-4o-mini-transcribe']);
const pick = (envName, list) => {
  const v = (process.env[envName] || '').trim();
  return [...new Set([...(v && !OLD_DEFAULTS.has(v) ? [v] : []), ...list])];
};
const CHAT = () => pick('OPENAI_MODEL', ['gpt-5.4-mini', 'gpt-4.1-mini', 'gpt-4o-mini']);
const STT = () => pick('OPENAI_STT_MODEL', ['gpt-transcribe', 'gpt-4o-transcribe', 'gpt-4o-mini-transcribe']);
const TTS = () => pick('OPENAI_TTS_MODEL', ['gpt-4o-mini-tts', 'tts-1']);
const working = {};

// Try each model in turn. Only "this model is not available" style errors move on;
// a bad key, no credit or a timeout stops right away.
async function withModels(kind, list, run) {
  const order = working[kind] ? [working[kind], ...list.filter((m) => m !== working[kind])] : list;
  let last;
  for (const model of order) {
    try {
      const out = await run(model);
      if (working[kind] !== model) { working[kind] = model; console.log(`[openai] ${kind} model: ${model}`); }
      return out;
    } catch (err) {
      last = err;
      if (![400, 403, 404].includes(err.status)) throw err;
      console.warn(`[openai] ${kind} model ${model} not usable (${err.status}), trying the next one`);
    }
  }
  throw last;
}
const chatModel = () => working.chat || CHAT()[0];
const isReasoning = (m) => /^(gpt-5|o\d)/.test(m);

async function call(path, init, ms = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(`${base()}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { authorization: `Bearer ${key()}`, ...(init.headers || {}) },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`openai ${res.status} ${text.slice(0, 160)}`);
      err.status = res.status;
      throw err;
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function chat(messages, { tools, json, model, ms } = {}) {
  const run = async (m) => {
    const body = { model: m, messages };
    if (!isReasoning(m)) body.temperature = 0.3; // newer models only take their default
    if (tools) { body.tools = tools; body.tool_choice = 'auto'; }
    if (json) body.response_format = { type: 'json_object' };
    const res = await call('/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }, ms);
    const data = await res.json();
    return data.choices?.[0]?.message;
  };
  return model ? run(model) : withModels('chat', CHAT(), run);
}

// Natural voice. Returns an mp3 Buffer.
async function speech(text, voice = 'coral') {
  return withModels('tts', TTS(), async (model) => {
    const body = { model, voice, input: String(text).slice(0, 800), response_format: 'mp3' };
    if (model !== 'tts-1') body.instructions = 'You are a warm, respectful shop accountant in Tamil Nadu. Speak clearly at a calm, natural pace in the language of the text. Read rupee amounts the way people say them.';
    const res = await call('/audio/speech', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }, 20000);
    return Buffer.from(await res.arrayBuffer());
  });
}

// Speech to text. Language is left to the model so mixed Tamil and English works.
async function transcribe(buffer, mime, lang) {
  const m = String(mime || '').toLowerCase();
  const ext = /mpeg|mp3/.test(m) ? 'mp3' : /mp4|m4a|aac/.test(m) ? 'm4a' : /ogg/.test(m) ? 'ogg' : /wav/.test(m) ? 'wav' : 'webm';
  const type = m.split(';')[0] || 'audio/webm'; // openai rejects codec suffixes on some uploads
  const hint = lang === 'ta'
    ? 'ஒரு கடைக்காரர் கடன் கணக்கு சொல்கிறார். Tamil and English mixed. Ramu ku 200 rupai kadan. Selvi akka 300 katti. irunooru, aayiram, baaki, evlo.'
    : 'A shopkeeper in Tamil Nadu speaking about a credit ledger, in English with some Tamil words: Ramu 200 rupees on credit, Selvi akka paid 300, kadan, baaki, katti.';
  return withModels('stt', STT(), async (model) => {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type }), `speech.${ext}`);
    form.append('model', model);
    form.append('prompt', hint);
    const res = await call('/audio/transcriptions', { method: 'POST', body: form }, 30000);
    const data = await res.json();
    return String(data.text || '').trim();
  });
}

// Read entries from a photo of a paper khata, or from pasted text.
async function extractEntries({ text, image }) {
  const sys = `You read a kirana shop's credit notebook (khata) and return JSON:
{"entries":[{"type":"credit"|"payment"|"sale","name": string|null,"amount": integer,"item": string|null,"date":"YYYY-MM-DD"|null}]}
credit = goods or money given on credit (kadan). payment = customer paid back (often marked "paid", "வரவு", a tick or minus).
sale = cash sale with no customer. Skip totals and lines you cannot read. Keep names as written (Tamil or English).`;
  const content = image
    ? [{ type: 'text', text: 'Read every ledger line in this notebook photo.' }, { type: 'image_url', image_url: { url: image } }]
    : String(text || '').slice(0, 6000);
  const msg = await chat([{ role: 'system', content: sys }, { role: 'user', content }], { json: true, model: process.env.OPENAI_VISION_MODEL || undefined, ms: 45000 });
  const parsed = JSON.parse(msg?.content || '{}');
  return Array.isArray(parsed.entries) ? parsed.entries : [];
}

async function writeInsights(facts, lang) {
  const msg = await chat([
    { role: 'system', content: `You are Kanakkupillai, a kind accountant for a small Indian shop. Given ledger facts as JSON, write 3 short, specific, practical insights.
Return JSON {"insights":[{"tag": 1-2 words,"title": under 8 words,"body": under 30 words}]}. Lowercase style. Use ₹ and Indian number format. ${lang === 'ta' ? 'Write in simple Tamil.' : 'Write in simple English.'}` },
    { role: 'user', content: JSON.stringify(facts) },
  ], { json: true, ms: 20000 });
  const parsed = JSON.parse(msg?.content || '{}');
  return Array.isArray(parsed.insights) ? parsed.insights.slice(0, 4) : [];
}

module.exports = { enabled, chat, speech, transcribe, extractEntries, writeInsights, models: () => ({ ...working }) };
