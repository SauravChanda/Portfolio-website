/**
 * The time of day in the world comes from the visitor's own clock. It is counted in five steps that
 * run in a circle: 0 dawn, 1 midday, 2 late afternoon, 3 dusk, 4 night, and at 5 it is dawn again.
 */
export const TIMES = ["dawn", "midday", "afternoon", "dusk", "night"] as const;
export type TimeOfDay = (typeof TIMES)[number];

/** [hour, step]. The light rests on each step for a while and changes gradually between them. */
const HOURS: [number, number][] = [
  [0, -1], [5.4, -1], [6.1, 0], [8.5, 0], [10.5, 1], [15, 1], [16.5, 2],
  [18, 2], [18.5, 3], [19.5, 3], [20.3, 4], [24, 4],
];

/** Where in the day an hour of the clock falls, from 0 up to 5. */
export function dayAt(hour: number): number {
  const i = Math.max(1, HOURS.findIndex(([h]) => hour <= h));
  const [h0, d0] = HOURS[i - 1];
  const [h1, d1] = HOURS[i];
  return (d0 + ((d1 - d0) * (hour - h0)) / (h1 - h0) + 5) % 5;
}

/** Hour picked on the dial, until the page is reloaded. */
let picked: number | null = null;
/** Adding ?time=night (or ?time=18:30) to the address shows another time, to try things out. */
let asked: number | null | undefined;

function hourAsked(): number | null {
  const time = new URLSearchParams(window.location.search).get("time");
  if (!time) return null;
  const named = TIMES.indexOf(time as TimeOfDay);
  if (named >= 0) return [7, 12, 17, 19, 23][named];
  const [h, m] = time.split(":").map(Number);
  return h >= 0 && h < 24 ? h + (m > 0 && m < 60 ? m / 60 : 0) : null;
}

export function hourNow(): number {
  if (picked !== null) return picked;
  if (asked === undefined) asked = hourAsked();
  if (asked !== null) return asked;
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

/** Sent on the window when the dial changes the hour. */
export const HOUR_PICKED = "hourpicked";

/** Shows another hour everywhere, or with null goes back to the visitor's clock. */
export function pickHour(hour: number | null) {
  picked = hour;
  if (hour === null) asked = null;
  window.dispatchEvent(new Event(HOUR_PICKED));
}
export const clockText = (hour: number) => {
  const m = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export const hourIsPicked = () => picked !== null || (asked ?? null) !== null;

export const dayNow = () => dayAt(hourNow());

/**
 * The step the day is closest to, for everything that is a flat picture or a text colour. It changes a
 * little past halfway, because dark text stays readable longer than light text does on the tones between.
 */
export const timeOfDay = (day: number): TimeOfDay => TIMES[(Math.round(day - 0.12) + 5) % 5];

/** When each time of day begins, in hours, as the page's flat parts see it. */
const STARTS = (() => {
  const out: [number, TimeOfDay][] = [];
  for (let m = 0; m < 24 * 60; m++) {
    const t = timeOfDay(dayAt(m / 60));
    if (out[out.length - 1]?.[1] !== t) out.push([Math.round((m / 60) * 100) / 100, t]);
  }
  return out;
})();

/**
 * Runs in the page's head, before anything is drawn, so the loading screen opens at the right time of
 * day. It does the same as `showTime(dayNow())`, which takes over once the page is running.
 */
export const TIME_SCRIPT = `(function(){try{var s=${JSON.stringify(STARTS)},n=${JSON.stringify(TIMES)},d=new Date(),h=d.getHours()+d.getMinutes()/60,q=new URLSearchParams(location.search).get("time"),t;if(q){if(n.indexOf(q)>=0)t=q;else{var p=q.split(":").map(Number);if(p[0]>=0&&p[0]<24)h=p[0]+(p[1]>0&&p[1]<60?p[1]/60:0)}}for(var i=0;!t&&i<s.length;i++)if(i===s.length-1||h<s[i+1][0])t=s[i][1];document.documentElement.dataset.time=t}catch(e){}})()`;

/** Sets the time for everything outside the 3D world: text colour, route bar, loading screen, footer. */
export function showTime(day: number) {
  const root = document.documentElement;
  const time = timeOfDay(day);
  if (root.dataset.time !== time) root.dataset.time = time;
  const sky = getComputedStyle(root).getPropertyValue("--loader-sky").trim();
  if (sky) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", sky);
}
