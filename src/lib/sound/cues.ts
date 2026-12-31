/**
 * Things that happen and can be heard. The world and the page call `cue` as they happen, and never need to know whether
 * anybody is listening: with the sound off it does nothing.
 */
export type Cue =
  // The spider
  | "step"
  | "spring"
  | "land"
  | "hello"
  // Start: an agent goes out and builds
  | "send"
  | "patter"
  | "part"
  | "done"
  // JboxAI
  | "paper"
  | "piece"
  | "crank"
  // Agents
  | "throw"
  | "cloud"
  // Dr.Dropin
  | "bell"
  // Robots
  | "pin"
  | "arrive"
  // MCP
  | "unplug"
  | "plug"
  | "key"
  // The weather
  | "thunder"
  // The page
  | "point"
  | "press"
  | "open"
  | "close"
  | "tick";

export interface How {
  /** From 0 to 1, and 1 if left out. */
  loud?: number;
  /** Which one in a row, for things that climb a scale. */
  nth?: number;
  /** Which stop it happens at, so that it fades with the distance. */
  stop?: number;
  /** What a foot comes down on. */
  on?: "sand" | "boards" | "snow" | "wet";
}

type Listener = (what: Cue, how: How) => void;
let listener: Listener | null = null;
export const listen = (f: Listener | null) => {
  listener = f;
};
export const cue = (what: Cue, how: How = {}) => listener?.(what, how);

/** What the visitor sets off is louder than what goes on by itself, for as long as it takes to play out. */
let acted = -Infinity;
export const visitorActed = () => {
  acted = performance.now();
};
export const visitorsDoing = () => performance.now() - acted < 9000;

/** Filled in by voice.ts: how loud he is right now, 0 to 1, or null while he says nothing. His mouth goes by it. */
export const voice = { level: (): number | null => null };

/** What is going on right now, for sounds that last as long as it does. The scenes keep it up to date. */
export const going = {
  /** How much water goes through the hoses, and how much runs out of them, 0 to 1. */
  flow: 0,
  leak: 0,
  /** Whether somebody is in with the doctor. */
  visit: false,
};
