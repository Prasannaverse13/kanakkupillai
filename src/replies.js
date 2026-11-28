// Spoken and shown replies in the shopkeeper's language. Native script so phone TTS reads it well.

const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const T = {
  ta: {
    credit: (n, a) => `${n}, ${a} கடன். சரியா?`,
    payment: (n, a) => `${n} ${a} கொடுத்தாங்க. சரியா?`,
    sale: (a) => `${a} விற்பனை. சரியா?`,
    saved: (n, owed) => (n ? `சேமிச்சாச்சு. ${n} பாக்கி ${owed}.` : 'சேமிச்சாச்சு.'),
    balance: (n, owed, d, raw) => (raw > 0 ? `${n} பாக்கி ${owed}. ${d} நாளா நிலுவையில் இருக்கு.` : `${n} எதுவும் பாக்கி இல்லை.`),
    nobody: 'யாரும் பாக்கி வைக்கலை. நல்ல நாள்!',
    remindList: (list) => `இவங்களுக்கு நினைவூட்டுங்க: ${list}.`,
    today: (s) => `இன்னைக்கு விற்பனை ${s.sales}. கடன் கொடுத்தது ${s.credit}. வசூல் ${s.received}. மொத்த பாக்கி ${s.pending}.`,
    unknownName: 'யாருன்னு புரியல. பேர் மறுபடி சொல்லுங்க.',
    unknown: 'புரியல. எ.கா: ராமுக்கு 200 கடன்.',
    reminder: (n, owed, shop) => `வணக்கம் ${n}, ${shop} கடையில் உங்க பாக்கி ${owed}. வசதிப்படும்போது கட்டுங்க. நன்றி!`,
  },
  en: {
    credit: (n, a) => `${n}, ${a} on credit. Correct?`,
    payment: (n, a) => `${n} paid ${a}. Correct?`,
    sale: (a) => `${a} sale. Correct?`,
    saved: (n, owed) => (n ? `Saved. ${n} now owes ${owed}.` : 'Saved.'),
    balance: (n, owed, d, raw) => (raw > 0 ? `${n} owes ${owed}, pending for ${d} days.` : `${n} owes nothing.`),
    nobody: 'Nobody owes you anything. Good day!',
    remindList: (list) => `Remind these people: ${list}.`,
    today: (s) => `Today sales ${s.sales}. Credit given ${s.credit}. Received ${s.received}. Total pending ${s.pending}.`,
    unknownName: "I didn't catch the name. Please say it again.",
    unknown: "I didn't get that. Try: Ramu 200 credit.",
    reminder: (n, owed, shop) => `Hello ${n}, your pending amount at ${shop} is ${owed}. Please pay when convenient. Thank you!`,
  },
};

const pick = (lang) => T[lang] || T.en;

function readBack(p) {
  const t = pick(p.lang);
  if (p.type === 'credit') return t.credit(p.name, rupees(p.amount));
  if (p.type === 'payment') return t.payment(p.name, rupees(p.amount));
  if (p.type === 'sale') return t.sale(rupees(p.amount));
  return t.unknown;
}

function saved(lang, name, owed) {
  return pick(lang).saved(name, rupees(owed));
}

function balance(lang, c) {
  return pick(lang).balance(c.name, rupees(c.owed), c.days, Number(c.owed));
}

function whoToRemind(lang, list) {
  const due = list.filter((c) => c.owed > 0).sort((a, b) => b.days - a.days).slice(0, 3);
  if (!due.length) return pick(lang).nobody;
  return pick(lang).remindList(due.map((c) => `${c.name} ${rupees(c.owed)}`).join(', '));
}

function today(lang, s) {
  return pick(lang).today({
    sales: rupees(s.sales), credit: rupees(s.creditGiven), received: rupees(s.received), pending: rupees(s.pending),
  });
}

function reminder(lang, c, shop) {
  return pick(lang).reminder(c.name, rupees(c.owed), shop || 'our shop');
}

const unknown = (lang) => pick(lang).unknown;
const unknownName = (lang) => pick(lang).unknownName;

module.exports = { readBack, saved, balance, whoToRemind, today, reminder, unknown, unknownName, rupees };
