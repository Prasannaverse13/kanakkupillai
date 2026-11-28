// OpenAI features: conversation with ledger tools, natural voices, speech to text,
// notebook photo import and written insights. Every caller has a keyless fallback.

const base = () => (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const key = () => process.env.OPENAI_API_KEY || '';
const enabled = () => Boolean(key());
const chatModel = () => process.env.OPENAI_MODEL || 'gpt-4o-mini';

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
      throw new Error(`openai ${res.status} ${text.slice(0, 160)}`);
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function chat(messages, { tools, json, model, ms } = {}) {
  const body = { model: model || chatModel(), temperature: 0.3, messages };
  if (tools) { body.tools = tools; body.tool_choice = 'auto'; }
  if (json) body.response_format = { type: 'json_object' };
  const res = await call('/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }, ms);
  const data = await res.json();
  return data.choices?.[0]?.message;
}

// Natural voice. Returns an mp3 Buffer.
async function speech(text, voice = 'coral') {
  const res = await call('/audio/speech', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts',
      voice,
      input: String(text).slice(0, 800),
      instructions: 'You are a warm, respectful shop accountant in India. Speak clearly and at a calm pace, in the language of the text. Read rupee amounts naturally.',
      response_format: 'mp3',
    }),
  }, 20000);
  return Buffer.from(await res.arrayBuffer());
}

// Speech to text for browsers without built in recognition, or for better Tamil.
async function transcribe(buffer, mime, lang) {
  const form = new FormData();
  const m = String(mime || '').toLowerCase();
  const ext = /mpeg|mp3/.test(m) ? 'mp3' : /mp4|m4a|aac/.test(m) ? 'm4a' : /ogg/.test(m) ? 'ogg' : /wav/.test(m) ? 'wav' : 'webm';
  mime = m.split(';')[0] || 'audio/webm'; // openai rejects codec suffixes on some uploads
  form.append('file', new Blob([buffer], { type: mime }), `speech.${ext}`);
  form.append('model', process.env.OPENAI_STT_MODEL || 'gpt-4o-mini-transcribe');
  if (['ta', 'en'].includes(lang)) form.append('language', lang);
  form.append('prompt', 'A shopkeeper in India speaking about a credit ledger: kadan, baaki, rupai, katti, paid, sale, Ramu, Kumar, Selvi akka.');
  const res = await call('/audio/transcriptions', { method: 'POST', body: form }, 30000);
  const data = await res.json();
  return String(data.text || '').trim();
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
  const msg = await chat([{ role: 'system', content: sys }, { role: 'user', content }], { json: true, model: process.env.OPENAI_VISION_MODEL || chatModel(), ms: 45000 });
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

module.exports = { enabled, chat, speech, transcribe, extractEntries, writeInsights };
