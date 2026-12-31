import { PORTFOLIO } from "@/data/portfolio";

export interface RoleFitInput {
  roleTitle: string;
  region?: string;
  requiredSkills?: string[];
  focusAreas?: string[];
}

export interface RoleFitResult {
  roleTitle: string;
  region: string;
  alignmentLevel: "Strong fit" | "Good fit" | "Partial fit" | "Not a match";
  scorePercent: number;
  runtimeCost: "None: a fixed matcher, no LLM call";
  matchedSkills: { skill: string; evidence: string }[];
  unverifiedOrGapSkills: string[];
  recommendedCaseStudies: {
    slug: string;
    title: string;
    whyRelevant: string;
    headlineMetric: string;
  }[];
  regionAlignment: string;
  honestSummary: string;
}

const SKILL_INDEX: { keywords: string[]; label: string; evidence: string }[] = [
  {
    keywords: ["ai", "agent", "agents", "llm", "mcp", "genai", "orchestration", "prompt", "harness", "sandbox", "memory", "guardrail"],
    label: "AI agents",
    evidence: "Co-founded JboxAI and built most of its platform. Works on agent harnesses, memory, guardrails and infrastructure for many sandboxed coding agents.",
  },
  {
    keywords: ["gemini", "openai", "claude", "anthropic"],
    label: "LLMs in products",
    evidence: "Multi-step generation at JboxAI, and Google Gemini suggestions in Specc.",
  },
  {
    keywords: ["next", "nextjs", "next.js", "react", "frontend", "ui", "tailwind", "shadcn"],
    label: "React and Next.js",
    evidence: "JboxAI, Tidli, Specc and ATI Motors.",
  },
  {
    keywords: ["typescript", "ts", "javascript", "js"],
    label: "TypeScript",
    evidence: "Main language at JboxAI and on Tidli.",
  },
  {
    keywords: ["node", "nodejs", "nest", "nestjs", "express", "backend", "api", "fullstack", "full-stack"],
    label: "Backend and APIs",
    evidence: "NestJS on Tidli, Express at ATI Motors, and the JboxAI platform.",
  },
  {
    keywords: ["postgres", "postgresql", "supabase", "sql", "mysql", "database", "rls"],
    label: "PostgreSQL and Supabase",
    evidence: "Every JboxAI project gets its own database and access rules. PostgreSQL on Tidli, MySQL on Dr.Dropin and Specc.",
  },
  {
    keywords: ["gcp", "google cloud", "cloud run", "aws", "cloud", "docker", "devops", "ci/cd", "github actions"],
    label: "Cloud and Docker",
    evidence: "Moved Dr.Dropin to Google Cloud Run, with Docker and GitHub Actions on GCP and AWS.",
  },
  {
    keywords: ["security", "privacy", "healthcare"],
    label: "Healthcare and patient data",
    evidence: "Tech lead on Dr.Dropin, a Norwegian healthcare booking and video consultation platform.",
  },
  {
    keywords: ["laravel", "php", "vue", "vuejs", "vue.js"],
    label: "Laravel, PHP and Vue.js",
    evidence: "Dr.Dropin and Specc.",
  },
  {
    keywords: ["python", "fastapi", "django", "flask"],
    label: "Python",
    evidence: "AI and backend services with FastAPI, Django and Flask.",
  },
  {
    keywords: ["robotics", "autonomous", "canvas", "mapping", "mobility", "fleet"],
    label: "Autonomous vehicles",
    evidence: "Built the map editor and live fleet screens at ATI Motors.",
  },
  {
    keywords: ["lead", "staff", "principal", "founding", "architect", "cto", "0->1", "0-1", "ownership"],
    label: "Technical leadership",
    evidence: "Co-founder of JboxAI, and tech lead of three products at Ymir since 2021.",
  },
];

/** Whole words, or longer parts of words: "agents" must not count as "ts", nor "in" as "mapping". */
function matches(term: string, keyword: string): boolean {
  if (term === keyword || term.split(/[\s,/&()+-]+/).includes(keyword)) return true;
  return (keyword.length > 3 && term.includes(keyword)) || (term.length > 3 && keyword.includes(term));
}

export function evaluateRoleFit(input: RoleFitInput): RoleFitResult {
  const roleTitle = input.roleTitle.trim() || "Senior AI Engineer";
  const region = input.region?.trim() || "Anywhere";
  const rawTerms = [
    ...(input.requiredSkills ?? []),
    ...(input.focusAreas ?? []),
    ...roleTitle.split(/[\s,/&+-]+/),
  ]
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const matchedMap = new Map<string, { skill: string; evidence: string }>();
  const explicitlyRequested = (input.requiredSkills ?? []).map((s) => s.trim()).filter(Boolean);
  const gaps: string[] = [];

  for (const term of rawTerms) {
    const lower = term.toLowerCase();
    for (const entry of SKILL_INDEX) {
      if (entry.keywords.some((k) => matches(lower, k))) {
        if (!matchedMap.has(entry.label)) {
          matchedMap.set(entry.label, { skill: entry.label, evidence: entry.evidence });
        }
      }
    }
  }

  for (const req of explicitlyRequested) {
    const lower = req.toLowerCase();
    const hit = SKILL_INDEX.some((entry) =>
      entry.keywords.some((k) => matches(lower, k))
    );
    if (!hit) {
      gaps.push(req);
    }
  }

  const matchedSkills = Array.from(matchedMap.values());
  const requestedCount = Math.max(explicitlyRequested.length, 3);
  const matchedExplicitCount = explicitlyRequested.length - gaps.length;

  const baseScore =
    explicitlyRequested.length > 0
      ? Math.round((matchedExplicitCount / requestedCount) * 78) + Math.min(matchedSkills.length * 4, 20)
      : matchedSkills.length === 0
        ? 0
        : Math.min(50 + matchedSkills.length * 12, 96);

  const scorePercent = Math.max(0, Math.min(97, baseScore));
  const alignmentLevel: RoleFitResult["alignmentLevel"] =
    scorePercent >= 82 ? "Strong fit" : scorePercent >= 60 ? "Good fit" : scorePercent >= 30 ? "Partial fit" : "Not a match";

  const combinedLower = `${roleTitle} ${region} ${rawTerms.join(" ")}`.toLowerCase();

  const recommendedCaseStudies: RoleFitResult["recommendedCaseStudies"] = [
    {
      slug: "jboxai",
      title: "JboxAI",
      whyRelevant: "Agents that plan a product and then build it, from the first line of code to hosting.",
      headlineMetric: "From product brief to working app",
    },
  ];

  if (/cloud|gcp|aws|scale|cost|health|europe|norway|nordic|lead|staff|backend/.test(combinedLower)) {
    recommendedCaseStudies.push({
      slug: "dr-dropin",
      title: "Dr.Dropin",
      whyRelevant: "Led a healthcare platform in production, with patient data and traffic that comes in waves.",
      headlineMetric: "Healthcare booking on Cloud Run",
    });
  }

  if (/robot|autonom|mobility|canvas|map|fleet/.test(combinedLower)) {
    recommendedCaseStudies.push({
      slug: "ati-motors",
      title: "ATI Motors",
      whyRelevant: "Software that vehicles on a factory floor depend on.",
      headlineMetric: "Map editor for autonomous vehicles",
    });
  }

  if (recommendedCaseStudies.length < 3 || /gemini|api|no-code|integration|workflow/.test(combinedLower)) {
    recommendedCaseStudies.push({
      slug: "specc",
      title: "Specc",
      whyRelevant: "An LLM feature in production that suggests and leaves the decision to a person.",
      headlineMetric: "API integrations without code",
    });
  }

  const regionAlignment = /norway|nordic|europe|eu|germany|berlin|netherlands|amsterdam|uk|london|sweden|denmark/.test(region.toLowerCase())
    ? "Has worked with Norwegian product teams since 2021. Based in India, and open to relocating for the right role."
    : PORTFOLIO.availability.location;

  const strongest = matchedSkills
    .slice(0, 4)
    .map((m) => m.skill)
    .join(", ");
  const honestSummary =
    matchedSkills.length === 0
      ? "Nothing on this site points to that kind of work."
      : gaps.length > 0
      ? `Has shipped work in ${strongest}. Not shown on this site: ${gaps.join(", ")}. Worth asking him about.`
      : `Has shipped work in ${strongest}.`;

  return {
    roleTitle,
    region,
    alignmentLevel,
    scorePercent,
    runtimeCost: "None: a fixed matcher, no LLM call",
    matchedSkills,
    unverifiedOrGapSkills: gaps,
    recommendedCaseStudies: recommendedCaseStudies.slice(0, 3),
    regionAlignment,
    honestSummary,
  };
}
