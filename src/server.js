// Kanakkupillai server: serves the iOS style web app and a small JSON API.

const path = require('path');
const fs = require('fs');

// Load .env when run with plain `npm start` (Docker Compose passes it in on its own).
// No dependency needed; missing file is fine because no key is required.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

const express = require('express');
const store = require('./store');
const ai = require('./ai');
const replies = require('./replies');
const oa = require('./openai');
const { talk } = require('./talk');
const content = require('./content');
const { parseRules } = require('./parser');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '8mb' })); // photos of notebook pages arrive as data urls
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

const wrap = (fn) => (req, res) => {
  Promise.resolve(fn(req, res)).catch((err) => res.status(400).json({ error: err.message }));
};

const langOf = (req) => (['ta', 'en'].includes(req.body?.lang) ? req.body.lang : store.profile().lang);

app.get('/health', (req, res) => res.json({ ok: true, ai: ai.provider() || 'demo-rules', openai: oa.enabled(), models: oa.models() }));

app.get('/api/state', (req, res) => {
  res.json({
    profile: store.profile(),
    summary: store.summary(),
    customers: store.customers(),
    entries: store.entries(200),
    streak: store.streak(),
    prompt: content.promptOfDay(),
    ai: ai.provider() || 'demo-rules',
    openai: oa.enabled(),
    voices: store.VOICES,
  });
});

app.get('/api/content', (req, res) => res.json({ guides: content.GUIDES, routines: content.ROUTINES.map(({ goal, ...r }) => r), tips: content.TIPS }));

// pesu: hands-free conversation
app.post('/api/talk', wrap(async (req, res) => res.json(await talk(req.body || {}))));

// natural voice (OpenAI). The app falls back to the phone's own voice on 501 or error.
app.post('/api/tts', wrap(async (req, res) => {
  if (!oa.enabled()) return res.status(501).json({ error: 'key not set' });
  const voice = store.VOICES.includes(req.body?.voice) && req.body.voice !== 'device' ? req.body.voice : store.profile().voice;
  const audio = await oa.speech(String(req.body?.text || '').slice(0, 800), voice === 'device' ? 'coral' : voice);
  res.set('content-type', 'audio/mpeg').send(audio);
}));

// speech to text (OpenAI) for browsers without built in recognition
app.post('/api/transcribe', express.raw({ type: () => true, limit: '12mb' }), wrap(async (req, res) => {
  if (!oa.enabled()) return res.status(501).json({ error: 'key not set' });
  const text = await oa.transcribe(req.body, req.get('content-type'), req.query.lang);
  res.json({ text });
}));

let insightCache = { key: '', at: 0, items: [] };
app.get('/api/insights', wrap(async (req, res) => {
  const lang = ['ta', 'en'].includes(req.query.lang) ? req.query.lang : store.profile().lang;
  const plain = store.insights();
  if (!oa.enabled()) return res.json({ source: 'rules', items: plain });
  const cacheKey = `${lang}:${store.load().entries.length}`;
  if (insightCache.key === cacheKey && Date.now() - insightCache.at < 3600e3) return res.json({ source: 'openai', items: insightCache.items });
  try {
    const facts = { summary: store.summary(), dues: store.customers().filter((c) => c.owed > 0).map((c) => ({ name: c.name, owed: c.owed, days: c.days })), observations: plain };
    const items = await oa.writeInsights(facts, lang);
    if (!items.length) throw new Error('empty');
    insightCache = { key: cacheKey, at: Date.now(), items };
    return res.json({ source: 'openai', items });
  } catch (err) {
    console.warn(`[insights] ${err.message}`);
    return res.json({ source: 'rules', items: plain });
  }
}));

// import: detect entries from pasted text or a notebook photo, then review before saving
app.post('/api/import/detect', wrap(async (req, res) => {
  const { text, image } = req.body || {};
  if (image && !oa.enabled()) throw new Error('reading a photo needs an OpenAI key. paste the text instead.');
  let found = [];
  let source = 'rules';
  if (oa.enabled()) {
    try { found = await oa.extractEntries({ text, image }); source = 'openai'; } catch (err) {
      if (image) throw new Error('could not read the photo. try a clearer picture.');
      console.warn(`[import] ${err.message}`);
    }
  }
  if (!found.length && text) {
    found = String(text).split(/\r?\n|[;]/).map((l) => l.trim()).filter(Boolean).map((line) => {
      const p = parseRules(line);
      return { type: p.type, name: p.name, amount: p.amount, item: p.item, raw: line };
    });
    source = 'rules';
  }
  const entries = found
    .filter((e) => ['credit', 'payment', 'sale'].includes(e.type) && Number(e.amount) > 0 && (e.type === 'sale' || e.name))
    .map((e) => ({ type: e.type, name: e.name || null, amount: Math.round(Number(e.amount)), item: e.item || null, date: e.date || null, raw: e.raw || '' }));
  res.json({ source, entries });
}));

app.post('/api/import/commit', wrap((req, res) => {
  const list = (req.body?.entries || []).slice(0, 500).map((e) => ({ ...e, ts: e.date ? Date.parse(`${e.date}T12:00:00`) : undefined }));
  res.json({ saved: store.importMany(list).length });
}));

app.get('/api/export.csv', (req, res) => {
  res.set('content-type', 'text/csv; charset=utf-8');
  res.set('content-disposition', `attachment; filename="kanakku-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`\ufeff${store.exportCsv()}`);
});

app.get('/api/day', (req, res) => res.json({ entries: store.entriesOn(Number(req.query.date) || Date.now()) }));
app.get('/api/streak', (req, res) => res.json(store.streak()));

app.post('/api/passcode', wrap((req, res) => res.json({ locked: store.setPasscode(req.body?.code ?? null) })));
app.post('/api/unlock', wrap((req, res) => res.json({ ok: store.checkPasscode(req.body?.code) })));

app.post('/api/feedback', wrap((req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) throw new Error('say or type your feedback first');
  store.addFeedback(text, req.body?.email);
  res.json({ ok: true });
}));

app.post('/api/erase', wrap((req, res) => { store.reset(false, false); res.json({ ok: true }); }));

app.post('/api/profile', wrap((req, res) => res.json(store.profile(req.body || {}))));

// Speech text in, structured meaning out. Never saves; the app confirms first.
app.post('/api/understand', wrap(async (req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 500);
  if (!text) throw new Error('say something first');
  const parsed = await ai.understand(text);
  // Reply in the script the owner spoke. Latin text (from voice) follows the app language.
  const scriptLang = /[\u0B80-\u0BFF]/.test(text) ? 'ta' : null;
  const lang = scriptLang || (['ta', 'en'].includes(req.body?.lang) ? req.body.lang : parsed.lang || langOf(req));

  if (parsed.type === 'query') {
    const all = store.customers();
    let answer;
    let target = null;
    if (parsed.query === 'who_to_remind') answer = replies.whoToRemind(lang, all);
    else if (parsed.query === 'today') answer = replies.today(lang, store.summary());
    else {
      const c = store.findCustomer(parsed.name) || store.findMentioned(text);
      if (c) {
        target = all.find((x) => x.id === c.id);
        answer = replies.balance(lang, target);
      } else answer = replies.unknownName(lang);
    }
    return res.json({ ...parsed, lang, answer, customer: target });
  }

  if (parsed.type !== 'sale') {
    const match = store.findCustomer(parsed.name) || (!parsed.name && store.findMentioned(text));
    if (match) {
      parsed.customerId = match.id;
      parsed.name = match.name;
      parsed.known = true;
      parsed.before = store.balanceOf(match.id).owed;
    }
  }
  const ready = parsed.type !== 'unknown' && parsed.amount && (parsed.type === 'sale' || parsed.name);
  const missing = !parsed.amount ? 'amount' : (parsed.type !== 'sale' && !parsed.name ? 'name' : null);
  res.json({
    ...parsed,
    lang,
    ready: Boolean(ready),
    missing: parsed.type === 'unknown' ? 'type' : missing,
    readBack: ready ? replies.readBack({ ...parsed, lang }) : (missing === 'name' ? replies.unknownName(lang) : replies.unknown(lang)),
  });
}));

app.post('/api/entries', wrap((req, res) => {
  const entry = store.addEntry(req.body || {});
  const lang = langOf(req);
  res.json({ entry, say: replies.saved(lang, entry.name, entry.balance?.owed || 0) });
}));

app.patch('/api/entries/:id', wrap((req, res) => {
  const e = store.updateEntry(req.params.id, req.body || {});
  if (!e) return res.status(404).json({ error: 'not found' });
  return res.json(e);
}));

app.delete('/api/entries/:id', wrap((req, res) => res.json({ removed: store.removeEntry(req.params.id) })));

app.get('/api/customers/:id', wrap((req, res) => {
  const c = store.customer(req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  return res.json(c);
}));

app.patch('/api/customers/:id', wrap((req, res) => res.json(store.updateCustomer(req.params.id, req.body || {}))));

app.post('/api/customers/:id/reminder', wrap((req, res) => {
  const c = store.customer(req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  const lang = langOf(req);
  const p = store.profile();
  const text = replies.reminder(lang, c, p.shop || (p.name ? `${p.name}'s shop` : ''));
  const phone = c.phone ? c.phone.replace(/^0+/, '') : '';
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  return res.json({ text, url });
}));

app.get('/api/summary', (req, res) => {
  const lang = ['ta', 'en'].includes(req.query.lang) ? req.query.lang : store.profile().lang;
  const s = store.summary();
  res.json({ ...s, say: replies.today(lang, s) });
});

app.post('/api/reset', wrap((req, res) => {
  store.reset(req.body?.seed !== false);
  res.json({ ok: true });
}));

app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

store.load();
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Kanakkupillai on http://localhost:${PORT}`);
  console.log(`  understanding: ${ai.provider() || 'built in rules (no key needed)'}`);
  console.log(`  openai voice, speech to text, talk mode, photo import: ${oa.enabled() ? 'on' : 'off (add OPENAI_API_KEY in .env)'}`);
});
