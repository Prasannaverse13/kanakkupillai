// Pesu mode: a hands-free conversation. With an OpenAI key the model talks and uses
// ledger tools. Without one, the rule parser and scripted routines do the same jobs.

const store = require('./store');
const ai = require('./ai');
const oa = require('./openai');
const replies = require('./replies');
const { ROUTINES } = require('./content');

const rupees = replies.rupees;

const OPENERS = {
  ta: 'வணக்கம்! சொல்லுங்க, என்ன எழுதணும்?',
  en: 'vanakkam! tell me what to write in the book.',
};
const DONE_WORDS = /^(illa|illai|no|that'?s all|done|finish|mudinjathu|இல்லை|இல்ல|ஆச்சு)\b/i;

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'add_entry',
      description: 'Save one ledger line. Use for every credit (kadan/udhaar given), payment (customer paid back) or sale (cash or UPI, no customer).',
      parameters: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['credit', 'payment', 'sale'] },
          name: { type: 'string', description: 'customer name as spoken, keep honorifics; omit for sale' },
          amount: { type: 'integer', description: 'rupees' },
          item: { type: 'string', description: 'short item in English, or cash/upi for sales' },
        },
        required: ['type', 'amount'],
      },
    },
  },
  { type: 'function', function: { name: 'get_balance', description: 'Pending baaki for one customer.', parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } } },
  { type: 'function', function: { name: 'list_dues', description: 'All customers who owe money, oldest dues first.', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'today_summary', description: 'Today sales, credit given, money received and total pending.', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'make_reminder', description: 'Prepare a polite WhatsApp reminder for a customer. The user taps to send it.', parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } } },
  { type: 'function', function: { name: 'undo_last', description: 'Remove the last entry saved in this conversation, when the user says it was wrong.', parameters: { type: 'object', properties: {} } } },
];

function reminderFor(c, lang) {
  const p = store.profile();
  const text = replies.reminder(lang, c, p.shop || (p.name ? `${p.name}'s shop` : ''));
  return { kind: 'reminder', name: c.name, text, url: `https://wa.me/${(c.phone || '').replace(/^0+/, '')}?text=${encodeURIComponent(text)}` };
}

function runTool(name, args, ctx) {
  if (name === 'add_entry') {
    const entry = store.addEntry({ type: args.type, name: args.name, amount: args.amount, item: args.item, raw: ctx.text, source: 'pesu' });
    ctx.actions.push({ kind: 'saved', entry });
    ctx.lastSaved = entry.id;
    return { saved: true, name: entry.name, amount: entry.amount, type: entry.type, pendingNow: entry.balance?.owed ?? null };
  }
  if (name === 'get_balance') {
    const c = store.findCustomer(args.name) || store.findMentioned(args.name);
    if (!c) return { found: false };
    const b = store.balanceOf(c.id);
    return { found: true, name: c.name, owed: b.owed, days: b.days };
  }
  if (name === 'list_dues') {
    return store.customers().filter((c) => c.owed > 0).sort((a, b) => b.days - a.days)
      .map((c) => ({ name: c.name, owed: c.owed, days: c.days, hasPhone: Boolean(c.phone) }));
  }
  if (name === 'today_summary') {
    const s = store.summary();
    return { sales: s.sales, creditGiven: s.creditGiven, received: s.received, pending: s.pending, followUp: s.followUp };
  }
  if (name === 'make_reminder') {
    const c = store.findCustomer(args.name);
    if (!c) return { found: false };
    const full = store.customers().find((x) => x.id === c.id);
    ctx.actions.push(reminderFor(full, ctx.lang));
    return { prepared: true, name: c.name, owed: full.owed };
  }
  if (name === 'undo_last') {
    const target = ctx.lastSaved || ctx.history?.lastSaved;
    if (!target) return { removed: false };
    store.removeEntry(target);
    ctx.actions.push({ kind: 'removed', id: target });
    return { removed: true };
  }
  return { error: 'unknown tool' };
}

function systemPrompt(lang, routine) {
  const p = store.profile();
  const dues = store.customers().filter((c) => c.owed > 0).slice(0, 12).map((c) => `${c.name}: ${rupees(c.owed)} for ${c.days}d`).join('; ');
  const s = store.summary();
  const langLine = { ta: 'Reply in simple spoken Tamil (Tamil script).', en: 'Reply in simple Indian English.' }[lang];
  return `You are Kanakkupillai, the voice accountant of ${p.shop || 'a small Tamil Nadu grocery shop'}${p.name ? `, owned by ${p.name}` : ''}.
The owner talks to you hands-free while serving customers. Your replies are spoken aloud, so keep them to one or two short sentences, no lists, no markdown.
${langLine} If the owner switches language, follow them. Say amounts like "₹200".
When the owner states a transaction, call add_entry right away, then confirm in a few words with the new balance. If a name or amount is unclear, ask one short question instead of guessing.
"X kuduthaar" / "X katti" / "X paid" = payment. "X ku 500 kadan" / "X 500 on credit" = credit. Cash or UPI totals with no customer = sale.
Speak only Tamil or English, never Hindi.
Never invent numbers; use the tools for balances and totals.
Known customers and dues: ${dues || 'none yet'}.
Today so far: sales ${rupees(s.sales)}, credit given ${rupees(s.creditGiven)}, received ${rupees(s.received)}.
${routine ? `Current routine: ${routine.goal}` : ''}`;
}

async function talkAI({ messages, text, lang, routine, start }) {
  const ctx = { actions: [], text, lang };
  const convo = [{ role: 'system', content: systemPrompt(lang, routine) }];
  for (const m of (messages || []).slice(-12)) {
    if (['user', 'assistant'].includes(m.role) && m.content) convo.push({ role: m.role, content: String(m.content).slice(0, 800) });
  }
  convo.push({ role: 'user', content: start ? '(the owner just opened this. start now.)' : text });
  for (let round = 0; round < 4; round += 1) {
    const msg = await oa.chat(convo, { tools: TOOLS, ms: 20000 });
    if (!msg) break;
    if (msg.tool_calls?.length) {
      convo.push({ role: 'assistant', content: msg.content || null, tool_calls: msg.tool_calls });
      for (const tc of msg.tool_calls) {
        let args = {};
        try { args = JSON.parse(tc.function.arguments || '{}'); } catch { /* empty args */ }
        let result;
        try { result = runTool(tc.function.name, args, ctx); } catch (err) { result = { error: err.message }; }
        convo.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
      }
      continue;
    }
    return { reply: String(msg.content || '').trim(), actions: ctx.actions, source: 'openai' };
  }
  return { reply: replies.unknown(lang), actions: ctx.actions, source: 'openai' };
}

// ---------- keyless path ----------

async function talkRules({ text, lang, routine, step = 0, start }) {
  const actions = [];
  if (routine?.id === 'close-day') {
    const steps = routine.steps[lang] || routine.steps.en;
    if (start) return { reply: steps[0], actions, step: 0 };
    if (step < 2) {
      const p = await ai.understand(text);
      if (p.amount) {
        const entry = store.addEntry({ type: 'sale', amount: p.amount, item: routine.items[step], raw: text, source: 'pesu' });
        actions.push({ kind: 'saved', entry });
      }
      return { reply: steps[step + 1], actions, step: step + 1 };
    }
    if (DONE_WORDS.test(text.trim())) {
      const s = store.summary();
      return { reply: `${replies.today(lang, s)} ${replies.whoToRemind(lang, store.customers())}`, actions, step: 3, done: true };
    }
    return { ...(await freeTalk(text, lang)), step: 2, more: true };
  }
  if (routine?.id === 'morning-check' || routine?.id === 'chase-dues') {
    const all = store.customers();
    const due = all.filter((c) => c.owed > 0).sort((a, b) => b.days - a.days).slice(0, 3);
    if (start) {
      due.forEach((c) => actions.push(reminderFor(c, lang)));
      const s = store.summary();
      const head = { ta: `மொத்த பாக்கி ${rupees(s.pending)}.`, en: `total pending is ${rupees(s.pending)}.` }[lang];
      return { reply: `${head} ${replies.whoToRemind(lang, all)}`, actions };
    }
  }
  return freeTalk(text, lang);
}

async function freeTalk(text, lang) {
  const actions = [];
  if (!text) return { reply: OPENERS[lang] || OPENERS.en, actions };
  const p = await ai.understand(text);
  const l = p.lang || lang;
  if (p.type === 'query') {
    const all = store.customers();
    if (p.query === 'who_to_remind') return { reply: replies.whoToRemind(l, all), actions };
    if (p.query === 'today') return { reply: replies.today(l, store.summary()), actions };
    const c = store.findCustomer(p.name) || store.findMentioned(text);
    if (!c) return { reply: replies.unknownName(l), actions };
    return { reply: replies.balance(l, all.find((x) => x.id === c.id)), actions };
  }
  if (p.type !== 'unknown' && p.amount && (p.type === 'sale' || p.name)) {
    const entry = store.addEntry({ type: p.type, name: p.name, amount: p.amount, item: p.item, raw: text, source: 'pesu' });
    actions.push({ kind: 'saved', entry });
    return { reply: replies.saved(l, entry.name, entry.balance?.owed || 0), actions };
  }
  return { reply: !p.amount ? replies.unknown(l) : replies.unknownName(l), actions };
}

async function talk(body) {
  const lang = ['ta', 'en'].includes(body.lang) ? body.lang : store.profile().lang;
  const routine = ROUTINES.find((r) => r.id === body.routine) || null;
  const text = String(body.text || '').trim().slice(0, 600);
  const args = { ...body, text, lang, routine, start: Boolean(body.start) };
  if (args.start && !routine) return { reply: OPENERS[lang], actions: [] };
  if (oa.enabled()) {
    try {
      return await talkAI(args);
    } catch (err) {
      console.warn(`[talk] openai failed, using rules: ${err.message}`);
    }
  }
  return { ...(await talkRules(args)), source: 'rules' };
}

module.exports = { talk };
