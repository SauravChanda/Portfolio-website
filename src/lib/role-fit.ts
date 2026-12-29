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
  alignmentLevel: "Strong Fit" | "High Fit" | "Partial Fit";
  scorePercent: number;
  runtimeCost: "$0 (Deterministic structured matcher — no LLM call)";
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
    keywords: ["ai", "agent", "agents", "llm", "mcp", "genai", "orchestration", "prompt"],
    label: "AI Agents & LLM Orchestration",
    evidence:
      "Co-Founder & core builder of JboxAI (flow-first AI app builder, 4.6/5 G2), Google Gemini AI workflow assistant in Specc, and live MCP server on sauravchanda.dev.",
  },
  {
    keywords: ["gemini", "openai", "claude", "anthropic"],
    label: "Applied LLM Integration",
    evidence:
      "Shipped production Google Gemini AI integration at Specc and multi-step LLM generation pipelines at JboxAI.",
  },
  {
    keywords: ["next", "nextjs", "next.js", "react", "frontend", "ui", "tailwind", "shadcn"],
    label: "React / Next.js & Modern Frontend",
    evidence:
      "Production React & Next.js across JboxAI, Tidli (Ymir), Specc visual flow builder, and ATI Motors.",
  },
  {
    keywords: ["typescript", "ts", "javascript", "js"],
    label: "TypeScript / JavaScript",
    evidence:
      "Primary language across JboxAI, Tidli (React + NestJS), and MCP/Next.js full-stack architectures.",
  },
  {
    keywords: ["node", "nodejs", "nest", "nestjs", "express", "backend", "api", "fullstack", "full-stack"],
    label: "Node.js / NestJS / Full-Stack Architecture",
    evidence:
      "Technical Lead on Tidli (React + NestJS + Postgres), Express fleet APIs at ATI Motors, and full-stack orchestration at JboxAI.",
  },
  {
    keywords: ["postgres", "postgresql", "supabase", "sql", "mysql", "database", "rls"],
    label: "PostgreSQL / Supabase / Relational Data",
    evidence:
      "Automated Supabase Postgres + Auth + RLS provisioning at JboxAI; PostgreSQL on Tidli; MySQL on Dr.Dropin and Specc.",
  },
  {
    keywords: ["gcp", "google cloud", "cloud run", "aws", "cloud", "docker", "devops", "ci/cd", "github actions"],
    label: "Cloud Infrastructure, Docker & Cost Optimization",
    evidence:
      "Cut Dr.Dropin server costs by 75% migrating to GCP Cloud Run; built Docker & GitHub Actions CI/CD pipelines across GCP and AWS.",
  },
  {
    keywords: ["hipaa", "gdpr", "security", "compliance", "healthcare"],
    label: "Compliance & Healthcare Systems",
    evidence:
      "Technical Lead on Dr.Dropin Healthcare (Norway) — HIPAA-compliant patient/clinician platform.",
  },
  {
    keywords: ["laravel", "php", "vue", "vuejs", "vue.js"],
    label: "Laravel / PHP / Vue.js",
    evidence:
      "Shipped production platforms with Laravel, PHP, and Vue.js at Dr.Dropin and Specc (Ymir).",
  },
  {
    keywords: ["python", "fastapi", "django", "flask"],
    label: "Python Web & AI Services",
    evidence: "Experience with Python, FastAPI, Django, and Flask for backend and AI services.",
  },
  {
    keywords: ["robotics", "autonomous", "canvas", "mapping", "mobility", "fleet"],
    label: "Autonomous Vehicles & Spatial Mapping",
    evidence:
      "Built Map Creator software (HTML5 Canvas) and real-time fleet UIs for autonomous vehicles at ATI Motors.",
  },
  {
    keywords: ["lead", "staff", "principal", "founding", "architect", "cto", "0->1", "0-1", "ownership"],
    label: "Technical Leadership & 0→1 Ownership",
    evidence:
      "Co-Founder & core builder of JboxAI plus 5+ years as Technical Lead across three Ymir products (Tidli, Specc, Dr.Dropin).",
  },
];

export function evaluateRoleFit(input: RoleFitInput): RoleFitResult {
  const roleTitle = input.roleTitle.trim() || "Senior AI / Full-Stack Engineer";
  const region = input.region?.trim() || "Europe / Global";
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
      if (entry.keywords.some((k) => lower.includes(k) || k.includes(lower))) {
        if (!matchedMap.has(entry.label)) {
          matchedMap.set(entry.label, { skill: entry.label, evidence: entry.evidence });
        }
      }
    }
  }

  for (const req of explicitlyRequested) {
    const lower = req.toLowerCase();
    const hit = SKILL_INDEX.some((entry) =>
      entry.keywords.some((k) => lower.includes(k) || k.includes(lower))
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
      : Math.min(68 + matchedSkills.length * 6, 96);

  const scorePercent = Math.max(35, Math.min(97, baseScore));
  const alignmentLevel: RoleFitResult["alignmentLevel"] =
    scorePercent >= 82 ? "Strong Fit" : scorePercent >= 65 ? "High Fit" : "Partial Fit";

  const combinedLower = `${roleTitle} ${region} ${rawTerms.join(" ")}`.toLowerCase();

  const recommendedCaseStudies: RoleFitResult["recommendedCaseStudies"] = [
    {
      slug: "jboxai",
      title: "JboxAI (Co-Founder)",
      whyRelevant:
        "Demonstrates 0→1 AI agent orchestration, flow-first planning, structured outputs, and production Next.js + Supabase architecture.",
      headlineMetric: "4.6 / 5 on G2",
    },
  ];

  if (/cloud|gcp|aws|scale|cost|health|hipaa|europe|norway|nordic|lead|staff|backend/.test(combinedLower)) {
    recommendedCaseStudies.push({
      slug: "dr-dropin",
      title: "Dr.Dropin Healthcare (Norway)",
      whyRelevant:
        "Proves European healthcare production ownership, HIPAA compliance, and measurable cloud cost engineering.",
      headlineMetric: "75% GCP server cost reduction",
    });
  }

  if (/japan|tokyo|robot|autonom|mobility|canvas|map|fleet/.test(combinedLower)) {
    recommendedCaseStudies.push({
      slug: "ati-motors",
      title: "ATI Motors Autonomy Suite",
      whyRelevant:
        "Direct experience building spatial Map Creator and fleet management UIs for autonomous vehicles.",
      headlineMetric: "Autonomous vehicle mapping & fleet ops",
    });
  }

  if (recommendedCaseStudies.length < 3 || /gemini|api|no-code|integration|workflow/.test(combinedLower)) {
    recommendedCaseStudies.push({
      slug: "specc",
      title: "Specc Platform (Norway)",
      whyRelevant:
        "Visual no-code API builder with production Google Gemini AI workflow assistance for a Norwegian team.",
      headlineMetric: "Visual CRUD + Gemini AI",
    });
  }

  let regionAlignment =
    "Open to international relocation (Europe / Japan) and global remote collaboration; 5+ years operating directly with Norwegian engineering teams.";
  if (/norway|nordic|europe|eu|germany|berlin|netherlands|amsterdam|uk|london|sweden|denmark/.test(region.toLowerCase())) {
    regionAlignment =
      "High Europe/Nordics cultural alignment: 5+ years shipping directly with Norwegian product teams at Ymir (Tidli, Specc, Dr.Dropin) plus UK/Norwegian builder feedback on JboxAI. Open to visa sponsorship & relocation.";
  } else if (/japan|tokyo|osaka/.test(region.toLowerCase())) {
    regionAlignment =
      "Strong Japan match: actively targeting relocation to Japan for English-speaking AI, SaaS, or mobility/robotics engineering teams — uniquely combining AI agent systems (JboxAI) with autonomous vehicle software (ATI Motors).";
  }

  const honestSummary =
    gaps.length > 0
      ? `Strong verified foundation in ${matchedSkills
          .slice(0, 3)
          .map((m) => m.skill)
          .join(", ")}. Note: ${gaps.join(", ")} ${
          gaps.length === 1 ? "is" : "are"
        } not listed as primary production expertise on Saurav's portfolio — worth discussing ramp-up or depth directly.`
      : `Directly aligned with Saurav's verified production track record across ${matchedSkills
          .slice(0, 4)
          .map((m) => m.skill)
          .join(", ")}, backed by 0→1 AI founder ownership and 5+ years leading European engineering delivery.`;

  return {
    roleTitle,
    region,
    alignmentLevel,
    scorePercent,
    runtimeCost: "$0 (Deterministic structured matcher — no LLM call)",
    matchedSkills,
    unverifiedOrGapSkills: gaps,
    recommendedCaseStudies: recommendedCaseStudies.slice(0, 3),
    regionAlignment,
    honestSummary,
  };
}
