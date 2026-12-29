import { PORTFOLIO } from "@/data/portfolio";

export const MCP_SERVER_INFO = {
  name: "saurav-chanda-portfolio",
  version: PORTFOLIO.meta.version,
} as const;

export const MCP_CATALOG_SUMMARY = {
  tools: [
    { name: "get_profile", description: "Who Saurav is, what he does with AI agents today, highlights and links.", defaultArgs: {} },
    { name: "get_jbox_deep_dive", description: "How JboxAI turns a product brief into a working app: planning, data, code, hosting, and what people built with it.", defaultArgs: {} },
    { name: "get_availability", description: "What he does now, where he is based, and which roles he is open to talking about.", defaultArgs: {} },
    {
      name: "evaluate_role_fit",
      description: "Compares a role and its skills with his work, and names what is missing. A fixed matcher, no LLM.",
      defaultArgs: { roleTitle: "Staff AI Engineer", region: "Remote", requiredSkills: ["AI agents", "TypeScript", "Next.js", "PostgreSQL", "GCP"] },
    },
    { name: "get_case_study", description: "One project in detail: jboxai, dr-dropin, specc or ati-motors.", defaultArgs: { slug: "jboxai" } },
    { name: "list_experience", description: "Work history and education, optionally by area (all, ai, cloud, autonomy, europe, fullstack).", defaultArgs: { category: "all" } },
    { name: "get_tech_stack", description: "The technologies he works with, and where he used each of them.", defaultArgs: { domain: "all" } },
    { name: "get_engineering_notes", description: "Short notes on planning before code, MCP, and working with coding agents.", defaultArgs: {} },
    { name: "get_testimonials_and_contact", description: "What colleagues and JboxAI users say, and how to reach him.", defaultArgs: {} },
  ],
  resources: [
    { uri: "portfolio://llms-txt", name: "Everything on this site as text", mimeType: "text/markdown" },
    { uri: "portfolio://resume", name: "Resume as JSON", mimeType: "application/json" },
    { uri: "portfolio://jboxai-architecture", name: "How JboxAI works", mimeType: "text/markdown" },
  ],
  prompts: [
    {
      name: "evaluate_candidate_for_role",
      description: "An evidence-based assessment for a role, strengths and gaps both.",
      defaultArgs: { roleTitle: "Staff AI Engineer", region: "Remote" },
    },
    {
      name: "generate_technical_interview",
      description: "Interview questions based on systems he has built.",
      defaultArgs: { focusArea: "AI agents" },
    },
    {
      name: "summarize_for_my_team",
      description: "A one-page introduction to share with a team.",
      defaultArgs: { audience: "an engineering team" },
    },
  ],
} as const;
