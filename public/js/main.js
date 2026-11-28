// Boot: load the book, lock screen if set, onboarding on first run, reminder clock.

import { S, $, $$, refresh, toast, closeSheet } from './core.js';
import { go, render } from './tabs.js';
import { lockScreen } from './pages.js';
import { startOnboarding } from './onboard.js';
import { openPesu } from './flows.js';

$$('.tab').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
$('#sheet-wrap').addEventListener('click', (e) => { if (e.target.matches('[data-close-sheet]')) closeSheet(); });

// Reminders fire while the app is open (a phone web app cannot wake itself).
function reminderClock() {
  const fired = new Set();
  setInterval(() => {
    const r = S.data?.profile?.reminders;
    if (!r) return;
    const now = new Date();
    const hm = now.toTimeString().slice(0, 5);
    for (const [slot, v] of Object.entries(r)) {
      const key = `${now.toDateString()}-${slot}`;
      if (!v.on || v.time !== hm || fired.has(key)) continue;
      fired.add(key);
      const text = slot === 'evening' ? 'time to close the day. tap to count the galla by voice.' : slot === 'morning' ? 'good morning. see who to remind today.' : 'quick check: anything to write in the book?';
      if ('Notification' in window && Notification.permission === 'granted') {
        navigator.serviceWorker?.ready.then((reg) => reg.showNotification('kanakkupillai', { body: text, icon: '/icons/icon-192.png', tag: key })).catch(() => {});
      }
      toast(text, { label: 'open', run: () => openPesu({ routine: slot === 'evening' ? 'close-day' : 'morning-check' }) });
    }
  }, 20000);
}

async function boot() {
  try {
    await refresh();
  } catch {
    $('#view').innerHTML = '<div class="page"><h1 class="page-title">offline</h1><p class="page-sub">the shop server is not reachable. check that it is running.</p></div>';
    return;
  }
  render();
  if (!S.data.profile.onboarded) startOnboarding();
  else if (S.data.profile.locked) await lockScreen();
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  reminderClock();
}

boot();
