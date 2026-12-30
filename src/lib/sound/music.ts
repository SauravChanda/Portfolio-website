import { gainOf, type Desk } from "@/lib/sound/desk";
import { buildBand } from "@/lib/sound/instruments";
import { SONGS, type Chord } from "@/lib/sound/songs";
import type { Skies } from "@/lib/world/weather";

/** What the weather does to the music. */
interface Mood {
  lead: number;
  comp: number;
  pad: number;
  bass: number;
  /** High bells over the tune, for snow. */
  bells: number;
  /** Hertz above which it gets dull. */
  bright: number;
  echo: number;
  hall: number;
  pace: number;
}

/** Under a clear sky they all play. Fog leaves mostly the room, snow brings bells, and in a storm it huddles together, low and warm. */
export function moodOf(s: Skies, night: number): Mood {
  const wet = s.rain * (1 - s.storm * 0.4);
  const bad = Math.max(s.rain, s.snow, s.fog, s.storm);
  return {
    lead: 1 - 0.18 * wet - 0.4 * s.storm - 0.25 * s.fog - 0.1 * s.snow,
    comp: 1 - 0.15 * wet - 0.35 * s.storm - 0.3 * s.fog,
    pad: 1 + 0.25 * wet + 0.35 * s.storm + 0.45 * s.fog + 0.2 * s.snow,
    bass: 1 + 0.12 * s.storm - 0.3 * s.fog - 0.15 * s.snow,
    bells: 0.8 * s.snow + 0.25 * s.fog,
    // By ear, equal steps are equal ratios
    bright: 9000 * Math.pow(0.72, s.clouds) * Math.pow(0.62, s.rain) * Math.pow(0.42, s.fog) * Math.pow(0.52, s.storm) * Math.pow(0.8, s.snow) * Math.pow(0.8, night),
    echo: 0.16 + 0.2 * s.fog + 0.14 * s.snow + 0.06 * wet + 0.08 * night,
    hall: 0.2 + 0.4 * s.fog + 0.25 * s.snow + 0.1 * wet + 0.15 * night,
    pace: 1 - 0.07 * bad,
  };
}

/**
 * How the tune comes and goes, one round of the song after another. Half of the time there is none, so that it does not
 * wear out and the world outside can be heard: in a "rest" only the chords go on, and in a "hush" hardly even those.
 */
const ROUNDS = ["lead", "rest", "second", "hush"] as const;
/** The notes of the scale that go with every chord. */
const FIVE = [2, 4, 6, 9, 11];

export function buildMusic(desk: Desk) {
  const { ctx } = desk;
  // How much goes off into the distance
  const far = gainOf(ctx, 0.2, desk.echo);
  const wide = gainOf(ctx, 0.25, desk.music.hall);
  const part = (...also: AudioNode[]) => {
    const g = gainOf(ctx, 1, desk.music.to);
    also.forEach((n) => g.connect(n));
    return g;
  };
  const parts = { lead: part(far, wide), comp: part(far, wide), pad: part(wide), bass: part() };
  const band = buildBand(desk, parts);

  let song = -1;
  let bar = 0;
  let round = 0;
  /** When the next bar begins. */
  let next = 0;
  let mood = moodOf({ clouds: 0, grey: 0, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0, ground: 0 }, 0);
  let bells = 0;
  let was = "";
  let wanted = 1;
  /** The last few chords with when they start, so that sounds in the world can join in. */
  let played: { from: number; chord: Chord }[] = [];
  /** By hand, and not by a machine: never quite on time, never twice as loud. */
  const about = (t: number) => t + (Math.random() - 0.3) * 0.016;
  const soft = (v: number) => v * (0.86 + Math.random() * 0.26);

  const writeBar = () => {
    const s = SONGS[song];
    const eighth = 30 / (s.bpm * mood.pace);
    const at = (e: number) => next + e * eighth;
    const how = ROUNDS[round % ROUNDS.length];
    const v = s.loud;
    const sings = how === "lead" || how === "second";
    // A note that rubs against a long one in the tune, from just below it, steps down out of its way
    const rubs = (p: number) => sings && s.tune[bar].some((n) => n.long > 1 && (n.pitch - p) % 12 === 1);
    const chord = { bass: s.chords[bar].bass, notes: s.chords[bar].notes.map((p) => (rubs(p) ? p - 2 : p)) };
    played = [...played.slice(-3), { from: next, chord }];

    // The tune
    const who = how === "second" ? s.second : s.lead;
    if (sings)
      s.tune[bar].forEach((n, i) => {
        const up = who === "box" && how === "second" ? 12 : 0;
        band.lead[who](about(at(n.at)), n.pitch + up, n.long * eighth, soft(i ? 0.72 : 0.82) * v);
        if (bells > 0.05 && (i + bar) % 2 === 0) band.lead.box(about(at(n.at)) + 0.02, n.pitch + 12, 0, soft(0.4) * bells);
      });
    // Between rounds, now and then a note that nobody wrote down
    else if (bar % 2 === 1) {
      const start = Math.random() < 0.5 ? 0 : 2;
      const top = 74 + Math.floor(Math.random() * 8);
      [0, 2].forEach((d) => {
        if (Math.random() < 0.3) return;
        let p = top + (d ? -2 : 0);
        while (!FIVE.includes(p % 12)) p--;
        band.lead.box(about(at(start + d)), p, 0, soft(0.34) * v);
      });
    }

    // Broken chords, or whole ones for a 9
    s.comp.forEach((n, e) => {
      if (n < 0 || (how === "hush" && (e || bar % 2))) return;
      const notes = n === 9 ? chord.notes : [chord.notes[n]];
      notes.forEach((p, i) => band.comp[s.compBy](about(at(e)) + i * 0.011, p, eighth * (n === 9 ? 2.2 : 1.6), soft(n === 9 ? 0.27 : e ? 0.36 : 0.44) * v));
    });
    chord.notes.slice(0, 3).forEach((p) => band.pad(next, p, s.bar * eighth, s.pad * v * (how === "hush" ? 0.7 : 1)));
    s.bass.forEach((e, i) => {
      const long = ((s.bass[i + 1] ?? s.bar) - e) * eighth;
      band.bass(at(e), i === 1 && s.bass.length > 2 ? chord.bass + (chord.bass < 42 ? 12 : 0) : chord.bass, Math.min(long, eighth * 5), soft(i ? 0.6 : 0.8) * v);
    });
    next += s.bar * eighth;
    bar++;
    if (bar >= s.chords.length) {
      bar = 0;
      round++;
    }
  };

  return {
    /** The time of day in five steps, and the weather. `now` is when it takes effect. */
    set(day: number, skies: Skies, now: number, atOnce = false) {
      const is = JSON.stringify([day.toFixed(1), skies]);
      if (is === was) return;
      was = is;
      wanted = Math.round(day) % 5;
      mood = moodOf(skies, Math.max(0, 1 - Math.abs(day - 4)));
      bells = mood.bells;
      const to = (p: AudioParam, v: number) => (atOnce ? p.setValueAtTime(v, now) : p.setTargetAtTime(v, now, 1.2));
      for (const k of ["lead", "comp", "pad", "bass"] as const) to(parts[k].gain, mood[k]);
      to(desk.shade.frequency, mood.bright);
      to(far.gain, mood.echo);
      to(wide.gain, mood.hall);
    },
    /** Writes the bars that begin before `till`. */
    play(now: number, till: number) {
      if (song < 0 || next < now - 0.3) {
        // The very beginning, or the page has been asleep
        song = song < 0 ? wanted : song;
        next = now + 0.12;
      }
      while (next < till) {
        if (wanted !== song) {
          // Another time of day takes over at the bar line, from the beginning of its tune
          song = wanted;
          bar = 0;
          round = 0;
        }
        writeBar();
      }
    },
    /** The note that is `nth` in the chord sounding at `t`, counted on upwards from the middle of the treble. */
    noteAt(t: number, nth: number) {
      const c = [...played].reverse().find((p) => p.from <= t + 0.05)?.chord ?? SONGS[1].chords[0];
      const tones = c.notes.map((p) => p % 12);
      let p = 69;
      for (let left = nth; !tones.includes(p % 12) || left-- > 0; ) p++;
      return p;
    },
    get song() {
      return song;
    },
  };
}
