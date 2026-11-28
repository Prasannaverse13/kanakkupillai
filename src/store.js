// Tiny JSON file ledger. One file, no database server, survives restarts via a Docker volume.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'ledger.json');
const DAY = 24 * 60 * 60 * 1000;

let db = null;

const id = () => crypto.randomBytes(6).toString('hex');

const DEFAULT_PROFILE = {
  name: '', shop: '', lang: 'ta', onboarded: false, goals: [],
  reminders: { morning: { on: false, time: '08:30' }, day: { on: false, time: '14:00' }, evening: { on: true, time: '21:00' } },
  voice: 'coral', speechEngine: 'auto', nightMode: false, passcodeHash: null,
};

function empty() {
  return { profile: JSON.parse(JSON.stringify(DEFAULT_PROFILE)), customers: {}, entries: [], feedback: [] };
}

function load() {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
      // older files: fill in any profile fields added later
      db.profile = { ...JSON.parse(JSON.stringify(DEFAULT_PROFILE)), ...db.profile };
      db.feedback = db.feedback || [];
    } catch {
      db = empty();
    }
  } else {
    db = empty();
    if (process.env.DEMO_SEED !== 'false') seed();
    save();
  }
  return db;
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE);
}

// A believable week at a Chennai kirana, so the demo never opens empty.
function seed() {
  const now = Date.now();
  const people = [
    ['Ramu', '919800000001'], ['Selvi akka', '919800000002'], ['Kumar anna', '919800000003'],
    ['Murugan anna', '919800000004'], ['Lakshmi', '919800000005'],
  ];
  const ids = people.map(([name, phone]) => {
    const c = { id: id(), name, phone, createdAt: now - 40 * DAY };
    db.customers[c.id] = c;
    return c.id;
  });
  const rows = [
    [0, 'credit', 450, 'rice', 38], [0, 'credit', 200, 'milk', 3], [0, 'payment', 150, null, 1],
    [1, 'credit', 320, 'oil', 12], [1, 'payment', 320, null, 4],
    [2, 'credit', 1200, 'dal', 34], [2, 'credit', 300, 'sugar', 9],
    [3, 'credit', 800, null, 6], [4, 'credit', 150, 'tea', 2],
  ];
  for (const [who, type, amount, item, daysAgo] of rows) {
    db.entries.push({ id: id(), type, customerId: ids[who], amount, item, ts: now - daysAgo * DAY, raw: '', source: 'seed' });
  }
  for (let d = 6; d >= 0; d -= 1) {
    const amount = [2800, 3400, 3100, 4200, 3900, 4600, 1850][6 - d];
    db.entries.push({ id: id(), type: 'sale', customerId: null, amount, item: null, ts: now - d * DAY - 3600e3, raw: '', source: 'seed' });
  }
}

// --- name matching -------------------------------------------------------

// Tamil script to rough English letters, so "ராமு" finds the customer saved as "Ramu".
const TA_VOWEL = { 'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ii', 'உ': 'u', 'ஊ': 'uu', 'எ': 'e', 'ஏ': 'ee', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'oo', 'ஔ': 'au' };
const TA_CONS = { 'க': 'k', 'ங': 'ng', 'ச': 's', 'ஞ': 'nj', 'ட': 't', 'ண': 'n', 'த': 'th', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r', 'ல': 'l', 'வ': 'v', 'ழ': 'zh', 'ள': 'l', 'ற': 'r', 'ன': 'n', 'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h' };
const TA_SIGN = { 'ா': 'aa', 'ி': 'i', 'ீ': 'ii', 'ு': 'u', 'ூ': 'uu', 'ெ': 'e', 'ே': 'ee', 'ை': 'ai', 'ொ': 'o', 'ோ': 'oo', 'ௌ': 'au', '்': '' };
function latin(text) {
  const chars = [...String(text || '')];
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (TA_CONS[ch]) {
      const next = chars[i + 1];
      if (next in TA_SIGN) { out += TA_CONS[ch] + TA_SIGN[next]; i += 1; } else out += `${TA_CONS[ch]}a`;
    } else if (TA_VOWEL[ch]) out += TA_VOWEL[ch];
    else if (!(ch in TA_SIGN)) out += ch;
  }
  return out;
}

function phonetic(name) {
  return latin(String(name || '').toLowerCase())
    .replace(/(.)\1+/g, '$1') // raamu -> ramu, akka -> aka
    .replace(/\s(ji|ana|aka|bai|baiya|didi|sir|ama|tambi|thambi)$/, '')
    .replace(/([kgcjtdpbsz])h/g, '$1') // bh -> b, th -> t, zh -> z
    .replace(/[aeiou]+$/, '') // trailing vowels drift in speech
    .replace(/[^\p{L}\p{M}]/gu, '');
}

function distance(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) m[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return m[a.length][b.length];
}

function findCustomer(name) {
  if (!name) return null;
  const target = phonetic(name);
  let best = null;
  for (const c of Object.values(load().customers)) {
    const p = phonetic(c.name);
    const d = distance(target, p);
    const limit = target.length <= 4 ? 1 : 2;
    // a different length usually means a different person: Ramesh is not Ramu
    const [sh, lo] = target.length <= p.length ? [target, p] : [p, target];
    const nickname = sh.length >= 5 && lo.startsWith(sh); // Muruga for Murugan, but not Ram for Ramesh
    const close = (Math.abs(target.length - p.length) <= 1 && target[0] === p[0]) || nickname;
    if (p === target || (close && d <= limit && (!best || d < best.d))) best = { c, d };
  }
  return best ? best.c : null;
}

// Find a known customer mentioned anywhere in free speech.
function findMentioned(text) {
  const words = String(text || '').split(/\s+/);
  for (const c of Object.values(load().customers)) {
    const first = phonetic(c.name.split(' ')[0]);
    if (words.some((w) => phonetic(w.replace(/(ukku|kku|ku|ko|ne|ka)$/i, '')) === first)) return c;
  }
  return null;
}

// --- reads ---------------------------------------------------------------

function balanceOf(customerId) {
  let owed = 0;
  let oldestOpen = null;
  for (const e of load().entries) {
    if (e.customerId !== customerId) continue;
    if (e.type === 'credit') {
      owed += e.amount;
      if (!oldestOpen || e.ts < oldestOpen) oldestOpen = e.ts;
    }
    if (e.type === 'payment') owed -= e.amount;
  }
  if (owed <= 0) oldestOpen = null;
  return { owed: Math.max(0, owed), days: oldestOpen ? Math.floor((Date.now() - oldestOpen) / DAY) : 0 };
}

function customers() {
  return Object.values(load().customers)
    .map((c) => ({ ...c, ...balanceOf(c.id) }))
    .sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name));
}

function customer(cid) {
  const c = load().customers[cid];
  if (!c) return null;
  const history = load().entries.filter((e) => e.customerId === cid).sort((a, b) => b.ts - a.ts);
  return { ...c, ...balanceOf(cid), history };
}

function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function summary() {
  const today = startOfDay(Date.now());
  const s = { sales: 0, creditGiven: 0, received: 0, entries: 0, pending: 0, week: [] };
  for (const e of load().entries) {
    if (e.ts < today) continue;
    s.entries += 1;
    if (e.type === 'sale') s.sales += e.amount;
    if (e.type === 'credit') s.creditGiven += e.amount;
    if (e.type === 'payment') s.received += e.amount;
  }
  const list = customers();
  s.pending = list.reduce((sum, c) => sum + c.owed, 0);
  s.followUp = list.filter((c) => c.owed > 0 && c.days >= 7).slice(0, 3).map((c) => ({ id: c.id, name: c.name, owed: c.owed, days: c.days }));
  for (let d = 6; d >= 0; d -= 1) {
    const from = today - d * DAY;
    const to = from + DAY;
    const day = { date: from, sales: 0, credit: 0 };
    for (const e of load().entries) {
      if (e.ts < from || e.ts >= to) continue;
      if (e.type === 'sale') day.sales += e.amount;
      if (e.type === 'credit') day.credit += e.amount;
    }
    s.week.push(day);
  }
  return s;
}

function entries(limit = 80) {
  const cs = load().customers;
  return [...load().entries]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, limit)
    .map((e) => ({ ...e, name: e.customerId ? cs[e.customerId]?.name : null }));
}

// --- writes --------------------------------------------------------------

function addEntry({ type, name, customerId, amount, item, raw, source, ts }, { persist = true } = {}) {
  if (!['credit', 'payment', 'sale'].includes(type)) throw new Error('type must be credit, payment or sale');
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) throw new Error('amount must be a positive number');
  let cid = customerId && load().customers[customerId] ? customerId : null;
  if (!cid && type !== 'sale') {
    if (!name) throw new Error('a customer name is needed for credit or payment');
    const existing = findCustomer(name);
    if (existing) cid = existing.id;
    else {
      cid = id();
      load().customers[cid] = { id: cid, name: String(name).trim().slice(0, 40), phone: '', createdAt: Date.now() };
    }
  }
  const when = Number(ts) && Number(ts) < Date.now() + 60e3 ? Number(ts) : Date.now();
  const entry = {
    id: id(), type, customerId: cid, amount: Math.round(value), item: item ? String(item).slice(0, 30) : null,
    ts: when, raw: String(raw || '').slice(0, 500), source: source || 'voice',
  };
  load().entries.push(entry);
  if (persist) save();
  return { ...entry, name: cid ? load().customers[cid].name : null, balance: cid ? balanceOf(cid) : null };
}

function removeEntry(eid) {
  const before = load().entries.length;
  db.entries = db.entries.filter((e) => e.id !== eid);
  save();
  return db.entries.length < before;
}

function updateCustomer(cid, patch) {
  const c = load().customers[cid];
  if (!c) return null;
  if (typeof patch.phone === 'string') c.phone = patch.phone.replace(/[^\d]/g, '').slice(0, 15);
  if (typeof patch.name === 'string' && patch.name.trim()) c.name = patch.name.trim().slice(0, 40);
  save();
  return customer(cid);
}

const VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'device'];

function profile(patch) {
  const p = load().profile;
  if (!['ta', 'en'].includes(p.lang)) p.lang = 'en';
  if (patch) {
    if (typeof patch.name === 'string') p.name = patch.name.trim().slice(0, 30);
    if (typeof patch.shop === 'string') p.shop = patch.shop.trim().slice(0, 40);
    if (['ta', 'en'].includes(patch.lang)) p.lang = patch.lang;
    if (typeof patch.onboarded === 'boolean') p.onboarded = patch.onboarded;
    if (typeof patch.nightMode === 'boolean') p.nightMode = patch.nightMode;
    if (VOICES.includes(patch.voice)) p.voice = patch.voice;
    if (['auto', 'device', 'openai'].includes(patch.speechEngine)) p.speechEngine = patch.speechEngine;
    if (Array.isArray(patch.goals)) p.goals = patch.goals.map(String).slice(0, 8);
    if (patch.reminders && typeof patch.reminders === 'object') {
      for (const slot of ['morning', 'day', 'evening']) {
        const r = patch.reminders[slot];
        if (!r) continue;
        if (typeof r.on === 'boolean') p.reminders[slot].on = r.on;
        if (/^\d{2}:\d{2}$/.test(r.time || '')) p.reminders[slot].time = r.time;
      }
    }
    save();
  }
  const { passcodeHash, ...pub } = p;
  return { ...pub, locked: Boolean(passcodeHash) };
}

// --- privacy lock (a screen lock like the iOS app, not encryption) ------

const hash = (code) => crypto.createHash('sha256').update(`kanakku:${code}`).digest('hex');

function setPasscode(code) {
  if (code === null) load().profile.passcodeHash = null;
  else if (/^\d{4}$/.test(String(code))) load().profile.passcodeHash = hash(code);
  else throw new Error('passcode must be 4 digits');
  save();
  return Boolean(load().profile.passcodeHash);
}

function checkPasscode(code) {
  const h = load().profile.passcodeHash;
  return !h || h === hash(String(code));
}

// --- streaks ---------------------------------------------------------------

function streak() {
  const days = new Set(load().entries.filter((e) => e.source !== 'seed').map((e) => startOfDay(e.ts)));
  const today = startOfDay(Date.now());
  let current = 0;
  let cursor = days.has(today) ? today : today - DAY;
  while (days.has(cursor)) { current += 1; cursor -= DAY; }
  const sorted = [...days].sort((a, b) => a - b);
  let best = 0; let run = 0; let prev = null;
  for (const d of sorted) { run = prev !== null && d - prev === DAY ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  const week = [];
  const monday = today - ((new Date(today).getDay() + 6) % 7) * DAY;
  for (let i = 0; i < 7; i += 1) week.push({ date: monday + i * DAY, logged: days.has(monday + i * DAY) });
  const entries = load().entries.filter((e) => e.source !== 'seed').length;
  return { current, best: Math.max(best, current), daysLogged: days.size, entries, week };
}

// --- plain insights, computed without any AI -------------------------------

function insights() {
  const all = load().entries;
  const now = Date.now();
  const out = [];
  const byDay = Array(7).fill(0);
  for (const e of all) if (e.type === 'sale' && now - e.ts < 28 * DAY) byDay[new Date(e.ts).getDay()] += e.amount;
  const best = byDay.indexOf(Math.max(...byDay));
  if (byDay[best] > 0) {
    const name = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][best];
    out.push({ tag: 'best day', title: `${name}s sell the most`, body: `over the last four weeks ${name} brought in the most cash sales. keep stock full the night before.` });
  }
  const list = customers();
  const top = list.find((c) => c.owed > 0);
  if (top) out.push({ tag: 'biggest due', title: `${top.name.toLowerCase()} owes the most`, body: `₹${top.owed.toLocaleString('en-IN')} pending for ${top.days} days. a polite reminder today keeps it from growing.` });
  let given = 0; let back = 0; let sales = 0;
  for (const e of all) {
    if (now - e.ts > 30 * DAY) continue;
    if (e.type === 'credit') given += e.amount;
    if (e.type === 'payment') back += e.amount;
    if (e.type === 'sale') sales += e.amount;
  }
  if (given > 0) {
    const rate = Math.round((back / given) * 100);
    out.push({ tag: 'collection', title: `${rate}% of kadan came back`, body: `this month you gave ₹${given.toLocaleString('en-IN')} on kadan and got ₹${back.toLocaleString('en-IN')} back. ${rate < 50 ? 'chase the oldest dues first.' : 'nice, your customers are paying.'}` });
  }
  if (sales > 0 && given > 0) {
    const share = Math.round((given / (sales + given)) * 100);
    out.push({ tag: 'kadan share', title: `${share}% of business is on kadan`, body: share > 25 ? 'that is high for a kirana. think about a credit limit for new customers.' : 'healthy. most of your business is cash or upi.' });
  }
  const overdue = list.filter((c) => c.owed > 0 && c.days >= 30).length;
  if (overdue) out.push({ tag: 'overdue', title: `${overdue} ${overdue === 1 ? 'customer is' : 'customers are'} past 30 days`, body: 'old dues are the hardest to collect. send reminders from the khata tab.' });
  return out;
}

function importMany(list, source = 'import') {
  const saved = [];
  for (const item of list) {
    try { saved.push(addEntry({ ...item, source }, { persist: false })); } catch { /* skip bad rows */ }
  }
  save();
  return saved;
}

function exportCsv() {
  const cs = load().customers;
  const rows = [['date', 'time', 'type', 'customer', 'amount', 'item', 'said']];
  for (const e of [...load().entries].sort((a, b) => a.ts - b.ts)) {
    const d = new Date(e.ts);
    rows.push([d.toISOString().slice(0, 10), d.toTimeString().slice(0, 5), e.type, cs[e.customerId]?.name || '', e.amount, e.item || '', e.raw || '']);
  }
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
}

function addFeedback(text, email) {
  load().feedback.push({ id: id(), text: String(text).slice(0, 2000), email: String(email || '').slice(0, 120), ts: Date.now() });
  save();
}

function entriesOn(dayTs) {
  const from = startOfDay(dayTs);
  const cs = load().customers;
  return load().entries.filter((e) => e.ts >= from && e.ts < from + DAY).sort((a, b) => b.ts - a.ts)
    .map((e) => ({ ...e, name: e.customerId ? cs[e.customerId]?.name : null }));
}

function updateEntry(eid, patch) {
  const e = load().entries.find((x) => x.id === eid);
  if (!e) return null;
  if (['credit', 'payment', 'sale'].includes(patch.type)) e.type = patch.type;
  if (Number(patch.amount) > 0) e.amount = Math.round(Number(patch.amount));
  if (typeof patch.item === 'string') e.item = patch.item.slice(0, 30) || null;
  if (typeof patch.name === 'string' && e.type !== 'sale' && patch.name.trim()) {
    const c = findCustomer(patch.name);
    if (c) e.customerId = c.id;
    else {
      const cid = id();
      load().customers[cid] = { id: cid, name: patch.name.trim().slice(0, 40), phone: '', createdAt: Date.now() };
      e.customerId = cid;
    }
  }
  if (e.type === 'sale') e.customerId = null;
  save();
  return e;
}

function reset(withSeed = true, keepProfile = true) {
  const keep = keepProfile && db ? db.profile : null;
  db = empty();
  if (keep) db.profile = keep;
  if (withSeed) seed();
  save();
}

module.exports = {
  load, customers, customer, summary, entries, addEntry, removeEntry, updateCustomer, updateEntry,
  profile, findCustomer, findMentioned, balanceOf, reset, setPasscode, checkPasscode, streak,
  insights, importMany, exportCsv, addFeedback, entriesOn, VOICES,
};
