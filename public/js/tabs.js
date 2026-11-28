// The five tabs: today, explore, entries, customers (khata internally), patterns.

import { S, I, $, $$, esc, money, initial, tone, haptic, dayLabel, timeLabel, api, typeWord, glow, LANGS, startOfDay, DAY } from './core.js';
import { openPesu, openRecord, openTypePage, openExamples } from './flows.js';
import { openSettings, openCustomer, openEntry, openArticle, openStreak, openMonth } from './pages.js';
import { speak, stopSpeaking } from './voice.js';

const view = () => $('#view');

export function go(tab) {
  stopSpeaking();
  S.tab = tab;
  $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const v = view();
  v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '';
  v.scrollTop = 0;
  render();
}

export function render() {
  ({ today: renderToday, explore: renderExplore, entries: renderEntries, khata: renderKhata, patterns: renderPatterns })[S.tab]();
}

// ---------- today ----------
function greeting() {
  const name = S.data.profile.name || 'friend';
  const h = new Date().getHours();
  if (S.lang === 'en') return `${h < 12 ? 'good morning' : h < 17 ? 'good afternoon' : 'good evening'}, ${name}!`;
  return `${LANGS[S.lang].hi}, ${name}!`;
}

function renderToday() {
  const s = S.data.summary;
  const evening = new Date().getHours() >= 19;
  view().innerHTML = `
    <div class="today">
      <button class="stack-peek" id="peek" aria-label="${evening ? 'close the day' : 'morning check'}"><span>${evening ? 'close the day →' : 'morning check →'}</span></button>
      <div class="card" id="hero-card">
        ${glow()}
        <div class="card-top">
          <button class="glass-pill" id="open-settings"><span class="mark">க</span>your kanakku</button>
          <button class="glass-pill money" id="open-pending"><b>${money(s.pending)}</b>&nbsp;due</button>
        </div>
        <div class="card-body">
          <p class="greet">${esc(greeting())}</p>
          <h1 class="hero">${esc(S.data.prompt)}</h1>
          <button class="sparkle" id="examples" aria-label="what can I say">${I.sparkle}<span>what can i say?</span></button>
        </div>
        <div class="actions">
          <button class="act" id="act-type"><span class="orb">${I.pencil}</span>type</button>
          <button class="act big" id="act-pesu"><span class="orb">${I.wave}</span>pesu</button>
          <button class="act" id="act-record"><span class="orb">${I.mic}</span>record</button>
        </div>
      </div>
      <button class="fab" id="fab" aria-label="new entry">${I.plus}</button>
    </div>`;
  $('#act-pesu').onclick = () => { haptic(12); openPesu(); };
  $('#act-type').onclick = () => openTypePage();
  $('#act-record').onclick = () => openRecord('entry');
  $('#fab').onclick = () => openTypePage();
  $('#examples').onclick = () => openExamples();
  $('#open-settings').onclick = () => openSettings();
  $('#open-pending').onclick = () => go('khata');
  $('#peek').onclick = () => openPesu({ routine: evening ? 'close-day' : 'morning-check' });
}

// ---------- explore ----------
async function renderExplore() {
  if (!S.content) S.content = await api('/api/content');
  const { guides, routines } = S.content;
  const collections = [...new Set(guides.map((g) => g.collection))];
  const blurbs = {
    'get your money back': 'kind, practical ways to bring old dues home without losing the customer.',
    'run a calm shop': 'small daily habits so month end never surprises you.',
    'talk to kanakkupillai': 'how to speak so your book writes itself.',
  };
  const card = (g, i) => `
    <button class="ex-card" data-guide="${g.id}">
      <span class="ex-meta">estimate · ${g.minutes} min</span>
      <span class="ex-title">${esc(g.title)}</span>
      <span class="ex-img" style="--a:${g.tone[0]};--b:${g.tone[1]};--d:${i}"><i></i><i></i></span>
    </button>`;
  view().innerHTML = `
    <div class="page explore">
      <h1 class="page-title">explore</h1>
      <section class="ex-section">
        <h2 class="ex-head">voice routines</h2>
        <p class="ex-blurb">guided talks that do the bookkeeping with you, hands free.</p>
        <div class="ex-row">${routines.map((r, i) => `
          <button class="ex-card" data-routine="${r.id}">
            <span class="ex-meta">talk · ${r.minutes} min</span>
            <span class="ex-title">${esc(r.title)}</span>
            <span class="ex-img routine" style="--a:${['#2f5a48', '#e0a03a', '#b9573f'][i % 3]};--b:${['#e0a03a', '#56727a', '#e0a03a'][i % 3]};--d:${i}"><i></i><i></i><em>${I.wave}</em></span>
            <span class="ex-desc">${esc(r.desc)}</span>
          </button>`).join('')}
        </div>
      </section>
      ${collections.map((c) => `
        <section class="ex-section">
          <h2 class="ex-head">${esc(c)}</h2>
          <p class="ex-blurb">${esc(blurbs[c] || '')}</p>
          <div class="ex-row">${guides.filter((g) => g.collection === c).map(card).join('')}</div>
        </section>`).join('')}
    </div>
    <button class="fab in-view" id="fab2" aria-label="new entry">${I.plus}</button>`;
  $$('[data-guide]').forEach((b) => { b.onclick = () => openArticle(guides.find((g) => g.id === b.dataset.guide)); });
  $$('[data-routine]').forEach((b) => { b.onclick = () => openPesu({ routine: b.dataset.routine, title: routines.find((r) => r.id === b.dataset.routine).title }); });
  $('#fab2').onclick = () => openTypePage();
}

// ---------- entries: week strip, big date, day card ----------
function entriesForDay(day) {
  const from = startOfDay(day);
  return S.data.entries.filter((e) => e.ts >= from && e.ts < from + DAY).sort((a, b) => b.ts - a.ts);
}

function dayTitle(list) {
  if (!list.length) return 'nothing written';
  const kadan = list.filter((e) => e.type === 'credit').length;
  const paid = list.filter((e) => e.type === 'payment').length;
  const parts = [];
  if (kadan) parts.push(`${kadan} credit`);
  if (paid) parts.push(`${paid} paid back`);
  if (list.some((e) => e.type === 'sale')) parts.push(`${list.filter((e) => e.type === 'sale').length} sale${list.filter((e) => e.type === 'sale').length > 1 ? 's' : ''}`);
  return parts.join(', ');
}

function entryTitle(e) {
  if (e.type === 'sale') return `sale${e.item ? ` · ${e.item}` : ''}`;
  return `${(e.name || 'someone').toLowerCase()}${e.item ? ` · ${e.item}` : ''}`;
}

function renderEntries() {
  const sel = S.selectedDay || startOfDay(Date.now());
  S.selectedDay = sel;
  const monday = sel - ((new Date(sel).getDay() + 6) % 7) * DAY;
  const today = startOfDay(Date.now());
  const days = Array.from({ length: 7 }, (_, i) => monday + i * DAY);
  const has = new Set(S.data.entries.map((e) => startOfDay(e.ts)));
  const list = entriesForDay(sel);
  const totals = { sale: 0, credit: 0, payment: 0 };
  list.forEach((e) => { totals[e.type] += e.amount; });
  const d = new Date(sel);
  view().innerHTML = `
    <div class="page entries">
      <div class="month-row">
        <button class="nav-chev" id="prev-week" aria-label="previous week">‹</button>
        <span>${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toLowerCase()}</span>
        <button class="nav-chev" id="next-week" aria-label="next week" ${monday + 7 * DAY > today ? 'disabled' : ''}>›</button>
        <button class="icon-btn" id="month" aria-label="calendar">${I.cal}</button>
      </div>
      <div class="week">
        ${days.map((t) => `
          <button class="wday ${t === sel ? 'on' : ''} ${t > today ? 'future' : ''}" data-day="${t}" ${t > today ? 'disabled' : ''}>
            <span class="wd">${new Date(t).toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
            <span class="wn">${new Date(t).getDate()}${has.has(t) ? '<i></i>' : ''}</span>
          </button>`).join('')}
      </div>
      <div class="day-head">
        <p class="day-title">${esc(dayTitle(list))}</p>
        <p class="big-date"><small>${d.toLocaleDateString('en-US', { month: 'short' }).toLowerCase()}</small>${d.getDate()}</p>
      </div>
      <div class="day-card" style="--a:${['#3f5f58', '#e0a03a', '#b9573f', '#56727a'][d.getDay() % 4]}">
        ${glow()}
        <div class="day-stats">
          <div><span>sales</span><b>${money(totals.sale)}</b></div>
          <div><span>credit</span><b>${money(totals.credit)}</b></div>
          <div><span>paid back</span><b>${money(totals.payment)}</b></div>
        </div>
        <button class="day-hear" id="hear-day">${I.play} hear this day</button>
      </div>
      <div class="day-list">
        ${list.length ? list.map((e) => `
          <button class="row" data-eid="${e.id}">
            <span class="dot ${e.type}"></span>
            <span class="row-main"><span class="row-title">${esc(entryTitle(e))}</span>
              <span class="row-meta">${typeWord[e.type]} · ${timeLabel(e.ts)}${e.source === 'import' ? ' · imported' : ''}</span></span>
            <span class="amt ${e.type === 'credit' ? 'owed' : e.type === 'payment' ? 'in' : ''}">${e.type === 'payment' ? '+' : ''}${money(e.amount)}</span>
          </button>`).join('') : `<p class="empty">${sel === today ? 'nothing yet today. tap + or pesu to write the first line.' : 'no entries this day.'}</p>`}
      </div>
    </div>
    <button class="fab in-view" id="fab3" aria-label="new entry">${I.plus}</button>`;
  $$('[data-day]').forEach((b) => { b.onclick = () => { S.selectedDay = Number(b.dataset.day); haptic(); renderEntries(); }; });
  $('#prev-week').onclick = () => { S.selectedDay = sel - 7 * DAY; renderEntries(); };
  $('#next-week').onclick = () => { S.selectedDay = Math.min(today, sel + 7 * DAY); renderEntries(); };
  $('#month').onclick = () => openMonth((day) => { S.selectedDay = day; renderEntries(); });
  $$('[data-eid]').forEach((r) => { r.onclick = () => openEntry(r.dataset.eid); });
  $('#fab3').onclick = () => openTypePage();
  $('#hear-day').onclick = () => {
    const words = { ta: ['விற்பனை', 'கடன்', 'வசூல்'], en: ['sales', 'credit', 'received'] }[S.lang];
    speak(`${dayLabel(sel)}. ${words[0]} ${money(totals.sale)}. ${words[1]} ${money(totals.credit)}. ${words[2]} ${money(totals.payment)}.`, S.lang);
  };
}

// ---------- khata ----------
function renderKhata() {
  const list = S.data.customers;
  const owing = list.filter((c) => c.owed > 0);
  view().innerHTML = `
    <div class="page">
      <h1 class="page-title">customers</h1>
      <p class="page-sub">${owing.length ? `${money(S.data.summary.pending)} pending from ${owing.length} ${owing.length === 1 ? 'person' : 'people'}` : 'nobody owes you right now'}</p>
      <div class="search"><input id="q" placeholder="search a name" autocomplete="off" /></div>
      <p class="section-label">customers</p>
      <div id="clist">${customerRows(list)}</div>
    </div>
    <button class="fab in-view" id="fab4" aria-label="new entry">${I.plus}</button>`;
  const bind = () => $$('[data-cid]').forEach((r) => { r.onclick = () => openCustomer(r.dataset.cid); });
  bind();
  $('#q').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    $('#clist').innerHTML = customerRows(list.filter((c) => c.name.toLowerCase().includes(q)));
    bind();
  };
  $('#fab4').onclick = () => openTypePage();
}

export function customerRows(list) {
  if (!list.length) return '<p class="empty">say “ramu ku 200 kadan” and your first customer appears here.</p>';
  return list.map((c) => `
    <button class="row" data-cid="${c.id}">
      <span class="avatar ${c.owed > 0 && c.days >= 30 ? 'overdue' : ''}" style="background:${tone(c.name)}">${initial(c.name)}</span>
      <span class="row-main"><span class="row-title">${esc(c.name.toLowerCase())}</span>
        <span class="row-meta">${c.owed > 0 ? `${c.days ? `${c.days} ${c.days === 1 ? 'day' : 'days'}` : 'today'}${c.days >= 30 ? ' · overdue' : ''}` : 'all clear'}</span></span>
      <span class="amt ${c.owed > 0 ? 'owed' : 'zero'}">${money(c.owed)}</span>
    </button>`).join('');
}

// ---------- patterns ----------
let patternsTab = 'overview';
function renderPatterns() {
  const s = S.data.summary;
  const st = S.data.streak;
  view().innerHTML = `
    <div class="page patterns">
      <div class="pat-top">
        <div><p class="pat-date">${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).toLowerCase()}</p><h1 class="page-title">patterns</h1></div>
        <button class="icon-btn round-dark" id="settings" aria-label="settings">${I.gear}</button>
      </div>
      <div class="seg wide"><button data-pt="overview" class="${patternsTab === 'overview' ? 'on' : ''}">overview</button><button data-pt="deeper" class="${patternsTab === 'deeper' ? 'on' : ''}">dive deeper</button></div>
      <div id="pat-body"></div>
    </div>
    <button class="fab in-view" id="fab5" aria-label="new entry">${I.plus}</button>`;
  $('#settings').onclick = () => openSettings();
  $('#fab5').onclick = () => openTypePage();
  $$('[data-pt]').forEach((b) => { b.onclick = () => { patternsTab = b.dataset.pt; renderPatterns(); }; });
  const body = $('#pat-body');
  if (patternsTab === 'deeper') { renderDeeper(body); return; }

  const max = Math.max(1, ...s.week.map((d) => d.sales + d.credit));
  const need = Math.max(0, 3 - st.daysLogged);
  body.innerHTML = `
    ${need ? `
      <button class="reveal" id="reveal">
        <span class="reveal-cards"><i></i><i></i></span>
        <span class="reveal-text">log ${need} more ${need === 1 ? 'day' : 'days'} to reveal your shop patterns</span>
        <span class="reveal-dots">${[0, 1, 2].map((i) => `<i class="${i < st.daysLogged ? 'on' : ''}"></i>`).join('')}</span>
      </button>` : '<div class="pat-banner"><i></i><span>your patterns are showing. tap dive deeper</span></div>'}
    <button class="pat-card streak-card" id="streak">
      <span class="pat-chip">${I.sparkle} your streak</span>
      <span class="pat-big">${st.current} ${st.current === 1 ? 'day' : 'days'}</span>
      <span class="pat-sub">${st.entries} lines written by voice · best ${st.best}</span>
      <span class="pat-cta">see streak</span>
    </button>
    <div class="stat-grid">
      <div class="stat"><p class="stat-label">sales today</p><p class="stat-value">${money(s.sales)}</p></div>
      <div class="stat"><p class="stat-label">received</p><p class="stat-value in">${money(s.received)}</p></div>
      <div class="stat"><p class="stat-label">credit given</p><p class="stat-value owed">${money(s.creditGiven)}</p></div>
      <div class="stat"><p class="stat-label">total due</p><p class="stat-value owed">${money(s.pending)}</p></div>
    </div>
    <p class="section-label">last 7 days</p>
    <div class="bars">
      ${s.week.map((d, i) => {
        const total = d.sales + d.credit;
        const h = Math.max(6, (total / max) * 100);
        const credit = total ? (d.credit / total) * 100 : 0;
        return `<div class="bar ${i === 6 ? 'today' : ''}"><div class="bar-fill" style="height:${h}%;animation-delay:${i * 50}ms"><i style="height:${credit}%"></i></div><span>${new Date(d.date).toLocaleDateString('en-US', { weekday: 'narrow' }).toLowerCase()}</span></div>`;
      }).join('')}
    </div>
    <div class="legend"><span><i style="background:#3a3a38"></i>sales</span><span><i style="background:var(--turmeric)"></i>credit</span></div>
    <p class="section-label">follow up</p>
    ${s.followUp.length ? customerRows(s.followUp) : '<p class="empty" style="margin-top:0">no old dues. nice.</p>'}
    <div style="margin-top:28px">
      <button class="player" id="hear-day"><span class="orbit"></span>
        <span class="player-text"><b>hear today's kanakku</b><span class="player-track"><i></i></span></span>${I.play}</button>
    </div>`;
  $('#streak').onclick = () => openStreak();
  $('#reveal')?.addEventListener('click', () => openStreak());
  $$('[data-cid]', body).forEach((r) => { r.onclick = () => openCustomer(r.dataset.cid); });
  $('#hear-day').onclick = async (ev) => {
    const btn = ev.currentTarget;
    const out = await api(`/api/summary?lang=${S.lang}`);
    btn.classList.add('playing');
    await speak(out.say, S.lang);
    btn.classList.remove('playing');
  };
}

async function renderDeeper(body) {
  body.innerHTML = '<div class="loading-mark"><div class="blobs idle small"><span class="blob"></span><span class="blob"></span><span class="blob"></span></div><p>fetching insights…</p></div>';
  try {
    const out = await api(`/api/insights?lang=${S.lang}`);
    const palettes = [['#e9c06a', '#b9573f'], ['#a9d6b9', '#2f5a48'], ['#f2a08c', '#e0a03a'], ['#cfcdc6', '#56727a'], ['#e6b9d6', '#b9573f']];
    body.innerHTML = `
      <p class="pat-source">${out.source === 'openai' ? 'written by ai from your book' : 'worked out from your book'}</p>
      ${out.items.map((it, i) => `
        <div class="insight" style="--a:${palettes[i % 5][0]};--b:${palettes[i % 5][1]};--d:${i}">
          <span class="ins-shape"></span>
          <span class="pat-chip dark">${esc(it.tag)}</span>
          <h3>${esc(it.title)}</h3>
          <p>${esc(it.body)}</p>
        </div>`).join('') || '<p class="empty">write a few days of entries and insights appear here.</p>'}
      ${out.items.length ? `<button class="player" id="hear-ins" style="margin-top:18px"><span class="orbit"></span><span class="player-text"><b>hear these insights</b><span class="player-track"><i></i></span></span>${I.play}</button>` : ''}`;
    $('#hear-ins')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      btn.classList.add('playing');
      await speak(out.items.map((x) => `${x.title}. ${x.body}`).join(' '), S.lang);
      btn.classList.remove('playing');
    });
  } catch (err) {
    body.innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

