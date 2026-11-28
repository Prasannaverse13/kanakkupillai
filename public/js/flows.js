// Voice and writing flows: pesu (hands-free talk), record + confirm, type, answers.

import { S, I, LANGS, LANG_ORDER, $, $$, esc, money, haptic, api, refresh, toast, overlay, closeOverlay, openSheet, closeSheet, typeWord, stamp, toggle } from './core.js';
import { listen, canListen, speak, stopSpeaking, blobMeter, sttMode, chime, micLevel } from './voice.js';
import { render } from './tabs.js';

const EXAMPLES = [
  ['Ramu ku 200 rupai kadan', 'credit · tamil'],
  ['Kumar paid 500', 'payment · english'],
  ['ராமுவுக்கு இருநூறு கடன்', 'credit · தமிழ்'],
  ['cash sale 450', 'sale · english'],
  ['Selvi akka evlo baaki?', 'ask a balance'],
  ['yaaru ku reminder anuppanum?', 'who to remind'],
];

async function refreshAndRender() { await refresh(); render(); }

// ======================================================================
// pesu: hands-free conversation (like a voice call with your accountant)
// ======================================================================
export function openPesu({ routine = null, title = null, firstText = '' } = {}) {
  let lang = S.lang;
  let night = Boolean(S.data.profile.nightMode);
  const messages = [];
  let step = 0;
  let session = null;
  let paused = false;
  let busy = false;
  let alive = true;
  let silentTries = 0;
  let lastSaved = null;
  let stopLevel = null;
  const voiceOK = canListen();

  const ov = overlay(`
    <div class="arch ${night ? 'night' : ''}" id="arch"><i></i><i></i><i></i></div>
    <span class="rec-dot" id="dot"></span>
    <div class="ov-head">
      <button class="x-btn glassy" data-close aria-label="close">${I.x}</button>
      <span class="ov-label">${I.wave} ${esc(title || 'pesu')}</span>
      <button class="x-btn glassy right" id="more" aria-label="more options">${I.more}</button>
    </div>
    <div class="talk">
      <p class="talk-state" id="state"><i></i><span>connecting…</span></p>
      <h2 class="talk-reply" id="reply"></h2>
      <p class="talk-said" id="said"></p>
      <div class="talk-acts" id="acts"></div>
    </div>
    <div class="talk-type" id="typebox" ${voiceOK ? 'hidden' : ''}>
      <input id="tin" placeholder="type here, or use wispr flow" enterkeyhint="send" />
      <button class="round light" id="tsend" aria-label="send">${I.send}</button>
    </div>
    <div class="talk-controls">
      <button class="round glassy" id="kb" aria-label="type instead">${I.keyboard}</button>
      <button class="talk-orb" id="orb" aria-label="pause or talk"><span>${I.wave}</span></button>
      <button class="round glassy" id="finish" aria-label="finish">${I.check}</button>
    </div>`, { cls: `pesu ${night ? 'night' : ''}`, onClose: () => { alive = false; session?.abort(); levelOff(); stopSpeaking(); refreshAndRender(); } });
  const el = ov.el;
  const state = (t, key) => { $('#state span', el).textContent = t; el.dataset.state = key || t.replace(/[^a-z]/g, ''); };
  const levelOff = () => { stopLevel?.(); stopLevel = null; };
  const said = $('#said', el);
  const reply = $('#reply', el);
  const acts = $('#acts', el);

  const showActions = (actions = []) => {
    for (const a of actions) {
      if (a.kind === 'saved') {
        lastSaved = a.entry;
        const card = document.createElement('div');
        card.className = 'act-card';
        card.innerHTML = `<span class="dot ${a.entry.type}"></span><span>${esc(a.entry.type === 'sale' ? `sale${a.entry.item ? ` · ${a.entry.item}` : ''}` : (a.entry.name || '').toLowerCase())} · ${typeWord[a.entry.type]} <b>${money(a.entry.amount)}</b></span><button>undo</button>`;
        card.querySelector('button').onclick = async () => {
          await api(`/api/entries/${a.entry.id}`, { method: 'DELETE' });
          card.classList.add('undone'); card.querySelector('button').remove();
          toast('removed from the book');
        };
        acts.prepend(card);
      }
      if (a.kind === 'reminder') {
        const card = document.createElement('a');
        card.className = 'act-card link';
        card.href = a.url; card.target = '_blank'; card.rel = 'noopener';
        card.innerHTML = `${I.chat}<span>remind ${esc(a.name.toLowerCase())} on whatsapp</span><b>send</b>`;
        acts.prepend(card);
      }
    }
    while (acts.children.length > 4) acts.lastChild.remove();
  };

  const turn = async (text, start = false) => {
    if (!alive) return;
    busy = true;
    session?.abort();
    levelOff();
    state('thinking…');
    if (text) { said.textContent = `you said: “${text}”`; said.classList.add('done'); messages.push({ role: 'user', content: text }); }
    try {
      const out = await api('/api/talk', { method: 'POST', body: { messages, text, lang, routine, step, start } });
      if (!alive) return;
      if (typeof out.step === 'number') step = out.step;
      messages.push({ role: 'assistant', content: out.reply });
      reply.textContent = out.reply;
      reply.style.animation = 'none'; void reply.offsetWidth; reply.style.animation = '';
      showActions(out.actions);
      if (out.actions?.length) haptic(20);
      state('speaking…');
      await speak(out.reply, lang);
      if (out.done) { state('done · tap ✓ to finish'); busy = false; return; }
    } catch (err) {
      reply.textContent = err.message;
    }
    busy = false;
    // a short gap so the mic does not catch the end of our own voice
    if (alive && !paused) setTimeout(hear, 350);
  };

  const hear = () => {
    if (!alive || paused || busy) return;
    if (!voiceOK) { state('type your reply'); return; }
    state('listening · speak now', 'listening');
    said.textContent = 'your words appear here…';
    said.classList.remove('done', 'live');
    chime('start');
    const setLvl = (l) => el.style.setProperty('--lvl', l.toFixed(3));
    stopLevel = micLevel(setLvl);
    session = listen({
      lang,
      continuous: false,
      maxMs: 20000,
      onLevel: setLvl,
      onText: (fin, interim) => {
        const words = `${fin} ${interim === '…' ? '' : interim}`.trim();
        state('hearing you…', 'listening');
        said.classList.add('live');
        said.textContent = words || 'hearing you…';
      },
      onStatus: (s) => state(s),
      onEnd: (text, info) => {
        levelOff();
        if (!alive || paused) return;
        if (info?.retry) { setTimeout(hear, 300); return; }
        if (text) { silentTries = 0; chime('got'); state('got it', 'thinking'); turn(text); return; }
        silentTries += 1;
        if (silentTries < 3) { state('i did not hear anything. try again…', 'listening'); setTimeout(hear, 900); }
        else { paused = true; chime('off'); state('paused · tap the orb to talk', 'paused'); el.classList.add('paused'); }
      },
    });
  };

  const send = () => { const v = $('#tin', el).value.trim(); if (!v) return; $('#tin', el).value = ''; turn(v); };
  $('#tsend', el).onclick = send;
  $('#tin', el).onkeydown = (e) => { if (e.key === 'Enter') send(); };
  $('#kb', el).onclick = () => { const b = $('#typebox', el); b.hidden = !b.hidden; if (!b.hidden) $('#tin', el).focus(); };
  $('#finish', el).onclick = () => closeOverlay(el);
  $('#orb', el).onclick = () => {
    haptic();
    if (paused) { paused = false; silentTries = 0; el.classList.remove('paused'); stopSpeaking(); hear(); }
    else if (el.dataset.state === 'speaking') { stopSpeaking(); }
    else { paused = true; session?.abort(); levelOff(); stopSpeaking(); state('paused · tap the orb to talk', 'paused'); el.classList.add('paused'); }
  };
  $('#more', el).onclick = () => {
    const sh = openSheet(`
      <h2>more</h2>
      <div class="set-list">
        <div class="set-row">${I.moon}<span>night mode</span>${toggle('nm', night)}</div>
        <button class="set-row" id="sv">${I.speaker}<span>swap voice</span><small>${esc(S.data.openai ? S.data.profile.voice : 'phone voice')}</small></button>
        <button class="set-row" id="sl">${I.lang}<span>language</span><small>${LANGS[lang].label}</small></button>
      </div>`);
    $('#nm', sh).onclick = async (e) => {
      night = !night;
      e.currentTarget.classList.toggle('on', night);
      el.classList.toggle('night', night); $('#arch', el).classList.toggle('night', night);
      await api('/api/profile', { method: 'POST', body: { nightMode: night } });
    };
    $('#sv', sh).onclick = () => openVoicePicker();
    $('#sl', sh).onclick = (e) => { lang = LANG_ORDER[(LANG_ORDER.indexOf(lang) + 1) % 3]; e.currentTarget.querySelector('small').textContent = LANGS[lang].label; };
  };
  ov.cleanup = () => { alive = false; session?.abort(); levelOff(); };

  if (firstText) turn(firstText);
  else turn('', true);
}

// ======================================================================
// voice picker ("choose a voice")
// ======================================================================
export function openVoicePicker() {
  const voices = S.data.openai ? S.data.voices : ['device'];
  const current = S.data.openai ? S.data.profile.voice : 'device';
  const sh = openSheet(`
    <h2 class="center">choose a voice</h2>
    <div class="picker-wave">${I.wave}</div>
    <div class="wheel" id="wheel">
      <div class="wheel-pad"></div>
      ${voices.map((v) => `<button class="wheel-item ${v === current ? 'on' : ''}" data-v="${v}">${v === 'device' ? 'phone voice' : v}</button>`).join('')}
      <div class="wheel-pad"></div>
    </div>
    ${S.data.openai ? '' : '<p class="muted center">add an OpenAI key in .env for natural ai voices.</p>'}`);
  const wheel = $('#wheel', sh);
  const items = $$('.wheel-item', sh);
  const pick = async (btn, preview = true) => {
    items.forEach((b) => b.classList.toggle('on', b === btn));
    const v = btn.dataset.v;
    S.data.profile.voice = v;
    await api('/api/profile', { method: 'POST', body: { voice: v } });
    if (preview) speak({ ta: 'வணக்கம், நான் உங்க கணக்குப்பிள்ளை.', en: 'vanakkam, I am your kanakkupillai.' }[S.lang], S.lang, v);
  };
  items.forEach((b) => { b.onclick = () => { b.scrollIntoView({ block: 'center', behavior: 'smooth' }); pick(b); }; });
  const on = items.find((b) => b.classList.contains('on')) || items[0];
  setTimeout(() => on?.scrollIntoView({ block: 'center' }), 60);
  let t;
  wheel.onscroll = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const mid = wheel.getBoundingClientRect().top + wheel.clientHeight / 2;
      const near = items.reduce((a, b) => (Math.abs(b.getBoundingClientRect().top + 20 - mid) < Math.abs(a.getBoundingClientRect().top + 20 - mid) ? b : a));
      if (!near.classList.contains('on')) pick(near);
    }, 180);
  };
}

// ======================================================================
// record: one entry, live transcript, then confirm
// ======================================================================
export function openRecord(mode = 'entry') {
  if (!canListen()) { openTypePage({ note: 'voice is not available in this browser. type here, or dictate with wispr flow.' }); return; }
  let lang = S.lang;
  const isAsk = mode === 'ask';
  const ov = overlay(`
    <span class="rec-dot"></span>
    <div class="ov-head">
      <button class="x-btn" data-close aria-label="close">${I.x}</button>
      <span class="ov-label">${I.mic} ${isAsk ? 'ask' : 'record'}</span>
      <button class="lang-chip" id="lang">${LANGS[lang].label}</button>
    </div>
    <h1 class="ov-title">${isAsk ? 'ask' : 'pesu'}</h1>
    <p class="ov-sub">${isAsk ? 'ask about anyone or the day. <em>“how much does selvi owe?”</em>' : 'say it like you write in the notebook. <em>“ramu ku 200 kadan.”</em>'}</p>
    <div class="blobs live" id="blobs"><span class="blob"></span><span class="blob"></span><span class="blob"></span></div>
    <p class="live-text" id="live">${sttMode() === 'openai' ? '<span class="interim">speak, i stop when you pause</span>' : ''}</p>
    <div class="rec-controls">
      <button class="stop" id="stop"><span class="ring"><i></i></span><span id="stop-label">listening…</span></button>
      <div class="side">
        <button class="round" id="to-type" aria-label="type instead">${I.pencil}</button>
        <button class="round muted" id="submit" aria-label="submit">${I.send}</button><span>submit</span>
      </div>
    </div>`);
  const el = ov.el;
  const live = $('#live', el);
  const meter = blobMeter($('#blobs', el));
  let text = '';
  let session = null;
  let done = false;

  const finish = (spoken) => {
    if (done) return;
    done = true;
    meter.stop();
    const said = (spoken || '').trim();
    if (!said) { closeOverlay(el); toast('i did not hear anything. try again?'); return; }
    $('#stop-label', el).textContent = 'thinking…';
    understandAndRoute(said, isAsk, el);
  };
  const start = () => {
    session?.abort();
    chime('start');
    session = listen({
      lang,
      onLevel: (l) => meter.level?.(l),
      onText: (fin, interim) => {
        meter.bump();
        $('#stop-label', el).textContent = 'hearing you…';
        live.innerHTML = `${esc(fin)} <span class="interim">${esc(interim)}</span>`;
        text = `${fin} ${interim === '…' ? '' : interim}`.trim();
        $('#stop', el)?.classList.toggle('ready', Boolean(fin || interim));
        $('#submit', el)?.classList.toggle('muted', !(fin || interim));
      },
      onStatus: (s) => { $('#stop-label', el).textContent = s; },
      onEnd: (fin, info) => { if (done) return; if (info?.retry) { start(); return; } finish(fin || text); },
    });
  };
  ov.cleanup = () => { done = true; session?.abort(); meter.stop(); };
  $('#stop', el).onclick = () => { haptic(); session?.stop(); if (session?.mode === 'device') setTimeout(() => finish(text), 450); };
  $('#submit', el).onclick = () => { session?.stop(); if (session?.mode === 'device') setTimeout(() => finish(text), 450); };
  $('#to-type', el).onclick = () => { closeOverlay(el); openTypePage({ prefill: text }); };
  $('#lang', el).onclick = (e) => {
    lang = LANG_ORDER[(LANG_ORDER.indexOf(lang) + 1) % 3];
    e.currentTarget.textContent = LANGS[lang].label;
    text = ''; live.textContent = '';
    start();
  };
  start();
}

// text -> meaning -> confirm screen, or an answer
export async function understandAndRoute(text, forceAsk = false, fromEl = null) {
  try {
    const p = await api('/api/understand', { method: 'POST', body: { text, lang: S.lang } });
    if (fromEl) closeOverlay(fromEl);
    if (p.type === 'query') openAnswer(text, p);
    else openConfirm(p);
  } catch (err) {
    if (fromEl) closeOverlay(fromEl);
    toast(err.message);
  }
}

// ======================================================================
// confirm: entry breakdown + read back + "sari" to save
// ======================================================================
function breakdownSentence(p) {
  const n = `<b>${esc((p.name || '').toLowerCase())}</b>`;
  const a = `<b>${money(p.amount)}</b>`;
  if (!p.ready) return esc(p.readBack);
  if (p.type === 'credit') {
    const after = (p.before || 0) + p.amount;
    return `${n} takes ${a} on credit${p.item ? ` for ${esc(p.item)}` : ''}. ${p.known ? `due goes from ${money(p.before)} to <span class="owed">${money(after)}</span>.` : 'a new customer in your khata.'}`;
  }
  if (p.type === 'payment') {
    const after = Math.max(0, (p.before || 0) - p.amount);
    return `${n} pays back ${a}. ${p.known ? `due drops to <span class="owed">${money(after)}</span>.` : 'they are not in your customer list yet.'}`;
  }
  return `a cash sale of ${a}${p.item ? ` for ${esc(p.item)}` : ''}. it goes into today's galla.`;
}

export function openConfirm(p) {
  const lang = p.lang || S.lang;
  const types = ['credit', 'payment', 'sale'];
  let tab = 'entry';
  let session = null;
  const ov = overlay('<div id="cf"></div>', { cls: 'confirm' });
  const el = ov.el;

  const draw = () => {
    $('#cf', el).innerHTML = `
      <div class="ov-head">
        <button class="x-btn" id="cx" aria-label="close">${I.x}</button>
        <div class="seg"><button data-seg="transcript" class="${tab === 'transcript' ? 'on' : ''}">transcript</button><button data-seg="entry" class="${tab === 'entry' ? 'on' : ''}">entry</button></div>
      </div>
      <div class="scroll">
        ${tab === 'entry' ? `
          <p class="section-label" style="margin-top:0">entry breakdown</p>
          <p class="breakdown">${breakdownSentence(p)}</p>
          <p class="section-label" style="margin-top:40px">details</p>
          <div class="chips">
            <button class="chip" data-edit="type"><span class="ast">✱</span>${p.type === 'unknown' ? 'pick type' : typeWord[p.type] || p.type}${I.edit}</button>
            ${p.type !== 'sale' ? `<button class="chip ${p.name ? '' : 'warn'}" data-edit="name"><span class="ast">✱</span>${esc((p.name || 'who?').toLowerCase())}${I.edit}</button>` : ''}
            <button class="chip ${p.amount ? '' : 'warn'}" data-edit="amount"><span class="ast">✱</span>${p.amount ? money(p.amount) : 'how much?'}${I.edit}</button>
            <button class="chip" data-edit="item"><span class="ast">✱</span>${esc(p.item || 'add item')}${I.edit}</button>
          </div>
          <p class="section-label" style="margin-top:40px">understood by</p>
          <p class="row-meta" style="font-size:16px">${p.source && !String(p.source).startsWith('rules') ? `ai · ${esc(p.source)}` : 'built in rules · no key needed'} · ${LANGS[lang]?.label || lang}</p>
        ` : `
          <p class="raw-meta">${stamp()}</p>
          <p class="raw-quote">${esc(p.raw)}</p>`}
      </div>
      <div class="ov-foot">
        <p class="listen-hint" id="hint"></p>
        ${p.ready ? `<button class="player" id="readback"><span class="orbit"></span><span class="player-text"><b>${esc(p.readBack)}</b><span class="player-track"><i></i></span></span>${I.play}</button>` : ''}
        <button class="pill-btn ${p.ready ? 'light' : ''}" id="save">${p.ready ? 'save' : 'pesu again'}</button>
      </div>`;
    $('#cx', el).onclick = () => closeOverlay(el);
    $$('[data-seg]', el).forEach((b) => { b.onclick = () => { tab = b.dataset.seg; session?.abort(); draw(); }; });
    $$('[data-edit]', el).forEach((b) => { b.onclick = () => { session?.abort(); editField(b.dataset.edit); }; });
    $('#save', el).onclick = () => (p.ready ? save() : (closeOverlay(el), setTimeout(() => openRecord('entry'), 380)));
    $('#readback', el)?.addEventListener('click', () => readBackAndListen());
  };

  const refreshReady = () => {
    p.ready = p.type !== 'unknown' && p.amount > 0 && (p.type === 'sale' || Boolean(p.name));
    const m = money(p.amount);
    const t = {
      ta: { credit: `${p.name}, ${m} கடன். சரியா?`, payment: `${p.name} ${m} கொடுத்தாங்க. சரியா?`, sale: `${m} விற்பனை. சரியா?` },
      en: { credit: `${p.name}, ${m} on credit. Correct?`, payment: `${p.name} paid ${m}. Correct?`, sale: `${m} sale. Correct?` },
    }[lang] || {};
    if (p.ready) p.readBack = t[p.type];
    const c = p.name && S.data.customers.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
    p.known = Boolean(c); p.before = c ? c.owed : 0; p.customerId = c ? c.id : undefined;
  };

  const editField = (field) => {
    if (field === 'type') {
      p.type = types[(types.indexOf(p.type) + 1) % types.length];
      if (p.type === 'sale') { p.name = null; p.customerId = undefined; }
      haptic(); refreshReady(); draw(); return;
    }
    const labels = { name: 'who is it?', amount: 'how much?', item: 'what for?' };
    const sh = openSheet(`
      <h2>${labels[field]}</h2>
      <input class="field-line" id="f" ${field === 'amount' ? 'inputmode="numeric"' : 'autocapitalize="words"'} value="${esc(p[field] || '')}" placeholder="${{ name: 'ramu', amount: '200', item: 'rice' }[field]}" />
      ${field === 'name' ? `<div class="chips" style="margin-top:14px">${S.data.customers.slice(0, 6).map((c) => `<button class="chip" data-pick="${esc(c.name)}">${esc(c.name.toLowerCase())}</button>`).join('')}</div>` : ''}
      ${field === 'item' ? `<div class="chips" style="margin-top:14px">${['rice', 'milk', 'oil', 'dal', 'sugar', 'tea', 'upi', 'cash'].map((c) => `<button class="chip" data-pick="${c}">${c}</button>`).join('')}</div>` : ''}
      <div class="btn-row"><button class="pill-btn small light" id="ok">done</button></div>`);
    const f = $('#f', sh);
    setTimeout(() => f.focus(), 350);
    const apply = (v) => {
      if (field === 'amount') p.amount = Math.round(Number(String(v).replace(/[^\d.]/g, ''))) || null;
      else p[field] = String(v).trim() || null;
      if (p.type === 'unknown') p.type = p.name ? 'credit' : 'sale';
      refreshReady(); closeSheet(); draw();
    };
    $('#ok', sh).onclick = () => apply(f.value);
    f.onkeydown = (e) => { if (e.key === 'Enter') apply(f.value); };
    $$('[data-pick]', sh).forEach((b) => { b.onclick = () => apply(b.dataset.pick); });
  };

  const save = async () => {
    session?.abort();
    const btn = $('#save', el);
    btn.textContent = 'saving…';
    try {
      const out = await api('/api/entries', { method: 'POST', body: { type: p.type, name: p.name, customerId: p.customerId, amount: p.amount, item: p.item, raw: p.raw, lang, source: 'voice' } });
      haptic(20);
      S.lastSaved = out.entry;
      closeOverlay(el);
      await refreshAndRender();
      toast(out.say, { label: 'undo', run: undo });
      speak(out.say, lang);
    } catch (err) { btn.textContent = 'save'; toast(err.message); }
  };

  const readBackAndListen = async () => {
    const rb = $('#readback', el);
    if (!rb) return;
    rb.classList.add('playing');
    await speak(p.readBack, lang);
    rb.classList.remove('playing');
    if (!canListen() || !el.isConnected) return;
    const hint = $('#hint', el);
    hint.textContent = `listening · ${LANGS[lang].hint}`; hint.classList.add('on');
    chime('start');
    session = listen({
      lang, continuous: false, maxMs: 7000, silenceMs: 1100,
      onText: (fin, interim) => {
        const heard = `${fin} ${interim}`;
        if (LANGS[lang].yes.test(heard) || LANGS.en.yes.test(heard)) { session?.abort(); hint.textContent = 'saving…'; save(); }
        else if (LANGS[lang].no.test(heard) || LANGS.en.no.test(heard)) { session?.abort(); closeOverlay(el); setTimeout(() => openRecord('entry'), 380); }
      },
      onEnd: () => { if (hint.isConnected) { hint.textContent = 'tap save, or the player to hear it again'; hint.classList.remove('on'); } },
    });
  };

  ov.cleanup = () => session?.abort();
  draw();
  if (p.ready) setTimeout(readBackAndListen, 650);
}

export async function undo() {
  if (!S.lastSaved) return;
  await api(`/api/entries/${S.lastSaved.id}`, { method: 'DELETE' });
  S.lastSaved = null;
  await refreshAndRender();
  toast('removed from the book');
}

// ======================================================================
// answer: the "dive deeper" conversation view for questions
// ======================================================================
export function openAnswer(question, answer) {
  const lang = answer?.lang || S.lang;
  const ov = overlay(`
    <div class="ov-head"><button class="x-btn" data-close aria-label="close">${I.x}</button></div>
    <div class="thread">
      <p class="q-date">${stamp()}</p>
      <p class="q-text">${esc(question)}</p>
      <p class="a-label">dive deeper</p>
      <p class="a-who"><span class="me">க</span></p>
      <p class="a-text" id="answer">${answer ? esc(answer.answer) : '<span class="typing"><i></i><i></i><i></i></span>'}</p>
      ${answer?.customer?.owed > 0 ? `<div style="margin-top:24px"><button class="pill-btn small light" id="remind">remind ${esc(answer.customer.name.toLowerCase())} on whatsapp</button></div>` : ''}
    </div>
    <div class="ask-row"><button class="pill-btn small dark" data-close>finish</button><button class="round" id="talk-more" aria-label="keep talking">${I.sparkle}</button></div>
    <div class="composer">
      <div class="field"><input id="q" placeholder="ask anything…" enterkeyhint="send" /><button class="mic" id="mic" aria-label="dictate">${I.mic}</button></div>
      <button class="wave" id="wave" aria-label="pesu">${I.wave}</button>
    </div>`);
  const el = ov.el;
  const q = $('#q', el);
  const send = (text) => { if (!text.trim()) return; closeOverlay(el); setTimeout(() => understandAndRoute(text), 200); };
  q.onkeydown = (e) => { if (e.key === 'Enter') send(q.value); };
  $('#wave', el).onclick = () => { closeOverlay(el); openPesu({ firstText: '' }); };
  $('#talk-more', el).onclick = () => { closeOverlay(el); openPesu({ firstText: question }); };
  $('#mic', el).onclick = () => {
    const s = listen({ lang, continuous: false, onText: (f, i) => { q.value = `${f} ${i === '…' ? '' : i}`.trim(); }, onEnd: (f, info) => { if (info?.retry) return; send(f || q.value); } });
    if (!s) toast('voice is not available here. type instead.');
  };
  $('#remind', el)?.addEventListener('click', async () => {
    const out = await api(`/api/customers/${answer.customer.id}/reminder`, { method: 'POST', body: { lang: S.lang } });
    window.open(out.url, '_blank', 'noopener');
  });
  if (answer) speak(answer.answer, lang);
}

// ======================================================================
// type: full-screen writing page with finish, dive deeper and suggest
// ======================================================================
export function openTypePage({ note = '', prefill = '' } = {}) {
  const ov = overlay(`
    <div class="ov-head">
      <button class="x-btn" data-close aria-label="close">${I.x}</button>
      <button class="chip-btn right" id="ex">${I.sparkle} examples</button>
    </div>
    <div class="write">
      <p class="q-date">${stamp()}</p>
      <p class="q-text">${esc(S.data.prompt)}</p>
      ${note ? `<p class="write-note">${esc(note)}</p>` : ''}
      <textarea id="t" class="write-area" placeholder="ramu ku 200 kadan…" rows="4">${esc(prefill)}</textarea>
    </div>
    <div class="write-actions" id="wa" ${prefill ? '' : 'hidden'}>
      <button class="pill-btn small dark" id="fin">finish</button>
      <button class="pill-btn small dark" id="deeper">dive deeper</button>
      <button class="round suggest" id="sug" aria-label="suggest">${I.sparkle}</button>
    </div>`, { cls: 'typepage' });
  const el = ov.el;
  const t = $('#t', el);
  setTimeout(() => t.focus(), 420);
  t.oninput = () => { $('#wa', el).hidden = !t.value.trim(); t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
  const finish = () => { const v = t.value.trim(); if (!v) return; understandAndRoute(v, false, el); };
  $('#fin', el).onclick = finish;
  t.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(); } };
  $('#deeper', el).onclick = () => { const v = t.value.trim(); closeOverlay(el); openPesu({ firstText: v }); };
  $('#ex', el).onclick = () => openExamples((text) => { t.value = text; t.oninput(); });
  $('#sug', el).onclick = () => openSuggest(el, t);
}

function openSuggest(parent, textarea) {
  const panel = document.createElement('div');
  panel.className = 'suggest-panel';
  const opts = [
    ['log a credit', () => insert(' ku  kadan', 0)],
    ['log a payment', () => insert(' paid ', 0)],
    ['log a cash sale', () => insert('cash sale ', 10)],
    ['who owes me?', () => run('yaaru ku reminder anuppanum?')],
    ["today's total", () => run('inniku evlo vikkal?')],
    ['close the day', () => { closeOverlay(parent); openPesu({ routine: 'close-day', title: 'close the day' }); }],
  ];
  panel.innerHTML = `<p class="sp-title">${I.sparkle} suggest</p>${opts.map(([l], i) => `<button class="sp-opt" data-i="${i}" style="--d:${i}">${l}</button>`).join('')}<button class="sp-close" aria-label="close">${I.x}</button>`;
  parent.appendChild(panel);
  const close = () => { panel.classList.add('closing'); setTimeout(() => panel.remove(), 300); };
  function insert(s, caret) { textarea.value = s; textarea.oninput(); textarea.focus(); textarea.setSelectionRange(caret, caret); close(); }
  function run(q) { close(); understandAndRoute(q, false, parent); }
  $$('.sp-opt', panel).forEach((b) => { b.onclick = () => opts[Number(b.dataset.i)][1](); });
  $('.sp-close', panel).onclick = close;
}

export function openExamples(onPick) {
  const sh = openSheet(`
    <h2>what can i say?</h2>
    <p class="muted">tap one to try it. mix languages freely.</p>
    ${EXAMPLES.map(([t, d]) => `<button class="example" data-ex="${esc(t)}">${esc(t)}<small>${esc(d)}</small></button>`).join('')}`);
  $$('[data-ex]', sh).forEach((b) => {
    b.onclick = () => { closeSheet(); if (onPick) onPick(b.dataset.ex); else understandAndRoute(b.dataset.ex); };
  });
}
