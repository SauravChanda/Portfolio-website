/** What the sun does in one place on one day. Hours are by the visitor's own clock. */
export interface Daylight {
  /** [hours from solar noon, step of the day], from -12 to 12. See clock.ts for the steps. */
  steps: [number, number][];
  noon: number;
}

/**
 * Works out the day's light from a position, the way almanacs do (NOAA's formulas), good to a minute or two.
 *
 * It must not use anything from outside itself: its own source text also runs in the page's head, before the
 * rest has loaded (see TIME_SCRIPT).
 */
export function daylight(north: number, east: number, at: number, clockAhead: number): Daylight {
  const rad = Math.PI / 180;
  const here = at + clockAhead * 60000;
  const local = new Date(here);
  // Days since the start of the year, at noon
  const n = Math.floor((here - Date.UTC(local.getUTCFullYear(), 0, 1)) / 86400000);
  const g = ((2 * Math.PI) / 365.25) * n;
  const drift = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const tilt =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const noon = (((720 - 4 * east - drift + clockAhead) / 60) % 24 + 24) % 24;
  // Hours from noon until the sun is this many degrees high. 0 when it never gets there, 12 when it never goes below
  const until = (high: number) => {
    const c = (Math.sin(high * rad) - Math.sin(north * rad) * Math.sin(tilt)) / (Math.cos(north * rad) * Math.cos(tilt));
    return c >= 1 ? 0 : c <= -1 ? 12 : Math.acos(c) / rad / 15;
  };
  const set = until(-0.833);
  const glow = until(-5);
  const dark = until(-11);
  let steps: [number, number][];
  if (set >= 12) {
    // Far north and south the sun may not set: low golden light through the night, then back to full day
    steps = [[-12, 2], [-8, 2], [-6, 1], [4, 1], [7, 2], [12, 2]];
  } else if (set <= 0) {
    // Or it may not rise: at most a red glow around noon
    steps = dark <= 0 ? [[-12, 4], [12, 4]] : [[-12, 4], [-dark, 4], [-dark / 2, 3], [dark / 2, 3], [dark, 4], [12, 4]];
  } else {
    const late = Math.max(0.74 * set, set - 0.6);
    steps = [[-12, -1], [-dark, -1], [0.1 - set, 0], [-0.58 * set, 0], [-0.26 * set, 1], [0.5 * set, 1], [0.74 * set, 2], [late, 2], [set, 3], [glow, 3], [dark, 4], [12, 4]];
  }
  return { steps, noon };
}

/** Where in the day an hour of the clock falls, from 0 up to 5. Like `daylight`, it stands on its own. */
export function stepAt(light: Daylight, hour: number): number {
  const x = ((hour - light.noon + 36) % 24) - 12;
  const s = light.steps;
  let i = 1;
  while (i < s.length - 1 && x > s[i][0]) i++;
  const wide = s[i][0] - s[i - 1][0];
  const k = wide > 0 ? Math.min(1, Math.max(0, (x - s[i - 1][0]) / wide)) : 1;
  return (s[i - 1][1] + (s[i][1] - s[i - 1][1]) * k + 5) % 5;
}

/** A position for a time zone's name, or one on the equator that fits the clock. It stands on its own too. */
export function placeOfZone(zones: Record<string, string>, zone: string, clockAhead: number): [number, number] {
  const cut = zone.indexOf("/");
  const found = cut > 0 && ("," + (zones[zone.slice(0, cut)] || "")).split("," + zone.slice(cut + 1) + " ")[1];
  if (!found) return [0, clockAhead / 4];
  const [north, east] = found.split(",")[0].split(" ");
  return [+north, +east];
}
