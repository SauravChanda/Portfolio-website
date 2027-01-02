"use client";

import { ArrowLeft, Check, Copy, ExternalLink, Terminal } from "lucide-react";
import { useState } from "react";

interface AgentViewOverlayProps {
  llmsTxt: string;
  onExitAgentMode: () => void;
}

export function AgentViewOverlay({ llmsTxt, onExitAgentMode }: AgentViewOverlayProps) {
  const [copied, setCopied] = useState(false);
  const lines = llmsTxt.split("\n");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(llmsTxt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <main className="reads mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-4 border-verdigris-deep bg-[#1d130d]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-verdigris-deep bg-[#33221a] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-tangerine-lit" />
            <span className="font-title text-xl font-bold text-stencil">
              Plain text version (/llms.txt)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 plate plate-dark px-3.5 py-2.5 text-sm font-medium leading-none"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-mint" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy as Markdown
                </>
              )}
            </button>

            <a
              href="/llms.txt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 plate plate-dark px-3.5 py-2.5 text-sm font-medium leading-none"
            >
              Raw /llms.txt
              <ExternalLink className="h-3 w-3" />
            </a>

            <a
              href="/api/mcp"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 plate plate-dark px-3.5 py-2.5 text-sm font-medium leading-none"
            >
              /api/mcp manifest
              <ExternalLink className="h-3 w-3" />
            </a>

            <button
              type="button"
              onClick={onExitAgentMode}
              className="inline-flex items-center gap-1.5 plate plate-orange px-3.5 py-2.5 text-sm font-semibold leading-none"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to the walk
            </button>
          </div>
        </div>

        <div className="overflow-x-auto bg-[#150d08] p-4 sm:p-6">
          <div className="font-mono-code text-[13px] leading-relaxed">
            {lines.map((line, i) => (
              <div key={i} className="flex gap-4">
                <span className="w-8 shrink-0 select-none text-right text-[#8d7860]">
                  {i + 1}
                </span>
                <span
                  className={
                    line.startsWith("# ")
                      ? "font-bold text-gold"
                      : line.startsWith("## ")
                      ? "font-semibold text-tangerine-lit"
                      : line.startsWith("### ")
                      ? "font-semibold text-stencil"
                      : line.startsWith("> ")
                      ? "text-mint"
                      : "text-stencil-dim"
                  }
                >
                  {line || " "}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
