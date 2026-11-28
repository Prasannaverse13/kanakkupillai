// Spoken number words in Tamil and English -> integer.
// Works on romanised speech ("irunooru", "two hundred") and Tamil script.

const UNITS = {
  // english
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // tamil (romanised)
  onnu: 1, oru: 1, rendu: 2, irandu: 2, moonu: 3, moonru: 3, naalu: 4, naangu: 4, anju: 5,
  ainthu: 5, aaru: 6, ezhu: 7, elu: 7, ettu: 8, onbadhu: 9, ombodhu: 9, pathu: 10, paththu: 10,
  irubadhu: 20, irupathu: 20, muppadhu: 30, naarpadhu: 40, aimbadhu: 50, ambadhu: 50,
  arubadhu: 60, ezhubadhu: 70, enbadhu: 80, thonnooru: 90,
  // tamil script
  'ஒன்று': 1, 'ஒரு': 1, 'இரண்டு': 2, 'ரெண்டு': 2, 'மூன்று': 3, 'நான்கு': 4, 'நாலு': 4,
  'ஐந்து': 5, 'அஞ்சு': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'பத்து': 10,
  'இருபது': 20, 'முப்பது': 30, 'நாற்பது': 40, 'ஐம்பது': 50,
};

// Tamil packs hundreds into one word: irunooru = 200.
const FIXED = {
  nooru: 100, nuru: 100, irunooru: 200, munnooru: 300, naanooru: 400, ainooru: 500,
  arunooru: 600, ezhunooru: 700, ennooru: 800, tholaayiram: 900,
  'நூறு': 100, 'இருநூறு': 200, 'முன்னூறு': 300, 'நானூறு': 400, 'ஐநூறு': 500,
  'அறுநூறு': 600, 'எழுநூறு': 700, 'எண்ணூறு': 800, 'தொள்ளாயிரம்': 900,
  rendaayiram: 2000, moovaayiram: 3000, naalaayiram: 4000, anjaayiram: 5000, pathaayiram: 10000,
  'ரெண்டாயிரம்': 2000, 'மூவாயிரம்': 3000, 'நாலாயிரம்': 4000, 'ஐயாயிரம்': 5000,
};

const MULTIPLIERS = {
  hundred: 100,
  thousand: 1000,
  aayiram: 1000, ayiram: 1000, 'ஆயிரம்': 1000,
  lakh: 100000, lac: 100000, latcham: 100000, 'லட்சம்': 100000,
};

const DIGIT_MAP = {
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4', '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
};

function normaliseDigits(text) {
  return text.replace(/[௦-௯]/g, (d) => DIGIT_MAP[d] || d);
}

function stripTamilSuffix(word) {
  // "நூறுக்கு" -> "நூறு", "ஆயிரத்துக்கு" -> "ஆயிரம்", "aayirathukku" -> "aayiram"
  if (/த்து(க்கு)?$/u.test(word)) return word.replace(/த்து(க்கு)?$/u, 'ம்');
  if (/athu(kku)?$/.test(word)) return word.replace(/athu(kku)?$/, 'am');
  return word.replace(/(க்கு|kku|ukku)$/u, '');
}

// Returns the first spoken amount found in the text, or null.
function wordsToNumber(text) {
  const tokens = normaliseDigits(text.toLowerCase())
    .replace(/[₹,.!?]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let seen = false;

  const flush = () => {
    total += current;
    current = 0;
  };

  for (const raw of tokens) {
    const word = raw in FIXED || raw in UNITS || raw in MULTIPLIERS ? raw : stripTamilSuffix(raw);
    if (word in FIXED) {
      current += FIXED[word];
      seen = true;
    } else if (word in UNITS) {
      current += UNITS[word];
      seen = true;
    } else if (word in MULTIPLIERS) {
      const m = MULTIPLIERS[word];
      current = (current || 1) * m;
      if (m >= 1000) flush();
      seen = true;
    } else if (/^\d+$/.test(word) && seen) {
      current += Number(word);
    } else if (seen && !['and', 'aur', 'um', 'rupees', 'rupai', 'rs'].includes(word)) {
      break; // number phrase ended
    }
  }
  flush();
  return seen && total > 0 ? Math.round(total) : null;
}

function extractAmount(text) {
  const clean = normaliseDigits(text);
  // "₹1,200" / "1200 rupees" / "rs 50"
  const digit = clean.match(/(?:₹|rs\.?\s*)?(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?/i);
  if (digit) {
    const value = Number(digit[1].replace(/,/g, ''));
    // "2 aayiram" / "5 sau" style
    const after = clean.slice(digit.index + digit[0].length).trim().split(/\s+/)[0] || '';
    const mult = MULTIPLIERS[after.toLowerCase()];
    return mult ? value * mult : value;
  }
  return wordsToNumber(text);
}

module.exports = { extractAmount, wordsToNumber, normaliseDigits };
