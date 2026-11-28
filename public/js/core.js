// Shared state, helpers, icons and the sheet / overlay / modal system.

export const S = { tab: 'today', data: null, lang: 'ta', lastSaved: null, content: null, selectedDay: null };

export const LANGS = {
  ta: { label: 'தமிழ்', name: 'tamil', stt: 'ta-IN', hi: 'vanakkam', yes: /(sari|saree|seri|aama|aamaa|aamam|correct|ok|சரி|ஆமா|ஆமாம்)/i, no: /(illa|illai|venam|vendam|thappu|இல்லை|இல்ல|வேண்டாம்|தப்பு|\bno\b)/i, hint: 'say சரி to save, இல்லை to redo' },
  en: { label: 'english', name: 'english', stt: 'en-IN', hi: 'hello', yes: /(yes|yeah|yep|correct|right|ok|okay|save)/i, no: /(\bno\b|nope|wrong|redo|cancel)/i, hint: 'say yes to save, no to redo' },
};
export const LANG_ORDER = ['ta', 'en'];
export const TONES = ['#e9c06a', '#a9d6b9', '#f2a08c', '#cfcdc6', '#b9c7e6', '#e6b9d6'];
export const typeWord = { credit: 'credit', payment: 'paid', sale: 'sale' };

export const I = {
  x: '<svg viewBox="0 0 24 24" class="stroke"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24" class="stroke"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M15.2 4.3a2.2 2.2 0 013.1 0l1.4 1.4a2.2 2.2 0 010 3.1L9.4 19.1 4 20l.9-5.4z"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M12 2.5c.8 0 1.4.6 1.5 1.4l.9 16c0 .9-.7 1.6-1.6 1.6h-.1c-.8 0-1.5-.7-1.5-1.5L10.5 4c0-.8.7-1.5 1.5-1.5zM7.3 7c.8 0 1.4.6 1.4 1.4l.4 7.2c0 .8-.6 1.5-1.4 1.5s-1.5-.6-1.5-1.4L5.8 8.5C5.8 7.7 6.5 7 7.3 7zm9.4 0c.8 0 1.5.7 1.5 1.5l-.4 7.2c0 .8-.7 1.4-1.5 1.4s-1.4-.7-1.4-1.5l.4-7.2c0-.8.6-1.4 1.4-1.4zM2.9 10.3c.7 0 1.3.6 1.3 1.3v1c0 .7-.6 1.3-1.3 1.3S1.6 13.3 1.6 12.6v-1c0-.7.6-1.3 1.3-1.3zm18.2 0c.7 0 1.3.6 1.3 1.3v1c0 .7-.6 1.3-1.3 1.3s-1.3-.6-1.3-1.3v-1c0-.7.6-1.3 1.3-1.3z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="8.5" y="2.5" width="7" height="12.5" rx="3.5"/><path d="M5.5 11.5a6.5 6.5 0 0013 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="11" y="18" width="2" height="3.5" rx="1"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24"><path d="M10 3l1.7 5.3L17 10l-5.3 1.7L10 17l-1.7-5.3L3 10l5.3-1.7zM18 13l.9 2.6 2.6.9-2.6.9L18 20l-.9-2.6-2.6-.9 2.6-.9z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" class="stroke thick"><path d="M12 4v16M4 12h16"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M3 4.5l18 7.5-18 7.5 2.8-7.5z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4" height="15" rx="1.5"/><rect x="14" y="4.5" width="4" height="15" rx="1.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zm9 4.6v-2.2l-2.4-.6a7 7 0 00-.7-1.7l1.3-2.1-1.6-1.6-2.1 1.3a7 7 0 00-1.7-.7L13.1 3h-2.2l-.6 2.4a7 7 0 00-1.7.7L6.5 4.8 4.9 6.4l1.3 2.1a7 7 0 00-.7 1.7L3 10.9v2.2l2.4.6c.2.6.4 1.2.7 1.7l-1.3 2.1 1.6 1.6 2.1-1.3c.5.3 1.1.6 1.7.7l.6 2.5h2.2l.6-2.4c.6-.2 1.2-.4 1.7-.7l2.1 1.3 1.6-1.6-1.3-2.1c.3-.5.6-1.1.7-1.7z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" class="stroke"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  check: '<svg viewBox="0 0 24 24" class="stroke thick"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><rect x="7" y="2.5" width="2" height="4" rx="1"/><rect x="15" y="2.5" width="2" height="4" rx="1"/><rect x="3" y="9" width="18" height="1.6" fill="#000" opacity=".35"/></svg>',
  globe: '<svg viewBox="0 0 24 24" class="stroke"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.4"/><path d="M2.8 19.5c.6-3.4 3.2-5.3 6.2-5.3s5.6 1.9 6.2 5.3z"/><circle cx="17" cy="9" r="2.6" opacity=".6"/><path d="M15.6 14.3c2.9-.3 5 1.3 5.6 4.6h-4" opacity=".6"/></svg>',
  lines: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="3.2" rx="1.6"/><rect x="3" y="10.4" width="13" height="3.2" rx="1.6"/><rect x="3" y="15.8" width="16" height="3.2" rx="1.6"/></svg>',
  bars: '<svg viewBox="0 0 24 24"><rect x="3.5" y="12" width="4" height="8" rx="2"/><rect x="10" y="6" width="4" height="14" rx="2"/><rect x="16.5" y="9" width="4" height="11" rx="2"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 016 6v3.5l1.8 3H4.2L6 12.5V9a6 6 0 016-6zm-2.2 15h4.4a2.2 2.2 0 01-4.4 0z"/></svg>',
  logout: '<svg viewBox="0 0 24 24" class="stroke"><path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 16l-4-4 4-4M6 12h10"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  down: '<svg viewBox="0 0 24 24" class="stroke"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  up: '<svg viewBox="0 0 24 24" class="stroke"><path d="M12 15V4M7 9l5-5 5 5M5 20h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M4 4h16v12H9l-5 4z"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M6 2.5h8l5 5v14H6z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.6 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  lang: '<svg viewBox="0 0 24 24"><path d="M3 5h10M8 3v2M5 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M13 21l4-10 4 10M14.5 17.5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  shop: '<svg viewBox="0 0 24 24"><path d="M3 9l2-5h14l2 5c0 1.7-1.3 3-3 3s-3-1.3-3-3c0 1.7-1.3 3-3 3s-3-1.3-3-3c0 1.7-1.3 3-3 3S3 10.7 3 9zM5 13.5h14V21H5z"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/></svg>',
  flower: '<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="3.3"/><circle cx="12" cy="18" r="3.3"/><circle cx="6" cy="12" r="3.3"/><circle cx="18" cy="12" r="3.3"/><circle cx="7.8" cy="7.8" r="3.3"/><circle cx="16.2" cy="16.2" r="3.3"/><circle cx="16.2" cy="7.8" r="3.3"/><circle cx="7.8" cy="16.2" r="3.3"/><circle cx="12" cy="12" r="2.4" fill="#000"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M8 5l1.5-2h5L16 5h3.5A1.5 1.5 0 0121 6.5v12a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 18.5v-12A1.5 1.5 0 014.5 5z"/><circle cx="12" cy="12.5" r="4" fill="#000"/></svg>',
  keyboard: '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><g fill="#000"><rect x="5.5" y="9" width="2" height="2" rx=".5"/><rect x="9" y="9" width="2" height="2" rx=".5"/><rect x="12.5" y="9" width="2" height="2" rx=".5"/><rect x="16" y="9" width="2" height="2" rx=".5"/><rect x="7" y="13" width="10" height="2" rx=".8"/></g></svg>',
  share: '<svg viewBox="0 0 24 24" class="stroke"><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v7.5h14V12"/></svg>',
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const initial = (name) => esc((name || '?').trim().charAt(0).toUpperCase());
export const tone = (name) => TONES[[...(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
export const haptic = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* ios has no vibrate */ } };
export const DAY = 864e5;
export const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function dayLabel(ts) {
  const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  if (diff === 0) return 'today';
  if (diff === 1) return 'yesterday';
  return new Date(ts).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toLowerCase();
}
export const timeLabel = (ts) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
export const stamp = (ts = Date.now()) => new Date(ts).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).toLowerCase();

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `request failed (${res.status})`);
  return json;
}

export async function refresh() {
  S.data = await api('/api/state');
  S.lang = LANGS[S.data.profile.lang] ? S.data.profile.lang : 'ta';
  document.body.classList.toggle('night', Boolean(S.data.profile.nightMode));
}

// ---------- toast ----------
let toastTimer;
export function toast(text, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action.label)}</button>` : ''}`;
  t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  if (action) t.querySelector('button').onclick = () => { t.hidden = true; action.run(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 5000 : 2600);
}

// ---------- full screen overlays (stackable) ----------
const stack = [];
export function overlay(html, { cls = '', onClose } = {}) {
  const el = document.createElement('section');
  el.className = `overlay ${cls}`;
  el.innerHTML = html;
  $('#phone').appendChild(el);
  const entry = { el, onClose, cleanup: null };
  stack.push(entry);
  el.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => closeOverlay(el); });
  return entry;
}
export function closeOverlay(el) {
  const idx = el ? stack.findIndex((s) => s.el === el) : stack.length - 1;
  if (idx < 0) return;
  const [entry] = stack.splice(idx, 1);
  entry.cleanup?.();
  entry.onClose?.();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  entry.el.classList.add('closing');
  setTimeout(() => entry.el.remove(), 360);
}
export function closeAllOverlays() { while (stack.length) closeOverlay(); }
export const topOverlay = () => stack[stack.length - 1];

// ---------- bottom sheet ----------
export function openSheet(html) {
  const wrap = $('#sheet-wrap');
  wrap.classList.remove('closing');
  $('#sheet').innerHTML = html;
  wrap.hidden = false;
  return $('#sheet');
}
export function closeSheet() {
  const wrap = $('#sheet-wrap');
  if (wrap.hidden) return;
  wrap.classList.add('closing');
  setTimeout(() => { wrap.hidden = true; wrap.classList.remove('closing'); }, 300);
}

// ---------- centered confirm modal (iOS style) ----------
export function confirmModal({ title, body, yes = 'yes', no = 'cancel', danger = false }) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'modal-wrap';
    el.innerHTML = `<div class="modal"><h3>${esc(title)}</h3>${body ? `<p>${esc(body)}</p>` : ''}
      <button class="pill-btn ${danger ? 'danger' : 'light'}" data-yes>${esc(yes)}</button>
      <button class="link-btn" data-no>${esc(no)}</button></div>`;
    $('#phone').appendChild(el);
    const done = (v) => { el.classList.add('closing'); setTimeout(() => el.remove(), 250); resolve(v); };
    el.querySelector('[data-yes]').onclick = () => done(true);
    el.querySelector('[data-no]').onclick = () => done(false);
    el.onclick = (e) => { if (e.target === el) done(false); };
  });
}

export const glow = () => '<div class="glow"><i class="b1"></i><i class="b4"></i><i class="b2"></i><i class="b3"></i></div>';
export const toggle = (id, on) => `<button class="switch ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${on}"><i></i></button>`;
