// Run with: npm test
const assert = require('assert');
const { parseRules } = require('../src/parser');
const { extractAmount } = require('../src/numbers');

const cases = [
  ['Ramu ku 200 rupai kadan kuduthen', { type: 'credit', name: 'Ramu', amount: 200, lang: 'ta' }],
  ['Ramukku irunooru kadan', { type: 'credit', name: 'Ramu', amount: 200 }],
  ['ராமுவுக்கு இருநூறு கடன் கொடுத்தேன்', { type: 'credit', name: 'ராமு', amount: 200, lang: 'ta' }],
  ['Murugan anna kitta rendu aayiram kadan', { type: 'credit', name: 'Murugan anna', amount: 2000 }],
  ['Selvi akka 300 katti', { type: 'payment', name: 'Selvi akka', amount: 300 }],
  ['செல்வி அக்கா முன்னூறு ரூபாய் கட்டி', { type: 'payment', amount: 300, lang: 'ta' }],
  ['Kumar anna ku 500 kadan', { type: 'credit', name: 'Kumar anna', amount: 500, lang: 'ta' }],
  ['Kumar paid 500', { type: 'payment', name: 'Kumar', amount: 500, lang: 'en' }],
  ['Raju ku irunooru paal kadan', { type: 'credit', name: 'Raju', amount: 200, item: 'milk' }],
  ['innaiku 4200 vithen', { type: 'sale', amount: 4200 }],
  ['cash sale 150', { type: 'sale', amount: 150 }],
  ['Ravi paid 1,200', { type: 'payment', name: 'Ravi', amount: 1200, lang: 'en' }],
  ['Kumar anna evlo baaki?', { type: 'query', name: 'Kumar anna', query: 'balance' }],
  ['Ramu 200 on credit', { type: 'credit', name: 'Ramu', amount: 200, lang: 'en' }],
  ['yaaru ku reminder anuppanum', { type: 'query', query: 'who_to_remind' }],
  ['inniku evlo vikkal', { type: 'query', query: 'today' }],
];

let pass = 0;
for (const [text, want] of cases) {
  const got = parseRules(text);
  try {
    for (const [k, v] of Object.entries(want)) assert.strictEqual(got[k], v, `${k}: got ${got[k]}, want ${v}`);
    pass += 1;
  } catch (err) {
    console.error(`FAIL  "${text}"  ${err.message}`);
  }
}
assert.strictEqual(extractAmount('ainooru'), 500);
assert.strictEqual(extractAmount('rendu aayiram'), 2000);
assert.strictEqual(extractAmount('two thousand five hundred'), 2500);
assert.strictEqual(extractAmount('₹1,50,000'), 150000);
console.log(`${pass}/${cases.length} speech cases pass, number words ok`);
if (pass !== cases.length) process.exit(1);
