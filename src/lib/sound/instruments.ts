import { gainOf, type Desk } from "@/lib/sound/desk";

/**
 * The band. Each is a handful of plain waves, like the chips in old consoles, but with their edges rounded off: nothing
 * starts with a click, and hardly anything goes on above a few thousand hertz.
 */
export const hertz = (pitch: number) => 440 * Math.pow(2, (pitch - 69) / 12);

/** `to` says for each part where it goes, which is where its loudness is set. */
export function buildBand(desk: Desk, to: Record<"lead" | "comp" | "pad" | "bass", GainNode>, waves = wavesOf(desk.ctx)) {
  const { ctx, tape } = desk;
  const osc = (at: number, till: number, freq: number, wave: PeriodicWave | "sine", out: AudioNode, detune = 0) => {
    const o = ctx.createOscillator();
    if (wave !== "sine") o.setPeriodicWave(wave);
    o.frequency.value = freq;
    o.detune.value = detune;
    tape.connect(o.detune);
    o.connect(out);
    o.start(at);
    o.stop(till);
    // Or the tape would hold on to it for ever
    o.onended = () => {
      tape.disconnect(o.detune);
      o.disconnect();
    };
    return o;
  };
  /** Struck, and dying away by itself. */
  const struck = (at: number, loud: number, fade: number, out: AudioNode | AudioParam, rise = 0.004) => {
    const g = gainOf(ctx, 0, out);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + rise);
    g.gain.setTargetAtTime(0, at + rise, fade);
    return g;
  };
  /** Held for as long as it is played. */
  const held = (at: number, long: number, loud: number, rise: number, fall: number, out: AudioNode) => {
    const g = gainOf(ctx, 0, out);
    g.gain.setValueAtTime(0, at);
    g.gain.setTargetAtTime(loud, at, rise);
    g.gain.setTargetAtTime(0, at + long, fall);
    return g;
  };

  const parts = (out: GainNode) => ({
    /** A music box. */
    box(at: number, pitch: number, _long: number, loud: number) {
      const f = hertz(pitch);
      const g = struck(at, loud * 0.36, 0.42, out);
      osc(at, at + 2.4, f, "sine", g);
      // The comb: two high tones that are gone almost at once
      osc(at, at + 0.7, f * 3, "sine", struck(at, loud * 0.07, 0.1, out));
      osc(at, at + 0.3, f * 5.4, "sine", struck(at, loud * 0.024, 0.035, out));
    },
    /** A thumb piano: a wooden box with tongues to pluck, rounder and duller than the music box. */
    thumb(at: number, pitch: number, _long: number, loud: number) {
      const f = hertz(pitch);
      osc(at, at + 1.9, f, "sine", struck(at, loud * 0.4, 0.3, out, 0.006));
      osc(at, at + 0.9, f * 2, "sine", struck(at, loud * 0.05, 0.14, out, 0.006));
      // The thumb letting go
      osc(at, at + 0.2, f * 2.8, "sine", struck(at, loud * 0.03, 0.022, out));
    },
    /** An electric piano with felt on its hammers. */
    keys(at: number, pitch: number, long: number, loud: number) {
      const f = hertz(pitch);
      const till = at + long + 2.2;
      const g = gainOf(ctx, 0, out);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * 0.27, at + 0.012);
      g.gain.setTargetAtTime(loud * 0.07, at + 0.012, 0.5);
      g.gain.setTargetAtTime(0, at + Math.max(0.2, long), 0.22);
      const o = osc(at, till, f, "sine", g);
      const m = ctx.createOscillator();
      m.frequency.value = f;
      const depth = struck(at, f * 1.35 * (0.6 + loud * 0.5), 0.26, o.frequency);
      m.connect(depth);
      m.start(at);
      m.stop(till);
    },
  });

  return {
    lead: parts(to.lead),
    comp: parts(to.comp),
    /** Something warm that hangs behind it all. */
    pad(at: number, pitch: number, long: number, loud: number) {
      const till = at + long + 3;
      const g = held(at, long, loud * 0.034, 0.5, 0.55, to.pad);
      osc(at, till, hertz(pitch), waves.warm, g, -5);
      osc(at, till, hertz(pitch), waves.warm, g, 6);
    },
    bass(at: number, pitch: number, long: number, loud: number) {
      const g = held(at, long * 0.9, loud * 0.17, 0.014, 0.08, to.bass);
      osc(at, at + long + 0.6, hertz(pitch), waves.round, g);
    },
  };
}

/** Waves by how much there is of each overtone. */
export function wavesOf(ctx: BaseAudioContext) {
  const wave = (...parts: number[]) => ctx.createPeriodicWave(new Float32Array(parts.length + 1), new Float32Array([0, ...parts]));
  return {
    warm: wave(1, 0.3, 0.16, 0.06, 0.03),
    /** Enough above the lowest tone for small speakers to let it be heard. */
    round: wave(1, 0.42, 0.2, 0.07, 0.03),
  };
}
