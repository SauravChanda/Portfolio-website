import { PORTFOLIO } from "@/data/portfolio";

export const MCP_SERVER_INFO = {
  name: "saurav-chanda-portfolio",
  version: PORTFOLIO.meta.version,
} as const;

export const MCP_CATALOG_SUMMARY = {
  tools: [
    {
      name: "get_profile",
      description:
        "Returns Saurav Chanda's executive summary, Co-Founder (JboxAI) & Technical Lead positioning, headline impact metrics, and verified links.",
      defaultArgs: {},
    },
    {
      name: "get_jbox_deep_dive",
      description:
        "Architectural deep dive into JboxAI (jboxai.com): flow-first AI agent orchestration, schema/RLS planning, Next.js + Supabase codegen, GitHub export, 4.6/5 G2 rating, and shipped apps.",
      defaultArgs: {},
    },
    {
      name: "get_availability_and_relocation",
      description:
        "Returns target regions (Europe / Nordics & Japan + Global Remote), 5+ years working with Norwegian engineering teams, visa sponsorship readiness, and target roles.",
      defaultArgs: {},
    },
    {
      name: "evaluate_role_fit",
      description:
        "Deterministic ($0 LLM cost) structured fit assessment matching a role title, region, and required skills against Saurav's verified career evidence and honest gaps.",
      defaultArgs: {
        roleTitle: "Staff AI Engineer",
        region: "Norway / Europe",
        requiredSkills: ["AI Agents", "TypeScript", "Next.js", "PostgreSQL", "GCP"],
      },
    },
    {
      name: "get_case_study",
      description:
        "Detailed system architecture case study (problem, solution, pipeline nodes, tradeoffs, outcomes) for jboxai, dr-dropin, specc, or ati-motors.",
      defaultArgs: { slug: "dr-dropin" },
    },
    {
      name: "list_experience",
      description:
        "Complete career timeline and education, optionally filtered by domain (all, ai, cloud, autonomy, europe, fullstack).",
      defaultArgs: { category: "all" },
    },
    {
      name: "get_tech_stack",
      description:
        "Production technology stack grouped by domain (ai_agents, frontend, backend, cloud_devops, data) with the exact projects where each was proven.",
      defaultArgs: { domain: "all" },
    },
    {
      name: "get_engineering_notes",
      description:
        "Engineering field notes on flow-first agent planning, zero-cost MCP architecture, and leading teams with coding agents.",
      defaultArgs: {},
    },
    {
      name: "get_testimonials_and_contact",
      description:
        "Verified endorsements from Ymir colleagues, founders, and JboxAI builders (Norway, UK, Global) plus direct contact details.",
      defaultArgs: {},
    },
  ],
  resources: [
    {
      uri: "portfolio://llms-txt",
      name: "Portfolio llms.txt Digest",
      mimeType: "text/markdown",
    },
    {
      uri: "portfolio://resume",
      name: "Structured JSON Resume",
      mimeType: "application/json",
    },
    {
      uri: "portfolio://jboxai-architecture",
      name: "JboxAI Systems Architecture Brief",
      mimeType: "text/markdown",
    },
  ],
  prompts: [
    {
      name: "evaluate_candidate_for_role",
      description:
        "Guides an AI assistant to inspect Saurav's profile, architecture case studies, and role fit to produce an evidence-based hiring memo.",
      defaultArgs: {
        roleTitle: "Staff AI Engineer",
        region: "Europe (Norway / Germany / Netherlands)",
      },
    },
    {
      name: "generate_technical_interview",
      description:
        "Produces deep system-design and AI-agent interview questions anchored in JboxAI, Dr.Dropin GCP optimization, and ATI Motors.",
      defaultArgs: {
        focusArea: "AI Agent Orchestration & Production Cloud Systems",
      },
    },
    {
      name: "europe_japan_relocation_brief",
      description:
        "Summarizes Saurav's international track record (5+ yrs with Norwegian teams, autonomous vehicle & AI systems) for a European or Japanese hiring manager.",
      defaultArgs: {
        targetCountry: "Norway",
      },
    },
  ],
} as const;
