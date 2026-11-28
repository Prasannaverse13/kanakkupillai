// Secondary pages: settings and everything it opens, customer, entry, article, streak, calendar.

import { S, I, LANGS, LANG_ORDER, $, $$, esc, money, initial, tone, haptic, api, refresh, toast, overlay, closeOverlay, closeAllOverlays, openSheet, closeSheet, confirmModal, typeWord, dayLabel, timeLabel, stamp, toggle, startOfDay, DAY, glow } from './core.js';
import { speak, stopSpeaking, listen, canListen, blobMeter } from './voice.js';
import { render, go } from './tabs.js';
import { openVoicePicker } from './flows.js';
import { startOnboarding } from './onboard.js';

async function refreshAndRender() { await refresh(); render(); }

// ======================================================================
// settings
// ======================================================================
export function openSettings() {
  const p = S.data.profile;
  const ov = overlay(`
    <div class="ov-head"><button class="x-btn" data-close aria-label="back">${I.back}</button></div>
    <div class="scroll">
      <h1 class="ov-title">settings</h1>
      <div class="set-list">
        <button class="set-row" id="s-shop">${I.shop}<span>your shop</span><small>${esc(p.shop || p.name || 'add')}</small></button>
        <button class="set-row" id="s-rem">${I.bell}<span>reminders</span></button>
        <div class="set-row">${I.lock}<span>lock with passcode</span>${toggle('s-lock', p.locked)}</div>
        <button class="set-row" id="s-lang">${I.lang}<span>language</span><small>${LANGS[S.lang].label}</small></button>
        <button class="set-row" id="s-voice">${I.speaker}<span>voice</span><small>${esc(S.data.openai ? p.voice : 'phone voice')}</small></button>
        <button class="set-row" id="s-stt">${I.mic}<span>speech to text</span><small>${{ auto: 'auto', device: 'phone', openai: 'openai' }[p.speechEngine]}</small></button>
      </div>
      <div class="set-list">
        <button class="set-row" id="s-imp">${I.doc}<span>import entries</span><span class="pill-ico">${I.down}</span></button>
        <a class="set-row" href="/api/export.csv" download>${I.lines}<span>export entries</span><span class="pill-ico">${I.up}</span></a>
        <button class="set-row" id="s-erase">${I.trash}<span>erase my book</span></button>
        <button class="set-row" id="s-fb">${I.chat}<span>give feedback</span></button>
      </div>
      <div class="set-list">
        <button class="set-row" id="s-terms">${I.shield}<span>terms of service</span></button>
        <button class="set-row" id="s-priv">${I.lock}<span>privacy policy</span></button>
      </div>
      <div class="set-list">
        <button class="set-row" id="s-ai">${I.sparkle}<span>understanding</span><small>${S.data.openai ? 'openai on' : S.data.ai === 'demo-rules' ? 'built in' : esc(S.data.ai)}</small></button>
        <button class="set-row" id="s-about"><span class="mark-ico">க</span><span>about kanakkupillai</span></button>
      </div>
      <div class="set-list">
        <button class="set-row logout" id="s-logout">${I.logout}<span>log out</span></button>
      </div>
    </div>`, { onClose: refreshAndRender });
  const el = ov.el;
  $('#s-shop', el).onclick = () => editShop();
  $('#s-rem', el).onclick = () => openReminders();
  $('#s-lock', el).onclick = async (e) => {
    if (S.data.profile.locked) {
      if (!(await confirmModal({ title: 'turn off the lock?', body: 'anyone with this phone can open your book.', yes: 'turn off' }))) return;
      await api('/api/passcode', { method: 'POST', body: { code: null } });
      await refresh(); e.currentTarget.classList.remove('on'); toast('lock is off');
    } else openPasscode({ onDone: async () => { await refresh(); $('#s-lock', el)?.classList.add('on'); } });
  };
  $('#s-lang', el).onclick = async (e) => {
    const next = LANG_ORDER[(LANG_ORDER.indexOf(S.lang) + 1) % LANG_ORDER.length];
    await api('/api/profile', { method: 'POST', body: { lang: next } });
    await refresh();
    e.currentTarget.querySelector('small').textContent = LANGS[next].label;
  };
  $('#s-voice', el).onclick = () => openVoicePicker();
  $('#s-stt', el).onclick = async (e) => {
    const order = ['auto', 'device', 'openai'];
    let next = order[(order.indexOf(S.data.profile.speechEngine) + 1) % 3];
    if (next === 'openai' && !S.data.openai) { toast('openai speech needs a key in .env'); next = 'auto'; }
    await api('/api/profile', { method: 'POST', body: { speechEngine: next } });
    await refresh();
    e.currentTarget.querySelector('small').textContent = { auto: 'auto', device: 'phone', openai: 'openai' }[next];
  };
  $('#s-imp', el).onclick = () => openImport();
  $('#s-erase', el).onclick = async () => {
    const ok = await confirmModal({ title: 'erase your book?', body: 'every entry and customer is deleted from this shop. this cannot be undone.', yes: 'erase everything', danger: true });
    if (!ok) return;
    await api('/api/erase', { method: 'POST' });
    closeAllOverlays();
    await refresh();
    startOnboarding();
  };
  $('#s-logout', el).onclick = async () => {
    const locked = S.data.profile.locked;
    const ok = await confirmModal({
      title: 'log out?',
      body: locked ? 'your book stays saved. you need your passcode to open it again.' : 'your book stays saved on this shop. you will set up your name and shop again to come back in.',
      yes: 'log out',
    });
    if (!ok) return;
    closeAllOverlays();
    if (locked) { await lockScreen(); await refreshAndRender(); return; }
    await api('/api/profile', { method: 'POST', body: { onboarded: false } });
    await refresh();
    render();
    startOnboarding();
  };
  $('#s-fb', el).onclick = () => openFeedback();
  $('#s-terms', el).onclick = () => openText('terms of service', TERMS);
  $('#s-priv', el).onclick = () => openText('privacy policy', PRIVACY);
  $('#s-about', el).onclick = () => openText('about us', ABOUT);
  $('#s-ai', el).onclick = () => openText('understanding', S.data.openai ? AI_ON : AI_OFF);
}

function editShop() {
  const p = S.data.profile;
  const sh = openSheet(`
    <h2>your shop</h2>
    <p class="section-label">your name</p><input class="field-line" id="nm" value="${esc(p.name)}" placeholder="murugan" />
    <p class="section-label">shop name</p><input class="field-line" id="sh" value="${esc(p.shop)}" placeholder="murugan stores" />
    <div class="btn-row"><button class="pill-btn small light" id="sv">save</button></div>`);
  $('#sv', sh).onclick = async () => {
    await api('/api/profile', { method: 'POST', body: { name: $('#nm', sh).value, shop: $('#sh', sh).value } });
    await refresh(); closeSheet(); toast('saved');
  };
}

function openText(title, paras) {
  overlay(`
    <div class="ov-head"><button class="x-btn" data-close aria-label="back">${I.back}</button></div>
    <div class="scroll"><h1 class="ov-title small">${esc(title)}</h1>
      <div class="prose">${paras.map((t) => `<p>${esc(t)}</p>`).join('')}</div></div>`);
}

const ABOUT = [
  'kanakkupillai is the voice ledger for small shops in india. the name comes from the old tamil word for the shop accountant, the person who kept every rupee in order.',
  'shopkeepers give credit every day, but the notebook gets torn, names are forgotten and cash sales are never written. typing apps did not stick because the counter is busy and hands are full.',
  'so kanakkupillai listens. speak in tamil, english or a mix, and the book writes itself. it reads every entry back so nothing is saved by mistake.',
  'built for india runs on voice, by scaler and wispr. built hands free with wispr flow.',
];
const TERMS = [
  'kanakkupillai is a prototype made for a hackathon. it helps you keep a record of credit and sales. it is not an accounting, tax or legal service.',
  'you are responsible for checking that your entries are correct. always confirm the read back before saving.',
  'reminders are drafted for you and only sent when you tap send in whatsapp.',
];
const PRIVACY = [
  'your book is stored on the server that runs this app, in one file. there is no account and no advertising.',
  'without an ai key, everything is understood on the server by built in rules and nothing leaves it.',
  'if the shop owner adds an openai key, the words you speak or type, and notebook photos you import, are sent to openai to understand them and to make the spoken voice.',
  'erase my book in settings deletes every entry and customer.',
];
const AI_ON = ['openai is on. it powers the hands free pesu conversation, natural voices, speech to text when your browser has none, notebook photo import and written insights.', 'if openai is slow or fails, the built in rules take over so the book never stops.'];
const AI_OFF = ['the app is using its built in rules. they understand tamil and english shop speech with no key at all.', 'to turn on natural voices, a smarter pesu conversation, notebook photo import and ai insights, add OPENAI_API_KEY to the .env file and restart the app.'];

// ======================================================================
// reminders (morning / day / evening, like a mindful reminder)
// ======================================================================
export function openReminders({ onboarding = false, onDone } = {}) {
  const r = JSON.parse(JSON.stringify(S.data.profile.reminders));
  const slots = [['morning', I.sun, 'open shop'], ['day', I.flower, 'afternoon'], ['evening', I.moon, 'closing']];
  const ov = overlay(`
    <div class="ov-head"><button class="x-btn" data-close aria-label="close">${I.x}</button></div>
    <h1 class="ov-title mid">closing reminder</h1>
    <p class="ov-sub">a gentle nudge to close the day by voice. when should kanakkupillai remind you?</p>
    <div class="rem-cols">
      ${slots.map(([k, icon, label]) => `
        <div class="rem-col">
          <span class="rem-ico">${icon}</span><span class="rem-name">${k}</span><small>${label}</small>
          <input class="rem-time" type="time" data-t="${k}" value="${r[k].time}" />
          ${toggle(`r-${k}`, r[k].on)}
        </div>`).join('')}
    </div>
    <div class="ov-foot">
      <button class="pill-btn outline" id="skip">no, i'll wing it</button>
      <button class="pill-btn light" id="on">turn on reminders</button>
    </div>`, { cls: 'reminders' });
  const el = ov.el;
  slots.forEach(([k]) => {
    $(`#r-${k}`, el).onclick = (e) => { r[k].on = !r[k].on; e.currentTarget.classList.toggle('on', r[k].on); haptic(); };
    $(`[data-t="${k}"]`, el).onchange = (e) => { r[k].time = e.target.value; };
  });
  const save = async (enable) => {
    if (!enable) Object.values(r).forEach((x) => { x.on = false; });
    else if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } }
    await api('/api/profile', { method: 'POST', body: { reminders: r } });
    await refresh();
    closeOverlay(el);
    if (!onboarding) toast(enable ? 'reminders on while the app is open' : 'reminders off');
    onDone?.();
  };
  $('#skip', el).onclick = () => save(false);
  $('#on', el).onclick = () => save(true);
}

// ======================================================================
// passcode: set, confirm, and the lock screen
// ======================================================================
function keypad(title, sub, { back = true } = {}) {
  return `
    <div class="ov-head">${back ? `<button class="x-btn" data-close aria-label="back">${I.back}</button>` : ''}</div>
    <h1 class="pc-title">${esc(title)}</h1>
    <p class="pc-sub">${esc(sub)}</p>
    <div class="pc-slots">${'<span></span>'.repeat(4)}</div>
    <button class="pc-ok" id="pc-ok" aria-label="done">${I.check}</button>
    <div class="pc-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '‹'].map((k) => `<button data-k="${k}" ${k === '' ? 'disabled' : ''}>${k}</button>`).join('')}</div>`;
}

function bindKeypad(el, onFull) {
  let code = '';
  const slots = $$('.pc-slots span', el);
  const draw = () => {
    slots.forEach((s, i) => { s.textContent = code[i] ? '•' : ''; s.classList.toggle('on', Boolean(code[i])); });
    $('#pc-ok', el).classList.toggle('ready', code.length === 4);
  };
  $$('[data-k]', el).forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.k;
      haptic(6);
      if (k === '‹') code = code.slice(0, -1);
      else if (code.length < 4) code += k;
      draw();
    };
  });
  $('#pc-ok', el).onclick = () => { if (code.length === 4) onFull(code, () => { code = ''; draw(); }); };
  draw();
}

function shake(el) { const s = $('.pc-slots', el); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); haptic(60); }

export function openPasscode({ onDone } = {}) {
  const ov = overlay(keypad('set a new passcode', 'lock kanakkupillai with a private code, so only you can open your book.'), { cls: 'passcode' });
  const el = ov.el;
  let first = null;
  bindKeypad(el, async (code, reset) => {
    if (!first) {
      first = code; reset();
      $('.pc-title', el).textContent = 'confirm passcode';
      $('.pc-sub', el).textContent = 'type the same four numbers again.';
      return;
    }
    if (code !== first) {
      first = null; reset(); shake(el);
      $('.pc-title', el).textContent = 'set a new passcode';
      $('.pc-sub', el).textContent = 'those did not match. try again.';
      return;
    }
    await api('/api/passcode', { method: 'POST', body: { code } });
    $('.pc-title', el).textContent = 'passcode set';
    $('.pc-sub', el).textContent = 'your book is locked when you open the app.';
    $('.pc-slots', el).classList.add('done');
    haptic(20);
    setTimeout(() => { closeOverlay(el); onDone?.(); }, 900);
  });
}

export function lockScreen() {
  return new Promise((resolve) => {
    const ov = overlay(keypad('enter passcode', `welcome back${S.data.profile.name ? `, ${S.data.profile.name}` : ''}.`, { back: false }), { cls: 'passcode lock' });
    const el = ov.el;
    bindKeypad(el, async (code, reset) => {
      const out = await api('/api/unlock', { method: 'POST', body: { code } });
      if (out.ok) { closeOverlay(el); resolve(); } else { reset(); shake(el); }
    });
  });
}

// ======================================================================
// import: paste text or photograph the paper notebook, review, import
// ======================================================================
export function openImport() {
  const ov = overlay(`
    <div class="ov-head"><button class="x-btn" data-close aria-label="back">${I.back}</button><span class="ov-label">import entries</span></div>
    <div class="scroll">
      <h1 class="ov-title small">bring your old notebook</h1>
      <p class="ov-sub">paste lines from anywhere, or take a photo of a notebook page. you review everything before it is added.</p>
      <p class="section-label">paste text</p>
      <textarea class="field-line" id="imp-t" placeholder="ramu 200 kadan&#10;selvi akka paid 300&#10;cash sale 900"></textarea>
      <p class="section-label">photo of a notebook page</p>
      <label class="photo-drop ${S.data.openai ? '' : 'off'}">
        <input type="file" accept="image/*" capture="environment" id="imp-p" ${S.data.openai ? '' : 'disabled'} />
        ${I.camera}<span>${S.data.openai ? 'take or choose a photo' : 'needs an openai key in .env'}</span>
      </label>
      <img id="imp-prev" class="photo-prev" hidden alt="notebook page" />
    </div>
    <div class="ov-foot"><button class="pill-btn light" id="detect">find entries</button></div>`, { cls: 'import' });
  const el = ov.el;
  let image = null;
  $('#imp-p', el).onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    image = await shrink(file);
    const prev = $('#imp-prev', el); prev.src = image; prev.hidden = false;
  };
  $('#detect', el).onclick = async () => {
    const text = $('#imp-t', el).value.trim();
    if (!text && !image) { toast('paste some lines or add a photo'); return; }
    const btn = $('#detect', el); btn.textContent = image ? 'reading the page…' : 'finding entries…'; btn.disabled = true;
    try {
      const out = await api('/api/import/detect', { method: 'POST', body: image ? { image } : { text } });
      btn.textContent = 'find entries'; btn.disabled = false;
      if (!out.entries.length) { toast('no entries found. try clearer lines.'); return; }
      openImportReview(out.entries, el);
    } catch (err) { btn.textContent = 'find entries'; btn.disabled = false; toast(err.message); }
  };
}

// keep photos small so they upload fast on shop wifi
function shrink(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = img.width * scale; c.height = img.height * scale;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.src = URL.createObjectURL(file);
  });
}

function openImportReview(entries, parent) {
  const picked = entries.map(() => true);
  const ov = overlay('<div id="rv"></div>', { cls: 'review' });
  const el = ov.el;
  const draw = () => {
    const n = picked.filter(Boolean).length;
    $('#rv', el).innerHTML = `
      <div class="ov-head"><button class="x-btn" id="rb" aria-label="back">${I.back}</button><span class="ov-label">review entries</span></div>
      <div class="rv-top"><h2>${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} detected</h2>
        <button class="rv-all" id="all"><span class="box ${n === entries.length ? 'on' : ''}">${I.check}</span>${n === entries.length ? 'deselect all' : 'select all'}</button></div>
      <div class="scroll">
        ${entries.map((e, i) => `
          <div class="rv-item ${picked[i] ? 'on' : ''}" data-i="${i}">
            <button class="rv-check" data-i="${i}" aria-label="select">${I.check}</button>
            <div class="rv-main"><small>${esc(e.date || 'today')} · ${typeWord[e.type]}</small>
              <p>${esc(e.type === 'sale' ? 'cash sale' : (e.name || '').toLowerCase())} · ${money(e.amount)}${e.item ? ` · ${esc(e.item)}` : ''}</p></div>
            <button class="rv-edit" data-edit="${i}" aria-label="edit">${I.pencil}</button>
          </div>`).join('')}
      </div>
      <div class="ov-foot"><button class="pill-btn turmeric" id="go" ${n ? '' : 'disabled'}>import ${n} ${n === 1 ? 'entry' : 'entries'}</button></div>`;
    $('#rb', el).onclick = () => closeOverlay(el);
    $('#all', el).onclick = () => { const all = picked.every(Boolean); picked.fill(!all); draw(); };
    $$('.rv-check', el).forEach((b) => { b.onclick = () => { picked[b.dataset.i] = !picked[b.dataset.i]; haptic(); draw(); }; });
    $$('[data-edit]', el).forEach((b) => {
      b.onclick = () => {
        const e = entries[b.dataset.edit];
        const sh = openSheet(`<h2>edit entry</h2>
          <input class="field-line" id="en" value="${esc(e.name || '')}" placeholder="name (blank for a sale)" />
          <input class="field-line" id="ea" inputmode="numeric" value="${e.amount}" />
          <div class="chips" style="margin-top:12px">${['credit', 'payment', 'sale'].map((t) => `<button class="chip ${t === e.type ? 'sel' : ''}" data-t="${t}">${typeWord[t]}</button>`).join('')}</div>
          <div class="btn-row"><button class="pill-btn small light" id="ok">done</button></div>`);
        $$('[data-t]', sh).forEach((c) => { c.onclick = () => { e.type = c.dataset.t; $$('[data-t]', sh).forEach((x) => x.classList.toggle('sel', x === c)); }; });
        $('#ok', sh).onclick = () => { e.name = $('#en', sh).value.trim() || null; e.amount = Number($('#ea', sh).value) || e.amount; closeSheet(); draw(); };
      };
    });
    $('#go', el).onclick = async () => {
      const list = entries.filter((_, i) => picked[i]);
      const out = await api('/api/import/commit', { method: 'POST', body: { entries: list } });
      closeOverlay(el); closeOverlay(parent);
      await refreshAndRender();
      const done = overlay(`
        <div class="ov-head"></div>
        <div class="success"><span class="success-ico">${I.check}</span><h1 class="ov-title mid">import complete</h1>
          <p class="ov-sub">${out.saved} ${out.saved === 1 ? 'entry was' : 'entries were'} added to your book.</p></div>
        <div class="ov-foot"><button class="pill-btn light" data-close>done</button></div>`);
      done.el.querySelector('[data-close]').onclick = () => { closeAllOverlays(); S.selectedDay = null; go('entries'); };
    };
  };
  draw();
}

// ======================================================================
// feedback by voice
// ======================================================================
export function openFeedback() {
  const ov = overlay(`
    <span class="rec-dot" id="fdot" hidden></span>
    <div class="ov-head"><button class="x-btn" data-close aria-label="close">${I.x}</button><span class="ov-label">${I.mic} feedback</span></div>
    <h1 class="ov-title">feedback</h1>
    <p class="ov-sub">tell us what to make better. say it in any language. a small team is reading every word.</p>
    <div class="blobs" id="fb-blobs"><span class="blob"></span><span class="blob"></span><span class="blob"></span></div>
    <textarea class="fb-text" id="fb-t" placeholder="or type here" rows="3"></textarea>
    <div class="rec-controls">
      <button class="stop" id="fb-rec"><span class="ring"><i></i></span><span id="fb-label">tap to record</span></button>
      <div class="side">
        <button class="round" id="fb-type" aria-label="type">${I.pencil}</button>
        <button class="round muted" id="fb-send" aria-label="submit">${I.send}</button><span>submit</span>
      </div>
    </div>`, { cls: 'feedback' });
  const el = ov.el;
  const ta = $('#fb-t', el);
  let session = null; let meter = null; let recording = false;
  const ready = () => $('#fb-send', el).classList.toggle('muted', !ta.value.trim());
  ta.oninput = ready;
  const stop = () => { recording = false; session?.stop(); meter?.stop(); $('#fdot', el).hidden = true; $('#fb-label', el).textContent = 'tap to record'; $('#fb-blobs', el).classList.remove('live'); $('#fb-rec', el).classList.remove('ready'); };
  $('#fb-rec', el).onclick = () => {
    if (recording) { stop(); return; }
    if (!canListen()) { ta.focus(); toast('voice is not available here. type instead.'); return; }
    recording = true;
    $('#fdot', el).hidden = false; $('#fb-label', el).textContent = 'recording…'; $('#fb-blobs', el).classList.add('live'); $('#fb-rec', el).classList.add('ready');
    meter = blobMeter($('#fb-blobs', el));
    const before = ta.value ? `${ta.value} ` : '';
    session = listen({ lang: S.lang, maxMs: 90000, silenceMs: 3000, onText: (f, i) => { meter.bump(); ta.value = `${before}${f} ${i === '…' ? '' : i}`.trim(); ready(); }, onEnd: () => stop() });
  };
  $('#fb-type', el).onclick = () => { stop(); ta.focus(); };
  ov.cleanup = () => { session?.abort(); meter?.stop(); };
  $('#fb-send', el).onclick = () => {
    if (!ta.value.trim()) return;
    stop();
    const sh = openSheet(`<h2>want a reply?</h2><p class="muted">optional. leave your email and we will write back.</p>
      <input class="field-line" id="fe" type="email" placeholder="you@example.com" />
      <div class="btn-row"><button class="pill-btn small" id="fskip">skip</button><button class="pill-btn small light" id="fok">submit</button></div>`);
    const submit = async (email) => {
      await api('/api/feedback', { method: 'POST', body: { text: ta.value, email } });
      closeSheet(); closeOverlay(el);
      const done = overlay(`<div class="ov-head"></div><div class="success"><span class="success-ico">${I.heart}</span>
        <h1 class="ov-title mid">thank you</h1><p class="ov-sub">your feedback is in. it helps kanakkupillai get better for every shop.</p></div>
        <div class="ov-foot"><button class="pill-btn light" data-close>done</button></div>`);
      done.el.querySelector('[data-close]').onclick = () => closeOverlay(done.el);
    };
    $('#fskip', sh).onclick = () => submit('');
    $('#fok', sh).onclick = () => submit($('#fe', sh).value);
  };
}

// ======================================================================
// customer, entry, article, streak, month calendar
// ======================================================================
export async function openCustomer(cid) {
  const c = await api(`/api/customers/${cid}`);
  const sh = openSheet(`
    <div style="display:flex;align-items:center;gap:14px">
      <span class="avatar ${c.owed > 0 && c.days >= 30 ? 'overdue' : ''}" style="background:${tone(c.name)};width:56px;height:56px;font-size:22px">${initial(c.name)}</span>
      <h2>${esc(c.name.toLowerCase())}</h2>
    </div>
    <p class="big-owed">${money(c.owed)}</p>
    <p class="muted">${c.owed > 0 ? `due for ${c.days} ${c.days === 1 ? 'day' : 'days'}` : 'nothing pending'}</p>
    <div class="btn-row">
      ${c.owed > 0 ? '<button class="pill-btn small light" id="remind">remind on whatsapp</button>' : ''}
      <button class="pill-btn small" id="hear">hear it</button>
    </div>
    ${c.owed > 0 ? '<button class="pill-btn small outline full" id="settle" style="margin-top:10px">mark fully paid</button>' : ''}
    <p class="section-label">whatsapp number</p>
    <input class="field-line" id="wa-phone" inputmode="tel" placeholder="91 98xxxxxxx" value="${esc(c.phone || '')}" />
    <p class="section-label">history</p>
    ${c.history.map((e) => `
      <div class="row"><span class="dot ${e.type}"></span>
        <span class="row-main"><span class="row-title">${typeWord[e.type]}${e.item ? ` · ${esc(e.item)}` : ''}</span><span class="row-meta">${dayLabel(e.ts)} · ${timeLabel(e.ts)}</span></span>
        <span class="amt ${e.type === 'credit' ? 'owed' : 'in'}">${e.type === 'payment' ? '+' : ''}${money(e.amount)}</span></div>`).join('')}`);
  const phone = $('#wa-phone', sh);
  phone.onchange = () => api(`/api/customers/${cid}`, { method: 'PATCH', body: { phone: phone.value } }).then(() => toast('number saved'));
  $('#hear', sh).onclick = async () => {
    const p = await api('/api/understand', { method: 'POST', body: { text: `${c.name} ${S.lang === 'en' ? 'how much balance' : 'evlo baaki'}`, lang: S.lang } });
    speak(p.answer, S.lang);
  };
  $('#remind', sh)?.addEventListener('click', async () => {
    const out = await api(`/api/customers/${cid}/reminder`, { method: 'POST', body: { lang: S.lang } });
    const s2 = openSheet(`
      <h2>reminder</h2>
      <p class="muted">polite, in ${esc(LANGS[S.lang].label)}. opens whatsapp with this ready to send.</p>
      <textarea class="field-line" id="msg">${esc(out.text)}</textarea>
      <div class="btn-row"><a class="pill-btn small light" id="wa" href="${esc(out.url)}" target="_blank" rel="noopener">open whatsapp</a></div>`);
    const msg = $('#msg', s2);
    msg.oninput = () => { $('#wa', s2).href = out.url.replace(/text=.*/, `text=${encodeURIComponent(msg.value)}`); };
  });
  $('#settle', sh)?.addEventListener('click', async () => {
    if (!(await confirmModal({ title: `${c.name.toLowerCase()} paid ${money(c.owed)}?`, body: 'this adds a payment that clears the full due.', yes: 'mark paid' }))) return;
    await api('/api/entries', { method: 'POST', body: { type: 'payment', customerId: c.id, name: c.name, amount: c.owed, source: 'tap' } });
    closeSheet(); await refreshAndRender(); toast(`${c.name.toLowerCase()} is all clear`);
  });
}

export function openEntry(eid) {
  const e = S.data.entries.find((x) => x.id === eid);
  if (!e) return;
  let tab = 'entry';
  const ov = overlay('<div id="en"></div>', { cls: 'entry-page' });
  const el = ov.el;
  const draw = () => {
    $('#en', el).innerHTML = `
      <div class="ov-head">
        <button class="x-btn" id="ex" aria-label="close">${I.x}</button>
        <div class="seg"><button data-seg="transcript" class="${tab === 'transcript' ? 'on' : ''}">transcript</button><button data-seg="entry" class="${tab === 'entry' ? 'on' : ''}">entry</button></div>
        <button class="x-btn right" id="emore" aria-label="actions">${I.more}</button>
      </div>
      <div class="scroll">
        <h1 class="ov-title small">${esc(e.type === 'sale' ? `sale${e.item ? ` · ${e.item}` : ''}` : (e.name || 'someone').toLowerCase())}</h1>
        <p class="raw-meta">${stamp(e.ts)}</p>
        ${tab === 'entry' ? `
          <p class="big-owed" style="color:${e.type === 'payment' ? 'var(--leaf)' : e.type === 'sale' ? 'var(--text)' : 'var(--turmeric)'}">${e.type === 'payment' ? '+' : ''}${money(e.amount)}</p>
          <p class="section-label">details</p>
          <div class="chips">
            <span class="chip"><span class="ast">✱</span>${typeWord[e.type]}</span>
            ${e.item ? `<span class="chip"><span class="ast">✱</span>${esc(e.item)}</span>` : ''}
            <span class="chip"><span class="ast">✱</span>${{ voice: 'spoken', pesu: 'pesu talk', import: 'imported', tap: 'tapped', seed: 'demo' }[e.source] || 'spoken'}</span>
          </div>` : `<p class="raw-quote" style="margin-top:24px">${e.raw ? `“${esc(e.raw)}”` : '<span class="muted">no words saved for this entry.</span>'}</p>`}
      </div>
      <div class="ov-foot"><button class="pill-btn dark" id="done">done</button></div>`;
    $('#ex', el).onclick = () => closeOverlay(el);
    $('#done', el).onclick = () => closeOverlay(el);
    $$('[data-seg]', el).forEach((b) => { b.onclick = () => { tab = b.dataset.seg; draw(); }; });
    $('#emore', el).onclick = () => {
      const sh = openSheet(`<div class="set-list tight">
        <button class="set-row" id="ed">${I.pencil}<span>edit entry</span></button>
        <button class="set-row danger" id="dl">${I.trash}<span>delete entry</span></button></div>`);
      $('#dl', sh).onclick = async () => {
        closeSheet();
        if (!(await confirmModal({ title: 'delete this entry?', body: 'it is removed from your book and balances update. this cannot be undone.', yes: 'delete', danger: true }))) return;
        await api(`/api/entries/${eid}`, { method: 'DELETE' });
        closeOverlay(el); await refreshAndRender(); toast('entry deleted');
      };
      $('#ed', sh).onclick = () => {
        const s2 = openSheet(`<h2>edit entry</h2>
          ${e.type !== 'sale' ? `<p class="section-label">name</p><input class="field-line" id="xn" value="${esc(e.name || '')}" />` : ''}
          <p class="section-label">amount</p><input class="field-line" id="xa" inputmode="numeric" value="${e.amount}" />
          <p class="section-label">item</p><input class="field-line" id="xi" value="${esc(e.item || '')}" />
          <div class="btn-row"><button class="pill-btn small light" id="xs">save</button></div>`);
        $('#xs', s2).onclick = async () => {
          const upd = await api(`/api/entries/${eid}`, { method: 'PATCH', body: { name: $('#xn', s2)?.value, amount: $('#xa', s2).value, item: $('#xi', s2).value } });
          Object.assign(e, upd, { name: $('#xn', s2)?.value || e.name });
          closeSheet(); await refresh(); draw(); toast('entry updated');
        };
      };
    };
  };
  draw();
}

export function openArticle(g) {
  const ov = overlay(`
    <div class="ov-head"><button class="x-btn" data-close aria-label="close">${I.x}</button></div>
    <div class="scroll article">
      <span class="ex-meta">${esc(g.collection)} · ${g.minutes} min</span>
      <h1 class="art-title">${esc(g.title)}</h1>
      <div class="art-img" style="--a:${g.tone[0]};--b:${g.tone[1]}"><i></i><i></i></div>
      <div class="prose">${g.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
    </div>
    <div class="ov-foot"><button class="player" id="listen"><span class="orbit"></span><span class="player-text"><b>listen · ${g.minutes} min</b><span class="player-track"><i></i></span></span><span id="pp">${I.play}</span></button></div>`, { cls: 'article-page' });
  const el = ov.el;
  let playing = false;
  $('#listen', el).onclick = async (ev) => {
    const btn = ev.currentTarget;
    if (playing) { stopSpeaking(); playing = false; btn.classList.remove('playing'); $('#pp', el).innerHTML = I.play; return; }
    playing = true; btn.classList.add('playing'); $('#pp', el).innerHTML = I.pause;
    await speak(`${g.title}. ${g.body.join(' ')}`, 'en');
    playing = false; btn.classList.remove('playing'); $('#pp', el).innerHTML = I.play;
  };
  ov.cleanup = () => stopSpeaking();
}

export async function openStreak() {
  const st = await api('/api/streak');
  if (!S.content) S.content = await api('/api/content');
  const tip = S.content.tips[new Date().getDate() % S.content.tips.length];
  const items = {};
  S.data.entries.filter((e) => Date.now() - e.ts < 7 * DAY && e.item).forEach((e) => { items[e.item] = (items[e.item] || 0) + 1; });
  const themes = Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
  let page = 0;
  const ov = overlay('<div id="sk"></div>', { cls: 'streak' });
  const el = ov.el;
  const pages = [
    () => `
      <div class="wk">${st.week.map((d) => `<span class="${d.logged ? 'on' : ''} ${startOfDay(Date.now()) === d.date ? 'today' : ''}"><i></i>${new Date(d.date).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2).toLowerCase()}</span>`).join('')}</div>
      <div class="sk-grid">
        <div><b>${st.current}</b><span>current streak</span></div>
        <div><b>${st.entries}</b><span>${st.entries === 1 ? 'entry' : 'entries'}</span></div>
        <div><em>${themes.length ? themes.map(esc).join('<br>') : 'credit<br>sales<br>reminders'}</em><span>this week’s items</span></div>
        <div><b>${st.best}</b><span>best streak</span></div>
      </div>`,
    () => `<div class="sk-tip"><span class="tip-ico">${I.sparkle}</span><p>${esc(tip)}</p><small>tip of the day</small></div>`,
    () => `<div class="sk-tip"><span class="tip-ico">${I.moon}</span><p>close the day by voice, every night. it takes two minutes.</p><small>${S.data.profile.reminders.evening.on ? `reminder at ${esc(S.data.profile.reminders.evening.time)}` : 'reminders are off'}</small></div>`,
  ];
  const draw = () => {
    $('#sk', el).innerHTML = `
      <div class="ov-head"><button class="x-btn" id="skx" aria-label="close">${I.x}</button></div>
      <div class="sk-body" id="skb">${pages[page]()}</div>
      <div class="dots">${pages.map((_, i) => `<i class="${i === page ? 'on' : ''}" data-p="${i}"></i>`).join('')}</div>
      <div class="ov-foot">
        <button class="pill-btn light" id="share">${page === 2 ? 'set reminders' : page === 1 ? 'share tip' : 'share streak'}</button>
        <button class="pill-btn outline" id="done">done</button>
      </div>`;
    $('#skx', el).onclick = () => closeOverlay(el);
    $('#done', el).onclick = () => closeOverlay(el);
    $$('[data-p]', el).forEach((d) => { d.onclick = () => { page = Number(d.dataset.p); draw(); }; });
    $('#share', el).onclick = async () => {
      if (page === 2) { openReminders(); return; }
      const text = page === 0
        ? `${st.current} day streak on kanakkupillai. my shop's book writes itself by voice. #IndiaRunsOnVoice`
        : `${tip} — kanakkupillai`;
      try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('copied to share'); } } catch { /* cancelled */ }
    };
    let x0 = null;
    const b = $('#skb', el);
    b.ontouchstart = (e) => { x0 = e.touches[0].clientX; };
    b.ontouchend = (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) { page = Math.max(0, Math.min(2, page + (dx < 0 ? 1 : -1))); draw(); }
    };
  };
  draw();
}

export function openMonth(onPick) {
  let cursor = new Date(S.selectedDay || Date.now()); cursor.setDate(1);
  const has = new Set(S.data.entries.map((e) => startOfDay(e.ts)));
  const today = startOfDay(Date.now());
  const sh = openSheet('<div id="mo"></div>');
  const draw = () => {
    const y = cursor.getFullYear(); const m = cursor.getMonth();
    const first = (new Date(y, m, 1).getDay() + 6) % 7;
    const n = new Date(y, m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < first; i += 1) cells.push('<span></span>');
    for (let d = 1; d <= n; d += 1) {
      const t = new Date(y, m, d).getTime();
      cells.push(`<button class="md ${t === S.selectedDay ? 'on' : ''} ${t === today ? 'today' : ''}" data-t="${t}" ${t > today ? 'disabled' : ''}>${d}${has.has(t) ? '<i></i>' : ''}</button>`);
    }
    $('#mo', sh).innerHTML = `
      <div class="mo-head"><button class="nav-chev" id="mp">‹</button><h2>${cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toLowerCase()}</h2><button class="nav-chev" id="mn">›</button></div>
      <div class="mo-grid">${['m', 't', 'w', 't', 'f', 's', 's'].map((d) => `<small>${d}</small>`).join('')}${cells.join('')}</div>`;
    $('#mp', sh).onclick = () => { cursor = new Date(y, m - 1, 1); draw(); };
    $('#mn', sh).onclick = () => { cursor = new Date(y, m + 1, 1); draw(); };
    $$('[data-t]', sh).forEach((b) => { b.onclick = () => { closeSheet(); onPick(Number(b.dataset.t)); }; });
  };
  draw();
}

