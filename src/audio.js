// ============================================================
//  audio.js – Sound komplett aus Code (Web Audio), keine Dateien
// ============================================================
const AU = { ctx: null, master: null, on: true, noise: null, loops: {}, listener: { p: new V3(), r: new V3(1, 0, 0) }, panic: false, amb: null, lastScream: 0, voices: 0 };

function audioInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended' && !AU.panic) AU.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const ctx = AU.ctx = new AC();
  AU.master = ctx.createGain(); AU.master.gain.value = AU.on ? 0.8 : 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
  AU.master.connect(comp); comp.connect(ctx.destination);
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  AU.noise = buf;
  startAmbience();
}
function audioSetOn(on) { AU.on = on; if (AU.master) AU.master.gain.setTargetAtTime(on ? 0.8 : 0, AU.ctx.currentTime, 0.05); }
function audioPanic(on) { AU.panic = on; if (!AU.ctx) return; if (on) AU.ctx.suspend(); else if (AU.on || true) AU.ctx.resume(); }

// Raum: Lautstärke + Stereo nach Abstand zum Spieler
function spatial(p, vol) {
  const ctx = AU.ctx;
  const g = ctx.createGain();
  let v = vol, pan = 0;
  if (p) {
    const dx = p.x - AU.listener.p.x, dy = p.y - AU.listener.p.y, dz = p.z - AU.listener.p.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    v = vol / (1 + d * 0.18);
    if (d > 0.01) pan = clamp((dx * AU.listener.r.x + dz * AU.listener.r.z) / d, -1, 1) * 0.8;
  }
  g.gain.value = v;
  if (ctx.createStereoPanner) { const sp = ctx.createStereoPanner(); sp.pan.value = pan; g.connect(sp); sp.connect(AU.master); }
  else g.connect(AU.master);
  return g;
}
function ok() { return AU.ctx && AU.on && !AU.panic && AU.ctx.state === 'running'; }
function nz(dest, t0, dur, type, f, q, gain, att = 0.002, f2 = null) {
  const ctx = AU.ctx, s = ctx.createBufferSource(); s.buffer = AU.noise;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + att); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(fl); fl.connect(g); g.connect(dest);
  s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
}
function os(dest, t0, dur, type, f0, f1, gain, att = 0.003) {
  const ctx = AU.ctx, o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + att); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
  return o;
}

const sfx = {
  whoosh(heavy = 0) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.5); nz(d, t, heavy ? 0.35 : 0.2, 'bandpass', heavy ? 500 : 1400, 1.2, heavy ? 0.7 : 0.5, 0.06, heavy ? 180 : 500); },
  slice(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.9); nz(d, t, 0.12, 'highpass', 3000, 0.7, 0.6); nz(d, t + 0.02, 0.25, 'bandpass', 700, 2, 0.8, 0.005, 250); if (BLOOD_ON) nz(d, t + 0.05, 0.3, 'lowpass', 900, 4, 0.5, 0.01, 200); },
  splat(p, v = 1) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.7 * v); nz(d, t, 0.22, 'lowpass', 1100, 6, 0.9, 0.004, 160); os(d, t, 0.12, 'sine', 180, 60, 0.4); },
  squish(p, v = 1) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.8 * v); for (let i = 0; i < 3; i++) nz(d, t + i * 0.05, 0.12, 'bandpass', 400 + Math.random() * 600, 8, 0.7, 0.005, 120); },
  crack(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 1); nz(d, t, 0.06, 'highpass', 1800, 1, 1.0); nz(d, t + 0.015, 0.05, 'bandpass', 2500, 3, 0.8); os(d, t, 0.08, 'square', 300, 90, 0.25); },
  thud(p, v = 1) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.8 * v); os(d, t, 0.18, 'sine', 120, 45, 0.9); nz(d, t, 0.1, 'lowpass', 500, 1, 0.5); },
  clang(p, v = 1) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.5 * v); os(d, t, 0.5, 'square', 420, 400, 0.15); os(d, t, 0.7, 'sine', 1130, 1100, 0.2); nz(d, t, 0.05, 'highpass', 3000, 1, 0.5); },
  shot(p, kind = 0) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.75); nz(d, t, kind ? 0.08 : 0.16, 'lowpass', kind ? 2500 : 4200, 1, 1.0, 0.001, 300); os(d, t, 0.09, 'sawtooth', 160, 50, 0.5); nz(d, t + 0.01, 0.25, 'bandpass', 900, 1, 0.25, 0.01, 200); },
  nail(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.7); nz(d, t, 0.07, 'bandpass', 2200, 2, 0.9); os(d, t, 0.05, 'square', 900, 300, 0.25); nz(d, t + 0.03, 0.15, 'lowpass', 600, 1, 0.4, 0.005); },
  ping(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.4); os(d, t, 0.25, 'triangle', 2400, 2300, 0.25); },
  boom(p, big = 1) {
    if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 1.4 * big);
    nz(d, t, 1.6, 'lowpass', 900, 0.7, 1.0, 0.003, 60); os(d, t, 0.9, 'sine', 90, 28, 1.0); nz(d, t, 0.25, 'highpass', 1200, 0.5, 0.7); nz(d, t + 0.15, 1.2, 'bandpass', 300, 0.8, 0.3, 0.05, 120);
  },
  beep(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.35); os(d, t, 0.07, 'square', 1800, 1800, 0.2); },
  click() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.4); os(d, t, 0.05, 'square', 900, 600, 0.3); },
  empty() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.4); os(d, t, 0.04, 'square', 1500, 1500, 0.2); },
  reload() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.5); nz(d, t, 0.06, 'bandpass', 1500, 3, 0.6); nz(d, t + 0.35, 0.08, 'bandpass', 900, 3, 0.7); os(d, t + 0.36, 0.05, 'square', 400, 200, 0.2); },
  step(v = 1) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.16 * v); nz(d, t, 0.08, 'lowpass', 500 + Math.random() * 300, 1, 0.8); },
  task() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.5); [392, 523, 659, 784].forEach((f, i) => os(d, t + i * 0.09, 0.3, 'triangle', f, f, 0.4)); os(d, t + 0.36, 0.6, 'sawtooth', 98, 49, 0.3); },
  ui() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.25); os(d, t, 0.06, 'triangle', 700, 900, 0.4); },
  scream(p, pitch = 1, len = 1) {
    if (!ok()) return; const ctx = AU.ctx, t = ctx.currentTime;
    if (t - AU.lastScream < 0.12) return; AU.lastScream = t;
    const d = spatial(p, 0.55), dur = (0.5 + Math.random() * 0.6) * len;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const f = (260 + Math.random() * 180) * pitch;
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.7, t + dur * 0.25); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + dur);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 6 + Math.random() * 5; lg.gain.value = f * 0.06; lfo.connect(lg); lg.connect(o.frequency);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 900 * pitch; f1.Q.value = 3;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 2300 * pitch; f2.Q.value = 5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.04); g.gain.setValueAtTime(0.9, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); g.connect(d);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    nz(d, t, dur * 0.8, 'bandpass', 3000, 1, 0.12, 0.05);
  },
  groan(p, pitch = 1) {
    if (!ok()) return; const ctx = AU.ctx, t = ctx.currentTime, d = spatial(p, 0.4), dur = 0.9 + Math.random() * 0.7;
    const o = os(d, t, dur, 'sawtooth', 95 * pitch, 70 * pitch, 0.0001, 0.2);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.disconnect(); o.connect(f); f.connect(g); g.connect(d);
  },
  gurgle(p) { if (!ok() || !BLOOD_ON) return; const t = AU.ctx.currentTime, d = spatial(p, 0.5); for (let i = 0; i < 6; i++) { const tt = t + i * 0.07 + Math.random() * 0.03; os(d, tt, 0.06, 'sine', 200 + Math.random() * 250, 90, 0.4); } nz(d, t, 0.5, 'lowpass', 700, 8, 0.25, 0.02); },
  hiss(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.5); nz(d, t, 0.6, 'highpass', 2500, 0.5, 0.5, 0.05); },
  sting() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 1.2); [0, 1, 6, 11].forEach(k => os(d, t, 1.8, 'sawtooth', 220 * Math.pow(2, k / 12), 200 * Math.pow(2, k / 12), 0.25, 0.005)); nz(d, t, 0.6, 'highpass', 2000, 0.5, 0.8); os(d, t, 0.8, 'sine', 60, 30, 1); },
  heartbeat() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.8); os(d, t, 0.14, 'sine', 70, 40, 1); os(d, t + 0.22, 0.12, 'sine', 60, 35, 0.8); },
  whisper() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.35); for (let i = 0; i < 5; i++) nz(d, t + i * 0.18, 0.2, 'bandpass', 1800 + Math.random() * 2400, 6, 0.6, 0.05); },
  laugh(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.4); for (let i = 0; i < 5; i++) { const o = os(d, t + i * 0.16, 0.13, 'sawtooth', 340 - i * 18, 300 - i * 18, 0.25, 0.01); } },
  tink(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.12); os(d, t, 0.08, 'triangle', 3200 + Math.random() * 900, 3000, 0.3); },
  zap(p, k = 0) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.5); const f = [900, 500, 300, 1200][k] || 700; os(d, t, 0.18, 'sawtooth', f * 2, f * 0.5, 0.25); os(d, t, 0.25, 'square', f, f * 3, 0.12); nz(d, t, 0.15, 'bandpass', 3000, 2, 0.4); },
  thunder(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 1.1); nz(d, t, 0.08, 'highpass', 2500, 0.5, 1); nz(d, t + 0.02, 0.9, 'lowpass', 600, 0.7, 0.9, 0.005, 80); for (let i = 0; i < 5; i++) os(d, t + i * 0.03, 0.05, 'square', 1500 - i * 200, 200, 0.2); },
  saberOn() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.4); os(d, t, 0.35, 'sawtooth', 60, 140, 0.4, 0.01); nz(d, t, 0.3, 'bandpass', 1800, 2, 0.3, 0.02); },
  thump(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.8); os(d, t, 0.2, 'sine', 160, 50, 1); nz(d, t, 0.12, 'lowpass', 900, 1, 0.6); },
  rocket(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 1); nz(d, t, 1.2, 'bandpass', 600, 0.6, 1, 0.01, 180); os(d, t, 0.3, 'sawtooth', 90, 40, 0.5); },
  fuse(p) { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(p, 0.5); nz(d, t, 0.6, 'highpass', 3500, 0.5, 0.5, 0.01); },
  powerDown() { if (!ok()) return; const t = AU.ctx.currentTime, d = spatial(null, 0.7); os(d, t, 1.2, 'sawtooth', 240, 30, 0.35, 0.01); nz(d, t, 0.15, 'highpass', 2500, 1, 0.6); },
};

// ---------- Dauer-Geräusche (Flammenwerfer, Greifer, Häcksler, Presse) ----------
function loopSet(name, vol, p) {
  if (!AU.ctx) return;
  let L = AU.loops[name];
  if (!L) {
    if (vol <= 0) return;
    const ctx = AU.ctx;
    L = AU.loops[name] = { g: ctx.createGain(), nodes: [] };
    L.g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null; L.pan = pan;
    if (pan) { L.g.connect(pan); pan.connect(AU.master); } else L.g.connect(AU.master);
    const addNoise = (type, f, q, gain) => { const s = ctx.createBufferSource(); s.buffer = AU.noise; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(L.g); s.start(); L.nodes.push(s); return fl; };
    const addOsc = (type, f, gain) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = gain; o.connect(g); g.connect(L.g); o.start(); L.nodes.push(o); return o; };
    if (name === 'flame') { addNoise('bandpass', 700, 0.8, 1.0); addNoise('lowpass', 200, 1, 1.2); }
    else if (name === 'grab') { addOsc('sine', 92, 0.5); addOsc('triangle', 184, 0.2); const lfo = ctx.createOscillator(); lfo.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = 0.25; lfo.connect(lg); lg.connect(L.g.gain); lfo.start(); L.nodes.push(lfo); }
    else if (name === 'shred') { addNoise('bandpass', 400, 1.5, 1.0); addOsc('square', 38, 0.25); }
    else if (name === 'burn') { addNoise('bandpass', 1200, 0.6, 0.7); addNoise('lowpass', 300, 1, 0.6); }
    else if (name === 'minigun') { addOsc('sawtooth', 55, 0.35); addNoise('bandpass', 900, 2, 0.6); addOsc('square', 110, 0.12); }
    else if (name === 'saber') { addOsc('sawtooth', 62, 0.4); addOsc('sawtooth', 63.5, 0.4); const f = addNoise('lowpass', 300, 1, 0.3); }
    else if (name === 'laser') { addOsc('sawtooth', 220, 0.25); addOsc('square', 441, 0.1); addNoise('highpass', 4000, 0.5, 0.4); }
    else if (name === 'shock') { addOsc('sawtooth', 50, 0.4); addOsc('square', 120, 0.15); addNoise('bandpass', 2500, 1, 0.6); }
  }
  let v = vol;
  if (p && L.pan) {
    const dx = p.x - AU.listener.p.x, dz = p.z - AU.listener.p.z, d = Math.sqrt(dx * dx + dz * dz);
    v = vol / (1 + d * 0.2);
    L.pan.pan.value = d > 0.1 ? clamp((dx * AU.listener.r.x + dz * AU.listener.r.z) / d, -1, 1) * 0.7 : 0;
  }
  L.g.gain.setTargetAtTime(v, AU.ctx.currentTime, 0.06);
}

function startAmbience() {
  const ctx = AU.ctx;
  const g = ctx.createGain(); g.gain.value = 0.1; g.connect(AU.master); AU.amb = g;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140; f.connect(g);
  [55, 55.6, 82.4].forEach(fr => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); });
  const hb = ctx.createOscillator(); hb.type = 'square'; hb.frequency.value = 120;
  const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 2400; hf.Q.value = 8;
  const hg = ctx.createGain(); hg.gain.value = 0.05; hb.connect(hf); hf.connect(hg); hg.connect(g); hb.start();
  AU.buzz = hg;
}
function ambienceLevel(v, buzz) { if (AU.amb) { AU.amb.gain.setTargetAtTime(v, AU.ctx.currentTime, 0.3); AU.buzz.gain.setTargetAtTime(buzz, AU.ctx.currentTime, 0.05); } }
