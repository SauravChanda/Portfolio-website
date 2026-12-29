"use client";

import Lenis from "lenis";
import Link from "next/link";
import { Check, Copy, Menu, Terminal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AgentViewOverlay } from "@/components/AgentViewOverlay";
import { MechScrollScene } from "@/components/MechScrollScene";
import { PaperCaseStudyDrawer } from "@/components/PaperCaseStudyDrawer";
import { PaperMcpDrawer } from "@/components/PaperMcpDrawer";
import { RouteBar, type RouteBarHandle } from "@/components/RouteBar";
import { TimeDial } from "@/components/TimeDial";
import { WeatherAsk } from "@/components/WeatherAsk";
import { WeatherIcon } from "@/components/WeatherIcon";
import { WeatherWindow } from "@/components/WeatherWindow";
import { WorkbenchFooter } from "@/components/WorkbenchFooter";
import { WorkbenchPreloader } from "@/components/WorkbenchPreloader";
import { PORTFOLIO, type CaseStudy } from "@/data/portfolio";
import { createScrollSettle, SOLID } from "@/lib/scroll-settle";
import { keepWeatherFresh, startWeather, useWeather, weatherKind } from "@/lib/weather";
import { clockText, dayNow, HOUR_PICKED, hourNow, showTime } from "@/lib/world/clock";

interface PortfolioShellProps {
  llmsTxt: string;
}

interface Act {
  id: string;
  label: string;
  heightVh: number;
  headline: string;
  text: string;
  studies?: { slug: CaseStudy["slug"]; label: string }[];
}

const ACTS: Act[] = [
  {
    id: "hero",
    label: "Start",
    heightVh: 160,
    headline: "I build full-stack apps, wrangle clouds, and lately teach AI agents to ship them too.",
    text: "I'm Saurav Chanda, co-founder of JboxAI and tech lead at Ymir. Scroll to walk with the spider, or click the ground to steer it.",
  },
  {
    id: "jboxai",
    label: "JboxAI",
    heightVh: 165,
    headline: "Maps flows and Postgres schemas before writing Next.js.",
    text: "I co-founded JboxAI so plain product briefs become real hosted apps, not static mockups. Rated 4.6 out of 5 on G2.",
    studies: [{ slug: "jboxai", label: "Read about JboxAI" }],
  },
  {
    id: "cloud",
    label: "Cloud",
    heightVh: 165,
    headline: "Cut healthcare cloud bills by 75% on GCP Cloud Run.",
    text: "HIPAA-compliant architecture for Dr.Dropin as technical lead at Ymir. Today I lead React and NestJS work on Tidli.",
    studies: [
      { slug: "dr-dropin", label: "Read about Dr.Dropin" },
      { slug: "specc", label: "Specc platform" },
    ],
  },
  {
    id: "map",
    label: "Robots",
    heightVh: 175,
    headline: "Worked with robots before AI agents were cool.",
    text: "At ATI Motors I built Map Creator and live fleet screens for autonomous vehicles. Click the map to send the spider there.",
    studies: [{ slug: "ati-motors", label: "Read about ATI Motors" }],
  },
  {
    id: "mcp",
    label: "MCP",
    heightVh: 135,
    headline: "Don't feel like reading a portfolio? Make your AI do it.",
    text: "Connect Claude, Cursor or Antigravity to my live MCP server. Your AI pays the tokens, not me.",
  },
];
const LAST = ACTS.length - 1;
/** Extra scrolling on the last stop, after the walk has ended and before the footer slides in. */
const LINGER_VH = 100;
const CLI = "claude mcp add --transport http saurav https://sauravchanda.dev/api/mcp";

export function PortfolioShell({ llmsTxt }: PortfolioShellProps) {
  const [sceneReady, setSceneReady] = useState(false);
  /** The sun from the loading screen has reached the route bar. */
  const [landed, setLanded] = useState(false);
  const [viewMode, setViewMode] = useState<"scroll" | "agent">("scroll");
  const [activeAct, setActiveAct] = useState(0);
  const [inFooter, setInFooter] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [activeStudy, setActiveStudy] = useState<CaseStudy | null>(null);
  const [mcpOpen, setMcpOpen] = useState(false);
  /** The small panel that is open: the dial for the time, or the window for the weather. They share one place. */
  const [dial, setDial] = useState<"time" | "weather" | null>(null);
  const toggleDial = useCallback((which: "time" | "weather") => setDial((v) => (v === which ? null : which)), []);
  /** The time shown in the menu. Empty until the visitor's clock is known. */
  const [clock, setClock] = useState("");

  const { report, picked } = useWeather();
  const weather = weatherKind();
  /** The card that offers the visitor's own weather. */
  const [askOpen, setAskOpen] = useState(false);
  const mayAsk = useRef<Promise<boolean> | null>(null);

  /** Scrolling here moves the walk. The linger below it does not. */
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lingerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(0);
  const lenisRef = useRef<Lenis | null>(null);
  const settleRef = useRef<ReturnType<typeof createScrollSettle> | null>(null);
  const captionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const routeRef = useRef<RouteBarHandle | null>(null);

  // Scroll drives the walk, the captions and the route marker together
  useEffect(() => {
    if (viewMode !== "scroll") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const walkRoom = () => Math.max(1, (trackRef.current?.offsetHeight ?? 0) - window.innerHeight);
    if (!reduced) {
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

    const update = () => {
      if (!trackRef.current) return;
      const room = walkRoom();
      const y = window.scrollY;
      const p = Math.max(0, Math.min(1, y / room));
      progressRef.current = p;
      const f = p * LAST;
      setActiveAct(Math.round(f));
      const linger = lingerRef.current?.offsetHeight ?? 0;
      const footer = y > room + linger + window.innerHeight * 0.12;
      setInFooter(footer);

      captionRefs.current.forEach((el, i) => {
        if (!el) return;
        const off = f - i;
        const show = footer ? 0 : 1 - Math.min(1, Math.max(0, (Math.abs(off) - SOLID) / 0.14));
        el.style.opacity = String(show);
        el.style.visibility = show > 0.02 ? "visible" : "hidden";
        el.style.transform = reduced ? "" : `translateY(${(-off * 90).toFixed(1)}px)`;
      });
      routeRef.current?.setProgress(p);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      cancelAnimationFrame(raf);
      settleRef.current?.destroy();
      settleRef.current = null;
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, [viewMode]);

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

  // The weather is offered once the visitor has had a moment to look at the world
  useEffect(() => {
    if (!landed) return;
    let gone = false;
    const id = window.setTimeout(async () => {
      const ask = await mayAsk.current;
      if (ask && !gone) setAskOpen(true);
      mayAsk.current = Promise.resolve(false);
    }, 2500);
    return () => {
      gone = true;
      window.clearTimeout(id);
    };
  }, [landed]);

  // Start the plain text version from its first line
  useEffect(() => {
    if (viewMode !== "agent") return;
    window.scrollTo({ top: 0 });
    // Coming back builds the 3D world again, so the loading screen does its part again too
    setSceneReady(false);
    setLanded(false);
  }, [viewMode]);

  // The page stays put while a panel is open
  const panelOpen = Boolean(activeStudy) || mcpOpen;
  useEffect(() => {
    if (!panelOpen) return;
    lenisRef.current?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      lenisRef.current?.start();
    };
  }, [panelOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMcpOpen((v) => !v);
        return;
      }
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing) return;
      if (e.key.toLowerCase() === "t") toggleDial("time");
      if (e.key.toLowerCase() === "w") toggleDial("weather");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleDial]);

  const closeDial = useCallback(() => setDial(null), []);
  const closeAsk = useCallback(() => setAskOpen(false), []);
  const onLanded = useCallback(() => setLanded(true), []);
  // Further down the page the bar is hidden behind the footer, so there is nothing to aim at
  const sunTarget = () => (inFooter ? null : (routeRef.current?.sun() ?? null));

  const jumpToAct = useCallback((i: number) => {
    setMobileMenuOpen(false);
    const track = trackRef.current;
    if (!track) return;
    const y = (i / LAST) * Math.max(1, track.offsetHeight - window.innerHeight);
    settleRef.current?.skip();
    if (lenisRef.current) lenisRef.current.scrollTo(y, { duration: 1.6 });
    else window.scrollTo({ top: y });
  }, []);

  const openStudy = useCallback((slug: CaseStudy["slug"]) => {
    setActiveStudy(PORTFOLIO.caseStudies.find((c) => c.slug === slug) ?? null);
  }, []);

  async function copyCli() {
    try {
      await navigator.clipboard.writeText(CLI);
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 1800);
    } catch {
      // Clipboard can be blocked; the command stays selectable
    }
  }

  if (viewMode === "agent") {
    return (
      <div className="min-h-screen bg-bark text-stencil">
        <AgentViewOverlay llmsTxt={llmsTxt} onExitAgentMode={() => setViewMode("scroll")} />
      </div>
    );
  }

  const lift = "transition-transform duration-150 group-hover:-translate-y-[3px]";
  const weatherName = picked || !report ? weather : `${report.name}, ${report.temperature}`;
  /** The two buttons that open the panels, in the menu and on phones beside it. */
  const dials = (
    <>
      <button
        type="button"
        onClick={() => toggleDial("time")}
        title="Change the time of day"
        aria-label={`Change the time of day, now ${clock}`}
        aria-expanded={dial === "time"}
        className={`group flex h-full items-center gap-2 px-2.5 text-[15px] font-medium leading-none tabular-nums hover:text-gold sm:pl-3.5 ${
          dial === "time" ? "text-gold" : ""
        }`}
      >
        {/* The sun or moon from the route bar */}
        <span aria-hidden="true" className={`pixel-art block h-[21px] w-[21px] bg-[image:var(--art-sun)] ${lift}`} />
        <span className="w-[42px] text-left max-[389px]:hidden">{clock}</span>
      </button>
      <button
        type="button"
        onClick={() => toggleDial("weather")}
        title="Change the weather"
        aria-label={`Change the weather, now ${weatherName}`}
        aria-expanded={dial === "weather"}
        className={`group flex h-full items-center gap-2 border-l border-[#4a3628] pl-2.5 pr-3 text-[15px] sm:pr-4 font-medium leading-none tabular-nums hover:text-gold ${
          dial === "weather" ? "text-gold" : ""
        }`}
      >
        <WeatherIcon menu kind={weather} className={lift} />
        {report && !picked && <span className="hidden lg:inline">{report.temperature}</span>}
      </button>
    </>
  );
  const navItem = "px-2.5 py-2 text-[15px] font-medium leading-none hover:text-gold min-[720px]:px-3.5";

  return (
    <div className="relative">
      <WorkbenchPreloader ready={sceneReady} sunTarget={sunTarget} onLanded={onLanded} />
      <MechScrollScene scrollProgressRef={progressRef} onReady={() => setSceneReady(true)} />

      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between p-4 transition-opacity duration-300 sm:px-8 sm:py-6 ${
          inFooter ? "opacity-0 [&_*]:!pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => jumpToAct(0)}
          className="plate plate-dark pointer-events-auto flex h-11 items-center px-4 font-display text-lg font-bold leading-none max-[359px]:px-2.5"
        >
          <span className="whitespace-nowrap pt-1">Saurav Chanda</span>
        </button>

        <nav aria-label="Primary" className="plate plate-dark pointer-events-auto hidden h-11 items-center pl-2 sm:flex">
          <button type="button" onClick={() => jumpToAct(1)} className={navItem}>
            Work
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
            title="Plain text version for AI agents"
            aria-label="Open the plain text version for AI agents"
            className="hidden px-3 py-2 hover:text-gold min-[720px]:block"
          >
            <Terminal className="h-4 w-4" />
          </button>
          <div className="ml-1 flex h-full border-l border-[#4a3628]">{dials}</div>
        </nav>

        <div className="plate plate-dark pointer-events-auto ml-auto mr-2 flex h-11 sm:hidden">{dials}</div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          className="plate plate-dark pointer-events-auto flex h-11 w-11 items-center justify-center sm:hidden"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {mobileMenuOpen && (
        <div className="plate plate-dark fixed inset-x-4 top-[68px] z-40 flex flex-col p-3 text-lg font-medium sm:hidden">
          {ACTS.map((act, i) => (
            <button key={act.id} type="button" onClick={() => jumpToAct(i)} className="px-3 py-2.5 text-left">
              {act.label}
            </button>
          ))}
          <Link href="/resume" className="px-3 py-2.5">
            Resume
          </Link>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setMcpOpen(true);
            }}
            className="px-3 py-2.5 text-left"
          >
            MCP server
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setViewMode("agent");
            }}
            className="px-3 py-2.5 text-left"
          >
            Plain text version
          </button>
        </div>
      )}

      {/* Captions sit in the open sky, top left, and move with the scroll */}
      <div className="pointer-events-none fixed inset-x-0 top-[84px] z-20 px-5 sm:top-[112px] sm:px-8">
        <div className="relative">
          {ACTS.map((act, i) => {
            const Heading = i === 0 ? "h1" : "h2";
            return (
              <div
                key={act.id}
                ref={(el) => {
                  captionRefs.current[i] = el;
                }}
                style={{ visibility: i === 0 ? "visible" : "hidden" }}
                className="absolute inset-x-0 top-0 text-(--caption) transition-colors duration-1000 will-change-transform"
              >
                <Heading
                  className={`caption-text headline ${
                    i === 0
                      ? "max-w-[13.5em] text-[34px] sm:text-[44px] lg:text-[clamp(38px,min(4.5vw,7.6vh),76px)]"
                      : "max-w-[13em] text-[34px] sm:text-[46px] lg:text-[clamp(38px,min(4.7vw,7.8vh),80px)]"
                  }`}
                >
                  {act.headline}
                </Heading>
                <p className="caption-text mt-3 max-w-[30em] text-[15px] font-medium leading-snug sm:mt-5 sm:text-lg">{act.text}</p>

                {act.studies && (
                  <div className="mt-4 flex flex-wrap gap-2.5 sm:mt-6">
                    {act.studies.map((s, k) => (
                      <button
                        key={s.slug}
                        type="button"
                        onClick={() => openStudy(s.slug)}
                        className={`plate pointer-events-auto px-5 py-3 text-[15px] font-semibold leading-none ${
                          k === 0 ? "plate-orange" : "plate-cream"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}

                {act.id === "mcp" && (
                  <div className="mt-4 flex max-w-full flex-wrap gap-2.5 sm:mt-6">
                    <button
                      type="button"
                      onClick={() => setMcpOpen(true)}
                      className="plate plate-orange pointer-events-auto px-5 py-3 text-[15px] font-semibold leading-none"
                    >
                      Try the tools live
                    </button>
                    <button
                      type="button"
                      onClick={copyCli}
                      className="plate plate-cream pointer-events-auto inline-flex items-center gap-2 px-5 py-3 text-[15px] font-semibold leading-none"
                    >
                      {copiedCli ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copiedCli ? "Copied" : "Copy the Claude command"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <RouteBar ref={routeRef} stops={ACTS} active={activeAct} hidden={inFooter} sunUp={landed} onJump={jumpToAct} onSun={() => toggleDial("time")} />
      <TimeDial open={dial === "time" && !inFooter && !panelOpen} onClose={closeDial} />
      <WeatherWindow open={dial === "weather" && !inFooter && !panelOpen} onClose={closeDial} />

      <WeatherAsk open={askOpen && !dial && !inFooter && !panelOpen && !mobileMenuOpen} onClose={closeAsk} />

      <main className="pointer-events-none relative z-10">
        <div ref={trackRef}>
          {ACTS.map((act) => (
            <section key={act.id} id={act.id} aria-label={act.label} style={{ height: `${act.heightVh}vh` }} />
          ))}
        </div>
        <div ref={lingerRef} aria-hidden="true" style={{ height: `${LINGER_VH}vh` }} />
      </main>

      <WorkbenchFooter
        onJumpToAct={jumpToAct}
        onInspectStudy={openStudy}
        onOpenMcp={() => setMcpOpen(true)}
        onOpenAgentView={() => setViewMode("agent")}
      />

      <PaperCaseStudyDrawer study={activeStudy} onClose={() => setActiveStudy(null)} />
      <PaperMcpDrawer open={mcpOpen} onClose={() => setMcpOpen(false)} />
    </div>
  );
}
