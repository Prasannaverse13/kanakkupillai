// Voice in and out. Speech to text uses the browser engine, or OpenAI when the browser
// has none (or the owner picks it). Speech out uses OpenAI voices, or the phone's voice.

import { S, LANGS, toast } from './core.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Browser speech engines in Edge, Brave and app windows often exist but fail silently.
// Once one fails we stop using it for this visit.
let deviceBroken = false;
export function sttMode() {
  const pref = S.data?.profile?.speechEngine || 'auto';
  const canAI = Boolean(S.data?.openai) && Boolean(window.MediaRecorder) && Boolean(navigator.mediaDevices?.getUserMedia);
  const canDevice = Boolean(SR) && !deviceBroken;
  if (pref === 'device' && canDevice) return 'device';
  if (canAI) return 'openai'; // with a key, OpenAI hears Tamil far better
  if (canDevice) return 'device';
  return null;
}
export const canListen = () => Boolean(sttMode());

// Browser recognition with live interim text.
function listenDevice({ lang, continuous = true, onText, onEnd, maxMs = 60000 }) {
  const rec = new SR();
  rec.lang = LANGS[lang].stt;
  rec.interimResults = true;
  rec.continuous = continuous;
  let finalText = '';
  let ended = false;
  const timer = setTimeout(() => { try { rec.stop(); } catch { /* noop */ } }, maxMs);
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i += 1) {
      const r = e.results[i];
      if (r.isFinal) finalText += `${r[0].transcript} `;
      else interim += r[0].transcript;
    }
    onText?.(finalText.trim(), interim.trim());
  };
  let failed = '';
  rec.onerror = (e) => {
    failed = e.error;
    console.warn('[voice] browser speech error:', e.error);
    if (e.error === 'not-allowed') toast('allow the microphone to speak');
    else if (['network', 'service-not-allowed', 'language-not-supported'].includes(e.error)) {
      deviceBroken = true;
      toast(S.data?.openai ? 'switching to openai listening' : 'this browser cannot listen. open in chrome');
    } else if (e.error === 'audio-capture') toast('no microphone found');
  };
  rec.onend = () => {
    clearTimeout(timer);
    if (ended) return; ended = true;
    if (deviceBroken && S.data?.openai && !finalText.trim()) { onEnd?.('', { retry: true }); return; }
    onEnd?.(finalText.trim(), { error: failed });
  };
  try { rec.start(); } catch { return null; }
  return {
    mode: 'device',
    stop: () => { try { rec.stop(); } catch { /* already stopped */ } },
    abort: () => { ended = true; clearTimeout(timer); try { rec.abort(); } catch { /* noop */ } },
  };
}

// Record, then send to OpenAI for text. Stops on silence so it still feels hands-free.
function listenOpenAI({ lang, onText, onEnd, onStatus, maxMs = 45000, silenceMs = 1600 }) {
  let rec; let stream; let ctx; let raf; let aborted = false; let stopped = false;
  const chunks = [];
  const finish = async () => {
    if (stopped) return; stopped = true;
    cancelAnimationFrame(raf);
    try { rec?.state !== 'inactive' && rec.stop(); } catch { /* noop */ }
  };
  navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => {
    if (aborted) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
    rec = new MediaRecorder(s, type ? { mimeType: type } : undefined);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); ctx?.close?.();
      if (aborted) return;
      onStatus?.('thinking…');
      try {
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 2000) { onEnd?.(''); return; }
        const res = await fetch(`/api/transcribe?lang=${lang}`, { method: 'POST', headers: { 'content-type': blob.type }, body: blob });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) { console.warn('[voice] transcribe failed', res.status, json); toast(json.error ? `openai: ${String(json.error).slice(0, 80)}` : 'could not reach openai'); }
        const text = String(json.text || '').trim();
        onText?.(text, '');
        onEnd?.(text);
      } catch { toast('could not hear that. try again?'); onEnd?.(''); }
    };
    rec.start(250);
    // silence detection
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 512;
    ctx.createMediaStreamSource(s).connect(an);
    const buf = new Uint8Array(an.fftSize);
    let heard = false; let quietSince = performance.now(); const t0 = performance.now();
    let floor = 0; let n = 0;
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      const now = performance.now();
      if (now - t0 < 350) { floor = (floor * n + peak) / (n + 1); n += 1; } // learn room noise first
      const gate = Math.max(4, floor * 1.8 + 3); // quiet laptop mics still count
      if (now - t0 > 350 && peak > gate) { if (!heard) onText?.('', '…'); heard = true; quietSince = now; }
      const longQuiet = !heard && now - t0 > 7000; // never wait forever: send what we have
      if ((heard && now - quietSince > silenceMs) || longQuiet || now - t0 > maxMs) { finish(); return; }
      raf = requestAnimationFrame(tick);
    };
    tick();
  }).catch(() => { toast('allow the microphone to speak'); onEnd?.(''); });
  return {
    mode: 'openai',
    stop: finish,
    abort: () => { aborted = true; finish(); stream?.getTracks().forEach((t) => t.stop()); },
  };
}

export function listen(opts) {
  const mode = sttMode();
  if (mode === 'device') return listenDevice(opts);
  if (mode === 'openai') return listenOpenAI(opts);
  return null;
}

// ---------- speech out ----------
let audioEl = null;
export function stopSpeaking() {
  if (audioEl) { audioEl.pause(); audioEl = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function speakDevice(text, lang) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window) || !text) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const want = LANGS[lang]?.stt || 'en-IN';
    const voices = speechSynthesis.getVoices();
    u.voice = voices.find((v) => v.lang === want) || voices.find((v) => v.lang.startsWith(want.slice(0, 2))) || null;
    u.lang = want;
    u.rate = 0.98;
    u.onend = resolve; u.onerror = resolve;
    speechSynthesis.speak(u);
    setTimeout(resolve, Math.min(20000, 2500 + text.length * 90));
  });
}

export async function speak(text, lang = S.lang, voice) {
  stopSpeaking();
  if (!text) return;
  const v = voice || S.data?.profile?.voice || 'coral';
  if (S.data?.openai && v !== 'device') {
    try {
      const res = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, voice: v }) });
      if (!res.ok) throw new Error('tts');
      const url = URL.createObjectURL(await res.blob());
      const a = new Audio(url);
      audioEl = a;
      await new Promise((resolve) => {
        a.onended = resolve; a.onerror = resolve; a.onpause = resolve;
        a.play().catch(resolve);
      });
      URL.revokeObjectURL(url);
      if (audioEl === a) audioEl = null;
      return;
    } catch { /* fall back to the phone voice */ }
  }
  await speakDevice(text, lang);
}

// ---------- the three voice blobs ----------
export function blobMeter(container) {
  const blobs = [...container.querySelectorAll('.blob')];
  const base = blobs.map((b) => b.offsetHeight || 180);
  let raf = 0; let stream = null; let ctx = null; let alive = true; let boost = 0;
  const set = (levels) => blobs.forEach((b, i) => {
    const l = Math.min(1, (levels[i] || 0) + boost);
    b.style.height = `${base[i] * (0.62 + l * 0.75)}px`;
    b.style.transform = `translateY(${(i - 1) * l * 8}px) rotate(${(i - 1) * l * 6}deg)`;
  });
  const fake = () => {
    let t = 0;
    const tick = () => {
      if (!alive) return;
      t += 0.05; boost *= 0.92;
      set([0.35 + Math.sin(t) * 0.25, 0.4 + Math.sin(t * 1.3 + 1) * 0.3, 0.3 + Math.sin(t * 0.8 + 2) * 0.22]);
      raf = requestAnimationFrame(tick);
    };
    tick();
  };
  // Using the mic twice at once breaks recognition on iOS and when OpenAI records.
  if (isIOS || sttMode() === 'openai' || !navigator.mediaDevices?.getUserMedia) fake();
  else {
    navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser(); an.fftSize = 256;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const bands = [[2, 10], [10, 24], [24, 48]];
      const tick = () => {
        if (!alive) return;
        an.getByteFrequencyData(buf);
        set(bands.map(([a, z]) => { let sum = 0; for (let i = a; i < z; i += 1) sum += buf[i]; return (sum / (z - a)) / 150; }));
        raf = requestAnimationFrame(tick);
      };
      tick();
    }).catch(fake);
  }
  return {
    bump: () => { boost = 0.35; },
    stop: () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.(); },
  };
}

// ---------- feedback while listening ----------
let chimeCtx = null;
// A short two-note chime so the owner knows exactly when to start speaking.
export function chime(kind = 'start') {
  try {
    chimeCtx = chimeCtx || new (window.AudioContext || window.webkitAudioContext)();
    const ctx = chimeCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const notes = kind === 'start' ? [660, 880] : kind === 'got' ? [880, 660] : [440, 330];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.11;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch { /* audio not allowed yet */ }
}

// Live microphone level (0..1) so the screen moves with the owner's voice.
export function micLevel(onLevel) {
  let alive = true; let raf = 0; let stream = null; let ctx = null;
  const fake = () => { // iOS: one mic user at a time, so pulse gently instead
    let t = 0;
    const tick = () => { if (!alive) return; t += 0.06; onLevel(0.15 + Math.abs(Math.sin(t)) * 0.15); raf = requestAnimationFrame(tick); };
    tick();
  };
  if (isIOS || !navigator.mediaDevices?.getUserMedia) fake();
  else {
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then((s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser(); an.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.fftSize);
      let smooth = 0;
      const tick = () => {
        if (!alive) return;
        an.getByteTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += (v - 128) ** 2;
        const rms = Math.sqrt(sum / buf.length) / 40;
        smooth = smooth * 0.7 + Math.min(1, rms) * 0.3;
        onLevel(smooth);
        raf = requestAnimationFrame(tick);
      };
      tick();
    }).catch(fake);
  }
  return () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.(); onLevel(0); };
}
