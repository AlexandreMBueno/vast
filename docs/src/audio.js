// Todo o som é sintetizado na hora. No vácuo, o mundo lá fora se cala.
import { rng } from './noise.js';
export class Sound {
  constructor() { this.on = false; this.vol = .8; this.mus = .7; this.t = 0; this.p = { eng: 0, air: 0, launch: 0, boost: 0, wind: 0, rain: 0, walk: 0 }; }
  start() {
    if (this.on) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.on = true;
    const G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; this.G = G;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.master = G(this.vol, comp); this.music = G(this.mus * .55, this.master); this.ui = G(.5, this.master);
    // tudo que é "externo" passa por um filtro que fecha no vácuo
    this.ext = c.createBiquadFilter(); this.ext.type = 'lowpass'; this.ext.frequency.value = 200; this.extG = G(1, this.master); this.ext.connect(this.extG); this.inn = G(1, this.master);
    // reverberação longa
    const len = c.sampleRate * 7, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.55 - .5 * t); d[i] = lp * Math.pow(1 - t, 2.6); } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = G(1.1, this.music); this.rev.connect(rg);
    const nb = this.nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); { const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const br = this.br = c.createBuffer(1, c.sampleRate * 5, c.sampleRate); { const d = br.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.4; } }
    const loop = (b, type, f, q, to, g = 0) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = G(g, to); s.connect(fl); fl.connect(gn); s.start(0, Math.random() * 3); return { g: gn.gain, f: fl.frequency }; };
    this.L = { rumble: loop(br, 'lowpass', 90, .4, this.ext), roar: loop(br, 'bandpass', 320, .3, this.ext), crack: loop(nb, 'bandpass', 1500, .5, this.ext), wind: loop(nb, 'bandpass', 420, .8, this.ext), air: loop(br, 'bandpass', 700, .3, this.ext), hull: loop(br, 'lowpass', 70, .8, this.inn), vent: loop(nb, 'lowpass', 260, .3, this.inn), warp: loop(nb, 'bandpass', 300, 3, this.inn) };
    const osc = (type, f, to, g = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; const gn = G(g, to); o.connect(gn); o.start(); return { g: gn.gain, f: o.frequency }; };
    this.O = { e1: osc('sawtooth', 42, this.fil = c.createBiquadFilter()), e2: osc('sawtooth', 42.4, this.fil), sub: osc('sine', 31, this.inn), w1: osc('sine', 80, this.inn), w2: osc('triangle', 120, this.inn) }; this.fil.type = 'lowpass'; this.fil.frequency.value = 160; this.fil.connect(this.inn);
    this.next = c.currentTime + 1.5; this.r = rng(Date.now()); this.mood = 'space'; this.ch = 0;
  }
  setVol(v, m) { this.vol = v; this.mus = m; if (this.on) { this.master.gain.setTargetAtTime(v, this.c.currentTime, .1); this.music.gain.setTargetAtTime(m * .55, this.c.currentTime, .3); } }
  // nota longa, com ataque lento
  pad(f, t, dur, g, type = 'sine') { const c = this.c, o = c.createOscillator(), o2 = c.createOscillator(), a = c.createGain(), fl = c.createBiquadFilter(); o.type = type; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 1.003; fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 1.5, t); fl.frequency.linearRampToValueAtTime(f * 4, t + dur * .45); fl.frequency.linearRampToValueAtTime(f * 1.2, t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + dur * .42); a.gain.linearRampToValueAtTime(0, t + dur); o.connect(fl); o2.connect(fl); fl.connect(a); a.connect(this.rev); a.connect(this.music); o.start(t); o2.start(t); o.stop(t + dur + .1); o2.stop(t + dur + .1); }
  bell(f, t, g, to = this.rev) { const c = this.c; for (const [m, k, d] of [[1, 1, 3.4], [2.01, .35, 2], [3.02, .12, 1.1]]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * k, t + .012); a.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(a); a.connect(to); o.start(t); o.stop(t + d + .1); } }
  compose() { // música generativa: acordes muito lentos, silêncio entre eles
    const t = this.next, r = this.r, M = { space: { root: 55, ch: [[0, 7, 14, 17], [-4, 3, 10, 15], [-2, 5, 12, 21], [-7, 0, 9, 16], [3, 10, 14, 19]], gap: 5, bell: .5 }, planet: { root: 65.4, ch: [[0, 7, 16, 23], [-3, 4, 12, 19], [5, 12, 16, 21], [-5, 2, 11, 19]], gap: 2, bell: .75 }, dark: { root: 41.2, ch: [[0, 6, 13], [1, 8, 13], [-2, 5, 11], [0, 7, 13]], gap: 7, bell: .22 }, launch: { root: 55, ch: [[0, 7, 12, 19], [3, 10, 15, 22], [-4, 3, 8, 15], [5, 12, 17, 24]], gap: -6, bell: .2 } }[this.mood] || {};
    const ch = M.ch[this.ch++ % M.ch.length], dur = 11 + r() * 5; ch.forEach((n, i) => { if (i && r() < .12) return; this.pad(M.root * 2 ** (n / 12) * (i > 1 ? 2 : 1), t + i * .9 * r(), dur, (.14 - i * .024) * (i ? 1 : 1.25), i ? 'triangle' : 'sine'); });
    if (r() < M.bell) { const n = 1 + (r() * 4 | 0); let tt = t + 2 + r() * 3; for (let i = 0; i < n; i++) { this.bell(M.root * 8 * 2 ** (ch[(r() * ch.length) | 0] / 12), tt, .035 + r() * .03); tt += .4 + r() * 1.9; } } this.next = t + dur * .72 + Math.max(M.gap * (.4 + r()), M.gap);
  }
  update(dt, s) { // s: {eng,boost,air(0..1 densidade),speed,launch,wind,warp,inside}
    if (!this.on) return; const c = this.c, t = c.currentTime, S = (p, v, k = .12) => p.setTargetAtTime(v, t, k), L = this.L, O = this.O, a = s.air;
    S(this.ext.frequency, 120 + a * a * 9000 * (s.inside ? .35 : 1)); S(this.extG.gain, Math.min(1, a * 6 + .03));
    S(L.rumble.g, s.launch * 1.5 + s.eng * .3 * a); S(L.roar.g, s.launch * 1.1 + s.eng * .16); S(L.crack.g, s.launch * .13 * (.6 + .4 * Math.sin(t * 17) * Math.sin(t * 7.3))); S(L.wind.g, s.wind * .1 * (.6 + .4 * Math.sin(t * .37) * Math.sin(t * .23))); S(L.wind.f, 330 + 160 * Math.sin(t * .31));
    S(L.air.g, Math.min(1, s.speed * a) * .8); S(L.air.f, 400 + s.speed * 900); S(L.hull.g, s.launch * .8 + s.shake * .8 + s.eng * .14 * s.ship); S(L.vent.g, .012 * s.ship);
    S(O.e1.g, s.eng * .05 * s.ship); S(O.e2.g, s.eng * .05 * s.ship); const f = 38 + s.eng * 26 + s.boost * 24; S(O.e1.f, f); S(O.e2.f, f * 1.011); S(this.fil.frequency, 110 + s.eng * 200 + s.boost * 350); S(O.sub.g, (.03 + s.eng * .07) * s.ship);
    S(L.warp.g, s.warp * .3, .4); S(L.warp.f, 200 + s.warp * 900, .6); S(O.w1.g, s.warp * .16, .3); S(O.w1.f, 50 + s.warp * 70, .8); S(O.w2.g, s.warp * .05, .3); S(O.w2.f, 75 + s.warp * 210, 1);
    if (t > this.next && this.mus > 0) this.compose();
  }
  beep(f = 880, d = .08, g = .12, type = 'sine', when = 0) { if (!this.on) return; const c = this.c, t = c.currentTime + when, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(a); a.connect(this.ui); o.start(t); o.stop(t + d + .05); }
  fx(n) { if (!this.on) return; const b = (...a) => this.beep(...a);
    if (n === 'hover') b(1500, .03, .02); if (n === 'click') { b(620, .06, .08); b(930, .09, .06, 'sine', .04); } if (n === 'ok') { b(660, .12, .1); b(990, .22, .1, 'sine', .09); } if (n === 'no') { b(210, .16, .12, 'triangle'); b(160, .2, .12, 'triangle', .1); }
    if (n === 'alarm') { b(980, .13, .07, 'triangle'); b(740, .16, .07, 'triangle', .16); } if (n === 'count') b(740, .14, .16); if (n === 'zero') b(1480, .7, .2); if (n === 'scan') b(1900 + Math.random() * 500, .03, .025); if (n === 'found') [523, 659, 784, 1046].forEach((f, i) => this.bell(f, this.c.currentTime + i * .11, .09));
    if (n === 'mono') [110, 164.8, 220, 329.6, 440].forEach((f, i) => { this.pad(f, this.c.currentTime + i * .5, 9, .16); this.bell(f * 4, this.c.currentTime + i * .5 + .2, .05); });
    if (n === 'thud') this.noise(.5, 90, .9, this.inn); if (n === 'step') this.noise(.09, 500 + Math.random() * 300, .07, this.ext); if (n === 'sep') { this.noise(1.1, 240, 1.1, this.inn); this.noise(.25, 1600, .3, this.inn); } if (n === 'jet') this.noise(.2, 900, .06, this.inn); if (n === 'boom') { this.noise(3.5, 130, 1.6, this.inn); b(48, 2.6, .5); }
  }
  noise(d, f, g, to) { const c = this.c, t = c.currentTime, s = c.createBufferSource(), a = c.createGain(), l = c.createBiquadFilter(); s.buffer = this.nb; l.type = 'lowpass'; l.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(1e-4, t + d); s.connect(l); l.connect(a); a.connect(to); s.start(t, Math.random() * 3); s.stop(t + d + .05); }
}
