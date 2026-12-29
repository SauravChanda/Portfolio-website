import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { PORTFOLIO } from "@/data/portfolio";
import { generateJboxArchitectureMarkdown, generateLlmsTxt } from "@/lib/llms";
import { MCP_CATALOG_SUMMARY, MCP_SERVER_INFO } from "@/lib/mcp-catalog";
import { evaluateRoleFit } from "@/lib/role-fit";

export { MCP_CATALOG_SUMMARY, MCP_SERVER_INFO };

/** The same words in the catalog, on the site and here. */
const describe = (name: (typeof MCP_CATALOG_SUMMARY.tools)[number]["name"]) =>
  MCP_CATALOG_SUMMARY.tools.find((t) => t.name === name)!.description;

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
      "Read-only facts about Saurav Chanda, co-founder of JboxAI and tech lead at Ymir. Start with get_profile. Answer from what the tools return, and say so when something isn't covered.",
  });

  // ── TOOLS ──────────────────────────────────────────────────────────────────

  server.registerTool(
    "get_profile",
    {
      title: "Profile",
      description: describe("get_profile"),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () =>
      jsonResult({
        ...PORTFOLIO.profile,
        currentWork: PORTFOLIO.now,
        highlights: PORTFOLIO.highlights,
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
      title: "JboxAI in detail",
      description: describe("get_jbox_deep_dive"),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      const jbox = PORTFOLIO.caseStudies[0];
      const jboxTestimonials = PORTFOLIO.testimonials.filter((t) => t.group === "jbox-builder");
      return jsonResult({
        ...jbox,
        currentWork: PORTFOLIO.now,
        reviews: PORTFOLIO.profile.g2Url,
        builderFeedback: jboxTestimonials,
      });
    }
  );

  server.registerTool(
    "get_availability",
    {
      title: "Availability",
      description: describe("get_availability"),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => jsonResult(PORTFOLIO.availability)
  );

  server.registerTool(
    "evaluate_role_fit",
    {
      title: "Compare with a role",
      description: describe("evaluate_role_fit"),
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
          .describe("Target region or country, e.g. 'Norway' or 'Remote'"),
        requiredSkills: z
          .array(z.string().max(60))
          .max(20)
          .optional()
          .describe("List of key technical skills or domains required for the role"),
        focusAreas: z
          .array(z.string().max(60))
          .max(10)
          .optional()
          .describe("Optional problem domains like 'AI agents', 'Cloud' or 'Robotics'"),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => jsonResult(evaluateRoleFit(args))
  );

  server.registerTool(
    "get_case_study",
    {
      title: "Case study",
      description: describe("get_case_study"),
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
      title: "Experience and education",
      description: describe("list_experience"),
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
      title: "Tech stack",
      description: describe("get_tech_stack"),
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
      title: "Notes",
      description: describe("get_engineering_notes"),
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
      title: "References and contact",
      description: describe("get_testimonials_and_contact"),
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
      title: "Everything on this site as text",
      description: "The same content as /llms.txt.",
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
      title: "Resume as JSON",
      description: "Profile, highlights, experience, stack and education.",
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
              highlights: PORTFOLIO.highlights,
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
      title: "How JboxAI works",
      description: "From product brief to hosted app in five steps, and the decisions behind it.",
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

  const ask = (text: string) => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text } }] });

  server.registerPrompt(
    "evaluate_candidate_for_role",
    {
      title: "Assess him for a role",
      description: "An evidence-based assessment for a role, strengths and gaps both.",
      argsSchema: {
        roleTitle: z.string().describe("Role title"),
        region: z.string().optional().describe("Where the role is, e.g. 'Norway' or 'Remote'"),
        keyRequirements: z.string().optional().describe("Main requirements, separated by commas"),
      },
    },
    async ({ roleTitle, region, keyRequirements }) =>
      ask(
        `Assess Saurav Chanda for the role "${roleTitle}"${region ? ` (${region})` : ""}.${
          keyRequirements ? ` Main requirements: ${keyRequirements}.` : ""
        }\n\nUse get_profile, get_jbox_deep_dive, list_experience and evaluate_role_fit. Write a short, objective memo: strengths with the evidence for each, experience with AI agents, gaps, and what to ask in an interview.`
      )
  );

  server.registerPrompt(
    "generate_technical_interview",
    {
      title: "Interview questions",
      description: "Interview questions based on systems he has built.",
      argsSchema: {
        focusArea: z.string().optional().describe("What to focus on, e.g. 'AI agents' or 'Cloud'"),
      },
    },
    async ({ focusArea }) =>
      ask(
        `Call get_profile, get_jbox_deep_dive and get_case_study (dr-dropin and ati-motors). Then write 5 demanding technical interview questions${
          focusArea ? ` about ${focusArea}` : ""
        }, based on decisions Saurav Chanda has really made, and note what a strong answer covers.`
      )
  );

  server.registerPrompt(
    "summarize_for_my_team",
    {
      title: "Introduce him to my team",
      description: "A one-page introduction to share with a team.",
      argsSchema: {
        audience: z.string().optional().describe("Who will read it, e.g. 'an engineering team'"),
      },
    },
    async ({ audience }) =>
      ask(
        `Call get_profile, list_experience and get_testimonials_and_contact. Write a one-page introduction to Saurav Chanda for ${
          audience || "an engineering team"
        }: what he has built, what he works on now, and what he is like to work with. Stay with what the tools return.`
      )
  );

  return server;
}
