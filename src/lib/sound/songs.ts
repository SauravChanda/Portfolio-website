/**
 * One lullaby for every time of the day, all of them slow and in three. They use the seven notes of D major, only with a
 * different one as home, so one can turn into the next at any bar line, and whatever sounds in the world fits in.
 */
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "F#4" as a MIDI number. */
export const midi = (name: string) => {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name)!;
  return 12 * (Number(octave) + 1) + STEP[letter] + (sharp ? 1 : 0);
};

export interface Chord {
  bass: number;
  /** From low to high, close together. */
  notes: number[];
}
const chord = (bass: string, notes: string): Chord => ({ bass: midi(bass), notes: notes.split(" ").map(midi) });
/** Sevenths and ninths, which is most of what makes it sound soft. */
const CHORDS: Record<string, Chord> = {
  D: chord("D2", "A3 D4 E4 F#4"),
  "D/F#": chord("F#2", "A3 D4 E4 F#4"),
  G: chord("G2", "B3 D4 F#4 A4"),
  Bm: chord("B2", "A3 B3 D4 F#4"),
  A: chord("A2", "B3 C#4 E4 A4"),
  "A/C#": chord("C#3", "A3 C#4 E4 B4"),
  As: chord("A2", "A3 B3 D4 E4"),
  Em: chord("E2", "G3 B3 D4 F#4"),
  "F#m": chord("F#2", "A3 C#4 E4 A4"),
};

export type Voice = "box" | "thumb" | "keys";

/** A note, when it starts and how long it lasts, both in eighths. */
export interface Note {
  at: number;
  long: number;
  pitch: number;
}

export interface Song {
  /** Quarters in a minute. */
  bpm: number;
  /** Eighths in a bar. */
  bar: number;
  chords: Chord[];
  tune: Note[][];
  /** Who plays the tune, and who takes over later. */
  lead: Voice;
  second: Voice;
  /** The broken chords underneath: for every eighth a note of the chord, or -1. */
  comp: number[];
  compBy: Voice;
  /** Eighths at which the bass plays. */
  bass: number[];
  pad: number;
  /** Everything a little louder or softer. */
  loud: number;
}

const tune = (bars: string): Note[][] =>
  bars.split("|").map((bar) => {
    let at = 0;
    const notes: Note[] = [];
    bar.trim().split(/\s+/).forEach((n) => {
      const [name, long] = n.split(".");
      if (name !== "-") notes.push({ at, long: Number(long), pitch: midi(name) });
      at += Number(long);
    });
    return notes;
  });
const chords = (names: string) => names.split(" ").map((n) => CHORDS[n]);

const dawn: Song = {
  bpm: 60, bar: 6, lead: "box", second: "thumb", compBy: "keys", pad: 1, loud: 0.85,
  comp: [0, -1, 1, -1, 2, -1],
  bass: [0],
  chords: chords("D A/C# Bm G D D/F# Em As G A Bm F#m G A D D"),
  tune: tune(`F#5.4 E5.2 | C#5.6 | B4.2 D5.2 F#5.2 | D5.4 -.2 | A4.2 D5.4 | F#5.4 E5.2 | G5.4 F#5.2 | E5.4 -.2
    | D5.2 G5.4 | E5.4 C#5.2 | D5.4 B4.2 | C#5.4 -.2 | B4.2 D5.4 | E5.4 C#5.2 | D5.6 | -.6`),
};
const midday: Song = {
  bpm: 63, bar: 6, lead: "thumb", second: "box", compBy: "keys", pad: 0.95, loud: 0.85,
  comp: [0, -1, 2, -1, -1, 1],
  bass: [0],
  chords: chords("G D Em D G A Bm A G D/F# Em Bm G A D D"),
  tune: tune(`B4.2 D5.4 | A4.4 F#4.2 | G4.2 B4.4 | A4.4 -.2 | B4.2 D5.2 G5.2 | E5.6 | D5.4 B4.2 | C#5.4 -.2
    | D5.4 G5.2 | F#5.6 | E5.4 B4.2 | D5.4 -.2 | B4.4 D5.2 | C#5.4 A4.2 | D5.6 | -.6`),
};
const afternoon: Song = {
  bpm: 58, bar: 6, lead: "keys", second: "thumb", compBy: "keys", pad: 1, loud: 0.85,
  // The whole chord at once, for a 9
  comp: [9, -1, -1, -1, 2, -1],
  bass: [0],
  chords: chords("Em A D Bm G A F#m Bm Em A D G Em A D D"),
  tune: tune(`G4.2 B4.4 | C#5.4 A4.2 | F#5.4 E5.2 | D5.4 -.2 | D5.4 B4.2 | C#5.2 E5.4 | C#5.4 A4.2 | B4.4 -.2
    | G5.4 F#5.2 | E5.6 | F#5.4 D5.2 | B4.4 -.2 | B4.4 G4.2 | A4.2 C#5.4 | D5.6 | -.6`),
};
const dusk: Song = {
  bpm: 56, bar: 6, lead: "box", second: "keys", compBy: "keys", pad: 1.1, loud: 0.85,
  comp: [0, -1, 2, -1, 1, -1],
  bass: [0],
  chords: chords("Bm G D A Bm F#m G A G A Bm D/F# Em As Bm Bm"),
  tune: tune(`F#5.4 D5.2 | B4.6 | A4.2 D5.2 F#5.2 | E5.4 -.2 | D5.4 F#5.2 | C#5.6 | B4.4 D5.2 | C#5.4 -.2
    | B4.2 D5.2 G5.2 | E5.4 C#5.2 | D5.4 B4.2 | A4.4 -.2 | G4.4 B4.2 | A4.2 D5.4 | B4.6 | -.6`),
};
const night: Song = {
  bpm: 58, bar: 6, lead: "box", second: "box", compBy: "keys", pad: 1.1, loud: 0.85,
  comp: [0, -1, 2, -1, 3, -1],
  bass: [0],
  chords: chords("G D/F# Em D G Bm Em A G D Em Bm G A D D"),
  tune: tune(`D5.4 B4.2 | A4.6 | G4.2 B4.2 D5.2 | F#5.4 -.2 | E5.4 D5.2 | F#5.4 D5.2 | B4.4 G4.2 | A4.4 -.2
    | B4.2 D5.2 F#5.2 | A5.4 F#5.2 | G5.4 E5.2 | F#5.4 -.2 | D5.4 B4.2 | C#5.4 E5.2 | D5.6 | -.6`),
};

/** In the order of TIMES in clock.ts. */
export const SONGS = [dawn, midday, afternoon, dusk, night];
