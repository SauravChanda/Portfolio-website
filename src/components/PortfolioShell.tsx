"use client";

import Lenis from "lenis";
import Link from "next/link";
import { Menu, Terminal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AboutDrawer, roomBesideAbout } from "@/components/AboutDrawer";
import { AgentsDrawer } from "@/components/AgentsDrawer";
import { AgentViewOverlay } from "@/components/AgentViewOverlay";
import { CursorSays } from "@/components/CursorSays";
import { foundOut, QuestionIcon, TipNote, TipPanel } from "@/components/DidYouKnow";
import { MechScrollScene } from "@/components/MechScrollScene";
import { PaperCaseStudyDrawer } from "@/components/PaperCaseStudyDrawer";
import { PaperMcpDrawer } from "@/components/PaperMcpDrawer";
import { HEADLINES, SceneHeadline, type Headline } from "@/components/SceneHeadline";
import { PhoneDock } from "@/components/PhoneDock";
import { PhoneMenu } from "@/components/PhoneMenu";
import { VoiceButton } from "@/components/VoiceButton";
import { RouteBar, type RouteBarHandle } from "@/components/RouteBar";
import { PixelIcon } from "@/components/PixelIcon";
import { ScrollWheel, type ScrollWheelHandle } from "@/components/ScrollWheel";
import { SoundIcon } from "@/components/SoundIcon";
import { SoundNote } from "@/components/SoundNote";
import { SoundRadio } from "@/components/SoundRadio";
import { TimeDial } from "@/components/TimeDial";
import { WeatherAsk } from "@/components/WeatherAsk";
import { WeatherIcon } from "@/components/WeatherIcon";
import { WeatherWindow } from "@/components/WeatherWindow";
import { WorkbenchFooter } from "@/components/WorkbenchFooter";
import { WorkbenchPreloader } from "@/components/WorkbenchPreloader";
import type { Show } from "@/data/tips";
import { PORTFOLIO, type CaseStudy } from "@/data/portfolio";
import { cue } from "@/lib/sound/cues";
import { audible, comeIn, muffle, soundHere, toggleSound, useSound, walkedTo } from "@/lib/sound/sound";
import type { LineId } from "@/lib/sound/lines";
import { hush, useTelling } from "@/lib/sound/voice";
import { createScrollSettle, SOLID } from "@/lib/scroll-settle";
import { typingIn, watchKeyboard } from "@/lib/keyboard";
import { phoneLayout } from "@/lib/phone";
import { createPhoneWalk, pageTop, type PhoneWalk } from "@/lib/phone-walk";
import { createSteps, onward, walkTime } from "@/lib/steps";
import { keepWeatherFresh, startWeather, useWeather, weatherKind } from "@/lib/weather";
import { clockText, dayNow, HOUR_PICKED, hourNow, showTime } from "@/lib/world/clock";

interface PortfolioShellProps {
  llmsTxt: string;
}

interface Act {
  id: string;
  label: string;
  heightVh: number;
  headline: Headline;
  /** What I made or did there. Never what there is to click: that would read as part of the story. */
  text: string;
  /** What he has to say about it himself. */
  line?: LineId;
  /** What the visitor can do in this scene by clicking it. */
  play: string;
  /** What comes after it, on the signpost for whoever stands still here. */
  next: string;
  /** The button that opens a panel: a project, the agents or the MCP server. */
  more?: { opens: CaseStudy["slug"] | "agents" | "mcp"; label: string };
}

/** The small panels. */
type Dial = "time" | "weather" | "sound" | "tips";

const ACTS: Act[] = [
  {
    id: "hero",
    label: "Start",
    heightVh: 160,
    headline: HEADLINES.hero,
    text: "I'm Saurav, co-founder of JboxAI and tech lead at Ymir. This walk goes from what I do now back to where I started.",
    line: "start",
    play: "send out an agent",
    next: "First stop: JboxAI",
  },
  {
    id: "jboxai",
    label: "JboxAI",
    heightVh: 165,
    headline: HEADLINES.jboxai,
    text: "This is what I do now. I co-founded it and built most of the platform.",
    line: "jboxai",
    play: "hand it a brief",
    next: "Next: running many agents",
    more: { opens: "jboxai", label: "How it works" },
  },
  {
    id: "agents",
    label: "Agents",
    heightVh: 165,
    headline: HEADLINES.agents,
    text: "I build the sandboxes, memory and guardrails that let them work side by side.",
    line: "agents",
    play: "add an agent",
    next: "Next: Specc, 2023",
    more: { opens: "agents", label: "What I'm working on" },
  },
  {
    id: "specc",
    label: "APIs",
    heightVh: 165,
    headline: HEADLINES.specc,
    text: "I led Specc at Ymir from 2023 to 2024. People draw how two APIs connect, and Gemini helps.",
    line: "specc",
    play: "start the pump",
    next: "Next: Dr.Dropin, 2021",
    more: { opens: "specc", label: "About Specc" },
  },
  {
    id: "clinic",
    label: "Clinic",
    heightVh: 165,
    headline: HEADLINES.clinic,
    text: "I led Dr.Dropin at Ymir from 2021 to 2023. Patients book a doctor in it, and meet them on video.",
    line: "clinic",
    play: "book a slot",
    next: "Next: where I started, 2019",
    more: { opens: "dr-dropin", label: "About Dr.Dropin" },
  },
  {
    id: "map",
    label: "Vehicles",
    heightVh: 175,
    headline: HEADLINES.map,
    text: "That was at ATI Motors, from 2019 to 2021. People made maps with it for vehicles that carry cargo by themselves.",
    line: "map",
    play: "add a stop",
    next: "Last stop: this site",
    more: { opens: "ati-motors", label: "About ATI Motors" },
  },
  {
    id: "mcp",
    label: "MCP",
    heightVh: 135,
    headline: HEADLINES.mcp,
    text: "It has its own MCP server, so an AI can look up my work and answer questions about it.",
    line: "mcp",
    play: "ask it something",
    next: "Say hello",
    more: { opens: "mcp", label: "Connect your AI" },
  },
];
const LAST = ACTS.length - 1;
/** How long somebody stands at a stop before the signpost comes up, in ms. */
const STANDS = 5000;
/** Where the walk was left on a phone, for whoever comes back from the resume. */
let leftAt = 0;
/** The visitor has come in through the button on the loading screen. Asked once a visit. */
let cameIn = false;
/** In one word each, for the menu on phones. */
const WEATHER_NAMES = { clear: "Clear", cloudy: "Cloudy", fog: "Fog", rain: "Rain", snow: "Snow", storm: "Storm" } as const;
/** Extra scrolling on the last stop, after the walk has ended and before the footer slides in. */
const LINGER_VH = 100;

const DOWN = ["  kk  ", "  kk  ", "  kk  ", "kkkkkk", " kkkk ", "  kk  "];
const DOWN_INK = { k: "#c4491d" };

export function PortfolioShell({ llmsTxt }: PortfolioShellProps) {
  const [sceneReady, setSceneReady] = useState(false);
  const [entered, setEntered] = useState(cameIn);
  const enter = useCallback((press: Event) => {
    comeIn(press);
    setEntered((cameIn = true));
  }, []);
  /** False where there is no 3D, and so nothing to play with. */
  const [live, setLive] = useState(true);
  const playRef = useRef<(() => void) | null>(null);
  /** The sun from the loading screen has reached the route bar. */
  const [landed, setLanded] = useState(false);
  const [viewMode, setViewMode] = useState<"scroll" | "agent">("scroll");
  const [activeAct, setActiveAct] = useState(0);
  const [inFooter, setInFooter] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeStudy, setActiveStudy] = useState<CaseStudy | null>(null);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  /** About me: first the camera goes to the pilot ("going"), then the details come in beside him, or without him where he can't be seen. */
  const [about, setAbout] = useState<"going" | "live" | "plain" | null>(null);
  const meeting = about === "going" || about === "live";
  /** The visitor is dragging the view round, and the words make way. */
  const [looking, setLooking] = useState(false);
  /** The small panel that is open: the dial for the time, the window for the weather, or the radio for the sound. They share one place. */
  const [dial, setDial] = useState<Dial | null>(null);
  const toggleDial = useCallback((which: Dial) => setDial((v) => (v === which ? null : which)), []);
  /** The time shown in the menu. Empty until the visitor's clock is known. */
  const [clock, setClock] = useState("");

  const { report, picked, where } = useWeather();
  const sound = useSound();
  const soundOn = audible(sound);
  const weather = weatherKind();
  /** The card that offers the visitor's own weather. It stays away from the start, which is busy enough. */
  const [askOpen, setAskOpen] = useState(false);
  const [askTapped, setAskTapped] = useState(false);
  const mayAsk = useRef<Promise<boolean> | null>(null);

  /** Scrolling here moves the walk. The linger below it does not. */
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lingerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(0);
  const lenisRef = useRef<Lenis | null>(null);
  const settleRef = useRef<ReturnType<typeof createScrollSettle> | null>(null);
  const alongRef = useRef<(() => number) | null>(null);
  /** The stop a click on the route leads to, or -1. */
  const jumpRef = useRef(-1);
  const captionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const routeRef = useRef<RouteBarHandle | null>(null);
  const wheelRef = useRef<ScrollWheelHandle | null>(null);
  /** The visitor has found out what scrolling does. */
  const [walked, setWalked] = useState(false);

  /** Whether this is a phone, once that is known. The styles do most of the work, see globals.css. */
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const look = () => !typingIn() && setPhone(phoneLayout(window.innerWidth, window.innerHeight) !== null);
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);

  // Scroll drives the walk, the captions and the route marker together
  useEffect(() => {
    if (viewMode !== "scroll") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onPhone = phoneLayout(window.innerWidth, window.innerHeight) !== null;
    let raf = 0;
    const walkRoom = () => Math.max(1, (trackRef.current?.offsetHeight ?? 0) - window.innerHeight);
    if (!reduced && !onPhone) {
      const lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      lenisRef.current = lenis;
      // Left near a stop, the page glides the rest of the way so its text is fully solid
      const settle = createScrollSettle(lenis, walkRoom, LAST);
      settleRef.current = settle;
      const tick = (time: number) => {
        lenis.raf(time);
        settle.update(time);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    const phoneWalk = onPhone
      ? createPhoneWalk({
          at: Math.round(atRef.current),
          last: LAST,
          calm: reduced,
          along: () => alongRef.current?.() ?? atRef.current,
          onGo: (i, flick) => jumpToActRef.current(i, flick),
          onHold: () => (jumpRef.current = -1),
        })
      : null;
    phoneWalkRef.current = phoneWalk;

    /** Past the walk, how far it is to the foot of the page: from 0 to 1. */
    const sunk = () => {
      const room = walkRoom();
      return Math.max(0, (window.scrollY - room) / Math.max(1, footTop() - room));
    };
    const footTop = () => Math.min(window.scrollY + (document.querySelector("footer")?.getBoundingClientRect().top ?? 0), document.documentElement.scrollHeight - window.innerHeight);
    // However hard somebody scrolls, it is one stop at a time
    const steps = phoneWalk
      ? null
      : createSteps({
          last: LAST,
          where: () => {
            if (document.body.style.overflow === "hidden") return null;
            const jump = jumpRef.current;
            const below = sunk();
            // He may still be on his way when the page is there already
            const there = jump >= 0 && jump <= LAST ? (alongRef.current?.() ?? at) : at;
            return { at: below > 0.002 ? LAST + below : there, goal: jump >= 0 ? jump : null };
          },
          go: (i) => jumpToActRef.current(i),
          rise: (by) => {
            const lenis = lenisRef.current;
            const y = Math.max(footTop(), (lenis?.targetScroll ?? window.scrollY) + by);
            // Like its own wheel, so that one push adds to the next
            if (lenis) lenis.scrollTo(y, { programmatic: false, duration: lenis.options.duration, easing: lenis.options.easing });
            else window.scrollTo({ top: y });
          },
        });

    /** How far the page has been scrolled, in stops, and whether it is down at the footer. */
    let at = 0;
    let down = false;
    let foot = false;
    let wide = window.innerWidth;
    const update = () => {
      // The page has been turned, and will be put back in place first
      if (!trackRef.current || (!phoneWalk && window.innerWidth !== wide)) return;
      const room = walkRoom();
      const y = window.scrollY;
      const p = phoneWalk ? phoneWalk.f / LAST : Math.max(0, Math.min(1, y / room));
      progressRef.current = p;
      const f = p * LAST;
      walkedTo(f);
      setActiveAct(Math.round(f));
      const linger = lingerRef.current?.offsetHeight ?? 0;
      const footer = y > (phoneWalk ? pageTop() : room + linger) + window.innerHeight * 0.12;
      setInFooter(footer);

      at = atRef.current = leftAt = f;
      down = footer;
      routeRef.current?.setProgress(p);
      wheelRef.current?.turn(y);
      if (f > 0.3) setWalked(true);
      // Flung up out of the foot of the page, it stops at the last scene too
      const below = phoneWalk ? 0 : sunk();
      if (foot && below < 0.95 && jumpRef.current < 0) jumpToActRef.current(LAST);
      foot = below > (foot ? 0.95 : 0.99);
    };
    if (!phoneWalk && atRef.current === 0) update();

    // The words belong to the scene and not to the page: they wait until the spider has got there too, and stops it only
    // rushes past keep quiet
    let words = 0;
    let then = performance.now();
    const shown = ACTS.map(() => -1);
    const speak = (now: number) => {
      words = requestAnimationFrame(speak);
      const dt = Math.min(0.05, Math.max(0, (now - then) / 1000));
      then = now;
      const there = alongRef.current?.() ?? at;
      if (jumpRef.current > LAST ? phoneWalk || sunk() > 0.98 : jumpRef.current >= 0 && Math.abs(at - jumpRef.current) < 0.02 && Math.abs(there - jumpRef.current) < 0.1 && (phoneWalk || sunk() < 0.002)) jumpRef.current = -1;
      const jump = jumpRef.current;
      captionRefs.current.forEach((el, i) => {
        if (!el) return;
        const off = at - i;
        const page = 1 - Math.min(1, Math.max(0, (Math.abs(off) - SOLID) / 0.14));
        const near = 1 - Math.min(1, Math.max(0, (Math.abs(there - i) - 0.2) / 0.16));
        const goal = down || (jump >= 0 && jump !== i) ? 0 : Math.min(page, near);
        const was = shown[i];
        // Up in a quarter of a second at the earliest, and down with the scroll
        const show = was < 0 || reduced ? goal : goal > was ? Math.min(goal, was + dt * 4) : Math.max(goal, was - dt * 9);
        if (show === was && show === 0) return;
        shown[i] = show;
        el.style.opacity = show.toFixed(3);
        el.style.visibility = show > 0.02 ? "visible" : "hidden";
        el.style.transform = reduced ? "" : `translateY(${Math.round(-off * 90)}px)`;
      });
    };
    words = requestAnimationFrame(speak);
    // Somebody has taken over from a click on the route
    const takeOver = (e: Event) => {
      if (!(e instanceof KeyboardEvent) || /^(Arrow|Page|Home|End)/.test(e.key)) jumpRef.current = -1;
    };
    const TAKES = ["wheel", "touchmove", "keydown"] as const;
    TAKES.forEach((k) => window.addEventListener(k, takeOver, { passive: true }));
    // On phones the page stands either at the scene or at its foot, and not in between
    let resting = 0;
    /** Held at the scene until then, in ms: turning a phone moves the page, and more than once. */
    let hold = 0;
    const rest = () => {
      window.clearTimeout(resting);
      const top = pageTop();
      if (performance.now() < hold && window.scrollY !== top) window.scrollTo({ top, behavior: "instant" });
      resting = window.setTimeout(() => {
        const top = pageTop();
        const foot = top + window.innerHeight * 0.5;
        if (window.scrollY !== top && window.scrollY < foot && !document.querySelector(":focus:is(input, textarea)")) window.scrollTo({ top, behavior: window.scrollY < top ? "instant" : "smooth" });
      }, 140);
    };
    if (phoneWalk) {
      history.scrollRestoration = "manual";
      window.scrollTo({ top: pageTop(), behavior: "instant" });
      window.addEventListener("scroll", rest, { passive: true });
      // The keyboard may have pushed it
      window.addEventListener("focusout", rest);
      const tick = (time: number) => {
        raf = requestAnimationFrame(tick);
        if (phoneWalk.step(time)) update();
      };
      raf = requestAnimationFrame(tick);
    } else if (atRef.current > 0) {
      // From the layout for phones, as when a tablet or a window is made wider
      window.scrollTo({ top: (atRef.current / LAST) * walkRoom(), behavior: "instant" });
    }
    update();

    // Turned on its side the page has another length. The visitor stays where he was on the walk
    const onResize = () => {
      if (phoneWalk) {
        if (window.innerWidth !== wide && !down) {
          hold = performance.now() + 1500;
          [100, 300, 700, 1400].forEach((ms) => window.setTimeout(rest, ms));
        }
        rest();
      } else if (window.innerWidth !== wide && !down) {
        const y = (at / LAST) * walkRoom();
        if (lenisRef.current) {
          lenisRef.current.resize();
          lenisRef.current.scrollTo(y, { immediate: true, force: true });
        } else window.scrollTo({ top: y });
      }
      wide = window.innerWidth;
      update();
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      steps?.destroy();
      phoneWalk?.destroy();
      phoneWalkRef.current = null;
      window.clearTimeout(resting);
      window.removeEventListener("scroll", rest);
      window.removeEventListener("focusout", rest);
      if (phoneWalk) history.scrollRestoration = "auto";
      cancelAnimationFrame(words);
      TAKES.forEach((k) => window.removeEventListener(k, takeOver));
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
      settleRef.current?.destroy();
      settleRef.current = null;
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, phone]);

  // The time of day follows the visitor's clock, also while the page stays open
  useEffect(() => {
    const tell = () => {
      showTime(dayNow());
      setClock(clockText(hourNow()));
    };
    tell();
    window.addEventListener(HOUR_PICKED, tell);
    const id = window.setInterval(tell, 5000);
    return () => {
      window.removeEventListener(HOUR_PICKED, tell);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    mayAsk.current ??= startWeather();
    return keepWeatherFresh();
  }, []);

  // The weather is offered once the visitor has had time to look at the world and play with it
  useEffect(() => {
    if (!landed) return;
    let gone = false;
    const id = window.setTimeout(async () => {
      const ask = await mayAsk.current;
      if (ask && !gone) setAskOpen(true);
      mayAsk.current = Promise.resolve(false);
    }, 14000);
    return () => {
      gone = true;
      window.clearTimeout(id);
    };
  }, [landed]);

  // What shows past the edges of the page, as under the bars of a phone's browser: ground while walking, bark at the end
  useEffect(() => {
    document.documentElement.toggleAttribute("data-walking", !inFooter && viewMode !== "agent");
  }, [inFooter, viewMode]);

  // Start the plain text version from its first line
  useEffect(() => {
    if (viewMode !== "agent") return;
    window.scrollTo({ top: 0 });
    // Coming back builds the 3D world again, so the loading screen does its part again too
    setSceneReady(false);
    setLanded(false);
  }, [viewMode]);

  // Escape works during the move as well
  useEffect(() => {
    if (about !== "going") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAbout(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [about]);

  // The page stays put while a panel is open, and before the visitor has come in
  const panelOpen = Boolean(activeStudy) || mcpOpen || agentsOpen || about !== null;
  // Walking on, opening something or leaving the page cuts him short
  const telling = useTelling();
  useEffect(() => hush, [activeAct, inFooter, panelOpen, viewMode]);
  useEffect(() => {
    const leave = () => document.hidden && hush();
    document.addEventListener("visibilitychange", leave);
    return () => document.removeEventListener("visibilitychange", leave);
  }, []);

  const still = panelOpen || (!entered && viewMode === "scroll");
  useEffect(() => {
    if (!still) return;
    lenisRef.current?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      lenisRef.current?.start();
      // It was on its way somewhere
      if (jumpRef.current >= 0) jumpToActRef.current(jumpRef.current);
    };
  }, [still]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!cameIn) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMcpOpen((v) => !v);
        return;
      }
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing) return;
      if (e.key.toLowerCase() === "t") toggleDial("time");
      if (e.key.toLowerCase() === "w") toggleDial("weather");
      if (e.key.toLowerCase() === "m") toggleSound(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleDial]);

  // Sound belongs to the 3D world. In the plain text version it is quiet
  useEffect(() => (viewMode === "scroll" ? soundHere() : undefined), [viewMode]);
  useEffect(() => {
    muffle(meeting ? 0.3 : panelOpen ? 0.8 : inFooter ? 0.6 : 0);
  }, [meeting, panelOpen, inFooter]);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current !== panelOpen) cue(panelOpen ? "open" : "close");
    wasOpen.current = panelOpen;
  }, [panelOpen]);
  useEffect(() => {
    const onPress = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("button, a, summary, [role=button]")) cue("press");
    };
    window.addEventListener("click", onPress);
    return () => window.removeEventListener("click", onPress);
  }, []);

  const closeDial = useCallback(() => setDial(null), []);
  // A click or tap anywhere else puts the small panel away. Scrolling on a phone, or dragging the sun out over the
  // edge, is not a tap
  useEffect(() => {
    if (!dial) return;
    let from: [number, number] | null = null;
    const down = (e: PointerEvent) => {
      // By the way it came, since what was touched may be gone by now
      const inside = e.composedPath().some((n) => n instanceof Element && n.matches(".time-panel, [data-dial]"));
      from = e.isPrimary && !inside ? [e.clientX, e.clientY] : null;
    };
    const up = (e: PointerEvent) => {
      if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) return;
      closeDial();
      if (!(e.target instanceof HTMLCanvasElement)) return;
      // On the 3D world this click only closes the panel. It doesn't also set the crab to work
      const swallow = (c: MouseEvent) => c.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 400);
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
    };
  }, [dial, closeDial]);
  const closeAbout = useCallback(() => setAbout(null), []);
  // Down at the footer the 3D world is out of sight, so there is nothing to swing round
  const openAbout = useCallback(() => {
    setMobileMenuOpen(false);
    setAbout((v) => v ?? (inFooter ? "plain" : "going"));
  }, [inFooter]);
  const onMeet = useCallback((live: boolean) => setAbout((v) => (v === "going" ? (live ? "live" : "plain") : v)), []);
  const closeAsk = useCallback(() => setAskOpen(false), []);
  const onLanded = useCallback(() => setLanded(true), []);
  // Phones have no route bar, and further down the page it is hidden behind the footer
  const sunTarget = () => (inFooter || phone ? null : (routeRef.current?.sun() ?? null));

  /** On phones, instead of the scroll. */
  const phoneWalkRef = useRef<PhoneWalk | null>(null);
  /** How far the walk had got, in stops, when the layout changed or the page was left. */
  const atRef = useRef(leftAt);

  const goToEndRef = useRef<() => void>(() => undefined);
  const jumpToActRef = useRef<(i: number, flick?: number) => void>(() => undefined);
  /** To a stop, or with one past the last to the foot of the page. */
  const jumpToAct = useCallback((i: number, flick = 0) => {
    if (i > LAST) return goToEndRef.current();
    setMobileMenuOpen(false);
    const phoneWalk = phoneWalkRef.current;
    if (phoneWalk) {
      jumpRef.current = i;
      phoneWalk.go(i, flick);
      // Up from the foot of the page
      if (window.scrollY > pageTop() + 1) window.scrollTo({ top: pageTop(), behavior: "smooth" });
      return;
    }
    const track = trackRef.current;
    if (!track) return;
    const y = (i / LAST) * Math.max(1, track.offsetHeight - window.innerHeight);
    settleRef.current?.skip();
    const lenis = lenisRef.current;
    if (!lenis) return window.scrollTo({ top: y });
    // As long as it takes to get there on foot, or in a few leaps
    const far = Math.abs(i - (alongRef.current?.() ?? i));
    if (far < 0.05 && Math.abs(lenis.scroll - y) < 2) return;
    jumpRef.current = i;
    lenis.scrollTo(y, { duration: walkTime(far) / 1000, easing: (t) => 0.3 * t + 0.7 * t * t * (3 - 2 * t) });
  }, []);

  /** Down to the foot of the page, with the ways to reach him. */
  const goToEnd = useCallback(() => {
    setMobileMenuOpen(false);
    settleRef.current?.skip();
    jumpRef.current = phoneWalkRef.current ? -1 : LAST + 1;
    const y = window.scrollY + (document.querySelector("footer")?.getBoundingClientRect().top ?? 0);
    if (lenisRef.current) lenisRef.current.scrollTo(y, { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: "smooth" });
  }, []);
  useEffect(watchKeyboard, []);
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const look = () => setIsFull(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", look);
    return () => document.removeEventListener("fullscreenchange", look);
  }, []);
  const fullScreen = phone && document.fullscreenEnabled
    ? { on: isFull, toggle: () => void (isFull ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" })).catch(() => undefined) }
    : null;
  const closeMenu = useCallback(() => setMobileMenuOpen(false), []);
  const noteRef = useRef<HTMLParagraphElement | null>(null);
  // At the very start there is nothing the other way. Rather than do nothing, the wheel springs back and the note hops
  useEffect(() => {
    if (!landed || walked) return;
    let last = 0;
    const wrong = () => {
      const now = performance.now();
      if (window.scrollY > 2 || now - last < 600) return;
      last = now;
      wheelRef.current?.balk();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      noteRef.current?.animate({ transform: ["none", "translateY(-8px)", "none", "translateY(-4px)", "none"] }, { duration: 460, easing: "ease-out" });
    };
    let finger = 0;
    const onWheel = (e: WheelEvent) => e.deltaY < -2 && wrong();
    const onTouch = (e: TouchEvent) => void (finger = e.touches[0]?.clientY ?? 0);
    const onSlide = (e: TouchEvent) => (e.touches[0]?.clientY ?? 0) - finger > 24 && wrong();
    const onKey = (e: KeyboardEvent) => (e.key === "ArrowUp" || e.key === "PageUp") && wrong();
    const passive = { passive: true } as const;
    window.addEventListener("wheel", onWheel, passive);
    window.addEventListener("touchstart", onTouch, passive);
    window.addEventListener("touchmove", onSlide, passive);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onSlide);
      window.removeEventListener("keydown", onKey);
    };
  }, [landed, walked]);

  jumpToActRef.current = jumpToAct;
  goToEndRef.current = goToEnd;

  /** Turning the wheel by hand scrolls the page. */
  const dragFrom = useRef(0);
  const onWheelDrag = useCallback((by: number, fling = false) => {
    const lenis = lenisRef.current;
    jumpRef.current = -1;
    // Taken hold of. It turns to the next stop either way, and no further
    if (by === 0) return void (dragFrom.current = atRef.current);
    const room = Math.max(1, (trackRef.current?.offsetHeight ?? 0) - window.innerHeight);
    const y = (lenis?.scroll ?? window.scrollY) + by;
    const [low, high] = [-1, 1].map((way) => (onward(dragFrom.current, null, way) / LAST) * room);
    // From the last stop on it is free to run down to the foot of the page
    const to = Math.max(low, high > room ? y : Math.min(high, y));
    if (!lenis) window.scrollTo({ top: to });
    else lenis.scrollTo(to, fling ? { duration: 1 } : { immediate: true });
  }, []);

  const openStudy = useCallback((slug: CaseStudy["slug"]) => {
    setActiveStudy(PORTFOLIO.caseStudies.find((c) => c.slug === slug) ?? null);
  }, []);

  const openMore = (what: NonNullable<Act["more"]>["opens"]) => {
    if (what === "agents") setAgentsOpen(true);
    else if (what === "mcp") setMcpOpen(true);
    else openStudy(what);
  };

  /** On phones the question first only makes itself known, since it takes the place of the controls. */
  const mayOffer = askOpen && (!where || where.mine) && activeAct > 0 && !dial && !inFooter && !panelOpen && !mobileMenuOpen;
  const offering = mayOffer && phone && !askTapped;
  const asking = mayOffer && !offering;
  // Left alone, it goes away again
  useEffect(() => {
    if (!offering) return;
    const id = window.setTimeout(() => setAskOpen(false), 15000);
    return () => window.clearTimeout(id);
  }, [offering]);

  // Whoever stands still for a while is told what comes next, and can go there with a click. On phones the arrow does that
  const [standsAt, setStandsAt] = useState(-1);
  const arrived = !live || standsAt === activeAct;
  const standing = arrived && walked && landed && !phone && !inFooter && !meeting && !panelOpen && !dial && !mobileMenuOpen && !askOpen && !telling;
  /** The tip of a stop comes up at the start as well, and on phones. */
  const tipping = live && arrived && landed && !inFooter && !meeting && !looking && !panelOpen && !dial && !mobileMenuOpen && !askOpen && !telling && !(sound.waiting && soundOn);
  /** How often something in the scenes has been set off. */
  const [done, setDone] = useState(0);
  const onTried = useCallback(() => {
    foundOut();
    setDone((n) => n + 1);
  }, []);
  const [heading, setHeading] = useState(false);
  useEffect(() => {
    setHeading(false);
    if (!standing) return;
    const id = window.setTimeout(() => setHeading(true), STANDS);
    return () => window.clearTimeout(id);
  }, [standing, activeAct]);

  /** For "Did you know?". */
  const showMe = (what: Show) => {
    setDial(null);
    if (what === "about") return openAbout();
    if (what === "play") return void playRef.current?.();
    setDial(what);
  };

  if (viewMode === "agent") {
    return (
      <div className="min-h-screen bg-bark text-stencil">
        <AgentViewOverlay llmsTxt={llmsTxt} onExitAgentMode={() => setViewMode("scroll")} />
      </div>
    );
  }

  const lift = "transition-transform duration-150 group-hover:-translate-y-[3px]";
  const weatherName = picked || !report ? weather : `${report.name}, ${report.temperature}${where && !where.mine ? ` in ${where.name}` : ""}`;
  /** The two buttons that open the panels. */
  const dials = (
    <>
      <button
        type="button"
        data-dial
        onClick={() => toggleDial("time")}
        data-says="Change the time of day"
        aria-label={`Change the time of day, now ${clock}`}
        aria-expanded={dial === "time"}
        className={`group flex h-full items-center gap-2 px-2.5 text-base font-medium leading-none tabular-nums hover:text-gold sm:pl-3.5 ${
          dial === "time" ? "text-gold" : ""
        }`}
      >
        {/* The sun or moon from the route bar */}
        <span aria-hidden="true" className={`pixel-art block h-[21px] w-[21px] bg-[image:var(--art-sun)] ${lift}`} />
        <span className="w-[42px] text-left max-[429px]:hidden min-[640px]:max-[799px]:hidden">{clock}</span>
      </button>
      <button
        type="button"
        data-dial
        onClick={() => toggleDial("weather")}
        data-says="Change the weather"
        aria-label={`Change the weather, now ${weatherName}`}
        aria-expanded={dial === "weather"}
        className={`group flex h-full items-center gap-2 border-l border-[#4a3628] pl-2.5 pr-3 text-base sm:pr-4 font-medium leading-none tabular-nums hover:text-gold ${
          dial === "weather" ? "text-gold" : ""
        }`}
      >
        <WeatherIcon menu kind={weather} className={lift} />
        {report && !picked && <span className="hidden lg:inline">{report.temperature}</span>}
      </button>
    </>
  );
  const captionButton = "plate pointer-events-auto px-5 py-3.5 text-base font-semibold leading-none";
  const navItem = "whitespace-nowrap px-2.5 py-2 text-base font-medium leading-none hover:text-gold min-[720px]:px-3.5";

  return (
    <div className="relative">
      <WorkbenchPreloader ready={sceneReady} entered={entered} onEnter={enter} sunTarget={sunTarget} onLanded={onLanded} />
      <MechScrollScene
        scrollProgressRef={progressRef}
        onReady={(is) => {
          setLive(is);
          setSceneReady(true);
        }}
        playRef={playRef}
        onTried={onTried}
        onStand={setStandsAt}
        alongRef={alongRef}
        onPilotClick={openAbout}
        meeting={meeting}
        room={roomBesideAbout}
        onMeet={onMeet}
        onLook={setLooking}
      />

      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between p-4 transition-opacity duration-300 sm:px-8 sm:py-6 phone-header ${
          inFooter || meeting ? "opacity-0 [&_*]:!pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => jumpToAct(0)}
          className="plate plate-dark pointer-events-auto flex h-11 items-center px-4 font-title text-[23px] leading-none max-[359px]:px-2.5"
        >
          <span className="whitespace-nowrap pt-[3px]">Saurav Chanda</span>
        </button>

        <nav aria-label="Primary" className="plate plate-dark pointer-events-auto hidden h-11 items-center pl-2 sm:flex flat:!hidden">
          <button type="button" onClick={() => jumpToAct(1)} className={navItem}>
            Work
          </button>
          <button type="button" onClick={openAbout} className={`${navItem} hidden min-[900px]:block`}>
            About
          </button>
          <Link href="/resume" className={navItem}>
            Resume
          </Link>
          <button type="button" onClick={() => setMcpOpen(true)} className={navItem}>
            MCP server
          </button>
          <button
            type="button"
            onClick={() => setViewMode("agent")}
            data-says="Plain text version for AI agents"
            aria-label="Open the plain text version for AI agents"
            className="hidden px-3 py-2 hover:text-gold min-[720px]:block"
          >
            <Terminal className="h-4 w-4" />
          </button>
          <div className="ml-1 flex h-full border-l border-[#4a3628]">
            {dials}
            <button
              type="button"
              data-dial
              onClick={() => toggleDial("sound")}
              data-says="Change the sound"
              aria-label={`Change the sound, now ${soundOn ? "on" : "off"}`}
              aria-expanded={dial === "sound"}
              className="group flex h-full items-center border-l border-[#4a3628] pl-3 pr-3.5"
            >
              <SoundIcon on={soundOn} held={sound.waiting} className={lift} />
            </button>
            <button
              type="button"
              data-dial
              onClick={() => toggleDial("tips")}
              data-says="Did you know?"
              aria-label="Did you know? What there is to do here"
              aria-expanded={dial === "tips"}
              className="group hidden h-full items-center border-l border-[#4a3628] pl-2.5 pr-3 min-[860px]:flex"
            >
              <QuestionIcon className={lift} />
            </button>
          </div>
        </nav>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="phone-menu"
          className="plate plate-dark pointer-events-auto hidden h-11 w-11 items-center justify-center phone:flex"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      <PhoneMenu
        open={mobileMenuOpen}
        stops={ACTS}
        active={activeAct}
        dials={[
          { id: "time", name: "Time of day", now: clock, icon: <span aria-hidden="true" className="pixel-art block h-[21px] w-[21px] bg-[image:var(--art-sun)]" /> },
          { id: "weather", name: "Weather", now: picked || !report ? WEATHER_NAMES[weather] : report.temperature, icon: <WeatherIcon menu kind={weather} /> },
          { id: "sound", name: "Sound", now: soundOn ? "Sound on" : "Sound off", icon: <SoundIcon on={soundOn} held={sound.waiting} /> },
        ]}
        onClose={closeMenu}
        onJump={jumpToAct}
        onContact={goToEnd}
        onDial={setDial}
        onTips={() => setDial("tips")}
        onAbout={openAbout}
        onMcp={() => setMcpOpen(true)}
        onAgentView={() => setViewMode("agent")}
        fullScreen={fullScreen}
      />

      {/* The words lie on the ground before the scene, and move with the scroll. They all share one place */}
      <div className={`words ${inFooter || meeting || looking || (phone && (dial || mobileMenuOpen || asking)) ? "opacity-0 [&_*]:!pointer-events-none" : ""}`}>
        <div className="grid">
          {ACTS.map((act, i) => (
            <div
              key={act.id}
              ref={(el) => {
                captionRefs.current[i] = el;
              }}
              style={{ visibility: i === 0 ? "visible" : "hidden" }}
              className="col-start-1 row-start-1 self-end will-change-transform"
            >
              <SceneHeadline headline={act.headline} as={i === 0 ? "h1" : "h2"} />
              {/* While he speaks, his own words are in the place of the written ones */}
              <p className="scene-text relative">
                <span className={telling && telling.id === act.line ? "invisible" : ""}>{act.text}</span>
                {telling && telling.id === act.line && <span className="absolute inset-0">{telling.words}</span>}
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5 empty:hidden phone:hidden">
                {act.more && (
                  <button type="button" onClick={() => openMore(act.more!.opens)} className={`plate-orange ${captionButton}`}>
                    {act.more.label}
                  </button>
                )}
                {act.line && <VoiceButton line={act.line} label={i === 0 ? "Hear it from me" : undefined} className={i === 0 ? "h-11 px-4" : "h-11 w-12"} />}
                {/* The cursor says what a click on the scene does. This is for people without a mouse: it shows only when tabbed to */}
                {live && (
                  <button type="button" onClick={() => playRef.current?.()} className={`plate-cream sr-only focus-visible:not-sr-only focus-visible:!px-5 focus-visible:!py-3 ${captionButton}`}>
                    Try it: {act.play}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <PhoneDock
          stops={ACTS}
          active={activeAct}
          onGo={(by) => jumpToAct(phoneWalkRef.current?.next(by) ?? Math.max(0, activeAct + by))}
          onWeather={offering ? () => setAskTapped(true) : null}
          onMore={() => ACTS[activeAct].more && openMore(ACTS[activeAct].more.opens)}
        />
      </div>

      <CursorSays />
      {landed && !meeting && !panelOpen && !dial && !mobileMenuOpen && <SoundNote waiting={sound.waiting && soundOn} />}
      <RouteBar ref={routeRef} stops={ACTS} active={activeAct} hidden={inFooter || meeting} sunUp={landed} onJump={jumpToAct} onSun={() => toggleDial("time")} />
      <ScrollWheel ref={wheelRef} hidden={inFooter || meeting} idle={landed && !walked} onDrag={onWheelDrag} />
      {landed && !walked && !meeting && !panelOpen && !mobileMenuOpen && (
        <p ref={noteRef} className="scroll-note">
          <PixelIcon art={DOWN} ink={DOWN_INK} px={2} className="down" />
          <span className="pointer-coarse:hidden">Scroll down to move</span>
          <span className="hidden pointer-coarse:inline">Swipe up to move</span>
        </p>
      )}
      {heading && (
        <button type="button" onClick={() => (activeAct < LAST ? jumpToAct(activeAct + 1) : goToEnd())} className="scroll-note next-note">
          <PixelIcon art={DOWN} ink={DOWN_INK} px={2} className="down" />
          {ACTS[activeAct].next}
        </button>
      )}
      <TipNote standing={tipping && activeAct === 0} done={done} />
      <TipPanel open={dial === "tips" && !inFooter && !panelOpen} stop={activeAct} onClose={closeDial} onShow={showMe} />
      <TimeDial open={dial === "time" && !inFooter && !panelOpen} onClose={closeDial} />
      <WeatherWindow open={dial === "weather" && !inFooter && !panelOpen} onClose={closeDial} />
      <SoundRadio open={dial === "sound" && !inFooter && !panelOpen} onClose={closeDial} />

      <WeatherAsk open={asking} onClose={closeAsk} />

      <main className="phone-page pointer-events-none relative z-10">
        <div ref={trackRef} className="phone:hidden">
          {ACTS.map((act) => (
            <section key={act.id} id={act.id} aria-label={act.label} style={{ height: `${act.heightVh}vh` }} />
          ))}
        </div>
        <div ref={lingerRef} aria-hidden="true" className="phone:hidden" style={{ height: `${LINGER_VH}vh` }} />
      </main>

      <WorkbenchFooter
        onJumpToAct={jumpToAct}
        onInspectStudy={openStudy}
        onOpenAbout={openAbout}
        onOpenAgents={() => setAgentsOpen(true)}
        onOpenMcp={() => setMcpOpen(true)}
        onOpenAgentView={() => setViewMode("agent")}
      />

      <PaperCaseStudyDrawer study={activeStudy} onClose={() => setActiveStudy(null)} />
      <AgentsDrawer
        open={agentsOpen}
        onClose={() => setAgentsOpen(false)}
        onInspectStudy={(slug) => {
          setAgentsOpen(false);
          openStudy(slug);
        }}
      />
      <AboutDrawer
        open={about === "live" || about === "plain"}
        live={about === "live"}
        onClose={closeAbout}
        onOpenAgents={() => {
          closeAbout();
          setAgentsOpen(true);
        }}
        onInspectStudy={(slug) => {
          closeAbout();
          openStudy(slug);
        }}
      />
      <PaperMcpDrawer open={mcpOpen} onClose={() => setMcpOpen(false)} />
    </div>
  );
}
