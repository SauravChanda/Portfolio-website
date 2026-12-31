"use client";

import { useEffect, useId, useRef, useState } from "react";
import { findPlaces, goTo, shareLocation, unpickWeather, useWeather, type Place } from "@/lib/weather";

/** Drawn in squares, like the weather above it. */
const ART = {
  find: [" xxxx   ", "x    x  ", "x    x  ", "x    x  ", "x    x  ", " xxxx   ", "     xx ", "      xx"],
  here: ["    x    ", "    x    ", "  xxxxx  ", "  x   x  ", "xxx x xxx", "  x   x  ", "  xxxxx  ", "    x    ", "    x    "],
  back: ["  x     ", " xx     ", "xxxxxx  ", " xx   x ", "  x    x", "       x", "      x ", "  xxxx  "],
};
function Glyph({ of }: { of: keyof typeof ART }) {
  const rows = ART[of];
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${rows[0].length} ${rows.length}`} width={rows[0].length * 2} height={rows.length * 2} shapeRendering="crispEdges" className="block shrink-0" fill="currentColor">
      {rows.flatMap((row, y) => [...row].map((c, x) => c === "x" && <rect key={`${x} ${y}`} x={x} y={y} width={1} height={1} />))}
    </svg>
  );
}

/**
 * Where the weather is from. One field both says so and looks for somewhere else, with what it is like there at its end.
 * Next to it is the way home, to wherever the visitor is.
 */
export function PlaceField() {
  const { status, where, report, picked } = useWeather();
  const [text, setText] = useState<string | null>(null);
  const [found, setFound] = useState<Place[] | null>(null);
  const [at, setAt] = useState(0);
  const [going, setGoing] = useState(false);
  const [lost, setLost] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  /** Enter was pressed before there was anything to choose from. The first place that is found will do then. */
  const eager = useRef(false);
  const foundFor = useRef("");
  const list = useId();
  const query = (text ?? "").trim();

  useEffect(() => {
    if (text !== null) setLost(false);
    eager.current = false;
    if (query.length < 2) return setFound(null);
    const stop = new AbortController();
    const id = window.setTimeout(() => {
      findPlaces(query, stop.signal)
        .then((places) => {
          foundFor.current = query;
          if (eager.current && places[0]) return void go(places[0]);
          setFound(places.slice(0, 4));
          setAt(0);
        })
        .catch(() => !stop.signal.aborted && setLost(true));
    }, 220);
    return () => {
      stop.abort();
      window.clearTimeout(id);
    };
    // Only what is looked for starts a new search
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // On a phone the panel stands at the foot of the screen, just where the keyboard comes up. It rides up on top of it.
  const typing = text !== null;
  useEffect(() => {
    const seen = window.visualViewport;
    const panel = input.current?.closest<HTMLElement>(".time-panel");
    if (!typing || !seen || !panel) return;
    const fit = () => {
      const under = window.innerHeight - seen.height - seen.offsetTop;
      const foot = parseFloat(getComputedStyle(panel).bottom);
      const over = seen.scale < 1.05 && under > 120 ? under - foot + 8 : 0;
      panel.style.setProperty("--lift", `${-Math.max(0, Math.round(over))}px`);
    };
    fit();
    seen.addEventListener("resize", fit);
    seen.addEventListener("scroll", fit);
    return () => {
      seen.removeEventListener("resize", fit);
      seen.removeEventListener("scroll", fit);
      panel.style.removeProperty("--lift");
    };
  }, [typing, found]);

  const leave = () => {
    setText(null);
    setFound(null);
  };
  const go = async (p: Place) => {
    setGoing(true);
    leave();
    input.current?.blur();
    setLost(!(await goTo(p)));
    setGoing(false);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && text === null) return;
    // The arrows and letters are for the field, not for the walk or the shortcuts
    e.stopPropagation();
    if (e.key === "Escape") {
      leave();
      input.current?.blur();
    } else if (found?.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setAt((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
    } else if (e.key === "Enter") {
      if (found?.[at] && foundFor.current === query) void go(found[at]);
      else eager.current = true;
    }
  };

  const waiting = going || status === "asking";
  const wrong = lost ? "Couldn't look that up" : status === "blocked" && !where ? "Allow location in your browser" : status === "failed" && !where ? "Couldn't get the weather" : null;
  return (
    <div className="mt-3">
      <div className="flex gap-1.5">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 bg-[#33211a] pl-2.5 text-stencil-dim focus-within:text-gold">
          <Glyph of="find" />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label="Place"
            aria-expanded={Boolean(found)}
            aria-controls={list}
            aria-autocomplete="list"
            aria-activedescendant={found?.[at] ? `${list}-${at}` : undefined}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder={(text !== null && where?.name) || "Search a place"}
            value={text ?? where?.name ?? ""}
            onFocus={() => setText("")}
            onBlur={leave}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            className="h-full w-full min-w-0 truncate bg-transparent text-[16px] font-medium leading-none text-stencil outline-none placeholder:text-stencil-dim"
          />
          {text === null && report && !picked && <span className="shrink-0 pr-2.5 text-[14px] font-medium tabular-nums text-stencil-dim">{report.temperature}</span>}
          {text === null && report && picked && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.preventDefault();
                unpickWeather();
              }}
              data-says={`Back to ${where?.mine ? "my weather" : `the weather in ${where?.name}`}`}
              aria-label={`Back to ${where?.mine ? "my weather" : `the weather in ${where?.name}`}`}
              className="flex h-full shrink-0 items-center px-2.5 text-gold"
            >
              <Glyph of="back" />
            </button>
          )}
        </label>
        <button
          type="button"
          disabled={status === "asking"}
          onClick={() => {
            setLost(false);
            void shareLocation();
          }}
          data-says="My location"
          aria-label="My location"
          aria-pressed={Boolean(where?.mine)}
          className={`flex h-10 w-10 shrink-0 items-center justify-center bg-[#33211a] hover:text-gold ${where?.mine ? "text-gold" : "text-stencil"} ${waiting ? "animate-pulse" : ""}`}
        >
          <Glyph of="here" />
        </button>
      </div>
      {found && (
        <ul id={list} role="listbox" aria-label="Places" className="mt-1.5">
          {found.map((p, i) => (
            <li
              key={p.id}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === at}
              onPointerDown={(e) => e.preventDefault()}
              onPointerEnter={() => setAt(i)}
              onClick={() => void go(p)}
              className={`flex h-9 cursor-pointer items-center justify-between gap-3 px-2.5 ${i === at ? "bg-[#33211a]" : ""}`}
            >
              <span className={`shrink-0 max-w-[70%] truncate text-[15px] font-medium ${i === at ? "text-gold" : ""}`}>{p.name}</span>
              <span className="truncate text-[13px] text-stencil-dim">{p.region}</span>
            </li>
          ))}
          {!found.length && <li className="px-2.5 py-2 text-[14px] text-stencil-dim">No such place</li>}
        </ul>
      )}
      {!found && wrong && (
        <p role="status" className="px-1 pt-2 text-[13px] leading-snug text-stencil-dim">
          {wrong}
        </p>
      )}
      {!found && report && (
        <p className="flex justify-between gap-2 px-1 pt-2 text-[12px] leading-snug text-stencil-dim">
          <span>{!picked && report.cover && `${report.cover} of snow`}</span>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="hover:text-gold">
            Open-Meteo.com
          </a>
        </p>
      )}
    </div>
  );
}
