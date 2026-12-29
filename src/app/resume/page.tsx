import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrintResumeButton } from "@/components/PrintResumeButton";
import { PORTFOLIO } from "@/data/portfolio";

export const metadata: Metadata = {
  title: `${PORTFOLIO.profile.name} — Resume`,
  description: `ATS-friendly technical resume for ${PORTFOLIO.profile.name}, Co-Founder of JboxAI & Technical Lead at Ymir (Norway).`,
};

export default function ResumePage() {
  const { profile, availability, experience, stack } = PORTFOLIO;

  return (
    <div className="min-h-screen bg-zinc-100 py-8 text-zinc-900 print:bg-white print:py-0">
      {/* Screen-only toolbar */}
      <div className="mx-auto mb-6 flex max-w-4xl items-center justify-between px-4 print:hidden">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 font-mono-code text-xs font-medium text-zinc-700 hover:text-black"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sauravchanda.dev
        </Link>
        <div className="flex items-center gap-3">
          <a
            href="/llms.txt"
            className="font-mono-code text-xs text-zinc-600 underline underline-offset-4 hover:text-black"
          >
            /llms.txt
          </a>
          <PrintResumeButton />
        </div>
      </div>

      {/* ATS Clean Paper Sheet */}
      <article className="mx-auto max-w-4xl border border-zinc-300 bg-white p-8 shadow-sm sm:p-12 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        {/* Header */}
        <header className="border-b-2 border-zinc-900 pb-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-950 uppercase">
                {profile.name}
              </h1>
              <p className="mt-1 text-sm font-semibold text-zinc-700">{profile.title}</p>
            </div>
            <div className="text-left text-xs leading-relaxed text-zinc-700 sm:text-right">
              <p>
                {profile.email} · {profile.phone}
              </p>
              <p>
                sauravchanda.dev · github.com/SauravChanda · linkedin.com/in/saurav-chanda
              </p>
              <p className="font-medium text-zinc-900">
                Open to Relocation (Europe / Nordics & Japan) & Global Remote
              </p>
            </div>
          </div>
        </header>

        {/* Executive Summary */}
        <section className="mt-5">
          <h2 className="font-mono-code text-xs font-bold tracking-wider text-zinc-950 uppercase">
            Summary
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-800">{profile.bio}</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-700">
            <span className="font-semibold text-zinc-900">Target Roles:</span>{" "}
            {availability.targetRoles.join(" · ")} — {availability.visaSponsorship}
          </p>
        </section>

        {/* Core Technical Stack */}
        <section className="mt-5">
          <h2 className="border-b border-zinc-300 pb-1 font-mono-code text-xs font-bold tracking-wider text-zinc-950 uppercase">
            Technical Skills
          </h2>
          <div className="mt-2 space-y-1 text-xs text-zinc-800">
            {stack.map((cat) => (
              <p key={cat.id}>
                <span className="font-semibold text-zinc-950">{cat.label}:</span>{" "}
                {cat.items.map((i) => i.name).join(", ")}
              </p>
            ))}
          </div>
        </section>

        {/* Experience */}
        <section className="mt-5">
          <h2 className="border-b border-zinc-300 pb-1 font-mono-code text-xs font-bold tracking-wider text-zinc-950 uppercase">
            Experience & Flagship Ventures
          </h2>
          <div className="mt-3 space-y-4">
            {experience
              .filter((e) => e.id !== "assam-university")
              .map((exp) => (
                <div key={exp.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-zinc-950">
                      {exp.role} — <span className="font-semibold text-zinc-700">{exp.company}</span>
                    </h3>
                    <span className="font-mono-code text-[11px] text-zinc-600">
                      {exp.period} · {exp.location}
                    </span>
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-zinc-800">
                    {exp.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                  <p className="mt-1 font-mono-code text-[10px] text-zinc-600">
                    Stack: {exp.technologies.join(", ")}
                  </p>
                </div>
              ))}
          </div>
        </section>

        {/* Education & Live MCP */}
        <section className="mt-5 grid grid-cols-1 gap-4 border-t border-zinc-300 pt-4 sm:grid-cols-2">
          <div>
            <h2 className="font-mono-code text-xs font-bold tracking-wider text-zinc-950 uppercase">
              Education
            </h2>
            <p className="mt-1 text-xs font-semibold text-zinc-950">
              B.Tech in Computer Science & Engineering — Assam University
            </p>
            <p className="text-xs text-zinc-600">2015 – 2019</p>
          </div>
          <div>
            <h2 className="font-mono-code text-xs font-bold tracking-wider text-zinc-950 uppercase">
              Interactive AI Verification
            </h2>
            <p className="mt-1 text-xs text-zinc-800">
              Live Read-Only MCP Server:{" "}
              <span className="font-mono-code font-medium">https://sauravchanda.dev/api/mcp</span>
            </p>
            <p className="text-xs text-zinc-600">
              Machine-readable digest at sauravchanda.dev/llms.txt (Tools, Resources & Prompts).
            </p>
          </div>
        </section>
      </article>
    </div>
  );
}
