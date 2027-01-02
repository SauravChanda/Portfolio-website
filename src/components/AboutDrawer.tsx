"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect } from "react";
import { phoneLayout } from "@/lib/phone";
import { PORTFOLIO, type CaseStudy } from "@/data/portfolio";

/** Wide windows get the details at the side, narrow ones a sheet at the bottom. The rest is for the pilot himself. */
const SIDE = 600;
const SHEET = 0.56;
const WIDE = 1024;
/** The share of the width that they get on a phone on its side. */
const FLAT = 0.58;

/** The part of the window that stays free, for the camera to put him in. */
export function roomBesideAbout(vw: number, vh: number) {
  // On its side a phone has no height for a sheet, but plenty of room beside him
  if (phoneLayout(vw, vh) === "flat") return { x: -FLAT, y: 0, w: 1 - FLAT, h: 1 };
  if (vw >= WIDE) return { x: -SIDE / vw, y: 0, w: (vw - SIDE) / vw, h: 1 };
  // On a low, wide phone there is no room above a sheet worth having, so it gets a little more
  const h = Math.max(1 - SHEET, Math.min(0.6, 250 / vh));
  return { x: 0, y: 0.95 - h, w: 1, h };
}

interface AboutDrawerProps {
  open: boolean;
  /** The camera is looking at the pilot, so leave him in view. Otherwise a picture of him goes on top. */
  live: boolean;
  onClose: () => void;
  onOpenAgents: () => void;
  onInspectStudy: (slug: CaseStudy["slug"]) => void;
}

const SECTION = "mt-10 border-t-2 border-[#dcc498] pt-6";
const HEADING = "font-display text-2xl font-bold leading-tight";
const LINK = "underline decoration-2 underline-offset-4 hover:text-tangerine";

/** Opened by clicking the pilot. */
export function AboutDrawer({ open, live, onClose, onOpenAgents, onInspectStudy }: AboutDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const { about, profile, testimonials } = PORTFOLIO;
  const word = testimonials.find((t) => t.id === "rahul")!;
  const ext = { target: "_blank", rel: "noreferrer" } as const;

  return (
    <div
      data-lenis-prevent
      className={`fixed inset-0 z-50 flex ${live ? "items-end justify-end" : "justify-end bg-[#150d08]/45"}`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="About me"
    >
      <div
        className={`reads relative overflow-y-auto border-verdigris bg-[#f8ebd0] text-ink ${
          live ? "about-live" : "drawer-in h-full w-full max-w-[640px] border-l-4"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          autoFocus
          className={`plate z-10 flex h-11 w-11 items-center justify-center ${live ? "sticky top-4 float-right mt-4 mr-4" : "absolute top-4 right-4"}`}
        >
          <X className="h-5 w-5" />
        </button>
        {!live && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/stills/pilot.webp"
            alt="Saurav in his cab, waving"
            width={1280}
            height={560}
            className="block aspect-[16/7] w-full flat:hidden border-b-4 border-verdigris object-cover"
          />
        )}

        <div className="px-5 pt-7 pb-14 sm:px-9">
          <h2 className="headline text-[48px] sm:text-[72px] flat:!text-[48px]">{about.title}</h2>
          {about.intro.map((p, i) => (
            <p key={p} className={i === 0 ? "mt-4 text-xl font-semibold leading-snug" : "mt-4 text-[17px] leading-relaxed"}>
              {p}
            </p>
          ))}
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 text-[15px] font-medium">
            <button type="button" onClick={onOpenAgents} className="plate plate-orange px-5 py-3 font-semibold leading-none">
              What I&apos;m working on
            </button>
            <a href={profile.linkedin} {...ext} className={LINK}>
              LinkedIn
            </a>
            <a href={profile.github} {...ext} className={LINK}>
              GitHub
            </a>
            <Link href="/resume" className={LINK}>
              Resume
            </Link>
          </div>

          <section className={SECTION}>
            <h3 className={HEADING}>The road so far</h3>
            <ol className="mt-5">
              {about.road.map((stop, i) => (
                <li key={stop.when} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < about.road.length - 1 && <span className="absolute top-5 -bottom-1 left-[7px] w-0.5 bg-verdigris" />}
                  <span className={`relative mt-1.5 h-4 w-4 shrink-0 ${i === 0 ? "bg-tangerine" : "bg-verdigris"}`} />
                  <div>
                    <p className="text-sm text-ink-soft">{stop.when}</p>
                    <h4 className="font-title text-xl font-bold leading-tight">{stop.what}</h4>
                    <p className="mt-0.5 text-base leading-relaxed">{stop.text}</p>
                    {"study" in stop && (
                      <button type="button" onClick={() => onInspectStudy(stop.study)} className={`mt-1.5 text-[15px] font-medium ${LINK}`}>
                        Read more
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={SECTION}>
            <h3 className={HEADING}>How I work</h3>
            <ul className="mt-4 space-y-3 text-base leading-relaxed">
              {about.habits.map((t) => (
                <li key={t} className="flex gap-3.5">
                  <span className="mt-[9px] h-2 w-2 shrink-0 bg-tangerine" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </section>

          <figure className={SECTION}>
            <blockquote className="font-display text-2xl font-bold leading-snug">&ldquo;{word.short}&rdquo;</blockquote>
            <figcaption className="mt-2 text-sm text-ink-soft">
              {word.name}, {word.role}
            </figcaption>
          </figure>

          <section className={SECTION}>
            <p className="text-[17px] leading-relaxed">{about.next}</p>
            <a href={`mailto:${profile.email}`} className="plate plate-orange mt-5 inline-block px-5 py-3 text-[15px] font-semibold leading-none">
              Email me
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}
