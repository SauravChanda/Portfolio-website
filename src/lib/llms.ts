import { PORTFOLIO } from "@/data/portfolio";

export function generateLlmsTxt(baseUrl: string = PORTFOLIO.meta.siteUrl): string {
  const { profile, availability, metrics, caseStudies, experience, stack, notes, testimonials } =
    PORTFOLIO;

  const lines: string[] = [
    `# ${profile.name} — ${profile.title}`,
    "",
    `> ${profile.tagline}`,
    "",
    `- Website: ${baseUrl}`,
    `- Live MCP Server (Streamable HTTP, Read-Only, $0 runtime cost): ${baseUrl}/api/mcp`,
    `- Printable ATS Resume: ${baseUrl}/resume`,
    `- LinkedIn: ${profile.linkedin}`,
    `- GitHub: ${profile.github}`,
    `- Email: ${profile.email}`,
    `- Flagship AI Venture: ${profile.jboxUrl} (Co-Founder · 4.6/5 on G2)`,
    "",
    "## Availability & Relocation",
    `- Status: ${availability.status}`,
    `- Current Role: ${availability.currentEmployment}`,
    `- Visa Sponsorship: ${availability.visaSponsorship}`,
    `- Target Roles: ${availability.targetRoles.join(" | ")}`,
    ...availability.targetRegions.map(
      (r) => `- ${r.region} (${r.markets.join(", ")}): ${r.advantage}`
    ),
    "",
    "## Verified Impact Metrics",
    ...metrics.map((m) => `- **${m.value}** — ${m.label}: ${m.detail}`),
    "",
    "## Flagship System Architecture Case Studies",
    ...caseStudies.flatMap((cs) => [
      `### ${cs.index}. ${cs.title} — ${cs.subtitle}`,
      `- Role: ${cs.role} (${cs.period}) | Region: ${cs.region} | URL: ${cs.url}`,
      `- Headline Impact: ${cs.headlineMetric}`,
      `- Summary: ${cs.summary}`,
      `- Problem: ${cs.problem}`,
      `- Architecture & Solution: ${cs.solution}`,
      `- Pipeline: ${cs.architecture.map((n) => `${n.step} ${n.label} (${n.role})`).join(" -> ")}`,
      `- Stack: ${cs.stack.join(", ")}`,
      `- Outcomes: ${cs.outcomes.join(" | ")}`,
      "",
    ]),
    "## Career Experience & Education",
    ...experience.flatMap((exp) => [
      `### ${exp.period} — ${exp.role} @ ${exp.company} (${exp.location})`,
      ...exp.bullets.map((b) => `- ${b}`),
      `- Stack: ${exp.technologies.join(", ")}`,
      "",
    ]),
    "## Production Tech Stack",
    ...stack.map(
      (cat) =>
        `- **${cat.label}:** ${cat.items.map((i) => `${i.name} (${i.provenIn})`).join(", ")}`
    ),
    "",
    "## AI Agent Engineering Field Notes",
    ...notes.map((n) => `- [${n.number}] **${n.title}** — ${n.summary}`),
    "",
    "## Endorsements & Builder Feedback",
    ...testimonials.map(
      (t) => `- "${t.quote}" — ${t.name}, ${t.role} (${t.location})`
    ),
    "",
    "## Connecting via MCP",
    `Add "${baseUrl}/api/mcp" as a remote Streamable HTTP MCP server in Claude Desktop, Cursor, Antigravity, or Claude Code to invoke tools (get_profile, get_jbox_deep_dive, list_experience, get_case_study, get_tech_stack, get_availability_and_relocation, evaluate_role_fit, get_engineering_notes, get_testimonials_and_contact), read resources, or load interview prompts.`,
  ];

  return lines.join("\n");
}

export function generateJboxArchitectureMarkdown(): string {
  const jbox = PORTFOLIO.caseStudies[0];
  return [
    `# JboxAI — Flow-First AI Product Builder Architecture`,
    "",
    `Role: ${jbox.role}`,
    `Public URL: ${jbox.url} | G2 Rating: 4.6 / 5`,
    "",
    "## Problem",
    jbox.problem,
    "",
    "## Architectural Approach",
    jbox.solution,
    "",
    "## 5-Stage System Pipeline",
    ...jbox.architecture.map(
      (node) =>
        `### ${node.step}. ${node.label} — ${node.role}\n- Technologies: ${node.tech.join(", ")}\n- Detail: ${node.detail}\n`
    ),
    "## Key Tradeoffs",
    ...jbox.tradeoffs.map((t) => `- ${t}`),
    "",
    "## Outcomes & Live Shipped Apps",
    ...jbox.outcomes.map((o) => `- ${o}`),
    ...(jbox.selectedBuilds ?? []).map((b) => `- ${b.name} (${b.url}) — ${b.description}`),
  ].join("\n");
}
