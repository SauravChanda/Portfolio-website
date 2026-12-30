export interface Group {
  to: GainNode;
  hall: GainNode;
  /** At once, or over about three times `slow` seconds. */
  volume: (v: number, slow?: number) => void;
  /** How much is coming through right now, 0 to 1. */
  level: () => number;
}

/** The mixing desk: where everything comes together, and the room it sounds in. */
export interface Desk {
  ctx: BaseAudioContext;
  /** Three groups. `to` is where they are heard, and `hall` is for whatever should sound further away. */
  music: Group;
  /** Takes the brightness off the music, for bad weather. */
  shade: BiquadFilterNode;
  air: Group;
  fx: Group;
  /** Comes back a few times, for the music. */
  echo: GainNode;
  /** The volume of it all. */
  all: GainNode;
  /** Muffles everything, as if a door had closed. */
  door: BiquadFilterNode;
  pink: AudioBuffer;
  brown: AudioBuffer;
  /** Slowly pulls every note a hair out of tune and back, like an old tape. */
  tape: GainNode;
}

export const gainOf = (ctx: BaseAudioContext, value: number, to?: AudioNode | AudioParam) => {
  const g = ctx.createGain();
  g.gain.value = value;
  if (to) g.connect(to as AudioNode);
  return g;
};
export const filterOf = (ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.5, to?: AudioNode) => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  if (to) f.connect(to);
  return f;
};

/** Makes things that go round for ever, silent until they are needed, and only then set going. */
export const loopOf =
  (ctx: BaseAudioContext, to: AudioNode) =>
  (make: () => AudioBuffer, shape: (out: GainNode) => AudioNode, side = 0) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = side;
    pan.connect(to);
    const g = gainOf(ctx, 0, pan);
    let on = false;
    let last = 0;
    return {
      to(v: number, now: number, slow: number) {
        if (!on && v > 0) {
          on = true;
          const s = ctx.createBufferSource();
          s.buffer = make();
          s.loop = true;
          s.connect(shape(g));
          s.start(now, Math.random() * s.buffer.duration);
        }
        if (!on || Math.abs(v - last) < 0.001) return;
        last = v;
        g.gain.setTargetAtTime(v, now, slow);
      },
    };
  };

/** Noise that can go round and round without a click, because its end is mixed into its beginning. */
function noise(seconds: number, colour: "pink" | "brown") {
  const rate = 44100;
  const n = Math.floor(seconds * rate);
  const over = Math.floor(rate * 0.5);
  const raw = new Float32Array(n + over);
  let [a, b, c, low] = [0, 0, 0, 0];
  for (let i = 0; i < raw.length; i++) {
    const w = Math.random() * 2 - 1;
    if (colour === "pink") {
      a = 0.99765 * a + w * 0.099046;
      b = 0.963 * b + w * 0.2965164;
      c = 0.57 * c + w * 1.0526913;
      raw[i] = (a + b + c + w * 0.1848) * 0.16;
    } else {
      low = (low + 0.02 * w) / 1.02;
      raw[i] = low * 3;
    }
  }
  const buffer = new AudioBuffer({ length: n, sampleRate: rate });
  const out = buffer.getChannelData(0);
  out.set(raw.subarray(0, n));
  for (let i = 0; i < over; i++) {
    const k = i / over;
    out[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k);
  }
  return buffer;
}

/** A small wooden room: noise that dies away, its high end first. */
function room(ctx: BaseAudioContext, seconds: number) {
  const n = Math.floor(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buffer.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      low += (Math.random() * 2 - 1 - low) * (0.32 - 0.26 * t);
      d[i] = low * Math.pow(1 - t, 2.6) * Math.min(1, i / (ctx.sampleRate * 0.012));
    }
  }
  return buffer;
}

let noises: Record<"pink" | "brown", AudioBuffer> | null = null;
/** Takes a moment, so it is best done while nothing else is going on. */
export const makeNoise = () => (noises ??= { pink: noise(7, "pink"), brown: noise(9, "brown") });

export function buildDesk(ctx: BaseAudioContext): Desk {
  // Nothing gets sudden or sharp: loud moments are held back, and the very top is taken off
  const squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -12;
  squeeze.knee.value = 12;
  squeeze.ratio.value = 3;
  squeeze.attack.value = 0.012;
  squeeze.release.value = 0.3;
  squeeze.connect(ctx.destination);
  const soft = filterOf(ctx, "highshelf", 6000, 0.5, squeeze);
  soft.gain.value = -5;
  const all = gainOf(ctx, 0, soft);
  const door = filterOf(ctx, "lowpass", 14000, 0.3, all);

  const shade = filterOf(ctx, "lowpass", 7000, 0.3, door);
  const convolver = ctx.createConvolver();
  convolver.buffer = room(ctx, 2.6);
  convolver.connect(gainOf(ctx, 0.55, door));
  const group = (out: AudioNode): Group => {
    const to = gainOf(ctx, 1, out);
    const hall = gainOf(ctx, 1, convolver);
    const ear = ctx.createAnalyser();
    ear.fftSize = 1024;
    to.connect(ear);
    const heard = new Float32Array(ear.fftSize);
    return {
      to,
      hall,
      volume(v, slow = 0) {
        [to.gain, hall.gain].forEach((g) => (slow ? g.setTargetAtTime(v, ctx.currentTime, slow) : (g.value = v)));
      },
      level() {
        ear.getFloatTimeDomainData(heard);
        const loud = Math.sqrt(heard.reduce((sum, v) => sum + v * v, 0) / heard.length);
        // From -62 to -26 decibels
        return Math.min(1, Math.max(0, (20 * Math.log10(loud + 1e-6) + 62) / 36));
      },
    };
  };
  const music = group(shade);
  const air = group(door);
  const fx = group(door);

  const echo = gainOf(ctx, 1);
  const wait = ctx.createDelay(1.5);
  wait.delayTime.value = 0.46;
  const back = gainOf(ctx, 0.34);
  const dull = filterOf(ctx, "lowpass", 1700, 0.4);
  echo.connect(wait).connect(dull).connect(back).connect(wait);
  dull.connect(gainOf(ctx, 0.5, music.to));
  dull.connect(gainOf(ctx, 0.25, music.hall));

  const wow = ctx.createOscillator();
  wow.frequency.value = 0.37;
  const tape = gainOf(ctx, 3.2);
  wow.connect(tape);
  wow.start();

  return { ctx, music, shade, air, fx, echo, all, door, tape, ...makeNoise() };
}
