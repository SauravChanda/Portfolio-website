"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { PORTFOLIO, type CaseStudy } from "@/data/portfolio";

interface AgentsDrawerProps {
  open: boolean;
  onClose: () => void;
  onInspectStudy: (slug: CaseStudy["slug"]) => void;
}

/** What I do with AI agents today, from the stop with the containers. */
export function AgentsDrawer({ open, onClose, onInspectStudy }: AgentsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const { now, profile } = PORTFOLIO;

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex justify-end bg-[#150d08]/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={now.title}
    >
      <div
        className="reads drawer-in relative h-full w-full max-w-[640px] overflow-y-auto border-l-4 border-verdigris bg-[#f8ebd0] text-ink"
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/stills/agents.webp" alt="" width={1280} height={560} className="block aspect-[16/7] w-full flat:hidden border-b-4 border-verdigris object-cover" />

        <div className="px-5 pt-7 pb-14 sm:px-9">
          <h2 className="headline text-[48px] sm:text-[72px] flat:!text-[48px]">{now.title}</h2>
          <p className="mt-4 text-xl font-semibold leading-snug">{now.intro}</p>
          <dl className="mt-8 border-t-2 border-[#dcc498]">
            {now.topics.map((t) => (
              <div key={t.name} className="border-b-2 border-[#dcc498] py-5">
                <dt className="font-display text-2xl font-bold leading-tight">{t.name}</dt>
                <dd className="mt-1.5 text-[17px] leading-relaxed">{t.text}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-7 flex flex-wrap gap-2.5">
            <button type="button" onClick={() => onInspectStudy("jboxai")} className="plate plate-orange px-5 py-3 text-[15px] font-semibold leading-none">
              See JboxAI
            </button>
            <a href={`mailto:${profile.email}`} className="plate plate-cream px-5 py-3 text-[15px] font-semibold leading-none">
              Talk to me about agents
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
