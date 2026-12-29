"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { SpiderStampIcon } from "@/components/SpiderStampIcon";
import { PORTFOLIO, type CaseStudy } from "@/data/portfolio";

interface WorkbenchFooterProps {
  onJumpToAct: (actIndex: number) => void;
  onInspectStudy: (slug: CaseStudy["slug"]) => void;
  onOpenMcp: () => void;
  onOpenAgentView: () => void;
}

const LINK = "text-left underline-offset-4 hover:text-gold hover:underline";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-display text-xl font-bold text-stencil">{title}</h3>
      <div className="mt-3 flex flex-col items-start gap-2.5 text-base text-stencil-dim">{children}</div>
    </div>
  );
}

/** Snowbank where the walk meets the dark ground: a ridge line split into lit and shaded facets. */
const RIDGE = [30, 46, 34, 58, 40, 50, 28, 44, 62, 42, 36, 54, 32, 48, 38, 60, 34];
const STEP = 1600 / (RIDGE.length - 1);

export function WorkbenchFooter({
  onJumpToAct,
  onInspectStudy,
  onOpenMcp,
  onOpenAgentView,
}: WorkbenchFooterProps) {
  const { profile, meta } = PORTFOLIO;
  const ext = { target: "_blank", rel: "noreferrer", className: LINK } as const;

  return (
    <footer className="relative z-20 bg-bark text-stencil">
      <svg
        viewBox="0 0 1600 70"
        preserveAspectRatio="none"
        className="absolute inset-x-0 -top-px h-10 w-full sm:h-20"
        aria-hidden="true"
      >
        {RIDGE.slice(0, -1).map((y, i) => {
          const x0 = i * STEP;
          const x1 = x0 + STEP * 1.004;
          const y1 = RIDGE[i + 1];
          const mid = x0 + STEP * 0.42;
          return (
            <g key={i}>
              <polygon points={`${x0},0 ${x1},0 ${mid},${Math.min(y, y1) * 0.7}`} fill="var(--bank-1)" />
              <polygon points={`${x0},0 ${mid},${Math.min(y, y1) * 0.7} ${x0},${y}`} fill="var(--bank-2)" />
              <polygon points={`${x0},${y} ${mid},${Math.min(y, y1) * 0.7} ${x1},${y1}`} fill="var(--bank-3)" />
              <polygon points={`${mid},${Math.min(y, y1) * 0.7} ${x1},0 ${x1},${y1}`} fill="var(--bank-4)" />
            </g>
          );
        })}
      </svg>

      <div className="px-5 pt-24 pb-10 sm:px-8 sm:pt-36">
        <h2 className="headline -ml-[0.04em] text-[14.1vw] leading-[0.8] font-[800] whitespace-nowrap text-stencil">
          Saurav Chanda
        </h2>

        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 sm:mt-14">
          <a
            href={`mailto:${profile.email}`}
            className="plate plate-orange px-6 py-4 text-lg font-semibold leading-none"
          >
            Email me
          </a>
          <p className="max-w-[36em] text-base leading-snug text-stencil-dim sm:text-lg">
            Open to international roles, relocating or remote.
          </p>
          <SpiderStampIcon scale={2} className="-my-10 ml-auto hidden md:block" />
        </div>

        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-10 border-t-2 border-verdigris-deep pt-9 md:grid-cols-4">
          <Column title="Work">
            <button type="button" className={LINK} onClick={() => onInspectStudy("jboxai")}>
              JboxAI
            </button>
            <button type="button" className={LINK} onClick={() => onInspectStudy("dr-dropin")}>
              Dr.Dropin
            </button>
            <button type="button" className={LINK} onClick={() => onInspectStudy("specc")}>
              Specc platform
            </button>
            <button type="button" className={LINK} onClick={() => onInspectStudy("ati-motors")}>
              ATI Motors
            </button>
          </Column>
          <Column title="The walk">
            <button type="button" className={LINK} onClick={() => onJumpToAct(0)}>
              Back to the start
            </button>
            <button type="button" className={LINK} onClick={() => onJumpToAct(1)}>
              JboxAI workbench
            </button>
            <button type="button" className={LINK} onClick={() => onJumpToAct(3)}>
              Steer the spider
            </button>
            <Link href="/resume" className={LINK}>
              Resume
            </Link>
          </Column>
          <Column title="For AI agents">
            <button type="button" className={LINK} onClick={onOpenMcp}>
              Live MCP console
            </button>
            <a href="/api/mcp" {...ext}>
              /api/mcp manifest
            </a>
            <a href="/llms.txt" {...ext}>
              /llms.txt digest
            </a>
            <button type="button" className={LINK} onClick={onOpenAgentView}>
              Plain text version
            </button>
          </Column>
          <Column title="Elsewhere">
            <a href={profile.linkedin} {...ext}>
              LinkedIn
            </a>
            <a href={profile.github} {...ext}>
              GitHub
            </a>
            <a href={profile.jboxUrl} {...ext}>
              jboxai.com
            </a>
          </Column>
        </div>

        <p className="mt-12 text-sm text-[#a08b71]">© {meta.updatedAt} Saurav Chanda. Thanks for scrolling.</p>
      </div>
    </footer>
  );
}
