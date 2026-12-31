/** What each scene says, in two lines. The size of the letters goes by the longest of them, see .scene-title in globals.css. */
export const HEADLINES = {
  hero: ["I build AI agents", "that build software."],
  jboxai: ["JboxAI turns a product", "brief into a working app."],
  agents: ["One coding agent is easy.", "I work on running many."],
  specc: ["Two apps, connected", "without code."],
  clinic: ["Need a doctor?", "Drop in."],
  map: ["Before agents,", "I built for robots."],
  mcp: ["Rather not read?", "Send your AI."],
} as const;

export type Headline = (typeof HEADLINES)[keyof typeof HEADLINES];

export function SceneHeadline({ headline, as: Heading }: { headline: Headline; as: "h1" | "h2" }) {
  return (
    <Heading className="scene-title">
      {headline[0]} <br />
      {headline[1]}
    </Heading>
  );
}
