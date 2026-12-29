import { PORTFOLIO } from "@/data/portfolio";

export function generateLlmsTxt(baseUrl: string = PORTFOLIO.meta.siteUrl): string {
  const { profile, now, availability, highlights, caseStudies, experience, stack, notes, testimonials } = PORTFOLIO;

  const lines: string[] = [
    `# ${profile.name}, ${profile.title}`,
    "",
    `> ${profile.tagline}`,
    "",
    profile.bio,
    "",
    `- Website: ${baseUrl}`,
    `- Resume: ${baseUrl}/resume`,
    `- MCP server (read-only): ${baseUrl}/api/mcp`,
    `- Email: ${profile.email}`,
    `- LinkedIn: ${profile.linkedin}`,
    `- GitHub: ${profile.github}`,
    "",
    `## ${now.title}`,
    now.intro,
    ...now.topics.map((t) => `- **${t.name}:** ${t.text}`),
    "",
    "## Highlights",
    ...highlights.map((h) => `- **${h.title}:** ${h.detail}`),
    "",
    "## Work in detail",
    ...caseStudies.flatMap((cs) => [
      `### ${cs.title}: ${cs.subtitle}`,
      `${[cs.role, cs.period].filter(Boolean).join(", ")}. ${cs.url}`,
      "",
      cs.summary,
      `- Problem: ${cs.problem}`,
      `- Approach: ${cs.solution}`,
      `- How it works: ${cs.architecture.map((n) => n.label).join(" > ")}`,
      ...cs.outcomes.map((o) => `- Result: ${o}`),
      `- Stack: ${cs.stack.join(", ")}`,
      "",
    ]),
    "## Experience and education",
    ...experience.flatMap((exp) => [
      `### ${exp.role}${exp.id === "assam-university" ? "" : `, ${exp.company}`} (${exp.period})`,
      ...(exp.id === "assam-university" ? [`- ${exp.company}`] : exp.bullets.map((b) => `- ${b}`)),
      "",
    ]),
    "## Stack",
    ...stack.map((cat) => `- **${cat.label}:** ${cat.items.map((i) => `${i.name} (${i.provenIn})`).join(", ")}`),
    "",
    "## Notes",
    ...notes.map((n) => `- **${n.title}:** ${n.summary}`),
    "",
    "## What people say",
    ...testimonials.map((t) => `- "${t.quote}" ${t.name}, ${t.role}`),
    "",
    "## Working together",
    `- ${availability.status}`,
    `- Now: ${availability.current}`,
    `- ${availability.location}`,
    "",
    "## Ask with your own AI",
    `Add "${baseUrl}/api/mcp" as a remote (Streamable HTTP) MCP server in Claude, Cursor or any other client.`,
  ];

  return lines.join("\n");
}

export function generateJboxArchitectureMarkdown(): string {
  const jbox = PORTFOLIO.caseStudies[0];
  return [
    `# JboxAI: ${jbox.subtitle}`,
    "",
    `${jbox.role}. ${jbox.url}`,
    "",
    jbox.summary,
    "",
    "## Problem",
    jbox.problem,
    "",
    "## Approach",
    jbox.solution,
    "",
    "## How it works",
    ...jbox.architecture.map((node) => `${Number(node.step)}. **${node.label}:** ${node.detail} (${node.tech.join(", ")})`),
    "",
    "## Decisions",
    ...jbox.tradeoffs.map((t) => `- ${t}`),
    "",
    "## Results",
    ...jbox.outcomes.map((o) => `- ${o}`),
    ...(jbox.selectedBuilds ?? []).map((b) => `- ${b.name}, ${b.description}: ${b.url}`),
  ].join("\n");
}
