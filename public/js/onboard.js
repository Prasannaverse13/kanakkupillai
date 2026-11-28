// First run: intro carousel, welcome, name, shop, goals, language, reminder, all set.

import { S, I, LANGS, LANG_ORDER, $, $$, esc, api, refresh, haptic, glow, toggle } from './core.js';
import { go } from './tabs.js';

const SLIDES = [
  { kicker: 'your shop’s accountant', title: 'just say it. it writes the book.', cls: '' },
  { kicker: 'no more awkward talks', title: 'polite reminders, in their own language.', cls: 'alt1' },
  { kicker: 'one look, every night', title: 'know who owes, what sold, and what came back.', cls: 'alt2' },
];
const GOALS = ['track credit', 'record cash and upi sales', 'remind customers politely', 'know my daily totals', 'stop notebook mistakes', 'something else'];

export function startOnboarding() {
  $('.onboard')?.remove();
  const st = { step: 0, name: S.data.profile.name || '', shop: S.data.profile.shop || '', lang: S.lang || 'ta', goals: [], reminders: JSON.parse(JSON.stringify(S.data.profile.reminders)) };
  const el = document.createElement('section');
  el.className = 'onboard';
  $('#phone').appendChild(el);
  const total = 5;

  const progress = (n) => `
    <div class="ob-top">
      <button class="x-btn small" id="ob-back" aria-label="back">${I.back}</button>
      <span class="ob-bar"><i style="width:${(n / total) * 100}%"></i></span><span class="ob-count">${n}/${total}</span>
      <button class="link-btn" id="ob-skip">skip</button>
    </div>`;

  const draw = () => {
    const s = st.step;
    if (s <= 2) {
      const sl = SLIDES[s];
      el.innerHTML = `
        <div class="card ${sl.cls}">${glow()}
          <div class="card-top"><span class="glass-pill"><span class="mark">க</span>kanakkupillai</span></div>
          <div class="card-body"><p class="greet">${esc(sl.kicker)}</p><h1 class="hero">${esc(sl.title)}</h1></div></div>
        <div class="dots">${SLIDES.map((_, i) => `<i class="${i === s ? 'on' : ''}"></i>`).join('')}</div>
        ${s === 2 ? '<p class="ob-terms">by continuing you agree to the terms of service and privacy policy.</p>' : ''}
        <button class="pill-btn light" id="next">${s === 2 ? 'continue' : 'get started'}</button>`;
      let x0 = null;
      const card = $('.card', el);
      card.ontouchstart = (e) => { x0 = e.touches[0].clientX; };
      card.ontouchend = (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (dx < -50 && s < 2) { st.step += 1; draw(); } else if (dx > 50 && s > 0) { st.step -= 1; draw(); }
      };
      $('#next', el).onclick = () => { st.step += 1; draw(); };
      return;
    }
    if (s === 3) {
      el.innerHTML = `<div class="ob-welcome"><span class="mark big">க</span><h1>welcome to your kanakku</h1><p>let’s set up your shop. it takes a minute.</p></div>`;
      setTimeout(() => { if (st.step === 3) { st.step = 4; draw(); } }, 1600);
      el.onclick = () => { if (st.step === 3) { st.step = 4; draw(); } };
      return;
    }
    el.onclick = null;
    if (s === 4) {
      el.innerHTML = `${progress(1)}
        <div class="ob-body"><h1 class="ov-title mid">what should we call you?</h1>
          <input class="field-line big" id="nm" placeholder="your name" value="${esc(st.name)}" autocapitalize="words" autocomplete="given-name" /></div>
        <button class="pill-btn light" id="next">next</button>`;
      setTimeout(() => $('#nm', el)?.focus(), 300);
      $('#nm', el).onkeydown = (e) => { if (e.key === 'Enter') $('#next', el).click(); };
    }
    if (s === 5) {
      el.innerHTML = `${progress(2)}
        <div class="ob-body"><h1 class="ov-title mid">what is your shop called, ${esc(st.name || 'friend')}?</h1>
          <input class="field-line big" id="sh" placeholder="murugan stores" value="${esc(st.shop)}" autocapitalize="words" />
          <p class="ob-hint">we use it in reminders, like “your due at murugan stores is ₹300”.</p></div>
        <button class="pill-btn light" id="next">next</button>`;
      setTimeout(() => $('#sh', el)?.focus(), 300);
    }
    if (s === 6) {
      el.innerHTML = `${progress(3)}
        <div class="ob-body"><h1 class="ov-title mid">what do you want help with, ${esc(st.name || 'friend')}?</h1>
          <p class="ob-hint">i want to… tap all that fit</p>
          <div class="ob-goals">${GOALS.map((g) => `<button class="goal ${st.goals.includes(g) ? 'on' : ''} ${g === 'something else' ? 'dim' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div></div>
        <button class="pill-btn ${st.goals.length ? 'light' : 'dark'}" id="next">next</button>`;
      $$('[data-g]', el).forEach((b) => { b.onclick = () => { const g = b.dataset.g; st.goals = st.goals.includes(g) ? st.goals.filter((x) => x !== g) : [...st.goals, g]; haptic(); draw(); }; });
    }
    if (s === 7) {
      el.innerHTML = `${progress(4)}
        <div class="ob-body"><h1 class="ov-title mid">which language do you speak at the counter?</h1>
          <p class="ob-hint">you can mix. we understand “ramu ku 200 kadan” and “ramu 200 on credit”.</p>
          ${LANG_ORDER.map((l) => `<button class="choice ${st.lang === l ? 'on' : ''}" data-l="${l}">${LANGS[l].label}<small>${LANGS[l].name}</small></button>`).join('')}</div>
        <button class="pill-btn light" id="next">next</button>`;
      $$('[data-l]', el).forEach((b) => { b.onclick = () => { st.lang = b.dataset.l; draw(); }; });
    }
    if (s === 8) {
      const slots = [['morning', I.sun], ['day', I.flower], ['evening', I.moon]];
      el.innerHTML = `${progress(5)}
        <div class="ob-body"><h1 class="ov-title mid">closing reminder</h1>
          <p class="ob-hint">a gentle nudge to close the day by voice. pick when.</p>
          <div class="rem-cols">${slots.map(([k, icon]) => `
            <div class="rem-col"><span class="rem-ico">${icon}</span><span class="rem-name">${k}</span>
              <input class="rem-time" type="time" data-t="${k}" value="${st.reminders[k].time}" />${toggle(`r-${k}`, st.reminders[k].on)}</div>`).join('')}</div></div>
        <button class="pill-btn outline" id="wing">no, i'll wing it</button>
        <button class="pill-btn light" id="next" style="margin-top:10px">turn on reminders</button>`;
      slots.forEach(([k]) => {
        $(`#r-${k}`, el).onclick = (e) => { st.reminders[k].on = !st.reminders[k].on; e.currentTarget.classList.toggle('on', st.reminders[k].on); };
        $(`[data-t="${k}"]`, el).onchange = (e) => { st.reminders[k].time = e.target.value; };
      });
      $('#wing', el).onclick = () => { Object.values(st.reminders).forEach((r) => { r.on = false; }); st.step = 9; draw(); };
    }
    if (s === 9) {
      el.innerHTML = `
        <div class="card alt2">${glow()}
          <div class="card-top"><span class="glass-pill"><span class="mark">க</span>${esc(st.shop || 'your kanakku')}</span></div>
          <div class="card-body"><p class="greet">you’re all set, ${esc(st.name || 'friend')}</p><h1 class="hero">tap pesu and say your first entry.</h1></div></div>
        <button class="pill-btn light" id="next">open my kanakku</button>`;
    }

    $('#ob-back', el)?.addEventListener('click', () => { st.step = Math.max(st.step === 4 ? 2 : 4, st.step - 1); draw(); });
    $('#ob-skip', el)?.addEventListener('click', () => { st.step = 9; draw(); });
    $('#next', el).onclick = async () => {
      if (s === 4) { st.name = $('#nm', el).value.trim(); if (!st.name) { $('#nm', el).focus(); return; } }
      if (s === 5) st.shop = $('#sh', el).value.trim();
      if (s === 8 && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } }
      if (s < 9) { st.step += 1; draw(); return; }
      await api('/api/profile', { method: 'POST', body: { name: st.name, shop: st.shop, lang: st.lang, goals: st.goals, reminders: st.reminders, onboarded: true } });
      await refresh();
      el.style.transition = 'opacity .4s, transform .4s'; el.style.opacity = '0'; el.style.transform = 'scale(1.03)';
      setTimeout(() => el.remove(), 400);
      go('today');
    };
  };
  draw();
}
