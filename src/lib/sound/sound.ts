import { useSyncExternalStore } from "react";
import { going, listen, visitorsDoing, type Cue, type How } from "@/lib/sound/cues";
import { buildDesk, makeNoise, type Desk } from "@/lib/sound/desk";
import { buildEffects } from "@/lib/sound/effects";
import { buildMusic } from "@/lib/sound/music";
import { buildOutdoors } from "@/lib/sound/outdoors";
import { buildScenes } from "@/lib/sound/scenes";
import { skiesNow } from "@/lib/weather";
import { dayNow } from "@/lib/world/clock";
import { STOP } from "@/lib/world/journey";

/**
 * Sound for the whole site: music, weather and everything that happens. There are no recordings. All of it is played by
 * the browser as it goes along, so it can follow the time of day and the weather.
 *
 * It is on unless the visitor has turned it off here before. Most browsers still keep a page silent until the first
 * click, tap or key. Where one does not, it starts by itself.
 */
const KEPT = { off: "sound", mix: "sound-mix" };
/** What can be set by hand: the music, the world outside, and what happens in the scenes. */
export const PARTS = ["music", "nature", "scenes"] as const;
export type Part = (typeof PARTS)[number];
export type Mix = Record<Part, number>;
/** Where the three sliders stand to begin with, and how loud that is. The music stays behind the rest. */
const USUAL = 0.6;
const FULL: Mix = { music: 0.1, nature: 0.34, scenes: 0.5 };
const ALL = 1.3;
/** By ear, the middle of a slider is a good deal less than half. */
const volumeOf = (part: Part, at: number) => FULL[part] * Math.pow(at / USUAL, 1.7);
/** Seconds that are planned ahead, so that a busy page does not make the music stumble. */
const AHEAD = 1.3;
const FADE = { in: 1.3, out: 0.16 };

interface State {
  /** The visitor wants it. */
  on: boolean;
  /** It can be heard. */
  playing: boolean;
  /** It is ready and wanted, but the browser holds it back until the first click, tap or key. */
  waiting: boolean;
  /** The sliders, from 0 to 1. */
  mix: Mix;
}
const none: State = { on: true, playing: false, waiting: false, mix: { music: USUAL, nature: USUAL, scenes: USUAL } };
let state = none;
const watchers = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  watchers.forEach((w) => w());
};
export const useSound = () =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    () => state,
    () => none
  );

interface Player {
  desk: Desk;
  ctx: AudioContext;
  music: ReturnType<typeof buildMusic>;
  outdoors: ReturnType<typeof buildOutdoors>;
  scenes: ReturnType<typeof buildScenes>;
  effect: ReturnType<typeof buildEffects>;
}
let player: Player | null = null;

/** Where the walk has got to, counted in stops. */
let f = 0;
export const walkedTo = (at: number) => {
  f = at;
};

const near = (f: number, at: number, reach: number) => Math.max(0, 1 - Math.abs(f - at) / reach);

let timer = 0;
let resting = 0;
/** The site is on screen: not another page of it, not the plain text version. */
let here = false;
let door = 0;

const pump = () => {
  if (!player) return;
  const { ctx, music, outdoors, scenes } = player;
  if (ctx.state !== "running") return;
  const now = ctx.currentTime;
  scenes.play(f, going, now, now + AHEAD);
  const day = dayNow();
  const skies = skiesNow();
  music.set(day, skies, now);
  music.play(now, now + AHEAD);
  outdoors.play({ day, skies, water: Math.max(near(f, STOP.agents + 0.35, 1.1), near(f, STOP.clinic, 1.7) * 0.5), trees: near(f, STOP.mcp, 1.2) + near(f, STOP.start, 0.8) * 0.4, cabin: near(f, STOP.mcp, 0.7) }, now, now + AHEAD);
};

/** Brings it up or lets it die down, whichever it should be now. */
const settle = () => {
  const should = state.on && here && !document.hidden;
  if (!player) {
    if (state.playing) set({ playing: false });
    return;
  }
  const { ctx, desk } = player;
  window.clearTimeout(resting);
  if (should && ctx.state !== "running") {
    // Without a click before it, this has to wait for one
    void ctx.resume().then(() => ctx.state === "running" && settle()).catch(() => undefined);
    return;
  }
  const now = ctx.currentTime;
  desk.all.gain.cancelScheduledValues(now);
  desk.all.gain.setValueAtTime(desk.all.gain.value, now);
  desk.all.gain.setTargetAtTime(should ? ALL : 0, now, should ? FADE.in : FADE.out);
  if (should) {
    if (!timer) {
      pump();
      timer = window.setInterval(pump, 120);
    }
  } else
    resting = window.setTimeout(() => {
      window.clearInterval(timer);
      timer = 0;
      void ctx.suspend();
    }, 900);
  if (state.playing !== should || state.waiting) set({ playing: should, waiting: false });
};

/** Turns the three groups up or down, without a jump. */
const mixDown = (slow = 0.06) => {
  if (!player) return;
  const { desk } = player;
  desk.music.volume(volumeOf("music", state.mix.music), slow);
  desk.air.volume(volumeOf("nature", state.mix.nature), slow);
  desk.fx.volume(volumeOf("scenes", state.mix.scenes), slow);
};

const hear = (what: Cue, how: How) => {
  if (!player || !state.playing) return;
  let loud = how.loud ?? 1;
  if (how.stop !== undefined) {
    loud *= Math.min(1, near(f, how.stop, 0.6) * 1.3);
    // What goes on by itself keeps to the background
    if (!visitorsDoing()) loud *= 0.36;
  }
  player.effect(what, { ...how, loud }, player.ctx.currentTime);
};

const start = () => {
  if (player || !state.on) return;
  try {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    const desk = buildDesk(ctx);
    const music = buildMusic(desk);
    player = { ctx, desk, music, outdoors: buildOutdoors(desk, music.noteAt), scenes: buildScenes(desk, music.noteAt), effect: buildEffects(desk, music.noteAt) };
    mixDown(0);
    muffle(door);
    music.set(dayNow(), skiesNow(), 0, true);
    listen(hear);
    // Taken away by a phone call, for one
    ctx.addEventListener("statechange", () => ctx.state === "running" || !state.playing || document.hidden || set({ playing: false }));
  } catch {
    // No sound here, and nothing else depends on it
    set({ on: false });
  }
};

/** The click or key that brought it to life. */
let startedBy = -1;
const firstTouch = (e?: Event) => {
  if (!state.on || !here || state.playing) return;
  if (e) startedBy = e.timeStamp;
  start();
  settle();
};

/** A panel is open, or the scene is out of sight: 0 to 1, how much it should sound like the next room. */
export const muffle = (k: number) => {
  door = k;
  if (!player) return;
  const now = player.ctx.currentTime;
  player.desk.door.frequency.setTargetAtTime(14000 * Math.pow(0.04, door), now, 0.25);
};

const keep = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // It holds for this visit only, then
  }
};

/** All of it on or off. */
export function turnSound(on: boolean) {
  set({ on, waiting: false });
  keep(KEPT.off, on ? null : "off");
  if (on) {
    // Turned on with every slider at the bottom would still be silence
    if (!audible(state)) setMix(none.mix);
    start();
  }
  settle();
}

/** Whether there is anything to hear, as far as the visitor has a say in it. */
export const audible = (s: State) => s.on && PARTS.some((p) => s.mix[p] > 0);

/** For a key: off if it is on, and on if it is off, or was silent until this very key. */
export function toggleSound(e: { timeStamp: number }) {
  if (e.timeStamp === startedBy) return;
  turnSound(!audible(state));
}

/** Moves the sliders. Raising one while everything is off turns the sound on, with only that one up. */
export function setMix(part: Partial<Mix>) {
  const up = PARTS.some((p) => (part[p] ?? 0) > 0);
  const mix = !state.on && up ? { music: 0, nature: 0, scenes: 0, ...part } : { ...state.mix, ...part };
  set({ mix });
  keep(KEPT.mix, JSON.stringify(mix));
  mixDown();
  if (!state.on && up) turnSound(true);
}
export const usualMix = none.mix;

/** How much is to be heard of each of the three at this moment, 0 to 1, for the lights on the radio. */
export function levels(): Mix {
  const out: Mix = { music: 0, nature: 0, scenes: 0 };
  if (!player || !state.playing) return out;
  const { desk } = player;
  ([["music", desk.music], ["nature", desk.air], ["scenes", desk.fx]] as const).forEach(([part, group]) => (out[part] = group.level()));
  return out;
}

const GESTURES = ["pointerdown", "mousedown", "pointerup", "touchend", "keydown", "click"] as const;
/** For as long as the site is on screen. */
export function soundHere() {
  here = true;
  try {
    const mix = { ...none.mix };
    const kept: unknown = JSON.parse(localStorage.getItem(KEPT.mix) ?? "{}");
    PARTS.forEach((p) => {
      const v = (kept as Partial<Mix> | null)?.[p];
      if (typeof v === "number" && v >= 0 && v <= 1) mix[p] = v;
    });
    set({ on: localStorage.getItem(KEPT.off) !== "off", mix });
  } catch {
    // As usual, then
  }
  // Everything is made ready while nobody is waiting for it, and where the browser allows it, it is heard right away
  let wait = 0;
  const idle = window.setTimeout(() => {
    if (!state.on) return;
    makeNoise();
    firstTouch();
    wait = window.setTimeout(() => state.on && !state.playing && set({ waiting: true }), 500);
  }, 2500);
  GESTURES.forEach((g) => window.addEventListener(g, firstTouch, true));
  document.addEventListener("visibilitychange", settle);
  if (player) settle();
  return () => {
    here = false;
    window.clearTimeout(idle);
    window.clearTimeout(wait);
    GESTURES.forEach((g) => window.removeEventListener(g, firstTouch, true));
    document.removeEventListener("visibilitychange", settle);
    settle();
  };
}
