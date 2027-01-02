import { daylight, placeOfZone, stepAt, type Daylight } from "@/lib/world/sun";
import { ZONES } from "@/lib/world/zones";

/**
 * The time of day in the world comes from the visitor's own clock, and from when the sun rises and sets where they
 * are. It is counted in five steps that run in a circle: 0 dawn, 1 midday, 2 late afternoon, 3 dusk, 4 night, and at
 * 5 it is dawn again.
 */
export const TIMES = ["dawn", "midday", "afternoon", "dusk", "night"] as const;
export type TimeOfDay = (typeof TIMES)[number];

/** Under this the visitor's browser keeps the last place they chose. See weather.ts. */
export const KEPT_PLACE = "weather-place";

/** Where the visitor is, once they have shared it for the weather. Until then their time zone gives an idea. */
let place: [number, number] | null = null;
/** Minutes its clocks are ahead of UTC, when it is not where the visitor is. */
let elsewhere: number | null = null;
const clockAhead = (now: number) => elsewhere ?? -new Date(now).getTimezoneOffset();
let light: Daylight | null = null;
let lightFor = "";
let looked = 0;

/** Today's sunrise and sunset. Worked out again when the day, the place or the device's time zone changes. */
export function daylightNow(): Daylight {
  const now = Date.now();
  if (light && now - looked < 10_000 && now >= looked) return light;
  looked = now;
  const ahead = clockAhead(now);
  const [north, east] = place ?? placeOfZone(ZONES, Intl.DateTimeFormat().resolvedOptions().timeZone ?? "", ahead);
  const key = `${Math.floor((now + ahead * 60_000) / 86_400_000)} ${ahead} ${north} ${east}`;
  if (!light || key !== lightFor) {
    light = daylight(north, east, now, ahead);
    lightFor = key;
  }
  return light;
}

/**
 * Where snow can be counted on from December to March: the far north, but for Iceland and the Faroes, which the sea keeps
 * green; from the Baltics eastwards; and the middle of Canada with the plains below it.
 */
function snowyThere(north: number, east: number, month: number) {
  const far = north >= 58.5 && !(east < -5 && east > -30);
  return (far || (north >= 53 && east > 22) || (north >= 45 && east > -115 && east < -80)) && (month > 10 || month < 3);
}

/** Whether snow is likely to lie where the visitor is. Only a guess, until we know their weather. */
export function wintry(): boolean {
  const now = new Date();
  const [north, east] = place ?? placeOfZone(ZONES, Intl.DateTimeFormat().resolvedOptions().timeZone ?? "", -now.getTimezoneOffset());
  return snowyThere(north, east, now.getMonth());
}

/** Called with the location that was shared for the weather, or with another place and how far its clocks are ahead. */
export function setPlace(north: number, east: number, ahead: number | null = null) {
  place = [north, east];
  elsewhere = ahead;
  looked = 0;
  window.dispatchEvent(new Event(HOUR_PICKED));
}

/** Where in the day an hour of the clock falls, from 0 up to 5. */
export const dayAt = (hour: number) => stepAt(daylightNow(), hour);

/** Hour picked on the dial, until the page is reloaded. */
let picked: number | null = null;
/** Adding ?time=night (or ?time=18:30) to the address shows another time, to try things out. */
let asked: number | null | undefined;

function hourAsked(): number | null {
  const time = new URLSearchParams(window.location.search).get("time");
  if (!time) return null;
  const named = TIMES.indexOf(time as TimeOfDay);
  if (named >= 0) {
    // The hour today that comes closest to it
    const apart = (h: number) => Math.abs(((dayAt(h) - named + 7.5) % 5) - 2.5);
    return Array.from({ length: 96 }, (_, q) => q / 4).reduce((best, h) => (apart(h) < apart(best) - 0.01 ? h : best));
  }
  const [h, m] = time.split(":").map(Number);
  return h >= 0 && h < 24 ? h + (m > 0 && m < 60 ? m / 60 : 0) : null;
}

export function hourNow(): number {
  if (picked !== null) return picked;
  if (asked === undefined) asked = hourAsked();
  if (asked !== null) return asked;
  const there = new Date(Date.now() + clockAhead(Date.now()) * 60_000);
  return there.getUTCHours() + there.getUTCMinutes() / 60;
}

/** Sent on the window when the dial changes the hour, or when we learn where the visitor is. */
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

/**
 * Runs in the page's head, before anything is drawn, so the loading screen opens at the right time of
 * day, and with snow on the ground if there is any. It does the same as `showTime(dayNow())` and weather.ts, which take over
 * once the page is running.
 */
export const TIME_SCRIPT = `(function(){try{var n=${JSON.stringify(TIMES)},d=new Date(),a=-d.getTimezoneOffset(),h=d.getHours()+d.getMinutes()/60,s=new URLSearchParams(location.search),q=s.get("time"),g=s.get("ground"),t=n.indexOf(q)>=0?q:"";if(q&&!t){var p=q.split(":").map(Number);if(p[0]>=0&&p[0]<24)h=p[0]+(p[1]>0&&p[1]<60?p[1]/60:0)}var w=(${placeOfZone.toString()})(${JSON.stringify(ZONES)},Intl.DateTimeFormat().resolvedOptions().timeZone||"",a);try{var k=JSON.parse(localStorage.getItem("${KEPT_PLACE}"));if(k&&+k.latitude&&+k.longitude){w=[+k.latitude,+k.longitude];if(typeof k.ahead=="number"){a=k.ahead;if(!q){var c=new Date(+d+a*6e4);h=c.getUTCHours()+c.getUTCMinutes()/60}}}}catch(x){}document.documentElement.dataset.ground=g=="snow"||s.get("weather")=="snow"||(g!="bare"&&(${snowyThere.toString()})(w[0],w[1],d.getMonth()))?"snow":"bare";if(!t){var l=(${daylight.toString()})(w[0],w[1],+d,a);t=n[(Math.round((${stepAt.toString()})(l,h)-0.12)+5)%5]}document.documentElement.dataset.time=t}catch(e){}})()`;

/** Sets the time for everything outside the 3D world: text colour, route bar, loading screen, footer. */
export function showTime(day: number) {
  const root = document.documentElement;
  const time = timeOfDay(day);
  if (root.dataset.time !== time) root.dataset.time = time;
  const sky = getComputedStyle(root).getPropertyValue("--loader-sky").trim();
  if (sky && !tinted) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", sky);
}

/** Once the 3D world runs on a phone, the sky in it is what the browser's bars go by. */
let tinted = false;
export function tintBars(sky: string) {
  tinted = true;
  document.documentElement.style.setProperty("--sky-now", sky);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", sky);
}
