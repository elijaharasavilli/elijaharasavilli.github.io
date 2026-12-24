/* All sound is made here with code: quiet music, wind when the camera moves, a thud when something lands.
   There is no audio file. Nothing is loaded or played before the visitor asks for it. */
const hz = n => 440 * 2 ** ((n - 69) / 12), BEAT = 60 / 66, STEP = BEAT / 2;
const CHORDS = [[45, 52, 59, 60, 64], [41, 48, 55, 57, 64], [48, 55, 59, 62, 64], [43, 50, 57, 59, 62]]; // the same four as in Blackout

export class Sound {
  constructor() { this.on = false; this.warm = .4; this.dim = 1; this.next = 0; this.step = 0; let s = 2027; this.R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  toggle(on = !this.on) {
    this.on = on; if (on && !this.ac) this.build(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" }));
    if (this.ac) { if (on) { this.ac.resume(); this.next = Math.max(this.next, this.ac.currentTime + .1); } this.fade(); } return on;
  }
  fade() { const g = this.out.gain, t = this.ac.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(this.on ? this.dim : 0, t + .7); }
  /** Silent while a video plays or the tab is hidden. */
  rest(v) { this.dim = v ? 0 : 1; if (this.ac) this.fade(); }

  build(ac) {
    this.ac = ac; const R = this.R, sr = ac.sampleRate, gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
    const noise = (secs, fn) => { const b = ac.createBuffer(2, sr * secs, sr); for (let c = 0; c < 2; c++) fn(b.getChannelData(c)); return b; };
    this.out = gain(0, ac.destination); const limit = ac.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 6; limit.connect(this.out); const low = ac.createBiquadFilter(); low.type = "highpass"; low.frequency.value = 40; low.connect(limit); this.sum = gain(2.6, low);
    const hall = ac.createConvolver(); hall.buffer = noise(3.4, d => { let l = 0; for (let i = 0; i < d.length; i++) { l += (R() * 2 - 1 - l) * .3; d[i] = l * Math.exp(-2.9 * i / sr) * Math.min(1, i / 400); } }); hall.connect(gain(.8, this.sum));
    this.music = gain(.7, this.sum); this.music.connect(gain(.6, hall)); this.fx = gain(1, this.sum); this.fx.connect(gain(.45, hall));
    this.white = noise(3, d => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; });
    const s = ac.createBufferSource(), f = this.airF = ac.createBiquadFilter(); s.buffer = this.white; s.loop = true; f.type = "bandpass"; f.frequency.value = 300; f.Q.value = .8; this.air = gain(0, this.sum); s.connect(f).connect(this.air); s.start(); this.next = ac.currentTime + .1;
  }
  note(f, at, long, vol, { type = "sine", cut = 3200, pan = 0, attack = .012, to = this.music, slide = 0 } = {}) {
    const ac = this.ac, o = ac.createOscillator(), l = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + long * .7); l.type = "lowpass"; l.frequency.value = cut; p.pan.value = pan;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(.0004, at + long); o.connect(l).connect(g).connect(p).connect(to); o.start(at); o.stop(at + long + .05);
  }
  hiss(freq, long, vol, { q = 1, end = freq, at = this.ac.currentTime } = {}) { const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.white; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(freq, at); f.frequency.exponentialRampToValueAtTime(end, at + long); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0005, at + long); s.connect(f).connect(g).connect(this.fx); s.start(at, this.R() * 2, long); }

  /** Each picture: where we are in the film (0 to 1) and how fast the camera moves. */
  update(place, speed) {
    if (!this.on || !this.ac) return; const t = this.ac.currentTime, v = Math.min(1, Math.abs(speed) * 1.6); this.warm += (.35 + place * .65 - this.warm) * .02;
    this.air.gain.setTargetAtTime(v * .11, t, .12); this.airF.frequency.setTargetAtTime(260 + v * 900, t, .15); this.play(t + .4);
  }
  /** Writes the music a little ahead. It gets warmer towards the end of the film. */
  play(until) {
    if (this.next < this.ac.currentTime - 1) this.next = this.ac.currentTime + .05; // the tab was asleep
    while (this.next < until) {
      const at = this.next, s = this.step++, bar = Math.floor(s / 8), c = CHORDS[Math.floor(bar / 2) % 4], w = this.warm, R = this.R; this.next += STEP;
      if (s % 16 === 0) for (const [i, n] of c.entries()) for (const d of [-1, 1]) this.note(hz(n) * (1 + d * .0024), at, STEP * 19, .013 + .008 * w, { type: "sawtooth", cut: 420 + 900 * w, pan: d * .5, attack: 2 + i * .2 });
      if (s % 8 === 0) this.note(hz(c[0] - 12), at, BEAT * 3.6, .05, { type: "triangle", cut: 600 });
      if (R() < (s % 2 ? .22 : .5)) this.note(hz(c[1 + Math.floor(R() * 4)] + (R() < .3 ? 24 : 12)), at, 2.8, (.035 + .03 * w) * (.6 + R() * .4), { cut: 4800, pan: R() * 1.2 - .6 });
    }
  }
  // single moments
  click() { if (!this.on) return; this.hiss(2800, .03, .14, { q: 2 }); this.note(620, this.ac.currentTime, .09, .05, { slide: 260, to: this.fx }); }
  /** A letter, a year or a door lands. power: 0 to 1 */
  land(power = .5) { if (!this.on) return; const t = this.ac.currentTime; this.note(120, t, .7, .26 * power, { slide: 42, to: this.fx, attack: .004, type: "triangle", cut: 700 }); this.hiss(700, .3, .13 * power, { end: 140 }); }
  /** A project comes into view. Every project has its own chord. */
  open(i = 0) { if (!this.on) return; const c = CHORDS[i % 4], t = this.ac.currentTime; [c[1] + 12, c[3] + 12, c[4] + 12, c[2] + 24].forEach((n, k) => this.note(hz(n), t + k * .09, 2.2, .055, { pan: k * .3 - .45, to: this.fx, cut: 5200 })); }
}
