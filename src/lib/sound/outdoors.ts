import { filterOf, gainOf, loopOf, type Desk } from "@/lib/sound/desk";
import { hertz } from "@/lib/sound/instruments";
import type { Skies } from "@/lib/world/weather";

/**
 * What there is to hear outside: wind, rain, the hush of snow, the pond, a fire in the cabin, and whoever is awake. All of it is heard as if
 * from under a roof: far away, soft and without any hiss.
 */
export interface Outside {
  skies: Skies;
  /** The time of day in five steps, see clock.ts. */
  day: number;
  /** How near the pond is, 0 to 1. */
  water: number;
  /** How near the pines are, 0 to 1. */
  trees: number;
  /** How near the cabin is, with a fire in its hearth, 0 to 1. */
  cabin: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Single drops on leaves and planks. Worked out once, and then it goes round. */
function drops(ctx: BaseAudioContext, seconds: number, many: number) {
  const rate = ctx.sampleRate;
  const n = Math.floor(seconds * rate);
  const buffer = ctx.createBuffer(2, n, rate);
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  for (let k = 0; k < many * seconds; k++) {
    const from = Math.floor(Math.random() * n);
    // Many small ones and a few fat ones, the fat ones lower
    const size = Math.pow(Math.random(), 2.5);
    const f = 1900 - 1250 * size + Math.random() * 300;
    const fade = 0.007 + size * 0.02;
    const loud = 0.05 + size * 0.2;
    const side = 0.15 + Math.random() * 0.7;
    const long = Math.floor(fade * 7 * rate);
    let turn = 0;
    for (let i = 0; i < long; i++) {
      const t = i / rate;
      // The pitch goes up a little as the bubble closes
      turn += (2 * Math.PI * f * (1 + t * 9)) / rate;
      const v = Math.sin(turn) * Math.exp(-t / fade) * Math.min(1, t / 0.0015) * loud;
      const at = (from + i) % n;
      l[at] += v * Math.sqrt(1 - side);
      r[at] += v * Math.sqrt(side);
    }
  }
  return buffer;
}

/** Crickets, a good way off: three soft pulses and a rest, over and over, from two sides and not quite together. */
function crickets(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate;
  const seconds = 6;
  const buffer = ctx.createBuffer(2, seconds * rate, rate);
  [[2750, 0.75, 0], [2510, 1, 0.31]].forEach(([f, every, late], ch) => {
    const d = buffer.getChannelData(ch);
    for (let c = 0; c * every < seconds - 0.01; c++)
      for (let p = 0; p < 3; p++) {
        const from = Math.floor(((c * every + late + p * 0.062) % seconds) * rate);
        const long = Math.floor(0.045 * rate);
        const loud = 0.5 + 0.5 * Math.sin(c * 1.7 + ch);
        for (let i = 0; i < long; i++) d[(from + i) % d.length] += Math.sin((2 * Math.PI * f * i) / rate) * Math.pow(Math.sin((Math.PI * i) / long), 2) * 0.3 * loud;
      }
  });
  return buffer;
}

/** One croak: a row of soft knocks, so close together that they run into one. `f` is how deep the frog is. */
function croak(ctx: BaseAudioContext, f: number, knocks: number, every: number, fade: number) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil((knocks * every + fade * 6) * rate), rate);
  const d = buffer.getChannelData(0);
  for (let k = 0; k < knocks; k++) {
    // Swells and closes, a little higher towards the end
    const loud = Math.pow(Math.sin((Math.PI * (k + 0.8)) / (knocks + 0.6)), 0.7) * 0.4;
    const pitch = f * (0.94 + (0.14 * k) / knocks);
    const from = Math.floor(k * every * rate);
    for (let i = 0; i < fade * 6 * rate && from + i < d.length; i++) {
      const t = i / rate;
      const turn = 2 * Math.PI * pitch * t;
      d[from + i] += (Math.sin(turn) + 0.45 * Math.sin(turn * 2.02) + 0.16 * Math.sin(turn * 3.1)) * Math.exp(-t / fade) * Math.min(1, t / 0.003) * loud;
    }
  }
  return buffer;
}

/** A fire indoors: small dull cracks that come in flurries, and nothing for a moment. */
function fire(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate;
  const seconds = 11;
  const buffer = ctx.createBuffer(2, seconds * rate, rate);
  for (let from = 0; from < seconds; from += 0.02 + Math.pow(Math.random(), 3) * 0.75) {
    const size = Math.pow(Math.random(), 3);
    const fade = 0.0025 + size * 0.009;
    const side = 0.35 + Math.random() * 0.3;
    let low = 0;
    for (let i = 0; i < fade * 7 * rate; i++) {
      low += (Math.random() * 2 - 1 - low) * (0.42 - size * 0.24);
      const v = low * Math.exp(-i / rate / fade) * Math.min(1, i / (0.0008 * rate)) * (0.12 + size * 0.75);
      const at = (Math.floor(from * rate) + i) % buffer.length;
      buffer.getChannelData(0)[at] += v * (1 - side);
      buffer.getChannelData(1)[at] += v * side;
    }
  }
  return buffer;
}

export function buildOutdoors(desk: Desk, noteAt: (t: number, nth: number) => number) {
  const { ctx } = desk;
  const loop = loopOf(ctx, desk.air.to);
  const band = (low: number, high: number) => (out: GainNode) => filterOf(ctx, "highpass", low, 0.4, filterOf(ctx, "lowpass", high, 0.3, out));

  // Rain is two different patches of it, left and right, with drops nearby and a low murmur underneath
  const rainL = loop(() => desk.pink, band(380, 2050), -0.7);
  const rainR = loop(() => desk.pink, band(340, 1850), 0.7);
  const murmur = loop(() => desk.brown, band(90, 420));
  const patter = loop(() => drops(ctx, 9, 13), band(300, 3400));
  const hush = loop(() => desk.pink, band(160, 620));
  const water = loop(() => desk.brown, band(260, 900), 0.25);
  const chirr = loop(() => crickets(ctx), band(800, 3200));

  // Wind is one voice that wanders: up in pitch as it gets stronger, and never the same twice
  const blow = filterOf(ctx, "bandpass", 300, 0.7);
  const wind = loop(() => desk.brown, (out) => {
    blow.connect(out);
    return blow;
  }, -0.2);
  const leaves = loop(() => desk.pink, band(900, 2600), 0.4);

  // The breeze that is always there, even on the calmest day
  const breeze = loop(() => desk.pink, band(190, 760), 0.1);
  const hearth = loop(() => fire(ctx), band(180, 2000), 0.3);
  const embers = loop(() => desk.brown, band(80, 300), 0.3);

  let gust = 0;
  let nextGust = 0;
  let nextLap = 0;
  let nextBird = 3;
  let nextOwl = 14;
  let nextFlake = 2;
  let nextFrog = 1.2;
  let nextDove = 8;
  let nextKnock = 11;
  let nextSlip = 6;
  let nextHorn = 5;

  /** One pure tone that slides, for birds and owls. */
  const call = (at: number, from: number, to: number, long: number, loud: number, side: number) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = side;
    pan.connect(desk.air.to);
    pan.connect(gainOf(ctx, 0.9, desk.air.hall));
    const g = gainOf(ctx, 0, pan);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + long * 0.35);
    g.gain.linearRampToValueAtTime(0, at + long);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + long);
    o.connect(g);
    o.start(at);
    o.stop(at + long + 0.05);
    o.onended = () => pan.disconnect();
  };

  /** Five kinds of small bird, each with a phrase of its own. */
  const bird = (at: number, loud: number, side = Math.random() * 1.5 - 0.75) => {
    const kind = Math.floor(Math.random() * 5);
    const base = 1650 + Math.random() * 500;
    if (kind === 0) for (let i = 0; i < 3; i++) call(at + i * 0.17, base * 1.22, base, 0.11, loud, side);
    else if (kind === 1) {
      call(at, base, base * 1.12, 0.16, loud, side);
      call(at + 0.24, base * 1.34, base * 1.05, 0.22, loud, side);
    } else if (kind === 2) for (let i = 0; i < 5; i++) call(at + i * 0.095, base * (1.02 + (i % 2) * 0.13), base * (1.1 + (i % 2) * 0.1), 0.07, loud * 0.8, side);
    else if (kind === 3) {
      // Two long whistles, the second one lower
      call(at, base * 1.2, base * 1.19, 0.34, loud * 0.8, side);
      call(at + 0.44, base, base * 0.985, 0.5, loud * 0.8, side);
    } else {
      // A blackbird, who makes it up as he goes along
      let t = at;
      let p = base * 0.92;
      for (let i = 0; i < 6; i++) {
        const long = 0.09 + Math.random() * 0.13;
        const to = base * (0.85 + Math.random() * 0.45);
        call(t, p, to, long, loud * (0.7 + Math.random() * 0.3), side);
        p = to;
        t += long + 0.02 + Math.random() * 0.06;
      }
    }
  };

  /** Plays something once, from one side and as if across a field. */
  const once = (buffer: AudioBuffer, at: number, loud: number, side: number, rate = 1, dull = 1900) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = side;
    pan.connect(desk.air.to);
    pan.connect(gainOf(ctx, 0.6, desk.air.hall));
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    s.connect(filterOf(ctx, "lowpass", dull, 0.3, gainOf(ctx, loud, pan)));
    s.start(at);
    s.onended = () => pan.disconnect();
  };

  let croaks: AudioBuffer[] | null = null;
  /** Who sits where round the pond: how deep, how loud, and on which side. */
  const FROGS = [
    { which: 0, rate: 1, loud: 1.05, side: -0.55, gap: 0.72 },
    { which: 0, rate: 1.17, loud: 0.8, side: 0.6, gap: 0.6 },
    { which: 1, rate: 1, loud: 1.15, side: 0.25, gap: 1.05 },
    { which: 2, rate: 1, loud: 0.34, side: -0.8, gap: 0.33 },
    { which: 2, rate: 1.12, loud: 0.28, side: 0.8, gap: 0.29 },
  ];
  /** One frog says it a few times, and as a rule another has an answer. */
  const frogs = (at: number, loud: number) => {
    croaks ??= [croak(ctx, 640, 11, 0.026, 0.011), croak(ctx, 385, 7, 0.042, 0.022), croak(ctx, 1240, 2, 0.05, 0.03)];
    let t = at;
    let last = -1;
    for (let turns = Math.random() < 0.7 ? 2 : 1; turns > 0; turns--) {
      let who = Math.floor(Math.random() * FROGS.length);
      if (who === last) who = (who + 1) % FROGS.length;
      last = who;
      const f = FROGS[who];
      const times = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < times; i++) {
        once(croaks[f.which], t, f.loud * loud * (0.75 + Math.random() * 0.25), f.side, f.rate * (0.98 + Math.random() * 0.04));
        t += f.gap * (0.92 + Math.random() * 0.16);
      }
      t += 0.15 + Math.random() * 0.5;
    }
  };

  /** A dove on some roof: hoo, hooo, hoo hoo. */
  const dove = (at: number, loud: number) => {
    const side = Math.random() < 0.5 ? -0.5 : 0.55;
    const f = hertz(noteAt(at, 0) - 12) * (Math.random() < 0.5 ? 1 : 1.122);
    [[0, 0.28, 0.94, 0.6], [0.36, 0.62, 1.06, 1], [1.2, 0.34, 0.95, 0.75], [1.68, 0.36, 0.94, 0.65]].forEach(([late, long, k, v]) => call(at + late, f * k * 0.97, f * k, long, loud * v, side));
  };

  /** A woodpecker, deep in the pines. */
  const woodpecker = (at: number, loud: number) => {
    const side = Math.random() < 0.5 ? -0.7 : 0.7;
    for (let i = 0; i < 9; i++) call(at + i * (0.062 + i * 0.0015), 640, 420, 0.03, loud * (1 - i * 0.075), side);
  };

  /** Snow slipping off a branch. */
  const slip = (at: number, loud: number) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    pan.connect(desk.air.to);
    const g = gainOf(ctx, 0, pan);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud * 0.35, at + 0.3);
    g.gain.linearRampToValueAtTime(loud, at + 0.42);
    g.gain.setTargetAtTime(0, at + 0.42, 0.09);
    const s = ctx.createBufferSource();
    s.buffer = desk.pink;
    s.connect(filterOf(ctx, "lowpass", 520, 0.4, g));
    s.start(at, Math.random() * 5);
    s.stop(at + 1.2);
    s.onended = () => pan.disconnect();
  };

  /** A ship's horn, so far out that only the warm part of it arrives. */
  const horn = (at: number, loud: number) => {
    const out = filterOf(ctx, "lowpass", 420, 0.3, desk.air.to);
    out.connect(gainOf(ctx, 1.4, desk.air.hall));
    const f = hertz(noteAt(at, 0) - 24);
    [1, 2, 3].forEach((k, i) => {
      const g = gainOf(ctx, 0, out);
      g.gain.setValueAtTime(0, at);
      g.gain.setTargetAtTime(loud / (i + 1), at, 0.4);
      g.gain.setTargetAtTime(0, at + 2, 0.5);
      const o = ctx.createOscillator();
      o.frequency.value = f * k;
      o.connect(g);
      o.start(at);
      o.stop(at + 5);
      if (!i) o.onended = () => out.disconnect();
    });
  };

  return {
    play(o: Outside, now: number, till: number, slow = 1.6) {
      const { rain, snow, fog, storm, wind: blows, clouds } = o.skies;
      const day = ((o.day % 5) + 5) % 5;
      /** 1 in the middle of the night. */
      const dark = clamp(1.6 - Math.abs(day - 4) * 1.6);
      const dusky = clamp(1.3 - Math.abs(day - 3.6) * 1.1);
      const dry = clamp(1 - Math.max(rain, snow * 1.5, storm) * 3);

      const pour = Math.pow(rain, 0.8) * (1 - 0.2 * storm);
      rainL.to(pour * 0.5, now, slow);
      rainR.to(pour * 0.5, now, slow);
      murmur.to(pour * 0.34 + storm * 0.4, now, slow);
      patter.to(Math.min(1, rain * 1.7) * 0.6, now, slow);
      hush.to(snow * 0.62 + fog * 0.3, now, slow);
      // Crickets at night, and a few of them already in the warm grass of an afternoon
      const warm = clamp(1 - Math.abs(day - 1.8) * 0.9) * (1 - clouds * 0.6) * 0.3;
      chirr.to(Math.max(dark, dusky, warm) * dry * (1 - fog * 0.6) * 0.2, now, slow);
      // A fire is worth most when it is dark, wet or cold outside
      const cosy = o.cabin * (0.5 + 0.5 * Math.max(dark, rain, snow));
      hearth.to(cosy * 0.55, now, slow);
      embers.to(cosy * 0.16, now, slow);

      if (now >= nextGust) {
        // It breathes: a few seconds up, a few seconds down
        gust = gust > 0.5 ? Math.random() * 0.35 : 0.55 + Math.random() * 0.45;
        const lasts = 2.2 + Math.random() * 3.2;
        nextGust = now + lasts;
        const w = Math.pow(blows, 0.9);
        blow.frequency.setTargetAtTime(210 + 260 * w * gust + 90 * snow, now, lasts * 0.4);
        wind.to((0.1 + 0.9 * gust) * w * 1.7, now, lasts * 0.42);
        leaves.to((0.12 + 0.88 * gust * gust) * w * (0.26 + 0.34 * o.trees) * (1 - snow * 0.7), now, lasts * 0.36);
        breeze.to((0.5 + 0.5 * gust) * (0.13 + 0.1 * o.trees) * (1 - Math.max(rain, snow, fog * 0.7) * 0.6), now, lasts * 0.4);
      }
      if (now >= nextLap) {
        const lasts = 1.5 + Math.random() * 1.6;
        nextLap = now + lasts;
        water.to(o.water * 0.72 * (0.25 + Math.random() * 0.8) * (0.8 + blows * 0.5), now, lasts * 0.33);
      }

      // Birds sing most in the morning, one of them until after sunset, and none in the rain
      const sing = clamp(day > 4 ? (day - 4.35) * 2 : Math.max((2.9 - day) * 1.2, (3.5 - day) * 0.8)) * dry * (1 - fog * 0.6) * (1 - clouds * 0.25);
      while (nextBird < till) {
        const at = Math.max(now, nextBird);
        if (sing > 0.1) {
          const loud = 0.12 * (0.45 + 0.55 * sing) * (0.45 + Math.random() * 0.55);
          const side = Math.random() * 1.5 - 0.75;
          bird(at, loud, side);
          // Somebody further off has heard it
          if (Math.random() < 0.45) bird(at + 0.9 + Math.random() * 0.8, loud * 0.5, -side);
        }
        nextBird = at + (day > 4 || day < 0.7 ? 2.4 : 3.8) * (0.4 + Math.random() * 1.2) * (1.5 - 0.5 * sing) + (sing > 0.1 ? 0 : 3);
      }
      while (nextDove < till) {
        const at = Math.max(now, nextDove);
        if (sing > 0.35) dove(at, 0.2);
        nextDove = at + 15 + Math.random() * 20;
      }
      while (nextKnock < till) {
        const at = Math.max(now, nextKnock);
        if (sing > 0.35 && o.trees > 0.2) woodpecker(at, 0.2 * (0.5 + 0.5 * o.trees));
        nextKnock = at + 14 + Math.random() * 18;
      }
      // Frogs love the rain. On dry evenings they keep to the pond, and in the snow they sleep
      const croaking = clamp(rain * 1.6 * (1 - storm * 0.45) + Math.max(dark, dusky) * (0.12 + 0.75 * o.water)) * (0.55 + 0.45 * o.water) * (1 - clamp(snow * 3));
      while (nextFrog < till) {
        const at = Math.max(now, nextFrog);
        if (croaking > 0.05) frogs(at, (0.4 + 0.6 * croaking) * (0.55 + 0.45 * clamp(rain * 2)));
        nextFrog = at + (croaking > 0.05 ? 2.6 + (1 - croaking) * 7 : 3) * (0.7 + Math.random() * 0.9);
      }
      while (nextSlip < till) {
        const at = Math.max(now, nextSlip);
        if (snow > 0.3) slip(at, 0.4 + Math.random() * 0.3);
        nextSlip = at + 9 + Math.random() * 13;
      }
      while (nextHorn < till) {
        const at = Math.max(now, nextHorn);
        if (fog > 0.45) horn(at, 0.095);
        nextHorn = at + 26 + Math.random() * 24;
      }
      while (nextOwl < till) {
        const at = Math.max(now, nextOwl);
        if (dark > 0.6 && dry > 0.5) {
          const side = Math.random() < 0.5 ? -0.6 : 0.6;
          const f = hertz(noteAt(at, 0) - 12);
          call(at, f * 0.97, f, 0.3, 0.09, side);
          call(at + 0.62, f, f * 0.94, 0.62, 0.11, side);
        }
        nextOwl = at + 24 + Math.random() * 26;
      }
      // Now and then a flake that rings
      while (nextFlake < till) {
        const at = Math.max(now, nextFlake);
        if (snow > 0.15) {
          const side = Math.random() * 1.2 - 0.6;
          const f = hertz(noteAt(at, 2 + Math.floor(Math.random() * 4)) + 12);
          [1, 2.01].forEach((k, i) => {
            const pan = ctx.createStereoPanner();
            pan.pan.value = side;
            pan.connect(gainOf(ctx, 1, desk.air.hall));
            pan.connect(desk.air.to);
            const g = gainOf(ctx, 0, pan);
            g.gain.setValueAtTime(0, at);
            g.gain.linearRampToValueAtTime(i ? 0.009 : 0.05, at + 0.012);
            g.gain.setTargetAtTime(0, at + 0.012, 0.35);
            const osc = ctx.createOscillator();
            osc.frequency.value = f * k;
            osc.connect(g);
            osc.start(at);
            osc.stop(at + 2.2);
            osc.onended = () => pan.disconnect();
          });
        }
        nextFlake = at + 1.6 + Math.random() * 4.5;
      }
    },
  };
}
