export interface ArchitectureNode {
  id: string;
  step: string;
  label: string;
  role: string;
  tech: string[];
  detail: string;
}

export interface CaseStudy {
  slug: "jboxai" | "dr-dropin" | "specc" | "ati-motors";
  index: string;
  title: string;
  subtitle: string;
  role: string;
  period: string;
  region: string;
  url: string;
  badge: string;
  headlineMetric: string;
  summary: string;
  problem: string;
  solution: string;
  tradeoffs: string[];
  outcomes: string[];
  stack: string[];
  architecture: ArchitectureNode[];
  selectedBuilds?: { name: string; description: string; url: string }[];
}

export interface ExperienceItem {
  id: string;
  period: string;
  role: string;
  company: string;
  location: string;
  focus: string;
  category: ("ai" | "cloud" | "autonomy" | "europe" | "fullstack")[];
  bullets: string[];
  technologies: string[];
  url?: string;
  highlight?: boolean;
}

export interface EngineeringNote {
  slug: string;
  number: string;
  title: string;
  readTime: string;
  tags: string[];
  summary: string;
  sections: { heading: string; body: string }[];
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  location: string;
  group: "colleague" | "jbox-builder";
  quote: string;
  linkedinUrl: string;
}

export interface StackCategory {
  id: "ai_agents" | "frontend" | "backend" | "cloud_devops" | "data";
  label: string;
  items: { name: string; provenIn: string }[];
}

export const PORTFOLIO = {
  meta: {
    siteUrl: "https://sauravchanda.dev",
    mcpEndpointPath: "/api/mcp",
    llmsTxtPath: "/llms.txt",
    resumePath: "/resume",
    version: "2.0.0",
    updatedAt: "2026",
  },
  profile: {
    name: "Saurav Chanda",
    monogram: "S.",
    title: "AI Agent Systems Architect & Full-Stack Technical Lead",
    shortRole: "Co-Founder (JboxAI) · Tech Lead @ Ymir (Norway)",
    tagline:
      "I architect production AI agent systems and full-stack cloud software — from flow-first app builders and HIPAA healthcare on GCP to autonomous vehicle mapping.",
    bio: "Technical Lead with 6+ years building production full-stack software, including 5+ years shipping directly with Norwegian product teams at Ymir (Tidli, Specc, Dr.Dropin). Co-Founder and core technical builder of JboxAI — an AI product-building platform rated 4.6/5 on G2 that turns plain-language briefs into flow-mapped, full-stack Next.js and Supabase applications. Earlier built Map Creator and fleet management software for autonomous vehicles at ATI Motors.",
    currentLocation: "India (Working remotely with Norwegian engineering teams)",
    email: "sauravchanda9@gmail.com",
    phone: "+91 88762 88483",
    phoneHref: "tel:+918876288483",
    github: "https://github.com/SauravChanda",
    linkedin: "https://www.linkedin.com/in/saurav-chanda/",
    jboxUrl: "https://jboxai.com",
    g2Url: "https://www.g2.com/products/jbox/reviews",
  },
  availability: {
    status: "Open to international roles (Relocation or Remote)",
    currentEmployment:
      "Currently Technical Lead at Ymir (Tidli Project, Norway). JboxAI co-founder venture is currently paused due to funding, and I am looking to bring my 0→1 AI agent engineering and full-stack leadership to an ambitious team.",
    targetRoles: [
      "Staff / Senior AI Engineer (AI Agents & Applied AI Systems)",
      "Founding Engineer / Technical Lead (AI Products)",
      "Senior / Staff Full-Stack Systems Engineer",
    ],
    targetRegions: [
      {
        region: "Europe (Primary)",
        markets: ["Norway / Nordics", "Germany", "Netherlands", "United Kingdom", "EU"],
        advantage:
          "5+ years shipping production software directly with Norwegian engineering and product teams (Ymir, Dr.Dropin, Specc, Tidli) — proven CET-aligned async collaboration, low-ego ownership, and GDPR/HIPAA compliance discipline.",
      },
      {
        region: "Japan",
        markets: ["Tokyo", "English-speaking AI, SaaS & Mobility/Robotics teams"],
        advantage:
          "Rare intersection of production AI agent architecture (JboxAI) and autonomous vehicle software (ATI Motors Map Creator & fleet UI), paired with pragmatic, reliability-first systems engineering.",
      },
      {
        region: "Global Remote",
        markets: ["Europe", "UK", "APAC", "North America"],
        advantage:
          "Experienced Technical Lead operating remotely across time zones with end-to-end ownership from architecture and AI orchestration to GCP/AWS DevOps.",
      },
    ],
    visaSponsorship: "Open to work visa sponsorship and relocation to Europe or Japan.",
  },
  metrics: [
    {
      value: "0 → 1",
      label: "Co-Founder & Core Tech",
      detail: "Architected JboxAI · 4.6/5 on G2",
    },
    {
      value: "75%",
      label: "Cloud Cost Reduction",
      detail: "Dr.Dropin → GCP Cloud Run",
    },
    {
      value: "5+ yrs",
      label: "Norwegian Product Teams",
      detail: "Tidli, Specc & Dr.Dropin @ Ymir",
    },
    {
      value: "6+ yrs",
      label: "Production Systems",
      detail: "AI Agents · Cloud · Autonomy",
    },
  ],
  caseStudies: [
    {
      slug: "jboxai",
      index: "01",
      title: "JboxAI",
      subtitle: "Flow-First AI Product Builder for Full-Stack Next.js Apps",
      role: "Co-Founder & Core Systems Architect",
      period: "Co-Founder Venture (Currently paused on funding)",
      region: "Global · UK, Norway & International Builders",
      url: "https://jboxai.com",
      badge: "FLAGSHIP AI SYSTEM",
      headlineMetric: "4.6 / 5 on G2 · Live Customer Builds",
      summary:
        "Co-founded and built most of the technical platform behind JboxAI — an AI agent system that converts plain-language product briefs into mapped multi-role workflows, relational Postgres/Supabase schemas, and hosted, exportable Next.js applications.",
      problem:
        "Single-shot AI app generators produce fragile UI mockups that lose context across screens, omit role permissions and edge cases, and lock teams into unmaintainable sandboxes.",
      solution:
        "Designed a flow-first agent orchestration architecture that models user roles, screen transitions, failure states, and database/RLS schemas before writing code — then generates clean Next.js + TypeScript + Tailwind + shadcn/ui code wired to managed Supabase, GitHub export, and Jbox Hosting.",
      tradeoffs: [
        "Added an explicit human-reviewable product flow map before code generation instead of jumping straight to files — increasing upfront planning time slightly while eliminating cascading rework and broken auth paths.",
        "Targeted an idiomatic, standard stack (Next.js, TypeScript, Supabase, GitHub) rather than a proprietary runtime so founders own and eject clean production code at any time.",
        "Provisioned real Postgres, Auth, Storage, and Row-Level Security per project rather than client-side mock data, requiring stricter schema validation and deterministic scaffolding.",
      ],
      outcomes: [
        "Rated 4.6 / 5 on G2 with praise from CTOs and product managers in Norway, the UK, and globally.",
        "Used to build real shipped products across AI health, commerce, UK lending, and EOR workflows — including Jbox itself.",
        "Delivered 1-click GitHub repository export and live hosting with environment variables and auth connected out of the box.",
      ],
      stack: [
        "AI Agents",
        "LLM Orchestration",
        "Next.js",
        "TypeScript",
        "Supabase / PostgreSQL",
        "Row-Level Security",
        "Tailwind CSS",
        "shadcn/ui",
        "GitHub API",
      ],
      architecture: [
        {
          id: "brief",
          step: "01",
          label: "Product Brief Intake",
          role: "Unstructured PRD → Structured Intent",
          tech: ["Structured Outputs", "Prompt Spec", "Zod Validation"],
          detail:
            "Parses everyday product descriptions or formal briefs into normalized domain entities, target personas, and core product goals.",
        },
        {
          id: "flow-map",
          step: "02",
          label: "Flow & Role Mapper",
          role: "Connected System Graph",
          tech: ["Multi-Step Agent", "State Graph", "Human-in-the-Loop"],
          detail:
            "Maps every screen, role permission boundary, decision branch, and edge case into a visual flow map so gaps surface before code generation.",
        },
        {
          id: "schema-rls",
          step: "03",
          label: "Schema & RLS Planner",
          role: "Data & Security Architecture",
          tech: ["PostgreSQL", "Supabase Auth", "RLS Policies"],
          detail:
            "Derives relational tables, foreign keys, storage buckets, and role-based Row-Level Security policies directly from the verified flow map.",
        },
        {
          id: "codegen",
          step: "04",
          label: "Full-Stack Codegen",
          role: "Production App Synthesis",
          tech: ["Next.js", "TypeScript", "Tailwind", "shadcn/ui"],
          detail:
            "Generates connected screens, server logic, and typed database bindings against deterministic templates to prevent context drift.",
        },
        {
          id: "ship",
          step: "05",
          label: "Provision, Host & Export",
          role: "Deployment & Ownership",
          tech: ["Supabase Provisioning", "Jbox Hosting", "GitHub Export"],
          detail:
            "Wires live backend credentials, publishes the working app to Jbox Hosting, and exports an editable GitHub repository with zero lock-in.",
        },
      ],
      selectedBuilds: [
        {
          name: "DermaLens",
          description: "Instant AI skin check",
          url: "https://dermalens.io/",
        },
        {
          name: "GRE Capital",
          description: "UK real estate lending",
          url: "https://www.grecapital.com/",
        },
        {
          name: "Redmond Harvey",
          description: "Editorial commerce",
          url: "https://www.redmondharveyclothing.com/",
        },
        {
          name: "Fronted EOR",
          description: "Employer of record flow",
          url: "https://fronted.com/employer-of-record",
        },
      ],
    },
    {
      slug: "dr-dropin",
      index: "02",
      title: "Dr.Dropin Healthcare",
      subtitle: "HIPAA-Compliant Digital Healthcare Platform & Cloud Cost Transformation",
      role: "Technical Lead @ Ymir",
      period: "2021 – 2023",
      region: "Norway · Healthcare",
      url: "https://booking.drdropin.no/?vertical=dermatologist",
      badge: "CLOUD & COMPLIANCE",
      headlineMetric: "75% Server Cost Reduction on GCP",
      summary:
        "Led engineering on Dr.Dropin's modern healthcare booking and digital consultation platform in Norway — building patient and doctor dashboards while cutting cloud infrastructure spend by 75% via GCP Cloud Run.",
      problem:
        "Healthcare appointment traffic fluctuates sharply across clinic hours, causing fixed server infrastructure to waste budget while strict HIPAA data-protection standards demanded zero compromise on security.",
      solution:
        "Re-architected workloads into hardened containers on GCP Cloud Run with automated CI/CD, strict encryption and access boundaries, and high-reliability patient and clinician dashboards.",
      tradeoffs: [
        "Migrated stateful legacy server assumptions into stateless containers for Cloud Run autoscaling, requiring careful session, queue, and cold-start tuning.",
        "Balanced rapid clinician feature velocity with strict HIPAA security controls and auditability.",
      ],
      outcomes: [
        "Cut server infrastructure costs by 75% after migrating workloads to GCP Cloud Run.",
        "Delivered compliant patient appointment booking, video consultations, and clinician management dashboards.",
        "Established repeatable Docker and GitHub Actions CI/CD pipelines across GCP and AWS.",
      ],
      stack: [
        "Laravel",
        "Vue.js",
        "PHP",
        "GCP Cloud Run",
        "AWS",
        "MySQL",
        "Docker",
        "GitHub Actions",
        "HIPAA",
      ],
      architecture: [
        {
          id: "portals",
          step: "01",
          label: "Patient & Doctor Dashboards",
          role: "Booking & Consultation UX",
          tech: ["Vue.js", "Responsive Web", "Clinic Flows"],
          detail:
            "Serves clinic appointments, dermatologist bookings, and digital consultation workflows with role-separated patient and physician views.",
        },
        {
          id: "core-api",
          step: "02",
          label: "Healthcare Domain API",
          role: "Scheduling & Clinical Logic",
          tech: ["Laravel", "PHP", "MySQL"],
          detail:
            "Orchestrates slot availability, clinician assignments, booking state transitions, and secure clinical records.",
        },
        {
          id: "hipaa",
          step: "03",
          label: "HIPAA Security Boundary",
          role: "Compliance & Data Protection",
          tech: ["Access Control", "Encrypted Storage", "Audit Logging"],
          detail:
            "Enforces least-privilege access, encrypted transit/rest handling, and compliant patient data isolation.",
        },
        {
          id: "cloud-run",
          step: "04",
          label: "GCP Cloud Run Fleet",
          role: "Elastic Serverless Containers",
          tech: ["GCP Cloud Run", "Docker", "GitHub Actions"],
          detail:
            "Autoscaling containerized deployment matching real clinic demand — cutting infrastructure costs by 75% over static instances.",
        },
      ],
    },
    {
      slug: "specc",
      index: "03",
      title: "Specc Platform",
      subtitle: "No-Code Visual API Integration Builder with Gemini AI Assistance",
      role: "Technical Lead @ Ymir",
      period: "2023 – 2024",
      region: "Norway · Developer & Integration SaaS",
      url: "https://specc.no/",
      badge: "AI WORKFLOWS",
      headlineMetric: "Drag-and-Drop CRUD + Gemini AI",
      summary:
        "Architected and led development of a visual no-code API integration platform for Norwegian startup Specc, integrating Google Gemini AI to help non-technical users map and deploy complex integrations in minutes.",
      problem:
        "Connecting third-party APIs requires tedious boilerplate, schema transformation, and engineering bottlenecks whenever non-technical ops teams need a new integration.",
      solution:
        "Built a React drag-and-drop integration studio backed by a Laravel single-source CRUD engine and Google Gemini AI suggestions for intelligent field mapping and workflow setup.",
      tradeoffs: [
        "Constrained Gemini AI outputs to structured schema-mapping suggestions with explicit human confirmation rather than opaque autonomous execution.",
        "Kept visual graph state cleanly decoupled from backend execution pipelines for predictable debugging.",
      ],
      outcomes: [
        "Enabled non-technical users to configure multi-step API integrations in minutes.",
        "Shipped production Google Gemini AI integration assistance ahead of mainstream no-code adoption.",
        "Automated testing and deployments with Docker and GitHub Actions.",
      ],
      stack: [
        "React",
        "Laravel",
        "PHP",
        "Google Gemini AI",
        "MySQL",
        "Docker",
        "GitHub Actions",
      ],
      architecture: [
        {
          id: "studio",
          step: "01",
          label: "Visual Flow Studio",
          role: "Drag-and-Drop Canvas",
          tech: ["React", "Visual Graph", "Schema UI"],
          detail:
            "Lets operators visually wire endpoints, payloads, and transformations without writing custom integration code.",
        },
        {
          id: "gemini",
          step: "02",
          label: "Gemini AI Copilot",
          role: "Intelligent Mapping Suggestions",
          tech: ["Google Gemini AI", "Structured Prompts"],
          detail:
            "Analyzes source and destination API schemas to suggest field mappings and workflow configurations automatically.",
        },
        {
          id: "crud-engine",
          step: "03",
          label: "Single-Source CRUD Engine",
          role: "API Execution Core",
          tech: ["Laravel", "PHP", "MySQL"],
          detail:
            "Executes unified CRUD integration pipelines reliably with validation, auth handling, and structured logging.",
        },
        {
          id: "delivery",
          step: "04",
          label: "Containerized CI/CD",
          role: "Reliable Releases",
          tech: ["Docker", "GitHub Actions"],
          detail:
            "Standardized build, verification, and deployment pipelines keeping iteration speed high.",
        },
      ],
    },
    {
      slug: "ati-motors",
      index: "04",
      title: "ATI Motors Autonomy Suite",
      subtitle: "Autonomous Vehicle Map Creator & Real-Time Fleet Operations UI",
      role: "Software Developer @ ATI Motors (initially via MountBlue)",
      period: "2019 – 2021",
      region: "Autonomous Vehicles & Robotics",
      url: "https://atimotors.com/",
      badge: "ROBOTICS & AUTONOMY",
      headlineMetric: "Physical Autonomy → Digital Agents",
      summary:
        "Built spatial Map Creator tooling and real-time fleet operations dashboards for autonomous industrial vehicles — bridging high-precision interactive canvas UIs with robotics navigation workflows.",
      problem:
        "Autonomous vehicles operating in dynamic industrial environments need accurate, operator-editable route maps and live operational visibility to navigate safely and recover from edge cases.",
      solution:
        "Engineered an HTML5 Canvas Map Creator with advanced editing and route management capabilities alongside a responsive React/Express fleet tracking and trip-booking interface.",
      tradeoffs: [
        "Used direct HTML5 Canvas rendering inside React for responsive manipulation of dense spatial map geometry instead of heavy DOM nodes.",
        "Designed clear operational controls so floor operators could dispatch trips and edit routes with minimal training.",
      ],
      outcomes: [
        "Improved autonomous vehicle navigation accuracy through enhanced spatial map-editing tooling.",
        "Delivered real-time fleet tracking, operational dashboards, and trip-booking workflows.",
        "Laid the systems-thinking foundation that later carried directly into digital AI agent orchestration.",
      ],
      stack: [
        "React",
        "HTML5 Canvas",
        "JavaScript",
        "Node.js",
        "Express.js",
        "Mapping APIs",
      ],
      architecture: [
        {
          id: "canvas",
          step: "01",
          label: "HTML5 Canvas Map Editor",
          role: "Spatial Authoring Tool",
          tech: ["React", "HTML5 Canvas", "Mapping APIs"],
          detail:
            "Interactive precision map editor allowing robotics engineers to author, inspect, and refine autonomous vehicle zones and lanes.",
        },
        {
          id: "routes",
          step: "02",
          label: "Route & Waypoint Manager",
          role: "Navigation Accuracy",
          tech: ["Graph Validation", "JavaScript"],
          detail:
            "Structures valid navigation routes, constraints, and waypoints to reduce field navigation errors.",
        },
        {
          id: "fleet",
          step: "03",
          label: "Real-Time Fleet Dashboard",
          role: "Operations & Trip Booking",
          tech: ["React", "Node.js", "Express.js"],
          detail:
            "Monitors live vehicle positions, operational health, and dispatches trip requests across active autonomous fleets.",
        },
      ],
    },
  ] as CaseStudy[],
  experience: [
    {
      id: "ymir-tidli",
      period: "2024 – Present",
      role: "Technical Lead — Tidli Project",
      company: "Ymir (Norway)",
      location: "Remote · Norwegian Team",
      focus: "Modern Full-Stack Web Architecture",
      category: ["fullstack", "europe"],
      highlight: true,
      bullets: [
        "Leading frontend and backend development on Tidli using React, NestJS, TypeScript, and PostgreSQL.",
        "Designing scalable service architecture, clean API boundaries, and containerized deployment workflows.",
        "Driving performance optimization and UX quality in close collaboration with Norwegian product stakeholders.",
      ],
      technologies: ["React", "NestJS", "TypeScript", "Node.js", "PostgreSQL", "Docker"],
    },
    {
      id: "jboxai-cofounder",
      period: "Co-Founder · Flagship Venture",
      role: "Co-Founder & Core Systems Architect",
      company: "JboxAI",
      location: "Global · Currently paused on funding",
      focus: "Flow-First AI Agent Product Builder",
      category: ["ai", "fullstack", "cloud", "europe"],
      highlight: true,
      url: "https://jboxai.com",
      bullets: [
        "Co-founded JboxAI and architected most of the core engineering platform turning plain-language briefs into working full-stack Next.js applications.",
        "Built flow-first AI agent orchestration that maps user roles, connected screens, edge cases, and Postgres/Supabase RLS schemas before code generation.",
        "Shipped managed Supabase provisioning, integrated hosting, and 1-click GitHub export — achieving a 4.6/5 G2 rating with real apps deployed by builders in Norway, the UK, and globally.",
      ],
      technologies: [
        "AI Agents",
        "Next.js",
        "TypeScript",
        "Supabase",
        "PostgreSQL",
        "Tailwind CSS",
        "shadcn/ui",
        "GitHub API",
      ],
    },
    {
      id: "ymir-specc",
      period: "2023 – 2024",
      role: "Technical Lead — Specc Platform",
      company: "Ymir (Norway)",
      location: "Remote · Norwegian Team",
      focus: "No-Code API Integration + Gemini AI",
      category: ["ai", "fullstack", "europe"],
      url: "https://specc.no/",
      bullets: [
        "Built a drag-and-drop no-code API integration platform using React, Laravel, and PHP.",
        "Integrated Google Gemini AI for intelligent integration and mapping suggestions, empowering non-technical teams.",
        "Owned Docker containerization and GitHub Actions CI/CD delivery.",
      ],
      technologies: [
        "React",
        "Laravel",
        "PHP",
        "Google Gemini AI",
        "MySQL",
        "Docker",
        "GitHub Actions",
      ],
    },
    {
      id: "ymir-drdropin",
      period: "2021 – 2023",
      role: "Technical Lead — Dr.Dropin Healthcare",
      company: "Ymir (Norway)",
      location: "Remote · Norwegian Healthcare",
      focus: "HIPAA Healthcare & GCP Cloud Run",
      category: ["cloud", "fullstack", "europe"],
      url: "https://booking.drdropin.no/?vertical=dermatologist",
      bullets: [
        "Built a scalable Norwegian healthcare booking and consultation platform with Laravel and Vue.js on GCP and AWS.",
        "Reduced server infrastructure costs by 75% by architecting a migration to GCP Cloud Run.",
        "Implemented HIPAA compliance, secure clinical data management, and patient/doctor dashboards.",
      ],
      technologies: [
        "Vue.js",
        "Laravel",
        "PHP",
        "GCP",
        "AWS",
        "MySQL",
        "Docker",
        "GitHub Actions",
      ],
    },
    {
      id: "ati-motors",
      period: "2020 – 2021",
      role: "Software Developer",
      company: "ATI Motors",
      location: "Autonomous Vehicles",
      focus: "Map Creator Software for Autonomous Vehicles",
      category: ["autonomy", "fullstack"],
      url: "https://atimotors.com/",
      bullets: [
        "Developed Map Creator software for autonomous vehicles using React, HTML5 Canvas, and Node.js.",
        "Built advanced spatial editing tools and intuitive route management interfaces.",
        "Improved autonomous vehicle navigation accuracy through precision mapping workflows.",
      ],
      technologies: ["React", "HTML5 Canvas", "JavaScript", "Node.js", "Mapping APIs"],
    },
    {
      id: "mountblue-ati",
      period: "2019 – 2020",
      role: "Software Developer (Client: ATI Motors)",
      company: "MountBlue",
      location: "Autonomous Vehicles",
      focus: "Fleet Management & Real-Time Tracking UI",
      category: ["autonomy", "fullstack"],
      bullets: [
        "Developed web interfaces for autonomous vehicle operations and real-time fleet tracking.",
        "Implemented responsive operational dashboards and a trip booking system with React and Express.",
      ],
      technologies: ["React", "Express.js", "Node.js", "JavaScript", "HTML", "CSS"],
    },
    {
      id: "assam-university",
      period: "2015 – 2019",
      role: "Bachelor of Technology (B.Tech) — Computer Science & Engineering",
      company: "Assam University",
      location: "Education",
      focus: "CS Foundations & Systems",
      category: ["fullstack"],
      bullets: [
        "Completed B.Tech in Computer Science and Engineering.",
        "Built core foundations in data structures, algorithms, database systems, and software engineering.",
      ],
      technologies: ["C", "C++", "Java", "Data Structures", "Algorithms", "Database Systems"],
    },
  ] as ExperienceItem[],
  stack: [
    {
      id: "ai_agents",
      label: "AI & Agent Systems",
      items: [
        { name: "Multi-Step Agent Orchestration", provenIn: "JboxAI" },
        { name: "Model Context Protocol (MCP)", provenIn: "sauravchanda.dev v2" },
        { name: "Structured Outputs & Flow Graphs", provenIn: "JboxAI" },
        { name: "Google Gemini AI", provenIn: "Specc" },
        { name: "Agentic Coding Workflows", provenIn: "JboxAI · Tidli" },
      ],
    },
    {
      id: "frontend",
      label: "Frontend & Interactive UI",
      items: [
        { name: "React & Next.js", provenIn: "JboxAI · Tidli · Specc · ATI" },
        { name: "TypeScript", provenIn: "JboxAI · Tidli" },
        { name: "Tailwind CSS & shadcn/ui", provenIn: "JboxAI · Portfolio v2" },
        { name: "Vue.js", provenIn: "Dr.Dropin" },
        { name: "HTML5 Canvas & Mapping UIs", provenIn: "ATI Motors" },
      ],
    },
    {
      id: "backend",
      label: "Backend & APIs",
      items: [
        { name: "Node.js & NestJS", provenIn: "Tidli · ATI Motors" },
        { name: "Express.js", provenIn: "MountBlue / ATI" },
        { name: "Laravel & PHP", provenIn: "Dr.Dropin · Specc" },
        { name: "Python (FastAPI, Django, Flask)", provenIn: "AI & Backend Services" },
      ],
    },
    {
      id: "cloud_devops",
      label: "Cloud, Security & DevOps",
      items: [
        { name: "GCP & Cloud Run", provenIn: "Dr.Dropin (-75% cost)" },
        { name: "AWS", provenIn: "Dr.Dropin" },
        { name: "Docker & CI/CD (GitHub Actions)", provenIn: "Ymir · JboxAI" },
        { name: "HIPAA / Compliance & RLS", provenIn: "Dr.Dropin · JboxAI" },
      ],
    },
    {
      id: "data",
      label: "Data & Persistence",
      items: [
        { name: "PostgreSQL & Supabase", provenIn: "JboxAI · Tidli" },
        { name: "MySQL", provenIn: "Dr.Dropin · Specc" },
        { name: "Relational Schema & Auth Design", provenIn: "JboxAI · Ymir" },
      ],
    },
  ] as StackCategory[],
  notes: [
    {
      slug: "flow-first-agent-planning",
      number: "01",
      title: "Why Flow-First Planning Beats Single-Shot Code Generation",
      readTime: "3 min read",
      tags: ["AI Agents", "JboxAI", "Architecture"],
      summary:
        "Most AI code generators fail not because models cannot write JSX, but because they skip system modeling. Separating product flow mapping from code synthesis changes reliability completely.",
      sections: [
        {
          heading: "The failure mode of one-shot generation",
          body: "When an LLM generates code directly from a vague prompt, it implicitly invents user roles, database relations, and error transitions on the fly. By screen four, early assumptions conflict with later files, auth checks drift, and edge cases like double-booking or role isolation disappear.",
        },
        {
          heading: "Model the connected system first",
          body: "Building JboxAI pushed us to make the product flow map a first-class artifact before writing application code. Extracting roles, screen transitions, failure paths, and Postgres/RLS boundaries into an inspectable intermediate graph lets humans catch missing requirements early — and gives downstream codegen agents a bounded, unambiguous contract.",
        },
        {
          heading: "Deterministic scaffolds over unbounded autonomy",
          body: "Reliability in production AI systems comes from narrowing the model's degrees of freedom. Pairing structured agent outputs with an idiomatic Next.js + TypeScript + Supabase scaffold produces code real engineers can actually export to GitHub and maintain.",
        },
      ],
    },
    {
      slug: "zero-cost-agentic-interfaces-mcp",
      number: "02",
      title: "Zero-Cost Agentic UX: Why This Portfolio Is a Live MCP Server",
      readTime: "2 min read",
      tags: ["MCP", "Systems Design", "Cost Discipline"],
      summary:
        "Chat widgets on personal sites burn API credits, break under prompt injection, and hide information. A stateless read-only MCP endpoint flips the model: your server stays free and reliable while the visitor's own AI reasons over verified facts.",
      sections: [
        {
          heading: "Flip the token bill",
          body: "An MCP server does not need to host or call an LLM. By exposing strongly typed Tools, Resources, and Prompts over Streamable HTTP from the same data module that renders this UI, any engineer can plug sauravchanda.dev/api/mcp into Claude, Cursor, or Antigravity at zero runtime LLM cost to the host.",
        },
        {
          heading: "Single source of truth for humans and agents",
          body: "Instead of maintaining a separate RAG vector database that drifts out of sync, the human UI, the /llms.txt document, the printable /resume route, and the /api/mcp server all compile from one typed TypeScript source. Every claim stays deterministic, auditable, and instant.",
        },
      ],
    },
    {
      slug: "shipping-with-coding-agents-as-tech-lead",
      number: "03",
      title: "Using AI Coding Agents as a Tech Lead Without Shipping Slop",
      readTime: "3 min read",
      tags: ["Engineering Leadership", "AI Workflows", "Quality"],
      summary:
        "AI agents multiply output speed — including technical debt if left unguided. Here is the pragmatic operating loop I use to ship faster while keeping architecture crisp.",
      sections: [
        {
          heading: "Specs and invariants before prompts",
          body: "Agents excel when given clear data shapes, API contracts, and explicit constraints, and struggle when asked to guess product boundaries. Writing a tight 15-line architectural contract before delegating saves hours of review rework.",
        },
        {
          heading: "Tight verification loops",
          body: "Treat every agent diff like a fast junior-to-mid PR: enforce strict TypeScript, schema validation, real integration checks, and small reviewable slices. Speed only compounds when maintainability stays intact.",
        },
      ],
    },
  ] as EngineeringNote[],
  testimonials: [
    {
      id: "rahul",
      name: "Rahul",
      role: "Lead Software Engineer at Ymir",
      location: "Ymir · Colleague",
      group: "colleague",
      quote:
        "Outstanding Full Stack Developer with excellent DevOps and CI/CD skills. Saurav consistently delivers high-quality solutions and goes above and beyond to help teammates. His collaborative nature and quick learning ability make him invaluable to any team.",
      linkedinUrl: "https://www.linkedin.com/in/saurav-chanda/",
    },
    {
      id: "renuka",
      name: "Renuka",
      role: "Founder at Soululu",
      location: "Founder Endorsement",
      group: "colleague",
      quote:
        "Saurav's dedication and natural curiosity drive successful projects. His proactive problem-solving skills and leadership foster collaborative environments. With his positive attitude and drive for growth, he would excel in any tech leadership role.",
      linkedinUrl: "https://www.linkedin.com/in/saurav-chanda/",
    },
    {
      id: "asbjorn",
      name: "Asbjørn Rørvik",
      role: "CTO / Co-Founder at Supportify",
      location: "Norway · JboxAI Builder",
      group: "jbox-builder",
      quote:
        "Jbox turns app ideas into a fast MVP prototype on the first try.",
      linkedinUrl: "https://www.linkedin.com/in/asbjornrorvik",
    },
    {
      id: "angel",
      name: "Angel Bacareza",
      role: "Product Manager at Fronted",
      location: "Global · JboxAI Builder",
      group: "jbox-builder",
      quote:
        "It finally builds the system, not just screens. Seeing the whole product as a connected map changed how we ship. We stopped guessing about edge cases.",
      linkedinUrl: "https://www.linkedin.com/in/angel-b-412126176/",
    },
    {
      id: "tiaan",
      name: "Tiaan Alberts",
      role: "Chartered Quantity Surveyor at Turner & Townsend alinea",
      location: "United Kingdom · JboxAI Builder",
      group: "jbox-builder",
      quote:
        "We could talk through the product with the whole team before anyone opened a code editor. The missing paths became obvious much earlier.",
      linkedinUrl: "https://www.linkedin.com/in/tiaan-alberts-7277076b",
    },
  ] as Testimonial[],
} as const;
