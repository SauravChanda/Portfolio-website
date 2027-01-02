import { useSyncExternalStore } from "react";
import { KEPT_PLACE, setPlace, wintry } from "@/lib/world/clock";
import { CLEAR, lookAt, USUAL, WEATHERS, type Skies, type Weather } from "@/lib/world/weather";

/**
 * The visitor's own weather, from Open-Meteo (free for non-commercial sites, no key, credit required).
 * The browser gives a position only after the visitor agrees. It is rounded to about ten kilometres before
 * it leaves the page. So that nobody has to choose again at every visit, the last place is kept, just as rough, in the
 * visitor's own browser and nowhere else.
 */
export interface Report {
  kind: Weather;
  name: string;
  /** With its unit, in what the visitor is used to. */
  temperature: string;
  skies: Skies;
  /** Snow on the ground, as in "34 cm", or nothing if there is none. */
  cover: string | null;
  /** From the lightest of its kind, 0, to the heaviest, 1. */
  strength: number;
}

/** Where we are with the visitor's location. "blocked" means that the browser will not ask any more. */
type Status = "unasked" | "asking" | "live" | "refused" | "blocked" | "failed";

interface State {
  status: Status;
  /** Whose weather the report is: a place that was looked up, or where the visitor is. */
  where: { name: string; mine: boolean } | null;
  report: Report | null;
  /** Weather chosen in the panel, until the page is reloaded. It goes before the real one. */
  picked: { kind: Weather; strength: number; ground: number } | null;
}

const REFRESH = 15 * 60_000;
const ANSWER = "weather-answer";

let state: State = { status: "unasked", where: null, report: null, picked: null };
const none = state;
const listeners = new Set<() => void>();
/** Rounded to a tenth of a degree. `mine` is where the visitor is, and not a place that was looked up. */
interface Spot {
  latitude: string;
  longitude: string;
  mine: boolean;
}
let place: Spot | null = null;
let fetchedAt = 0;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  const root = document.documentElement;
  // Read by the styles: a storm needs the light text of the evening at any hour. A few clouds change nothing
  const kind = skiesNow().grey < 0.35 ? "clear" : weatherKind();
  if (root.dataset.weather !== kind) root.dataset.weather = kind;
  const ground = skiesNow().ground > 0.5 ? "snow" : "bare";
  if (root.dataset.ground !== ground) root.dataset.ground = ground;
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useWeather = () => useSyncExternalStore(subscribe, () => state, () => none);

/** What the world shows now. Without a location or a choice it is the clear sky it always had. */
export const skiesNow = (): Skies => {
  if (state.picked) return { ...lookAt(state.picked.kind, state.picked.strength), ground: state.picked.ground };
  return state.report?.skies ?? { ...CLEAR, ground: snowExpected() };
};
/** As long as we don't know the real weather, the season and the time zone say whether there is snow on the ground. */
let expected: number | null = null;
function snowExpected() {
  if (typeof window === "undefined") return 0;
  if (expected === null) {
    // Adding ?ground=snow to the address lays some, and ?ground=bare takes it away, to try things out
    const asked = new URLSearchParams(window.location.search).get("ground");
    expected = asked === "snow" || (asked !== "bare" && wintry()) ? 1 : 0;
  }
  return expected;
}
export const weatherKind = (): Weather => state.picked?.kind ?? state.report?.kind ?? "clear";
export const weatherStrength = () => state.picked?.strength ?? state.report?.strength ?? 0;

/**
 * Shows other weather than the real one. Snow that has fallen stays when it stops snowing, and rain melts it. Without a
 * location, the clear sky over bare ground is not a choice but where we started.
 */
export function pickWeather(kind: Weather, strength = USUAL) {
  const amount = kind === "clear" ? 0 : strength;
  const ground = kind === "snow" ? lookAt(kind, amount).ground : kind === "rain" || kind === "storm" ? 0 : skiesNow().ground;
  const usual = kind === "clear" && !state.report && ground === snowExpected();
  set({ picked: usual ? null : { kind, strength: amount, ground } });
}

/** Back to the visitor's own weather, or to the clear sky when we don't know it. */
export const unpickWeather = () => set({ picked: null });

/** Storage can be switched off, and then the visitor is simply asked again next time. */
function remember(answer: "yes" | "no") {
  try {
    localStorage.setItem(ANSWER, answer);
  } catch {}
}
function remembered() {
  try {
    return localStorage.getItem(ANSWER);
  } catch {
    return null;
  }
}

/** The last place, with its name and how many minutes its clocks are ahead of UTC, or null where the visitor's own do. */
interface Kept extends Spot {
  name: string;
  ahead: number | null;
}
function keep(spot: Kept | null) {
  try {
    if (spot) localStorage.setItem(KEPT_PLACE, JSON.stringify(spot));
    else localStorage.removeItem(KEPT_PLACE);
  } catch {}
}
function kept(): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(KEPT_PLACE) ?? "null");
    const fine = k && typeof k.name === "string" && k.latitude && k.longitude && Number.isFinite(Number(k.latitude)) && Number.isFinite(Number(k.longitude));
    return fine ? { latitude: String(k.latitude), longitude: String(k.longitude), mine: k.mine === true, name: k.name, ahead: typeof k.ahead === "number" ? k.ahead : null } : null;
  } catch {
    return null;
  }
}

/** WMO weather codes: what we call it, which look it has, and how strong it is. */
const CODES: Record<number, [string, Weather, number]> = {
  45: ["Fog", "fog", 1], 48: ["Freezing fog", "fog", 1],
  51: ["Light drizzle", "rain", 0.3], 53: ["Drizzle", "rain", 0.4], 55: ["Heavy drizzle", "rain", 0.5],
  56: ["Freezing drizzle", "rain", 0.35], 57: ["Freezing drizzle", "rain", 0.5],
  61: ["Light rain", "rain", 0.5], 63: ["Rain", "rain", 0.75], 65: ["Heavy rain", "rain", 1],
  66: ["Freezing rain", "rain", 0.5], 67: ["Freezing rain", "rain", 0.9],
  71: ["Light snow", "snow", 0.4], 73: ["Snow", "snow", 0.7], 75: ["Heavy snow", "snow", 1], 77: ["Snow grains", "snow", 0.4],
  80: ["Light showers", "rain", 0.5], 81: ["Showers", "rain", 0.75], 82: ["Heavy showers", "rain", 1],
  85: ["Snow showers", "snow", 0.6], 86: ["Heavy snow showers", "snow", 1],
  95: ["Thunderstorm", "storm", 0.8], 96: ["Thunderstorm with hail", "storm", 1], 99: ["Thunderstorm with hail", "storm", 1],
};

export function readWeather(code: number, cover: number, wind: number): Omit<Report, "temperature" | "cover"> {
  const breeze = Math.min(1, Math.max(0.08, wind / 55));
  const found = CODES[code];
  if (!found) {
    const clouds = Math.min(1, Math.max(0, cover / 100));
    if (code <= 1) {
      const few = code === 1 ? clouds * 0.6 : 0;
      return { kind: "clear", name: code === 1 ? "Mostly clear" : "Clear sky", strength: 0, skies: { ...CLEAR, clouds: few, grey: few * 0.2, wind: breeze } };
    }
    const strength = code >= 3 ? 1 : Math.min(0.6, Math.max(0.1, (clouds - 0.2) / 0.8));
    return { kind: "cloudy", name: code >= 3 ? "Overcast" : "Partly cloudy", strength, skies: { ...lookAt("cloudy", strength), wind: breeze } };
  }
  const [name, kind, amount] = found;
  const strength = Math.max(0, (amount - 0.25) / 0.75);
  return { kind, name, strength, skies: { ...lookAt(kind, strength), wind: kind === "storm" ? Math.max(0.5, breeze) : breeze } };
}

/** Gets the weather for `at`, and makes it the place the world is in. Whoever asks last is the one who gets it. */
let turn = 0;
async function fetchWeather(at = place, name?: string): Promise<boolean> {
  if (!at) return false;
  const mine = ++turn;
  try {
    const { latitude, longitude } = at;
    const query = new URLSearchParams({ latitude, longitude, current: "temperature_2m,weather_code,cloud_cover,wind_speed_10m", hourly: "snow_depth", forecast_hours: "1", timezone: "auto" });
    const answer = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: AbortSignal.timeout(12_000) });
    if (!answer.ok) throw new Error(String(answer.status));
    const { current, hourly, utc_offset_seconds: offset } = await answer.json();
    if (typeof current?.weather_code !== "number") throw new Error("no weather in the answer");
    if (mine !== turn) return false;
    place = at;
    // Elsewhere it has the time of day it is there
    const ahead = at.mine || typeof offset !== "number" ? null : offset / 60;
    setPlace(Number(latitude), Number(longitude), ahead);
    const called = name ?? state.where?.name;
    if (called) keep({ latitude, longitude, mine: at.mine, name: called, ahead });
    const fahrenheit = /-(US|LR|BS|BZ|KY|PW)$/i.test(navigator.language);
    const t = Math.round(fahrenheit ? current.temperature_2m * 1.8 + 32 : current.temperature_2m);
    fetchedAt = Date.now();
    const seen = readWeather(current.weather_code, current.cloud_cover ?? 0, current.wind_speed_10m ?? 10);
    // In metres. A dusting leaves patches, and from four centimetres on the ground is white. Not every place has a figure,
    // and then the season decides
    const depth: unknown = hourly?.snow_depth?.[0];
    const known = typeof depth === "number";
    const lies = !known ? (wintry() && current.temperature_2m < 1 ? 1 : 0) : depth < 0.005 ? 0 : Math.min(1, 0.3 + depth / 0.057);
    const cover = known && depth >= 0.005 ? (fahrenheit ? `${Math.max(1, Math.round(depth * 39.37))}\u00a0in` : `${Math.max(1, Math.round(depth * 100))}\u00a0cm`) : null;
    seen.skies = { ...seen.skies, ground: Math.max(seen.skies.ground, lies) };
    set({
      status: "live",
      ...(name === undefined ? {} : { where: { name, mine: at.mine }, picked: null }),
      report: { ...seen, cover, temperature: `${String(t || 0).replace("-", "\u2212")}°${fahrenheit ? "F" : "C"}` },
    });
    return true;
  } catch {
    // Weather that was right a while ago is better than none
    if (mine === turn && !state.report) set({ status: "failed" });
    return false;
  }
}

/** Somewhere to look up the weather of. */
export interface Place {
  id: number;
  name: string;
  /** What tells it from others of the same name. */
  region: string;
  latitude: number;
  longitude: number;
}

/** Places whose name begins like this, the best known first. */
export async function findPlaces(name: string, signal: AbortSignal): Promise<Place[]> {
  const answer = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name, count: "5", language: "en" })}`, { signal });
  if (!answer.ok) throw new Error(String(answer.status));
  const found: { id: number; name: string; country?: string; admin1?: string; latitude: number; longitude: number }[] = (await answer.json()).results ?? [];
  return found.map((p) => {
    const twins = found.filter((q) => q.name === p.name && q.country === p.country).length > 1;
    return { id: p.id, name: p.name, region: (twins && p.admin1) || p.country || p.admin1 || "", latitude: p.latitude, longitude: p.longitude };
  });
}

/** Takes the world to another place: its weather, its daylight and the hour it is there. */
export const goTo = (p: Place) => fetchWeather({ latitude: p.latitude.toFixed(1), longitude: p.longitude.toFixed(1), mine: false }, p.name);

/** Asks the browser for the location, which shows its own question the first time, then gets the weather. */
export function shareLocation(): Promise<boolean> {
  if (state.status === "asking") return Promise.resolve(false);
  set({ status: "asking" });
  return new Promise((done) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        remember("yes");
        const here = { latitude: coords.latitude.toFixed(1), longitude: coords.longitude.toFixed(1), mine: true };
        // Sunrise and sunset follow from the same rough position, without asking anybody
        if (!state.report) setPlace(Number(here.latitude), Number(here.longitude));
        void fetchWeather(here, "Here").then((ok) => {
          if (state.status === "asking") set({ status: state.report ? "live" : "failed" });
          done(ok);
        });
      },
      async (error) => {
        const no = error.code === error.PERMISSION_DENIED;
        if (no) remember("no");
        set({ status: !no ? "failed" : (await permission()) === "denied" ? "blocked" : "refused" });
        done(false);
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 30 * 60_000 }
    );
  });
}

export const declineLocation = () => {
  remember("no");
  set({ status: "refused" });
};

async function permission(): Promise<PermissionState> {
  if (!("geolocation" in navigator) || !window.isSecureContext) return "denied";
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "prompt";
  }
}

/** Somebody who is at home in the world already may have travelled since. This looks without showing anything. */
function follow(from: Spot) {
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const here = { latitude: coords.latitude.toFixed(1), longitude: coords.longitude.toFixed(1), mine: true };
      // Unless they have gone somewhere else in the meantime
      if (state.where?.mine && (here.latitude !== from.latitude || here.longitude !== from.longitude)) void fetchWeather(here);
    },
    () => undefined,
    { enableHighAccuracy: false, timeout: 15_000, maximumAge: 30 * 60_000 }
  );
}

/**
 * Called once when the page starts. Somebody who chose a place before, or shared their location, gets the weather there
 * straight away. Resolves to whether it makes sense to ask.
 */
export async function startWeather(): Promise<boolean> {
  // Adding ?weather=storm to the address shows that weather, to try things out
  const asked = new URLSearchParams(window.location.search).get("weather") as Weather;
  const before = kept();
  // The daylight there can be right from the first picture on, and the weather follows
  if (before) setPlace(Number(before.latitude), Number(before.longitude), before.ahead);
  set(before ? { where: { name: before.name, mine: before.mine } } : {});
  if (WEATHERS.includes(asked)) pickWeather(asked);
  if (before) void fetchWeather(before);
  const allowed = await permission();
  if (before) {
    if (before.mine && allowed === "granted") follow(before);
    return false;
  }
  if (allowed === "denied") {
    if (!state.report) set({ status: "blocked" });
    return false;
  }
  if (remembered() === "yes" && allowed === "granted") {
    void shareLocation();
    return false;
  }
  return state.status === "unasked" && !state.picked && remembered() !== "no";
}

/** Looks again now and then, as long as somebody is looking at the page. */
export function keepWeatherFresh() {
  const look = () => {
    if (document.visibilityState === "visible" && fetchedAt && Date.now() - fetchedAt > REFRESH) void fetchWeather();
  };
  const id = window.setInterval(look, 60_000);
  document.addEventListener("visibilitychange", look);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", look);
  };
}
