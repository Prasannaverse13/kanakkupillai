// Optional AI understanding. The app works fully without any key; a key only improves
// accuracy on messy, mixed-language speech. Any failure falls back to the rule parser.

const { parseRules } = require('./parser');

const SYSTEM = `You turn a shopkeeper's spoken ledger note into JSON. Speech is Tamil, English, or a mix,
in Tamil script or romanised.
Return ONLY JSON: {"type": "credit"|"payment"|"sale"|"query"|"unknown",
"name": customer name as spoken (keep honorifics like ji, anna, akka) or null,
"amount": integer rupees or null, "item": short English item or null,
"query": "balance"|"who_to_remind"|"today"|null, "lang": "ta"|"en"}.
credit = shopkeeper gave goods or money on credit (kadan). payment = customer paid back.
sale = cash or UPI sale with no customer. query = a question about balances or totals.
"Ramu 500 katti" is payment. "Ramu ku 500 kadan" is credit. "irunooru" is 200.`;

function provider() {
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
}

async function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('ai timeout')), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(text) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    }),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text;
}

async function callAnthropic(text) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: 200,
      system: SYSTEM,
      messages: [{ role: 'user', content: text }],
    }),
  });
  if (!res.ok) throw new Error(`anthropic ${res.status}`);
  const data = await res.json();
  return data.content?.[0]?.text;
}

async function callOpenAI(text) {
  // Works with any OpenAI compatible endpoint (OpenAI, Groq, Sarvam, local) via OPENAI_BASE_URL.
  const base = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }],
    }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content;
}

function sanitise(obj, rules) {
  const types = ['credit', 'payment', 'sale', 'query', 'unknown'];
  const out = {
    type: types.includes(obj.type) ? obj.type : rules.type,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 40) : rules.name,
    amount: Number.isFinite(Number(obj.amount)) && Number(obj.amount) > 0 ? Math.round(Number(obj.amount)) : rules.amount,
    item: typeof obj.item === 'string' ? obj.item.slice(0, 30) : rules.item,
    lang: ['ta', 'en'].includes(obj.lang) ? obj.lang : rules.lang,
    raw: rules.raw,
    confidence: 0.9,
  };
  if (out.type === 'query') out.query = ['balance', 'who_to_remind', 'today'].includes(obj.query) ? obj.query : rules.query || 'balance';
  return out;
}

async function understand(text) {
  const rules = parseRules(text);
  const p = provider();
  if (!p) return rules;
  try {
    const call = { gemini: callGemini, anthropic: callAnthropic, openai: callOpenAI }[p];
    const raw = await withTimeout(call(text), Number(process.env.AI_TIMEOUT_MS || 8000));
    const json = JSON.parse(String(raw).replace(/^```(json)?|```$/g, '').trim());
    return { ...sanitise(json, rules), source: p };
  } catch (err) {
    console.warn(`[ai] ${p} failed, using rules: ${err.message}`);
    return { ...rules, source: 'rules-fallback' };
  }
}

module.exports = { understand, provider };
