import { filterOf, gainOf, loopOf, type Desk } from "@/lib/sound/desk";
import { hertz } from "@/lib/sound/instruments";
import type { going } from "@/lib/sound/cues";
import { STOP } from "@/lib/world/journey";

/**
 * What each scene sounds like by itself, with nobody touching anything: keys at the start, a workshop, a harbour, a
 * pump, a waiting room, electric trucks, an old computer. All of it stays well behind the music and the birds, and
 * fades over to the next as you walk.
 */

/** How far from a stop its sound still carries, in stops. */
const CARRIES = 0.62;
/** Measured against each other and against the music and the birds, so that none of them stands out. In the order of the stops. */
const LOUD = [6.5, 3, 0.62, 2.2, 1.6, 2.7, 3.2];
/** Things that move with the picture are planned this many seconds ahead, no more, or they would lag behind it. */
const SOON = 0.3;

/** A slow turning motor: a low round, never quite even. */
function motor(ctx: BaseAudioContext, f: number, wobble: number) {
  const rate = ctx.sampleRate;
  const seconds = 8;
  const buffer = ctx.createBuffer(1, seconds * rate, rate);
  const d = buffer.getChannelData(0);
  // Whole turns only, so that it goes round without a click
  const whole = (hz: number) => Math.round(hz * seconds) / seconds;
  const [a, b, c, w] = [whole(f), whole(f * 2.01), whole(f * 3), whole(wobble)];
  for (let i = 0; i < d.length; i++) {
    const t = (i / rate) * 2 * Math.PI;
    const sway = 0.75 + 0.25 * Math.sin(t * w);
    d[i] = (Math.sin(t * a) * 0.6 + Math.sin(t * b) * 0.26 * sway + Math.sin(t * c) * 0.1) * sway * 0.5;
  }
  return buffer;
}

export function buildScenes(desk: Desk, noteAt: (t: number, nth: number) => number) {
  const { ctx } = desk;
  const loop = loopOf(ctx, desk.fx.to);
  const band = (low: number, high: number) => (out: GainNode) => filterOf(ctx, "highpass", low, 0.4, filterOf(ctx, "lowpass", high, 0.3, out));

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
  const tone = (at: number, from: number, to: number, slide: number, loud: number, rise: number, fade: number, out: AudioNode, type: OscillatorType = "sine") => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + slide);
    o.connect(shaped(at, loud, rise, fade, out));
    o.start(at);
    o.stop(at + rise + fade * 7);
  };
  const puff = (at: number, pitch: number, loud: number, rise: number, fade: number, out: AudioNode, q = 0.7) => {
    const s = ctx.createBufferSource();
    s.buffer = desk.pink;
    s.connect(filterOf(ctx, "bandpass", pitch, q, shaped(at, loud, rise, fade, out)));
    s.start(at, Math.random() * 5);
    s.stop(at + rise + fade * 7);
  };
  const some = (a: number, b: number) => a + Math.random() * (b - a);

  // A fan in the workshop, the lap of water on a hull, water that is spilt, the trucks, and an old screen
  const fan = loop(() => motor(ctx, 98, 0.75), (out) => filterOf(ctx, "lowpass", 420, 0.3, out), -0.15);
  const lap = loop(() => desk.brown, band(200, 760), 0.2);
  const spill = loop(() => desk.pink, band(520, 1900), 0.15);
  const trucks = loop(() => motor(ctx, 164, 1.25), (out) => filterOf(ctx, "lowpass", 620, 0.3, out), 0.2);
  const screen = loop(() => motor(ctx, 110, 0.5), (out) => filterOf(ctx, "lowpass", 480, 0.3, out), 0.25);

  /** When the next of each comes. */
  const next: Record<string, number> = {};
  /** Calls `make` for everything that falls due before `till`, and has it say how long to wait for the next one. */
  const due = (name: string, now: number, till: number, first: number, make: (at: number) => number) => {
    if (next[name] === undefined || next[name] < now - 2) next[name] = now + first;
    while (next[name] < till) next[name] = Math.max(now, next[name]) + make(Math.max(now, next[name]));
  };

  let nextLap = 0;
  let beat = 0;
  let nextBeat = 0;
  const pipes = strip(0.1, 0.3);

  /** The pump: a soft stroke, and gulps of water that climb up and down the chord that the music is on. */
  const pump = (now: number, k: number, flow: number) => {
    if (flow < 0.06) {
      nextBeat = 0;
      return;
    }
    if (nextBeat < now) nextBeat = now + 0.03;
    while (nextBeat < now + SOON) {
      const at = nextBeat;
      if (beat % 4 === 0) {
        tone(at, 118, 78, 0.07, 0.06 * k, 0.01, 0.06, pipes);
        puff(at + 0.2, 420, 0.022 * k, 0.05, 0.06, pipes);
      }
      const f = hertz(noteAt(at, [0, 2, 1, 3, 2, 4, 3, 1][beat % 8]) - 12);
      // Every gulp slides up into its note, as bubbles do
      if (beat % 8 !== 7) tone(at, f * 0.72, f, 0.06, (beat % 8 === 0 ? 0.045 : 0.03) * k * (0.5 + 0.5 * flow), 0.014, 0.085, pipes);
      beat++;
      nextBeat += 0.205;
    }
  };

  return {
    play(f: number, go: typeof going, now: number, till: number) {
      const by = (stop: number) => {
        const k = Math.max(0, 1 - Math.abs(f - stop) / CARRIES);
        return k * k * (3 - 2 * k) * LOUD[stop];
      };

      // Start: he is writing something. A few words, and a think
      const start = by(STOP.start);
      if (start > 0.03)
        due("keys", now, till, 1.5, (at) => {
          const out = strip(0.12, 0.12);
          let t = at;
          const many = 3 + Math.floor(Math.random() * 9);
          for (let i = 0; i < many; i++) {
            const last = i === many - 1;
            puff(t, last ? 900 : some(1300, 1900), (last ? 0.05 : some(0.02, 0.04)) * start, 0.002, 0.009, out, 1.2);
            tone(t, last ? 210 : 290, last ? 170 : 240, 0.02, 0.02 * start, 0.002, 0.016, out);
            t += some(0.075, 0.2) + (Math.random() < 0.14 ? 0.24 : 0);
          }
          return t - at + some(1.6, 4.2);
        });

      // JboxAI: a workshop that ticks over, and something simmering in the tank
      const shop = by(STOP.jboxai);
      fan.to(shop * 0.038, now, 0.5);
      if (shop > 0.03) {
        due("tick", now, till, 0.4, (at) => {
          const k = Math.round(at / 0.62) % 4;
          tone(at, k ? 540 : 410, k ? 480 : 360, 0.015, 0.018 * shop, 0.002, 0.02, strip(-0.25, 0.2));
          return 0.62;
        });
        due("simmer", now, till, 1.2, (at) => {
          const out = strip(0.35, 0.3);
          const many = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < many; i++) {
            const p = some(300, 520);
            tone(at + i * some(0.09, 0.16), p, p * 1.7, 0.07, 0.035 * shop, 0.012, 0.03, out);
          }
          return some(1.4, 3.6);
        });
      }

      // Agents: water under the boards, ropes that give a little, and a bell on a buoy
      const quay = by(STOP.agents);
      if (now >= nextLap) {
        const lasts = some(1.1, 2.2);
        nextLap = now + lasts;
        lap.to(quay * some(0.08, 0.3), now, lasts * 0.35);
      }
      if (quay > 0.03) {
        due("creak", now, till, 2.5, (at) => {
          const out = strip(some(-0.6, 0.6), 0.35);
          const p = some(118, 165);
          // A creak is a row of small slips, each one a little later than the last
          for (let i = 0, t = 0; i < 9; i++, t += 0.03 + i * 0.006) tone(at + t, p * (1 + i * 0.022), p * (1 + i * 0.022), 0, 0.055 * quay * Math.sin(((i + 1) / 10) * Math.PI), 0.004, 0.018, out, "triangle");
          return some(4, 9);
        });
        due("buoy", now, till, 5, (at) => {
          const out = strip(0.65, 0.9);
          const p = hertz(noteAt(at, 1));
          [0, some(0.7, 1.1)].forEach((late, i) => {
            tone(at + late, p, p, 0, (i ? 0.03 : 0.05) * quay, 0.005, 0.75, out);
            tone(at + late, p * 2.76, p * 2.76, 0, 0.005 * quay, 0.004, 0.3, out);
          });
          return some(9, 17);
        });
      }

      // Specc: the pump, and water where it should not be
      const line = by(STOP.specc);
      spill.to(line * go.leak * 0.034, now, 0.12);
      if (line > 0.03) pump(now, line, go.flow);
      else nextBeat = 0;
      if (line > 0.03 && go.leak > 0.05)
        due("drops", now, now + SOON, 0.05, (at) => {
          const p = some(620, 1250);
          tone(at, p, p * 1.5, 0.03, some(0.005, 0.014) * line * (0.4 + 0.6 * go.leak), 0.003, 0.016, strip(some(-0.2, 0.4), 0.25));
          return some(0.05, 0.2) / (0.4 + go.leak);
        });

      // Dr.Dropin: a clock on the wall, chimes at the door, and a voice behind it while somebody is in there
      const clinic = by(STOP.clinic);
      if (clinic > 0.03) {
        due("clock", now, till, 0.5, (at) => {
          const tock = Math.round(at) % 2;
          tone(at, tock ? 620 : 780, tock ? 560 : 700, 0.012, 0.02 * clinic, 0.002, 0.014, strip(0.2, 0.35));
          return 1;
        });
        due("chimes", now, till, 4, (at) => {
          const out = strip(0.1, 0.9);
          let t = at;
          for (let i = 2 + Math.floor(Math.random() * 3); i > 0; i--) {
            const p = hertz(noteAt(t, 1 + Math.floor(Math.random() * 4)) + 12);
            tone(t, p, p, 0, some(0.01, 0.02) * clinic, 0.004, 0.5, out);
            t += some(0.14, 0.42);
          }
          return some(7, 14);
        });
        if (go.visit)
          due("voice", now, now + SOON, 0.1, (at) => {
            // Words without any words in them, as through a wall
            const p = some(165, 215);
            const long = some(0.07, 0.17);
            const out = filterOf(ctx, "lowpass", 620, 0.6, strip(0.3, 0.4));
            tone(at, p, p * some(0.86, 1.12), long, 0.034 * clinic, 0.025, long * 0.45, out, "triangle");
            return long + (Math.random() < 0.22 ? some(0.25, 0.6) : some(0.02, 0.07));
          });
      }

      // Robots: electric trucks on their rounds
      const yard = by(STOP.robots);
      trucks.to(yard * (0.024 + 0.012 * Math.sin(now * 0.8) + 0.008 * Math.sin(now * 2.1)), now, 0.4);
      if (yard > 0.03) {
        due("servo", now, till, 2, (at) => {
          const p = some(260, 380);
          const up = Math.random() < 0.5 ? 1.32 : 0.76;
          tone(at, p, p * up, 0.2, 0.024 * yard, 0.05, 0.05, strip(some(-0.4, 0.5), 0.25), "triangle");
          return some(2.6, 6);
        });
        due("reverse", now, till, 6, (at) => {
          const out = strip(0.55, 0.6);
          const p = hertz(noteAt(at, 0));
          [0, 0.55, 1.1].forEach((late) => tone(at + late, p, p, 0, 0.018 * yard, 0.02, 0.07, out));
          return some(11, 19);
        });
      }

      // MCP: the hum of an old screen, and a machine that thinks in small notes
      const den = by(STOP.mcp);
      screen.to(den * 0.028, now, 0.5);
      if (den > 0.03)
        due("think", now, till, 1.2, (at) => {
          const out = strip(0.3, 0.3);
          let t = at;
          for (let i = 3 + Math.floor(Math.random() * 6); i > 0; i--) {
            const p = hertz(noteAt(t, Math.floor(Math.random() * 5)));
            tone(t, p, p, 0, some(0.01, 0.019) * den, 0.004, 0.028, out, "triangle");
            t += Math.random() < 0.3 ? 0.18 : 0.09;
          }
          return t - at + some(1.8, 4.6);
        });
    },
  };
}
