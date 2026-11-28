// Explore tab content: short guides a shopkeeper can read or listen to, daily prompts,
// and guided voice routines. Written for this app.

const GUIDES = [
  {
    id: 'collect-politely',
    collection: 'get your money back',
    minutes: 2,
    title: 'collect credit without losing a customer',
    tone: ['#2f5a48', '#e0a03a'],
    body: [
      'most regulars are not trying to avoid you. they forget, or they are waiting for their own salary. a reminder that sounds like a friendly nudge gets paid faster than one that sounds like a demand.',
      'remind early. a ₹300 due that is one week old is easy to pay. the same ₹300 after two months feels heavy, and people start to avoid the shop.',
      'use their language and their name. “vanakkam selvi akka, your due is ₹300, pay when convenient” works better than a cold number.',
      'pick a calm time. evenings after work, or the day after salary day, are good. avoid reminding in front of other customers.',
      'when they pay, say it out loud to kanakkupillai at once. a clean book is your best proof if there is ever a doubt.',
    ],
  },
  {
    id: 'credit-limit',
    collection: 'get your money back',
    minutes: 2,
    title: 'set a simple credit limit',
    tone: ['#b9573f', '#e0a03a'],
    body: [
      'a credit limit is not rude. it protects both you and the customer from a due that grows too big to clear.',
      'start with what a family buys in a week. for most homes that is ₹500 to ₹1,500. new customers start lower, trusted regulars higher.',
      'check the customers tab before giving more. if someone is past their limit or past 30 days, ask for part payment first.',
      'tell people the rule once, kindly, and apply it the same way for everyone. fairness is what keeps trust.',
    ],
  },
  {
    id: 'close-the-day',
    collection: 'run a calm shop',
    minutes: 1,
    title: 'close the day in two minutes',
    tone: ['#3f5f58', '#56727a'],
    body: [
      'before you pull the shutter, count the galla and check your upi app. then open explore and start the close the day routine.',
      'say the cash total, then the upi total. say any kadan you forgot to log during the rush.',
      'kanakkupillai reads back the day: sales, kadan given, money received and who to remind tomorrow.',
      'two minutes a day means you never sit with a confusing notebook at month end.',
    ],
  },
  {
    id: 'cash-and-upi',
    collection: 'run a calm shop',
    minutes: 2,
    title: 'cash and upi in one book',
    tone: ['#56727a', '#2f5a48'],
    body: [
      'the soundbox tells you money arrived. it does not tell you who still owes, or how much cash is in the drawer.',
      'log upi totals as a sale once a day, say “upi sale 2,400”. log cash sales the same way.',
      'payments for old dues are different. say who paid, “ramu paid 200 on upi”, so it clears his balance.',
      'now one screen shows the whole day, whatever way the money came in.',
    ],
  },
  {
    id: 'how-to-speak',
    collection: 'talk to kanakkupillai',
    minutes: 1,
    title: 'how to speak your entries',
    tone: ['#e0a03a', '#b9573f'],
    body: [
      'say it the way you would write it in the notebook. name, amount, and what happened.',
      '“ramu ku 200 kadan” is credit. “kumar paid 500” is a payment. “cash sale 450” is a sale.',
      'mix languages freely. tamil and english in one sentence are both fine.',
      'after the read back, say சரி or yes to save. say இல்லை or no to try again.',
    ],
  },
];

const ROUTINES = [
  {
    id: 'close-day',
    title: 'close the day',
    desc: 'count the galla by voice and hear the day back',
    minutes: 2,
    goal: 'Run the end-of-day close. Ask, one at a time: total cash sales today, total UPI sales today, any credit (kadan) given that was not logged, any payments received that were not logged. Save each amount the user says with add_entry (cash and UPI totals as sales, item "cash" or "upi"). When the user says that is all, call today_summary and read back the day in two or three sentences, then name who to remind tomorrow.',
    steps: {
      ta: ['இன்னைக்கு கேஷ் விற்பனை எவ்வளவு?', 'UPI ல எவ்வளவு வந்தது?', 'எழுதாத கடன் ஏதாவது இருக்கா? இல்லைன்னா "இல்லை" சொல்லுங்க.'],
      en: ['how much were cash sales today?', 'how much came in on upi?', 'any kadan you did not log yet? say no if none.'],
    },
    items: ['cash', 'upi', null],
  },
  {
    id: 'morning-check',
    title: 'morning check',
    desc: 'who to remind today, and how much is out',
    minutes: 1,
    goal: 'Give a short morning briefing: total pending dues, the 2 or 3 customers to remind today (oldest dues first), and one practical tip. Then ask if the user wants to log anything.',
  },
  {
    id: 'chase-dues',
    title: 'chase old dues',
    desc: 'go through overdue customers one by one',
    minutes: 3,
    goal: 'Go through customers with dues older than 7 days, oldest first, one at a time. For each, say the name, amount and age, and ask whether to send a WhatsApp reminder, log a payment, or skip. Use the tools to act on the answer.',
  },
];

const PROMPTS = [
  'who took kadan today?',
  'did anyone settle their dues?',
  'how was the galla today?',
  'any big sale worth noting?',
  'who should get a reminder today?',
  'what came in on upi today?',
  'anything you forgot to write during the rush?',
];

const TIPS = [
  'a small due reminded early is paid faster than a big one reminded late.',
  'say the entry the moment the customer leaves. memory fades by evening.',
  'a clean book is your best proof if there is ever a doubt.',
  'regulars who pay on time deserve a thank you, too.',
];

function promptOfDay(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  const day = Math.floor((date - start) / 864e5);
  return PROMPTS[day % PROMPTS.length];
}

module.exports = { GUIDES, ROUTINES, PROMPTS, TIPS, promptOfDay };
