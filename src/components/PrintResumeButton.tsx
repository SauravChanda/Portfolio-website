"use client";

import { Printer } from "lucide-react";

export function PrintResumeButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 border border-zinc-900 bg-zinc-900 px-4 py-2 font-mono-code text-xs font-semibold text-white uppercase transition-colors hover:bg-[#dc2626] hover:border-[#dc2626] cursor-pointer"
    >
      <Printer className="h-3.5 w-3.5" />
      Print / Save PDF
    </button>
  );
}
