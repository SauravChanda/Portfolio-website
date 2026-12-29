"use client";

import { ArrowUpRight, X } from "lucide-react";
import { useEffect } from "react";
import { PORTFOLIO, type CaseStudy } from "@/data/portfolio";

interface PaperCaseStudyDrawerProps {
  study: CaseStudy | null;
  onClose: () => void;
}

/** Stills from the walk. Specc has no scene of its own. */
const STILLS: Partial<Record<CaseStudy["slug"], string>> = {
  jboxai: "/stills/jboxai.webp",
  "dr-dropin": "/stills/cloud.webp",
  "ati-motors": "/stills/robots.webp",
};

const SECTION = "mt-10 border-t-2 border-[#dcc498] pt-6";
const HEADING = "font-display text-2xl font-bold leading-tight";

function Points({ items, tone }: { items: string[]; tone: string }) {
  return (
    <ul className="mt-4 space-y-3 text-base leading-relaxed">
      {items.map((t) => (
        <li key={t} className="flex gap-3.5">
          <span className={`mt-[9px] h-2 w-2 shrink-0 ${tone}`} />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function PaperCaseStudyDrawer({ study, onClose }: PaperCaseStudyDrawerProps) {
  useEffect(() => {
    if (!study) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [study, onClose]);

  if (!study) return null;
  const still = STILLS[study.slug];

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex justify-end bg-[#150d08]/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={study.title}
    >
      <div
        className="drawer-in relative h-full w-full max-w-[640px] overflow-y-auto border-l-4 border-verdigris bg-[#f8ebd0] text-ink"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          autoFocus
          className="plate absolute top-4 right-4 z-10 flex h-11 w-11 items-center justify-center"
        >
          <X className="h-5 w-5" />
        </button>

        {still ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={still} alt="" width={1280} height={560} className="block aspect-[16/7] w-full border-b-4 border-verdigris object-cover" />
        ) : (
          <div className="h-16" />
        )}

        <div className="px-5 pt-7 pb-14 sm:px-9">
          <h2 className="headline text-[44px] sm:text-[60px]">{study.title}</h2>
          <p className="mt-3 text-lg font-semibold leading-snug">{study.headlineMetric}</p>
          <p className="mt-1 text-base text-ink-soft">
            {study.role}, {study.period}
          </p>
          <p className="mt-6 text-[17px] leading-relaxed">{study.summary}</p>
          <a
            href={study.url}
            target="_blank"
            rel="noreferrer"
            className="plate plate-orange mt-6 inline-flex items-center gap-2 px-5 py-3 text-[15px] font-semibold leading-none"
          >
            Visit the live site
            <ArrowUpRight className="h-4 w-4" />
          </a>

          <section className={SECTION}>
            <h3 className={HEADING}>How it works</h3>
            <ol className="mt-5">
              {study.architecture.map((node, i) => (
                <li key={node.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < study.architecture.length - 1 && (
                    <span className="absolute top-9 bottom-0 left-[17px] w-0.5 bg-verdigris" />
                  )}
                  <span className="plate flex h-9 w-9 shrink-0 items-center justify-center font-display text-lg font-bold leading-none">
                    {i + 1}
                  </span>
                  <div>
                    <h4 className="pt-1 font-display text-xl font-bold leading-tight">{node.label}</h4>
                    <p className="mt-1.5 text-base leading-relaxed">{node.detail}</p>
                    <p className="mt-1.5 text-sm text-ink-soft">{node.tech.join(", ")}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={SECTION}>
            <h3 className={HEADING}>Tradeoffs</h3>
            <Points items={study.tradeoffs} tone="bg-tangerine" />
          </section>

          <section className={SECTION}>
            <h3 className={HEADING}>Results</h3>
            <Points items={study.outcomes} tone="bg-verdigris" />
          </section>

          {study.selectedBuilds && (
            <section className={SECTION}>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h3 className={HEADING}>Built with JboxAI</h3>
                <a
                  href={PORTFOLIO.profile.g2Url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[15px] font-medium underline underline-offset-4 hover:text-tangerine"
                >
                  4.6 out of 5 on G2
                </a>
              </div>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {study.selectedBuilds.map((b) => (
                  <a
                    key={b.name}
                    href={b.url}
                    target="_blank"
                    rel="noreferrer"
                    className="plate plate-cream flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <span>
                      <span className="block font-display text-lg font-bold leading-tight">{b.name}</span>
                      <span className="block text-sm text-ink-soft">{b.description}</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0" />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className={SECTION}>
            <h3 className={HEADING}>Stack</h3>
            <p className="mt-3 text-base leading-relaxed">{study.stack.join(", ")}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
