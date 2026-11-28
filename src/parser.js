// Keyless rule based parser for shop speech in Tamil, English and mixes.
// Used when no AI key is set, and as a safety net when the AI call fails.

const { extractAmount, normaliseDigits } = require('./numbers');

const WORDS = {
  query: [
    'evlo', 'evvalavu', 'yevlo', 'ethana', 'how much', 'balance',
    'yaaru', 'yaar', 'who', 'remind', 'reminder', 'summary', 'total',
    'எவ்வளவு', 'யாரு', 'யார்', 'கணக்கு சொல்',
  ],
  payment: [
    'paid', 'pay panna', 'pay pannaru', 'returned', 'gave back', 'settled',     'kuduthaar', 'koduthaar', 'kuduthanga', 'koduthanga', 'kuduthar',
    'katti', 'kattinaar', 'kattinanga', 'thirupi', 'thiruppi', 'vandhuchu', 'vanthuchu',
    'received', 'got',     'கொடுத்தார்', 'குடுத்தார்', 'கொடுத்தாங்க', 'குடுத்தாங்க', 'கட்டி', 'கட்டினார்', 'கட்டினாங்க', 'கட்டிட்டாங்க', 'திருப்பி', 'வந்துச்சு',
  ],
  credit: [
    'kadan', 'kadana', 'credit', 'baaki', 'baki',
    'gave', 'given', 'lent', 'kuduthen', 'koduthen', 'kudutheen', 'kuduthom',     'took', 'taken', 'vaangitaar', 'vaangittu', 'eduthaar',     'உதார்', 'கடன்', 'பாக்கி', 'குடுத்தேன்', 'கொடுத்தேன்', 'வாங்கினார்',   ],
  sale: [
    'sale', 'sales', 'sold', 'cash sale', 'vikkal', 'vithen', 'vitten', 'viththom', 'yaavaaram',
    'galla', 'counter', 'விற்பனை', 'வித்தேன்', 'வியாபாரம்',
      ],
};

const STOP = new Set([
  'i', 'me', 'my', 'today', 'cash', 'rupees', 'rupai', 'rs', 'rupee', 'credit',
  'naan', 'nan', 'avan', 'aval', 'avar', 'inniku', 'indru', 'main',
  'the', 'a', 'to', 'for', 'from', 'of', 'and', 'paid', 'gave', 'sale', 'kadan',
  'for', 'worth', 'ka', 'ki', 'ke', 'ko', 'ne', 'se', 'ku', 'kku', 'ukku', 'kitta',
  'paal', 'arisi', 'milk', 'rice', 'sugar', 'oil', 'ennai', 'tea',   'yaaru', 'yaar', 'yaarukku', 'kis', 'who', 'evlo', 'on', 'in', 'is', 'hai',
  'inniku', 'cash', 'sale', 'total', 'how', 'much', 'what', 'please', 'ok', 'okay',
]);

const HONORIFIC = /^(ji|anna|akka|bhai|bhaiya|didi|sir|madam|amma|appa|uncle|aunty|sar|thambi)$/i;

const ITEMS = {
  milk: ['milk', 'paal', 'பால்'],
  rice: ['rice', 'arisi', 'அரிசி'],
  sugar: ['sugar', 'sakkarai', 'சர்க்கரை'],
  oil: ['oil', 'ennai', 'எண்ணெய்'],
  dal: ['dal', 'paruppu', 'பருப்பு'],
  tea: ['tea', 'tea powder', 'டீ'],
  vegetables: ['vegetables', 'kaikari', 'காய்கறி'],
};

function detectLang(text) {
  if (/[஀-௿]/.test(text)) return 'ta';
  const t = text.toLowerCase();
  const ta = /(kku|ukku|kitta|kadan|kuduth|koduth|evlo|inniku|irunooru|aayiram|nooru|yaaru|vandhuchu|katti|anna|akka)/;
  if (ta.test(` ${t} `)) return 'ta';
  return 'en';
}

function has(text, list) {
  const t = ` ${text.toLowerCase()} `;
  return list.some((w) => t.includes(` ${w} `) || (/[^\x00-\x7F]/.test(w) && t.includes(w)) ||
    (w.length > 4 && t.includes(w)));
}

function cap(word) {
  return word
    .replace(/(^|\s)(\p{L})/gu, (m, sp, c) => sp + c.toUpperCase())
    .replace(/\s(Ji|Anna|Akka|Bhai|Bhaiya|Didi|Sir|Amma|Thambi)$/u, (m) => m.toLowerCase());
}

const KEYWORDS = new Set(
  Object.values(WORDS).flat().flatMap((w) => w.toLowerCase().split(' ')),
);

// Fallback: "Selvi akka 300 katti" or "Ramu evlo baaki" start with the name.
function leadingName(text) {
  const tokens = text.replace(/[₹,!?.]/g, ' ').split(/\s+/).filter(Boolean);
  const first = tokens[0];
  if (!first || /\d/.test(first)) return null;
  const low = first.toLowerCase();
  if (STOP.has(low) || KEYWORDS.has(low) || require('./numbers').wordsToNumber(low)) return null;
  const parts = [first];
  if (tokens[1] && HONORIFIC.test(tokens[1])) parts.push(tokens[1]);
  return cleanName(parts.join(' '));
}

function cleanName(raw) {
  if (!raw) return null;
  let name = raw
    .replace(/(க்கு|வுக்கு|கிட்ட|இடம்|ட்ட)$/u, '')
    .replace(/(ukku|kku|kitta|ku)$/i, '')
    .replace(/[^\p{L}\p{M}\s.]/gu, '')
    .trim();
  if (!name || STOP.has(name.toLowerCase())) return null;
  return cap(name);
}

// Pull a customer name from common sentence shapes.
function extractName(text) {
  const t = normaliseDigits(text).replace(/[₹,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  const patterns = [
    // Tamil romanised: "Ramu ku", "Ramukku", "Selvi akka kitta"
    /([\p{L}\p{M}]+(?:\s(?:anna|akka|sir|amma|thambi))?)\s?(?:ukku|kku|kitta)\b/iu,
    /([\p{L}\p{M}]+(?:\s(?:anna|akka|sir|amma))?)\sku\b/iu,
    // Tamil script: "ராமுவுக்கு", "செல்வி அக்கா கிட்ட"
    /([஀-௿]+?)(?:வுக்கு|க்கு|கிட்ட)/u,
    // English: "to Ramu", "from Ramu", "Ramu paid", "Ramu took"
    /\b(?:to|from|for)\s([\p{L}\p{M}]+(?:\s(?:ji|anna|akka|bhai))?)/iu,
    /([\p{L}\p{M}]+(?:\s(?:ji|anna|akka|bhai))?)\s(?:paid|took|returned|gave|owes|bought)\b/iu,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const parts = m[1].split(' ');
      // drop leading stop words such as "maine"
      while (parts.length && STOP.has(parts[0].toLowerCase())) parts.shift();
      const name = cleanName(parts.join(' '));
      if (name && !HONORIFIC.test(name)) return name;
    }
  }
  return leadingName(t);
}

function extractItem(text) {
  const t = ` ${text.toLowerCase()} `;
  for (const [item, words] of Object.entries(ITEMS)) {
    if (words.some((w) => t.includes(` ${w} `) || (/[^\x00-\x7F]/.test(w) && t.includes(w)))) return item;
  }
  return null;
}

function detectType(text, name, amount) {
  const t = text.toLowerCase();
  if (/\?\s*$/.test(t) || has(t, WORDS.query)) {
    // "baaki" alone is a credit word, but "evlo baaki" is a question
    if (!amount || /(evlo|evvalavu|how much|எவ்வளவு|yaaru|who)/.test(t)) return 'query';
  }
  if (has(t, WORDS.payment)) return 'payment';
  if (has(t, WORDS.sale)) return 'sale';
  if (has(t, WORDS.credit)) return 'credit';
  if (amount && name) return 'credit';
  if (amount) return 'sale';
  return 'unknown';
}

function detectQuery(text) {
  const t = text.toLowerCase();
  if (/(remind|reminder|yaaru|who|யாரு|follow)/.test(t)) return 'who_to_remind';
  if (/(today|inniku|indru|summary|total|மொத்தம்|இன்னைக்கு)/.test(t) && !extractName(text)) return 'today';
  return 'balance';
}

function parseRules(text) {
  const raw = String(text || '').trim();
  const amount = extractAmount(raw);
  const name = extractName(raw);
  const type = detectType(raw, name, amount);
  const lang = detectLang(raw);
  const out = { type, name, amount, item: extractItem(raw), lang, raw, source: 'rules' };
  if (type === 'query') out.query = detectQuery(raw);
  let confidence = 0.4;
  if (type !== 'unknown') confidence += 0.2;
  if (amount) confidence += 0.2;
  if (name || type === 'sale') confidence += 0.2;
  out.confidence = Math.min(1, Number(confidence.toFixed(2)));
  return out;
}

module.exports = { parseRules, detectLang, extractName };
