import { useSyncExternalStore } from "react";
import { voice } from "@/lib/sound/cues";
import { LINES, type Line, type LineId } from "@/lib/sound/lines";

/**
 * Saurav's own voice. It never speaks up by itself: only a press on one of the buttons for it sets it going, and then it
 * speaks whether the rest of the sound is on or not. A plain player, so that it needs nothing from the rest either.
 */
export interface Telling {
  id: LineId;
  /** What he is saying at this moment. */
  words: string;
}
let telling: Telling | null = null;
const watchers = new Set<() => void>();
const set = (to: Telling | null) => {
  telling = to;
  watchers.forEach((w) => w());
};
export const useTelling = () =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    () => telling,
    () => null
  );

let player: HTMLAudioElement | null = null;
let follow = 0;
/** Told when he begins and ends, so that the music can make room for him. */
let onSpeak: (speaks: boolean) => void = () => undefined;
export const whenSpeaking = (f: typeof onSpeak) => {
  onSpeak = f;
};

/** Stops, if he is saying anything. */
export function hush() {
  if (!telling) return;
  cancelAnimationFrame(follow);
  player?.pause();
  set(null);
  onSpeak(false);
}

/** Says a line, or stops if that is the one he is in the middle of. */
export function tell(id: LineId) {
  const again = telling?.id === id;
  hush();
  if (again) return;
  const line: Line = LINES[id];
  // One and the same for all lines: a phone trusts the one that was started by hand
  player ??= new Audio();
  player.src = `/voice/${id}.mp3`;
  player.onended = hush;
  player.onerror = hush;
  set({ id, words: line.says[0][1] });
  onSpeak(true);
  player.play().catch(() => telling?.id === id && hush());
  const step = () => {
    follow = requestAnimationFrame(step);
    const at = player?.currentTime ?? 0;
    const words = line.says.findLast(([from]) => from <= at)?.[1] ?? line.says[0][1];
    if (telling && telling.words !== words) set({ id, words });
  };
  follow = requestAnimationFrame(step);
}

voice.level = () => {
  if (!telling || !player || player.paused) return null;
  return Number(LINES[telling.id].shape[Math.floor(player.currentTime * 12)] ?? 0) / 9;
};
