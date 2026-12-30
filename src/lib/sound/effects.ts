import type { Cue, How } from "@/lib/sound/cues";
import { filterOf, gainOf, type Desk } from "@/lib/sound/desk";
import { hertz } from "@/lib/sound/instruments";

/**
 * One small sound for everything that happens. They are made of two things: a knock on something soft, and a note. The
 * notes come from the chord the music is on, so that playing with the site is a bit like playing along.
 */
export function buildEffects(desk: Desk, noteAt: (t: number, nth: number) => number) {
  const { ctx } = desk;
  let turn = 0;

  const strip = (side: number, room: number) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = side;
    pan.connect(desk.fx.to);
    if (room) pan.connect(gainOf(ctx, room, desk.fx.hall));
    return pan;
  };
  const shaped = (at: number, loud: number, rise: number, fade: number, out: AudioNode) => {
    const g = gainOf(ctx, 0, out);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + rise);
    g.gain.setTargetAtTime(0, at + rise, fade);
    return g;
  };
  /** A tone that may slide on its way. */
  const tone = (at: number, from: number, to: number, slide: number, loud: number, rise: number, fade: number, out: AudioNode) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, at);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + slide);
    o.connect(shaped(at, loud, rise, fade, out));
    o.start(at);
    o.stop(at + rise + fade * 7);
  };
  /** A breath of noise round one pitch, which may move. */
  const puff = (at: number, from: number, to: number, slide: number, loud: number, rise: number, fade: number, out: AudioNode, q = 0.8) => {
    const s = ctx.createBufferSource();
    s.buffer = desk.pink;
    const f = filterOf(ctx, "bandpass", from, q, shaped(at, loud, rise, fade, out));
    f.frequency.setValueAtTime(from, at);
    if (to !== from) f.frequency.exponentialRampToValueAtTime(to, at + slide);
    s.connect(f);
    s.start(at, Math.random() * 5);
    s.stop(at + rise + fade * 7);
  };
  /** A knuckle on wood. */
  const knock = (at: number, pitch: number, loud: number, out: AudioNode) => {
    tone(at, pitch * 1.35, pitch, 0.02, loud, 0.003, 0.028, out);
    puff(at, pitch * 3.2, pitch * 3.2, 0, loud * 0.5, 0.003, 0.012, out);
  };
  /** A note on a small marimba. */
  const note = (at: number, pitch: number, loud: number, out: AudioNode, fade = 0.2) => {
    const f = hertz(pitch);
    tone(at, f, f, 0, loud, 0.004, fade, out);
    tone(at, f * 3.93, f * 3.93, 0, loud * 0.1, 0.003, 0.035, out);
  };

  const sounds: Record<Cue, (t: number, v: number, how: How) => void> = {
    // Heavy, but in slippers. Every foot a little different
    step(t, v, { on = "sand" }) {
      turn++;
      const out = strip((turn % 2 ? -1 : 1) * 0.22, 0.05);
      const by = 0.9 + Math.random() * 0.2;
      if (on === "boards") {
        tone(t, 190 * by, 130 * by, 0.05, 0.2 * v, 0.004, 0.045, out);
        puff(t, 520 * by, 400, 0.05, 0.22 * v, 0.004, 0.025, out);
      } else {
        tone(t, 118 * by, 74, 0.07, 0.19 * v, 0.006, 0.05, out);
        if (on === "snow") {
          puff(t, 1150 * by, 780, 0.09, 0.42 * v, 0.02, 0.035, out, 0.9);
          puff(t + 0.05, 900 * by, 700, 0.05, 0.26 * v, 0.012, 0.03, out, 0.9);
        } else if (on === "wet") puff(t, 620 * by, 1300, 0.08, 0.36 * v, 0.012, 0.035, out, 1.1);
        else puff(t, 430 * by, 300, 0.05, 0.32 * v, 0.008, 0.035, out);
      }
    },
    spring(t, v) {
      const out = strip(0, 0.1);
      tone(t, 130, 250, 0.22, 0.1 * v, 0.05, 0.09, out);
      puff(t, 260, 620, 0.3, 0.16 * v, 0.1, 0.1, out);
    },
    land(t, v) {
      const out = strip(0, 0.15);
      tone(t, 92, 46, 0.13, 0.34 * v, 0.006, 0.09, out);
      puff(t, 380, 190, 0.14, 0.24 * v, 0.008, 0.08, out);
    },
    // Two notes hummed, up and over
    hello(t, v) {
      const out = strip(0.05, 0.25);
      const [a, b] = [hertz(noteAt(t, 1)), hertz(noteAt(t, 2))];
      tone(t, a * 0.94, a, 0.07, 0.085 * v, 0.03, 0.07, out);
      tone(t + 0.17, a, b, 0.08, 0.1 * v, 0.03, 0.13, out);
    },
    send(t, v) {
      const out = strip(0, 0.2);
      tone(t, 260, 620, 0.1, 0.13 * v, 0.012, 0.045, out);
      note(t + 0.06, noteAt(t, 0), 0.1 * v, out);
    },
    patter(t, v) {
      tone(t, 520 + Math.random() * 160, 430, 0.02, 0.07 * v, 0.002, 0.014, strip(-0.15, 0));
    },
    part(t, v, { nth = 0 }) {
      const out = strip(-0.1, 0.25);
      knock(t, 330, 0.07 * v, out);
      note(t + 0.02, noteAt(t, nth), 0.12 * v, out);
    },
    done(t, v) {
      const out = strip(-0.05, 0.4);
      [0, 2, 4].forEach((n, i) => note(t + i * 0.11, noteAt(t, n), (0.09 + i * 0.015) * v, out, 0.32));
    },
    paper(t, v) {
      const out = strip(0.1, 0.12);
      puff(t - 0.07 > ctx.currentTime ? t - 0.07 : t, 900, 1700, 0.1, 0.3 * v, 0.05, 0.03, out, 0.7);
      knock(t + 0.06, 260, 0.15 * v, out);
    },
    piece(t, v, { nth = 0 }) {
      const out = strip(0.1 + nth * 0.08, 0.25);
      knock(t, 300 - nth * 14, 0.08 * v, out);
      note(t + 0.015, noteAt(t, nth), 0.11 * v, out, 0.24);
    },
    crank(t, v) {
      tone(t, 720, 610, 0.015, 0.045 * v, 0.002, 0.012, strip(-0.15, 0));
    },
    throw(t, v) {
      const out = strip(0.1, 0.25);
      puff(t, 300, 900, 0.5, 0.6 * v, 0.2, 0.16, out, 1.1);
      tone(t, 210, 400, 0.32, 0.06 * v, 0.08, 0.1, out);
    },
    cloud(t, v, { nth = 0 }) {
      const out = strip(0.25, 0.45);
      puff(t, 520, 260, 0.25, 0.5 * v, 0.05, 0.11, out, 0.6);
      note(t + 0.07, noteAt(t, 1 + (nth % 4)), 0.1 * v, out, 0.34);
    },
    bell(t, v) {
      const out = strip(0.2, 0.4);
      note(t, noteAt(t, 3), 0.075 * v, out);
      note(t + 0.16, noteAt(t, 1), 0.085 * v, out);
    },
    pin(t, v) {
      const out = strip(0.2, 0.15);
      knock(t, 420, 0.13 * v, out);
      note(t + 0.03, noteAt(t, 1), 0.09 * v, out);
    },
    arrive(t, v) {
      const out = strip(0.2, 0.35);
      note(t, noteAt(t, 3), 0.1 * v, out, 0.28);
      note(t + 0.16, noteAt(t, 1), 0.1 * v, out, 0.36);
    },
    unplug(t, v) {
      const out = strip(0, 0.1);
      knock(t, 240, 0.13 * v, out);
      // What was on goes off
      tone(t + 0.05, hertz(noteAt(t, 1) - 12), hertz(noteAt(t, 1) - 24), 0.3, 0.07 * v, 0.02, 0.12, out);
    },
    plug(t, v) {
      const out = strip(0, 0.2);
      knock(t, 300, 0.14 * v, out);
      note(t + 0.09, noteAt(t, 0), 0.08 * v, out);
      note(t + 0.2, noteAt(t, 2), 0.09 * v, out, 0.3);
    },
    key(t, v) {
      const by = 0.88 + Math.random() * 0.24;
      const out = strip(0.25, 0.03);
      tone(t, 640 * by, 520 * by, 0.012, 0.075 * v, 0.002, 0.014, out);
      puff(t, 1500 * by, 1500 * by, 0, 0.09 * v, 0.002, 0.01, out);
    },
    // It has rolled a long way before it gets here
    thunder(t, v) {
      const pan = strip(0.2, 0.5);
      const low = filterOf(ctx, "lowpass", 150, 0.4, pan);
      low.frequency.setValueAtTime(380, t);
      low.frequency.setTargetAtTime(110, t + 0.4, 1.4);
      const s = ctx.createBufferSource();
      s.buffer = desk.brown;
      const g = gainOf(ctx, 0, low);
      g.gain.setValueAtTime(0, t);
      let at = t;
      // A few rolls over each other, each weaker than the last
      [1, 0.62, 0.8, 0.45, 0.3].forEach((k, i) => {
        const lasts = 0.35 + Math.random() * 0.5 + i * 0.15;
        g.gain.setTargetAtTime(k * 1.05 * v, at, i ? 0.16 : 0.22);
        g.gain.setTargetAtTime(k * 0.36 * v, at + lasts * 0.6, 0.25);
        at += lasts;
      });
      g.gain.setTargetAtTime(0, at, 0.9);
      s.connect(g);
      s.start(t, Math.random() * 2);
      s.stop(at + 6);
    },
    // The page itself speaks more quietly than the world
    point(t, v) {
      tone(t, 880, 940, 0.02, 0.05 * v, 0.004, 0.022, strip(0, 0));
    },
    press(t, v) {
      const out = strip(0, 0.05);
      tone(t, 430, 330, 0.03, 0.09 * v, 0.003, 0.026, out);
    },
    open(t, v) {
      const out = strip(0.15, 0.15);
      puff(t, 420, 1100, 0.2, 0.3 * v, 0.09, 0.06, out, 0.7);
      note(t + 0.05, noteAt(t, 0), 0.05 * v, out);
      note(t + 0.13, noteAt(t, 1), 0.05 * v, out);
    },
    close(t, v) {
      const out = strip(0.15, 0.15);
      puff(t, 1000, 380, 0.18, 0.28 * v, 0.05, 0.06, out, 0.7);
      note(t + 0.05, noteAt(t, 0), 0.045 * v, out);
    },
    tick(t, v) {
      tone(t, 620, 560, 0.012, 0.08 * v, 0.002, 0.016, strip(0, 0.03));
    },
  };

  /** Not more often than this, in seconds, however fast things happen. */
  const REST: Partial<Record<Cue, number>> = { step: 0.12, patter: 0.11, crank: 0.1, key: 0.055, point: 0.2, tick: 0.045, part: 0.05, piece: 0.05, press: 0.05, land: 0.3, spring: 0.3, hello: 1.5 };
  const last: Partial<Record<Cue, number>> = {};
  return (what: Cue, how: How, now: number) => {
    const loud = how.loud ?? 1;
    if (loud < 0.03 || now - (last[what] ?? -9) < (REST[what] ?? 0.08)) return;
    last[what] = now;
    sounds[what](now + 0.004, loud, how);
  };
}
