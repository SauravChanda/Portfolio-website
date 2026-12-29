import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { PORTFOLIO } from "@/data/portfolio";
import { generateJboxArchitectureMarkdown, generateLlmsTxt } from "@/lib/llms";
import { MCP_CATALOG_SUMMARY, MCP_SERVER_INFO } from "@/lib/mcp-catalog";
import { evaluateRoleFit } from "@/lib/role-fit";

export { MCP_CATALOG_SUMMARY, MCP_SERVER_INFO };

function jsonResult(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function createPortfolioMcpServer(baseUrl: string = PORTFOLIO.meta.siteUrl): McpServer {
  const server = new McpServer(MCP_SERVER_INFO, {
    instructions:
      "Read-only portfolio MCP server for Saurav Chanda — Co-Founder of JboxAI and Technical Lead at Ymir (Norway). Use these tools to inspect his AI agent architecture work, European/Norwegian engineering track record, cloud cost optimization, autonomous vehicle experience, availability for Europe/Japan relocation, and structured role fit.",
  });

  // ── TOOLS ──────────────────────────────────────────────────────────────────

  server.registerTool(
    "get_profile",
    {
      title: "Get Saurav Chanda Profile",
      description:
        "Returns Saurav Chanda's executive summary, Co-Founder (JboxAI) & Technical Lead positioning, key impact metrics, and verified links.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () =>
      jsonResult({
        ...PORTFOLIO.profile,
        metrics: PORTFOLIO.metrics,
        endpoints: {
          website: baseUrl,
          mcp: `${baseUrl}/api/mcp`,
          llmsTxt: `${baseUrl}/llms.txt`,
          printableResume: `${baseUrl}/resume`,
        },
      })
  );

  server.registerTool(
    "get_jbox_deep_dive",
    {
      title: "Get JboxAI Co-Founder Architecture Deep Dive",
      description:
        "Detailed architectural breakdown of JboxAI (jboxai.com), which Saurav co-founded and built most of the technical platform for — including flow-first agent orchestration, schema/RLS planning, Next.js + Supabase codegen, GitHub export, 4.6/5 G2 rating, and live customer apps.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      const jbox = PORTFOLIO.caseStudies[0];
      const jboxTestimonials = PORTFOLIO.testimonials.filter((t) => t.group === "jbox-builder");
      return jsonResult({
        ...jbox,
        g2Rating: "4.6 / 5",
        g2Url: PORTFOLIO.profile.g2Url,
        teamContext:
          "3-person founding team (Saurav Chanda Co-Founder & core technical builder, Jacques Louw Co-Founder, Pawan Pyakurel Full-Stack Engineer). Currently paused on fundraising.",
        builderFeedback: jboxTestimonials,
      });
    }
  );

  server.registerTool(
    "get_availability_and_relocation",
    {
      title: "Get Availability & Relocation Preferences",
      description:
        "Returns Saurav's current employment status (Technical Lead at Ymir/Tidli, Norway), target roles, visa sponsorship readiness, and why he is strongly aligned with Europe (Norway/Nordics/EU) and Japan.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => jsonResult(PORTFOLIO.availability)
  );

  server.registerTool(
    "evaluate_role_fit",
    {
      title: "Evaluate Role Fit (Deterministic, $0 Cost)",
      description:
        "Matches a target role title, region (e.g. Norway, Germany, Netherlands, UK, Japan, Remote), and optional required skills against Saurav's verified production evidence — transparently flagging any unverified or gap skills.",
      inputSchema: {
        roleTitle: z
          .string()
          .min(2)
          .max(120)
          .describe("Target role title, e.g. 'Staff AI Engineer' or 'Founding Full-Stack Engineer'"),
        region: z
          .string()
          .max(80)
          .optional()
          .describe("Target region or country, e.g. 'Norway', 'Berlin, Germany', 'Tokyo, Japan', 'Remote'"),
        requiredSkills: z
          .array(z.string().max(60))
          .max(20)
          .optional()
          .describe("List of key technical skills or domains required for the role"),
        focusAreas: z
          .array(z.string().max(60))
          .max(10)
          .optional()
          .describe("Optional problem domains like 'AI Agents', 'Cloud Cost', 'HIPAA', 'Robotics'"),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => jsonResult(evaluateRoleFit(args))
  );

  server.registerTool(
    "get_case_study",
    {
      title: "Get System Architecture Case Study",
      description:
        "Returns a complete architectural case study (problem, solution, pipeline nodes, engineering tradeoffs, measurable outcomes) for one of Saurav's flagship systems.",
      inputSchema: {
        slug: z
          .enum(["jboxai", "dr-dropin", "specc", "ati-motors"])
          .describe("Project slug: 'jboxai', 'dr-dropin', 'specc', or 'ati-motors'"),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ slug }) => {
      const study = PORTFOLIO.caseStudies.find((c) => c.slug === slug);
      return jsonResult(study ?? { error: `Unknown case study: ${slug}` });
    }
  );

  server.registerTool(
    "list_experience",
    {
      title: "List Career Experience & Education",
      description:
        "Returns Saurav Chanda's chronological work history and B.Tech CSE education, optionally filtered by domain category.",
      inputSchema: {
        category: z
          .enum(["all", "ai", "cloud", "autonomy", "europe", "fullstack"])
          .optional()
          .default("all")
          .describe("Filter experience entries by category"),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ category }) => {
      const items =
        !category || category === "all"
          ? PORTFOLIO.experience
          : PORTFOLIO.experience.filter((e) => e.category.includes(category));
      return jsonResult({
        filter: category ?? "all",
        count: items.length,
        experience: items,
      });
    }
  );

  server.registerTool(
    "get_tech_stack",
    {
      title: "Get Production Tech Stack",
      description:
        "Returns Saurav's production technology stack grouped by domain with the specific projects where each technology was shipped.",
      inputSchema: {
        domain: z
          .enum(["all", "ai_agents", "frontend", "backend", "cloud_devops", "data"])
          .optional()
          .default("all")
          .describe("Optional stack domain filter"),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ domain }) => {
      const categories =
        !domain || domain === "all"
          ? PORTFOLIO.stack
          : PORTFOLIO.stack.filter((s) => s.id === domain);
      return jsonResult({ domain: domain ?? "all", categories });
    }
  );

  server.registerTool(
    "get_engineering_notes",
    {
      title: "Get AI Agent Engineering Field Notes",
      description:
        "Returns Saurav's written engineering notes on flow-first agent planning, zero-cost MCP architecture, and leading teams with coding agents.",
      inputSchema: {
        slug: z
          .string()
          .optional()
          .describe(
            "Optional note slug: 'flow-first-agent-planning', 'zero-cost-agentic-interfaces-mcp', or 'shipping-with-coding-agents-as-tech-lead'"
          ),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ slug }) => {
      if (slug) {
        const note = PORTFOLIO.notes.find((n) => n.slug === slug);
        return jsonResult(note ?? { error: `Unknown note slug: ${slug}` });
      }
      return jsonResult({ count: PORTFOLIO.notes.length, notes: PORTFOLIO.notes });
    }
  );

  server.registerTool(
    "get_testimonials_and_contact",
    {
      title: "Get Verified Testimonials & Contact Channels",
      description:
        "Returns peer/founder endorsements (Ymir, Soululu) and JboxAI builder testimonials (Norway, UK, Global), plus direct contact channels.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () =>
      jsonResult({
        contact: {
          email: PORTFOLIO.profile.email,
          phone: PORTFOLIO.profile.phone,
          linkedin: PORTFOLIO.profile.linkedin,
          github: PORTFOLIO.profile.github,
          website: baseUrl,
          printableResume: `${baseUrl}/resume`,
        },
        testimonials: PORTFOLIO.testimonials,
      })
  );

  // ── RESOURCES ──────────────────────────────────────────────────────────────

  server.registerResource(
    "llms-txt",
    "portfolio://llms-txt",
    {
      title: "Saurav Chanda Portfolio Digest (llms.txt)",
      description: "Complete machine-readable Markdown overview of Saurav Chanda's career, JboxAI, and architecture work.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: generateLlmsTxt(baseUrl),
        },
      ],
    })
  );

  server.registerResource(
    "structured-resume",
    "portfolio://resume",
    {
      title: "Saurav Chanda Structured JSON Resume",
      description: "Clean JSON resume covering profile, relocation preferences, experience, case studies, stack, and education.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            {
              profile: PORTFOLIO.profile,
              availability: PORTFOLIO.availability,
              metrics: PORTFOLIO.metrics,
              experience: PORTFOLIO.experience,
              stack: PORTFOLIO.stack,
            },
            null,
            2
          ),
        },
      ],
    })
  );

  server.registerResource(
    "jboxai-architecture",
    "portfolio://jboxai-architecture",
    {
      title: "JboxAI Systems Architecture Overview",
      description: "Flow-first AI product builder architecture brief covering the 5-stage pipeline and key tradeoffs.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: generateJboxArchitectureMarkdown(),
        },
      ],
    })
  );

  // ── PROMPTS ────────────────────────────────────────────────────────────────

  server.registerPrompt(
    "evaluate_candidate_for_role",
    {
      title: "Evaluate Saurav Chanda for an Open Role",
      description:
        "Generates an evidence-backed hiring assessment by querying Saurav's profile, architecture case studies, and deterministic role-fit tool.",
      argsSchema: {
        roleTitle: z.string().describe("Open role title"),
        region: z.string().optional().describe("Hiring region (e.g. Norway, Germany, Netherlands, Japan, Remote)"),
        keyRequirements: z.string().optional().describe("Comma-separated key technical requirements"),
      },
    },
    async ({ roleTitle, region, keyRequirements }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Evaluate Saurav Chanda for the role "${roleTitle}"${
              region ? ` in ${region}` : ""
            }.${
              keyRequirements ? ` Key requirements: ${keyRequirements}.` : ""
            }\n\nUse the MCP tools get_profile, get_jbox_deep_dive, get_availability_and_relocation, and evaluate_role_fit. Produce a concise, objective hiring memo covering: (1) verified strengths with concrete metrics, (2) architectural & AI agent maturity, (3) international/relocation alignment, and (4) honest gaps or areas to probe in an interview.`,
          },
        },
      ],
    })
  );

  server.registerPrompt(
    "generate_technical_interview",
    {
      title: "Generate Tailored Technical Interview Questions",
      description:
        "Creates Staff/Senior system-design and AI-agent interview prompts grounded in Saurav's actual shipped systems.",
      argsSchema: {
        focusArea: z
          .string()
          .optional()
          .describe("Interview focus area (e.g. AI Agents, Cloud & DevOps, Full-Stack Architecture)"),
      },
    },
    async ({ focusArea }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Call get_jbox_deep_dive and get_case_study (for dr-dropin and ati-motors), then craft 5 rigorous Staff-level technical interview questions${
              focusArea ? ` focused on ${focusArea}` : ""
            } grounded in Saurav Chanda's real architecture decisions (flow-first AI agent orchestration, Postgres/RLS codegen, 75% GCP Cloud Run migration under HIPAA, and autonomous vehicle Canvas mapping). Include what a strong Staff-level answer should cover.`,
          },
        },
      ],
    })
  );

  server.registerPrompt(
    "europe_japan_relocation_brief",
    {
      title: "Europe / Japan Relocation & International Fit Brief",
      description:
        "Summarizes Saurav's cross-border collaboration track record (5+ yrs Norwegian teams, EU/UK builders, robotics/AI) for an international hiring manager.",
      argsSchema: {
        targetCountry: z
          .string()
          .optional()
          .describe("Target country or market (e.g. Norway, Germany, Netherlands, UK, Japan)"),
      },
    },
    async ({ targetCountry }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Call get_profile, get_availability_and_relocation, list_experience, and get_testimonials_and_contact. Write a crisp 1-page hiring-manager brief explaining why Saurav Chanda is a low-risk, high-impact international hire for a team in ${
              targetCountry || "Europe or Japan"
            }, citing his 5+ years delivering with Norwegian teams (Ymir: Tidli, Specc, Dr.Dropin), Co-Founder execution on JboxAI, and autonomous vehicle engineering at ATI Motors.`,
          },
        },
      ],
    })
  );

  return server;
}
