import type { CSSProperties } from "react";

/**
 * The headlines, in the pixel letters of globals.css: a thin italic that leads in, and a fat serif for
 * the words that count, two or three times its size.
 */

interface Line {
  /** A line break in here is only made in upright windows. */
  text: string;
  /** Font size as a share of the headline's width. It is rounded down to whole pixels per square. */
  size: number;
  /** The same in upright windows, if it differs. */
  phone?: number;
  /** And on a phone on its side, as a share of the dock's width. */
  flat?: number;
  /** There it goes on in the same line as the one before. */
  on?: boolean;
  loud?: boolean;
  /** Without tall letters a line leaves a gap above it, which this closes. */
  low?: boolean;
}

export interface Headline {
  lines: Line[];
  /** How wide it may be, in wide windows and in upright ones. */
  wide: string;
  phone: string;
}

export const HEADLINES = {
  hero: {
    lines: [
      { text: "I build", size: 0.14 },
      { text: "AI agents", size: 0.2087, loud: true, on: true },
      { text: "that build", size: 0.14 },
      { text: "software.", size: 0.2087, loud: true, on: true },
    ],
    wide: "min(37vw, 66vh, 700px)",
    phone: "38vh",
  },
  jboxai: {
    lines: [
      { text: "JboxAI turns a\nproduct brief into a", size: 0.0844, phone: 0.12 },
      { text: "working app.", size: 0.1437, loud: true },
    ],
    wide: "min(42vw, 78vh, 840px)",
    phone: "54vh",
  },
  agents: {
    lines: [
      { text: "One coding agent is easy.", size: 0.1156, phone: 0.13 },
      { text: "I work on running", size: 0.1156, phone: 0.13 },
      { text: "many.", size: 0.32, loud: true, low: true, flat: 0.172 },
    ],
    wide: "min(30vw, 53vh, 600px)",
    phone: "39vh",
  },
  specc: {
    lines: [
      { text: "Two apps, connected", size: 0.1212 },
      { text: "without code.", size: 0.1612, loud: true },
    ],
    wide: "min(36vw, 66vh, 720px)",
    phone: "47vh",
  },
  clinic: {
    lines: [
      { text: "Need a doctor?", size: 0.1412 },
      { text: "Drop in.", size: 0.255, loud: true, flat: 0.206 },
    ],
    wide: "min(33vw, 60vh, 660px)",
    phone: "43vh",
  },
  map: {
    lines: [
      { text: "Before agents, I built for", size: 0.1212 },
      { text: "robots.", size: 0.2824, loud: true, flat: 0.206 },
    ],
    wide: "min(34vw, 60vh, 680px)",
    phone: "44vh",
  },
  mcp: {
    lines: [
      { text: "Rather not read?", size: 0.115 },
      { text: "Send your AI.", size: 0.1437, loud: true },
    ],
    wide: "min(42vw, 78vh, 840px)",
    phone: "54vh",
  },
} satisfies Record<string, Headline>;

export function SceneHeadline({ headline, as: Heading }: { headline: Headline; as: "h1" | "h2" }) {
  return (
    <Heading className="lockup" style={{ "--wide": headline.wide, "--phone": headline.phone } as CSSProperties}>
      {headline.lines.map((l) => (
        <span key={l.text} className={`${l.loud ? (l.low ? "loud -mt-[0.17em]" : "loud") : "quiet"} ${l.on ? "goes-on" : ""}`} style={{ "--size-wide": l.size, "--size-phone": l.phone ?? l.size, "--size-flat": l.flat ?? (l.loud ? 0.1372 : 0.0858) } as CSSProperties}>
          {l.text.split("\n").map((part, i) => (
            <span key={part}>
              {i > 0 && <br className="fold" />}
              {part}{" "}
            </span>
          ))}
        </span>
      ))}
    </Heading>
  );
}
