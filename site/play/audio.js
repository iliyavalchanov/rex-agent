// All sound is synthesised here: a small band that gets busier with the combo, plus effects.
let ac, master, music, sfx, noise, next = 0, step = 0, on = true, level = 0, playing = false, last = 0;
const N = (m) => 440 * 2 ** ((m - 69) / 12);
export function start() {
  if (ac) { ac.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = on ? .8 : 0;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; master.connect(comp).connect(ac.destination);
  music = ac.createBiquadFilter(); music.type = 'lowpass'; music.frequency.value = 16000; const mg = ac.createGain(); mg.gain.value = .42; music.connect(mg).connect(master);
  sfx = ac.createGain(); sfx.gain.value = .6; sfx.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  next = ac.currentTime + .1; setInterval(tick, 30);
}
export const setOn = (v) => { on = v; if (master) master.gain.setTargetAtTime(v ? .8 : 0, ac.currentTime, .03); };
export const setPlaying = (v) => { playing = v; music?.frequency.setTargetAtTime(v ? 16000 : 900, ac.currentTime, .15); };
export const setLevel = (v) => { level = v; };
export const suspend = (v) => { if (ac) v ? ac.suspend() : ac.resume(); };
function tone(f, t, len, type = 'sine', vol = .3, out = sfx, f2, att = .004) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .03); return o;
}
function hiss(t, len, freq = 2000, vol = .3, out = sfx, type = 'bandpass', q = 1, f2) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + .02);
}
// Late-night synthwave: a pumping saw bass, wide chords through a slow filter, an arpeggio that joins as the combo climbs.
const CH = [[45, 57, 60, 64, 67], [41, 57, 60, 65, 67], [36, 55, 60, 64, 71], [43, 55, 59, 62, 69]], LEAD = [76, 0, 0, 74, 0, 72, 0, 0, 71, 0, 72, 0, 67, 0, 0, 0, 69, 0, 0, 72, 0, 76, 0, 0, 79, 0, 77, 0, 76, 0, 74, 0];
function saw(f, t, len, vol, cut, q = 3, spread = 7, att = .01) { // two detuned saws through a closing filter
  const lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.Q.value = q; lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(Math.max(90, cut * .28), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0008, t + len); lp.connect(g).connect(music);
  for (const d of [-spread, spread]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + .03); }
}
function tick() {
  if (!ac || ac.state !== 'running') return; if (next < ac.currentTime - .3) next = ac.currentTime + .05;
  while (next < ac.currentTime + .12) {
    const L = playing ? 1 + level : 0, bpm = L >= 4 ? 128 : L >= 3 ? 124 : 118, q = 60 / bpm / 4, t = next, s = step % 16, bar = (step / 16) | 0, c = CH[bar % 4];
    if (s % 4 === 0) { tone(140, t, .2, 'sine', .9, music, 40); hiss(t, .015, 3200, .22, music); }
    if (s % 8 === 4) { hiss(t, .2, 1700, .42, music, 'bandpass', .7); hiss(t, .09, 5200, .16, music, 'highpass'); tone(190, t, .11, 'triangle', .26, music, 130); }
    if (L >= 1 && s % 2 === 0) hiss(t, s % 4 === 2 ? .07 : .03, 9000, s % 4 === 2 ? .2 : .08, music, 'highpass');
    if (s % 4) saw(N(c[0] - (c[0] > 40 ? 12 : 0) + (s % 8 === 7 ? 12 : 0)), t, q * 1.15, .3, 520 + L * 190, 5); else tone(N(c[0] - (c[0] > 40 ? 12 : 0)), t, q * 1.5, 'sine', .3, music);
    if (s === 0) for (const k of c.slice(1)) saw(N(k), t, q * 15.5, .055, 1100 + L * 420, .7, 11, .09);
    if (L >= 2) saw(N(c[1 + [0, 2, 1, 3][step % 4]] + (s % 8 > 3 ? 24 : 12)), t, q * 1.7, .05 + (s % 4 === 0 ? .025 : 0), 1500 + L * 500, 4, 5);
    const m = LEAD[step % 32]; if (L >= 3 && m) saw(N(m), t, q * 3.2, .085, 3600, 1.5, 9, .02);
    step++; next += q;
  }
}
const SC = [0, 2, 4, 7, 9]; const go = () => ac && ac.state === 'running' && on;
export function eat(combo, size) {
  if (!go()) return; const t = ac.currentTime; if (t - last < .035) return; last = t; const n = Math.min(combo, 34), m = 60 + SC[n % 5] + 12 * ((n / 5) | 0) * .5;
  tone(N(m), t, .1, 'triangle', .34, sfx, N(m + 7)); hiss(t, .05, 1200 + n * 60, .3); if (size > .5) { tone(120, t, .16, 'sine', .6, sfx, 45); hiss(t, .14, 500, .4, sfx, 'lowpass'); }
}
export function gulp() { if (!go()) return; const t = ac.currentTime; tone(420, t, .13, 'sine', .5, sfx, 130); tone(150, t + .1, .14, 'sine', .5, sfx, 300); }
export function plop() { if (!go()) return; const t = ac.currentTime; tone(190, t, .09, 'sine', .7, sfx, 780); hiss(t, .05, 900, .3); tone(N(76), t + .09, .16, 'triangle', .22); tone(N(83), t + .15, .22, 'triangle', .2); }
export function level_() { if (!go()) return; const t = ac.currentTime; [0, 4, 7, 12].forEach((k, i) => tone(N(67 + k), t + i * .05, .2, 'square', .1)); tone(90, t, .3, 'sine', .7, sfx, 180); }
export function roar(big = 1) {
  if (!go()) return; const t = ac.currentTime, len = .5 + big * .5, f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.Q.value = 1.3; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(1100, t + len * .3); f.frequency.linearRampToValueAtTime(300, t + len); g.gain.value = 1.7; f.connect(g).connect(sfx);
  for (const d of [1, 1.013, .5]) { const o = tone(150 * d / Math.sqrt(big), t, len, 'sawtooth', .55, f, 62 * d, .04), l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 31; lg.gain.value = 26; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + len); } hiss(t, len, 900, .45, sfx, 'bandpass', .8, 260);
}
export function burp() { if (!go()) return; const t = ac.currentTime, o = tone(115, t, .6, 'sawtooth', .5, sfx, 72, .02), l = ac.createOscillator(), g = ac.createGain(); l.type = 'square'; l.frequency.value = 23; g.gain.value = 38; l.connect(g).connect(o.frequency); l.start(t); l.stop(t + .6); hiss(t, .5, 380, .5, sfx, 'lowpass'); }
export function bonk() { if (!go()) return; const t = ac.currentTime; tone(260, t, .2, 'square', .22, sfx, 70); tone(620, t + .03, .35, 'sine', .3, sfx, 410); hiss(t, .08, 700, .6, sfx, 'lowpass'); }
export function dash() { if (!go()) return; hiss(ac.currentTime, .3, 600, .6, sfx, 'bandpass', 1.2, 3400); }
export function boom() { if (!go()) return; const t = ac.currentTime; tone(110, t, .5, 'sine', 1, sfx, 28); hiss(t, .4, 900, .8, sfx, 'lowpass', 1, 120); }
export function power() { if (!go()) return; const t = ac.currentTime; for (let i = 0; i < 9; i++) tone(N(60 + i * 3), t + i * .035, .12, 'square', .1); }
export function beep(hi) { if (!go()) return; tone(hi ? 1180 : 740, ac.currentTime, hi ? .3 : .1, 'square', .16); }
export function step_(v) { if (!go()) return; tone(80, ac.currentTime, .1, 'sine', v, sfx, 36); }
export function win() { if (!go()) return; const t = ac.currentTime; [0, 4, 7, 12, 7, 12, 16, 19].forEach((k, i) => { tone(N(60 + k), t + i * .11, .4, 'square', .12); tone(N(48 + k), t + i * .11, .4, 'triangle', .22); }); }
export function sleep() { if (!go()) return; const t = ac.currentTime; tone(520, t, 1, 'triangle', .3, sfx, 90); }
