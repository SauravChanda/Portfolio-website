"use client";

import { TipCorner } from "@/components/DidYouKnow";
import { VoiceButton } from "@/components/VoiceButton";
import type { Show } from "@/data/tips";
import Link from "next/link";
import type { ReactNode } from "react";
import { SpiderStampIcon } from "@/components/SpiderStampIcon";
import { PORTFOLIO, type CaseStudy } from "@/data/portfolio";

interface WorkbenchFooterProps {
  onJumpToAct: (actIndex: number) => void;
  onInspectStudy: (slug: CaseStudy["slug"]) => void;
  onOpenAbout: () => void;
  onOpenAgents: () => void;
  onOpenMcp: () => void;
  onOpenAgentView: () => void;
  onShow: (what: Show) => void;
}

const LINK = "text-left underline-offset-4 hover:text-gold hover:underline";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-title text-xl font-bold text-stencil">{title}</h3>
      <div className="mt-3 flex flex-col items-start gap-2.5 text-base text-stencil-dim">{children}</div>
    </div>
  );
}

/** Edge of the land where the walk ends: how far down it reaches at each step, and a shaded lip under it. Drawn in squares, like the scene. */
const EDGE = [9, 9, 10, 11, 11, 10, 9, 8, 8, 7, 7, 8, 9, 11, 12, 13, 13, 12, 12, 10, 9, 9, 8, 7, 6, 6, 7, 8, 10, 10, 11, 12, 11, 11, 9, 8, 8, 7, 8, 9, 10, 12, 13, 14, 13, 12, 10, 10, 9, 8, 7, 7, 8, 8, 9, 11, 11, 12, 10, 9];
const LIP = [2, 3, 3, 2, 3, 4, 3, 3, 2, 2, 3, 3, 4, 3, 3, 2, 3, 3, 2, 3];
const edge = (extra: (i: number) => number) => `M0 0${EDGE.map((y, i) => `V${y + extra(i)}h1`).join("")}V0Z`;

export function WorkbenchFooter({
  onJumpToAct,
  onInspectStudy,
  onOpenAbout,
  onOpenAgents,
  onOpenMcp,
  onOpenAgentView,
  onShow,
}: WorkbenchFooterProps) {
  const { profile, meta } = PORTFOLIO;
  const ext = { target: "_blank", rel: "noreferrer", className: LINK } as const;

  return (
    <footer className="relative z-20 bg-bark text-stencil">
      <svg
        viewBox={`0 0 ${EDGE.length} 18`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="bank absolute inset-x-0 -top-px h-10 w-full sm:h-20"
        aria-hidden="true"
      >
        <path d={edge((i) => LIP[i % LIP.length])} className="fill-(--bank-shade) [[data-ground=snow]_&]:fill-(--snowbank-shade)" />
        <path d={edge(() => 0)} className="fill-(--bank) [[data-ground=snow]_&]:fill-(--snowbank)" />
      </svg>

      <div className="px-5 pt-24 pb-10 sm:px-8 sm:pt-36">
        <h2 className="headline text-[36px] leading-[0.9] whitespace-nowrap min-[420px]:text-[48px] min-[680px]:text-[round(down,12vw,24px)] text-stencil">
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
            Building something with AI agents? I'd like to hear about it.
          </p>
          <SpiderStampIcon scale={2} className="-my-10 ml-auto hidden md:block" />
        </div>

        <TipCorner onShow={onShow} />

        <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 border-t-2 border-verdigris-deep pt-9 md:grid-cols-4">
          <Column title="Work">
            <button type="button" className={LINK} onClick={onOpenAgents}>
              AI agents
            </button>
            <button type="button" className={LINK} onClick={() => onInspectStudy("jboxai")}>
              JboxAI
            </button>
            <button type="button" className={LINK} onClick={() => onInspectStudy("dr-dropin")}>
              Dr.Dropin
            </button>
            <button type="button" className={LINK} onClick={() => onInspectStudy("specc")}>
              Specc
            </button>
            <button type="button" className={LINK} onClick={() => onInspectStudy("ati-motors")}>
              ATI Motors
            </button>
          </Column>
          <Column title="This site">
            <button type="button" className={LINK} onClick={() => onJumpToAct(0)}>
              Back to the start
            </button>
            <Link href="/resume" className={LINK}>
              Resume
            </Link>
          </Column>
          <Column title="For AI agents">
            <button type="button" className={LINK} onClick={onOpenMcp}>
              Ask your AI about me
            </button>
            <a href="/api/mcp" {...ext}>
              MCP server
            </a>
            <a href="/llms.txt" {...ext}>
              llms.txt
            </a>
            <button type="button" className={LINK} onClick={onOpenAgentView}>
              Plain text version
            </button>
          </Column>
          <Column title="Saurav">
            <button type="button" className={LINK} onClick={onOpenAbout}>
              About me
            </button>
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

        <div className="mt-12 flex items-center gap-3">
          <VoiceButton line="end" className="h-11 w-11" />
          <p className="text-sm text-[#a08b71]">© {meta.updatedAt} Saurav Chanda. Thanks for walking with me.</p>
        </div>
      </div>
    </footer>
  );
}
