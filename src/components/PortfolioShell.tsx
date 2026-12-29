"use client";

import Lenis from "lenis";
import Link from "next/link";
import { Menu, Terminal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AboutDrawer, roomBesideAbout } from "@/components/AboutDrawer";
import { AgentsDrawer } from "@/components/AgentsDrawer";
import { AgentViewOverlay } from "@/components/AgentViewOverlay";
import { MechScrollScene } from "@/components/MechScrollScene";
import { PaperCaseStudyDrawer } from "@/components/PaperCaseStudyDrawer";
import { PaperMcpDrawer } from "@/components/PaperMcpDrawer";
import { HEADLINES, SceneHeadline, type Headline } from "@/components/SceneHeadline";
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
  headline: Headline;
  text: string;
  /** What the visitor can do in this scene. Clicking the scene does the same. */
  play: string;
  /** The button that opens a panel: a project, the agents or the MCP server. */
  more?: { opens: CaseStudy["slug"] | "agents" | "mcp"; label: string };
}

const ACTS: Act[] = [
  {
    id: "hero",
    label: "Start",
    heightVh: 160,
    headline: HEADLINES.hero,
    text: "I'm Saurav, co-founder of JboxAI and tech lead at Ymir.",
    play: "Send out an agent",
  },
  {
    id: "jboxai",
    label: "JboxAI",
    heightVh: 165,
    headline: HEADLINES.jboxai,
    text: "I co-founded it and built most of the platform. Hand it a brief and see what comes out.",
    play: "Hand it a brief",
    more: { opens: "jboxai", label: "How it works" },
  },
  {
    id: "agents",
    label: "Agents",
    heightVh: 165,
    headline: HEADLINES.agents,
    text: "I build the sandboxes, memory and guardrails that let them work side by side.",
    play: "Add an agent",
    more: { opens: "agents", label: "What I'm working on" },
  },
  {
    id: "map",
    label: "Robots",
    heightVh: 175,
    headline: HEADLINES.map,
    text: "At ATI Motors I built the map editor for autonomous vehicles. Add a stop, and a truck drives to it.",
    play: "Add a stop",
    more: { opens: "ati-motors", label: "Read about ATI Motors" },
  },
  {
    id: "mcp",
    label: "MCP",
    heightVh: 135,
    headline: HEADLINES.mcp,
    text: "This site is an MCP server. Connect your AI to ask about my work, or try it on this screen.",
    play: "Ask it something",
    more: { opens: "mcp", label: "Connect your AI" },
  },
];
const LAST = ACTS.length - 1;
/** Extra scrolling on the last stop, after the walk has ended and before the footer slides in. */
const LINGER_VH = 100;

export function PortfolioShell({ llmsTxt }: PortfolioShellProps) {
  const [sceneReady, setSceneReady] = useState(false);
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
  /** The small panel that is open: the dial for the time, or the window for the weather. They share one place. */
  const [dial, setDial] = useState<"time" | "weather" | null>(null);
  const toggleDial = useCallback((which: "time" | "weather") => setDial((v) => (v === which ? null : which)), []);
  /** The time shown in the menu. Empty until the visitor's clock is known. */
  const [clock, setClock] = useState("");

  const { report, picked } = useWeather();
  const weather = weatherKind();
  /** The card that offers the visitor's own weather. It stays away from the start, which is busy enough. */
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
        el.style.transform = reduced ? "" : `translateY(${Math.round(-off * 90)}px)`;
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

  // The page stays put while a panel is open
  const panelOpen = Boolean(activeStudy) || mcpOpen || agentsOpen || about !== null;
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
  // A click or tap anywhere else puts the small panel away. Scrolling on a phone, or dragging the sun out over the
  // edge, is not a tap
  useEffect(() => {
    if (!dial) return;
    let from: [number, number] | null = null;
    const down = (e: PointerEvent) => {
      const inside = e.target instanceof Element && e.target.closest(".time-panel, [data-dial]");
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
  const openAbout = useCallback(() => setAbout((v) => v ?? (inFooter ? "plain" : "going")), [inFooter]);
  const onMeet = useCallback((live: boolean) => setAbout((v) => (v === "going" ? (live ? "live" : "plain") : v)), []);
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

  const openMore = (what: NonNullable<Act["more"]>["opens"]) => {
    if (what === "agents") setAgentsOpen(true);
    else if (what === "mcp") setMcpOpen(true);
    else openStudy(what);
  };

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
        data-dial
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
        <span className="w-[42px] text-left max-[429px]:hidden">{clock}</span>
      </button>
      <button
        type="button"
        data-dial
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
  const captionButton = "plate pointer-events-auto px-5 py-3 text-[15px] font-semibold leading-none";
  const navItem = "px-2.5 py-2 text-[15px] font-medium leading-none hover:text-gold min-[720px]:px-3.5";

  return (
    <div className="relative">
      <WorkbenchPreloader ready={sceneReady} sunTarget={sunTarget} onLanded={onLanded} />
      <MechScrollScene
        scrollProgressRef={progressRef}
        onReady={(is) => {
          setLive(is);
          setSceneReady(true);
        }}
        playRef={playRef}
        onPilotClick={openAbout}
        meeting={meeting}
        room={roomBesideAbout}
        onMeet={onMeet}
      />

      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between p-4 transition-opacity duration-300 sm:px-8 sm:py-6 ${
          inFooter || meeting ? "opacity-0 [&_*]:!pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => jumpToAct(0)}
          className="plate plate-dark pointer-events-auto flex h-11 items-center px-4 font-title text-xl font-bold leading-none max-[359px]:px-2.5"
        >
          <span className="whitespace-nowrap pt-1">Saurav Chanda</span>
        </button>

        <nav aria-label="Primary" className="plate plate-dark pointer-events-auto hidden h-11 items-center pl-2 sm:flex">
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
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openAbout();
            }}
            className="px-3 py-2.5 text-left"
          >
            About me
          </button>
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
      <div className={`pointer-events-none fixed inset-x-0 top-[84px] z-20 px-5 transition-opacity duration-300 sm:top-[112px] sm:px-8 ${
          meeting ? "opacity-0 [&_*]:!pointer-events-none" : ""
        }`}>
        <div className="relative">
          {ACTS.map((act, i) => {
            return (
              <div
                key={act.id}
                ref={(el) => {
                  captionRefs.current[i] = el;
                }}
                style={{ visibility: i === 0 ? "visible" : "hidden" }}
                className="absolute inset-x-0 top-0 text-(--caption) transition-colors duration-1000 will-change-transform"
              >
                <SceneHeadline
                  headline={act.headline}
                  as={i === 0 ? "h1" : "h2"}
                />
                <p className="caption-text mt-3 max-w-[23em] text-balance text-[15px] font-medium leading-snug sm:mt-5 sm:text-lg">{act.text}</p>

                <div className="mt-4 flex max-w-full flex-wrap gap-2.5 sm:mt-6">
                  {act.more && (
                    <button type="button" onClick={() => openMore(act.more!.opens)} className={`plate-orange ${captionButton}`}>
                      {act.more.label}
                    </button>
                  )}
                  {live && (
                    <button type="button" onClick={() => playRef.current?.()} className={`${act.more ? "plate-cream" : "plate-orange"} ${captionButton}`}>
                      {act.play}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <RouteBar ref={routeRef} stops={ACTS} active={activeAct} hidden={inFooter || meeting} sunUp={landed} onJump={jumpToAct} onSun={() => toggleDial("time")} />
      <TimeDial open={dial === "time" && !inFooter && !panelOpen} onClose={closeDial} />
      <WeatherWindow open={dial === "weather" && !inFooter && !panelOpen} onClose={closeDial} />

      <WeatherAsk open={askOpen && activeAct > 0 && !dial && !inFooter && !panelOpen && !mobileMenuOpen} onClose={closeAsk} />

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
