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
  /** The part of it worth showing on its own, word for word. */
  short?: string;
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
    version: "3.0.0",
    updatedAt: "2026",
  },
  profile: {
    name: "Saurav Chanda",
    monogram: "S.",
    title: "AI Agent Engineer and Tech Lead",
    shortRole: "Co-founder of JboxAI, Tech Lead at Ymir",
    tagline: "I build AI agents that build software, and the systems that let many of them work at once.",
    bio: "AI engineer and tech lead, shipping production software since 2019. Co-founder of JboxAI, where I built most of the platform that turns a product brief into a working full-stack app, and where I now work on agent harnesses, memory, guardrails and infrastructure for running many sandboxed coding agents at once. Tech lead at Ymir since 2021, building products with Norwegian teams. Before that, map and fleet software for autonomous vehicles at ATI Motors.",
    currentLocation: "India, working with teams in Norway",
    email: "sauravchanda9@gmail.com",
    phone: "+91 88762 88483",
    phoneHref: "tel:+918876288483",
    github: "https://github.com/SauravChanda",
    linkedin: "https://www.linkedin.com/in/saurav-chanda/",
    jboxUrl: "https://jboxai.com",
    g2Url: "https://www.g2.com/products/jbox/reviews",
  },
  /** What I do with AI agents today. */
  now: {
    title: "What I'm working on",
    intro: "Coding agents already write good code. I work on everything around them that turns that into finished work.",
    topics: [
      {
        name: "The harness",
        text: "The loop, tools and context around a model. I get more out of the coding agents that exist, and use that to build better ones.",
      },
      {
        name: "Many agents at once",
        text: "Backend infrastructure for running a lot of coding agents side by side, each in its own sandbox.",
      },
      {
        name: "Memory",
        text: "How an agent carries what it learned from one task into the next.",
      },
      {
        name: "Safety and guardrails",
        text: "What an agent may do alone, when it has to ask, and what it can never touch.",
      },
    ],
  },
  /** Shown when somebody clicks the pilot. In my own words. */
  about: {
    title: "Hi, I'm Saurav",
    intro: [
      "I build AI agents, and the systems that let them do real work.",
      "I co-founded JboxAI and built most of the platform. These days I work there on agent harnesses, memory, guardrails, and running many coding agents at once.",
      "I'm also a tech lead at Ymir, where I've built products with Norwegian teams since 2021.",
    ],
    road: [
      { when: "Now", what: "JboxAI", text: "Co-founder. From product brief to working app.", study: "jboxai" },
      { when: "2024 to now", what: "Tidli, at Ymir", text: "Tech lead. React, NestJS and PostgreSQL." },
      { when: "2023 to 2024", what: "Specc, at Ymir", text: "Tech lead. Connecting APIs without code, helped by Gemini.", study: "specc" },
      { when: "2021 to 2023", what: "Dr.Dropin, at Ymir", text: "Tech lead. Healthcare booking on Cloud Run.", study: "dr-dropin" },
      { when: "2019 to 2021", what: "ATI Motors", text: "A map editor and fleet screens for autonomous vehicles.", study: "ati-motors" },
      { when: "2015 to 2019", what: "Assam University", text: "B.Tech in Computer Science." },
    ],
    habits: [
      "I plan the flow and the data before anyone writes code, agents included.",
      "I review what an agent writes like any other pull request.",
    ],
    next: "If you're building with agents and need a senior or staff AI engineer, let's talk.",
  },
  availability: {
    status: "Open to a conversation about senior and staff AI engineering roles",
    current: "Co-founder of JboxAI and tech lead at Ymir",
    location: "Based in India. Has worked remotely with Norwegian teams since 2021. Open to relocating for the right role.",
    targetRoles: ["Senior AI Engineer", "Staff AI Engineer"],
  },
  highlights: [
    { title: "JboxAI", detail: "Co-founded it and built most of the platform that turns a product brief into a hosted full-stack app" },
    { title: "Shipped by others", detail: "DermaLens, GRE Capital, Redmond Harvey and Fronted's EOR flow were built with JboxAI" },
    { title: "AI agents today", detail: "Harnesses, memory, guardrails, and infrastructure for many sandboxed coding agents" },
    { title: "Tech lead since 2021", detail: "Three products with Norwegian teams at Ymir: Dr.Dropin, Specc and Tidli" },
  ],
  caseStudies: [
    {
      slug: "jboxai",
      index: "01",
      title: "JboxAI",
      subtitle: "From product brief to working app",
      role: "Co-founder, and engineer on most of the platform",
      period: "",
      region: "Global",
      url: "https://jboxai.com",
      headlineMetric: "It builds the system, not just the screens.",
      summary:
        "People describe a product in plain words. JboxAI maps its roles, screens and data first, then its agents write the app, with a real database, login and hosting.",
      problem: "AI app builders that write code straight from a prompt lose track after a few screens. Roles, permissions and edge cases go missing.",
      solution:
        "Agents first turn the brief into a map of the product that people can check and change. Only then do they write Next.js and TypeScript, wired to Supabase.",
      tradeoffs: [
        "A map before the code. It costs a little time up front and saves far more in rework.",
        "A standard stack instead of our own runtime, so that anyone can take their code and leave.",
        "A real database and access rules for every project, not mock data.",
      ],
      outcomes: [
        "People have shipped products with it in AI health, lending, fashion and HR.",
        "Any project can be exported to GitHub and run without us.",
      ],
      stack: ["AI agents", "LLM orchestration", "Next.js", "TypeScript", "Supabase", "PostgreSQL", "Tailwind CSS", "GitHub API"],
      architecture: [
        { id: "brief", step: "01", label: "Read the brief", role: "Text to intent", tech: ["Structured outputs", "Zod"], detail: "Plain words become goals, users and things to store." },
        { id: "flow-map", step: "02", label: "Map the product", role: "Product graph", tech: ["Multi-step agent", "Human review"], detail: "Every screen, role and edge case goes on a map that people can edit." },
        { id: "schema-rls", step: "03", label: "Design the data", role: "Schema and access", tech: ["PostgreSQL", "Supabase Auth", "Row-level security"], detail: "Tables and access rules follow from the map." },
        { id: "codegen", step: "04", label: "Write the app", role: "Code generation", tech: ["Next.js", "TypeScript", "shadcn/ui"], detail: "Screens, server code and types, kept in line by fixed templates." },
        { id: "ship", step: "05", label: "Ship it", role: "Hosting and export", tech: ["Supabase", "Jbox Hosting", "GitHub"], detail: "The app goes live, and its code goes to the customer's GitHub." },
      ],
      selectedBuilds: [
        { name: "DermaLens", description: "Instant AI skin check", url: "https://dermalens.io/" },
        { name: "GRE Capital", description: "UK real estate lending", url: "https://www.grecapital.com/" },
        { name: "Redmond Harvey", description: "Editorial commerce", url: "https://www.redmondharveyclothing.com/" },
        { name: "Fronted EOR", description: "Employer of record flow", url: "https://fronted.com/employer-of-record" },
      ],
    },
    {
      slug: "dr-dropin",
      index: "02",
      title: "Dr.Dropin",
      subtitle: "Healthcare booking in Norway",
      role: "Tech lead at Ymir",
      period: "2021 to 2023",
      region: "Norway",
      url: "https://booking.drdropin.no/?vertical=dermatologist",
      headlineMetric: "Booking, video visits and the clinic's day in one place.",
      summary: "I led the engineering of a booking and consultation platform for a Norwegian healthcare company, and its move to Google Cloud Run.",
      problem: "Clinic traffic comes in waves, and fixed servers cost the same at midnight as at noon.",
      solution: "We packed the services into containers that scale with demand, and kept patient data behind strict access rules.",
      tradeoffs: [
        "Services that keep no state, so they can scale up and down freely. Sessions, queues and cold starts needed care.",
        "Fast changes for clinicians, without loosening who can see what.",
      ],
      outcomes: [
        "Patients book and meet doctors by video. Clinicians run their day from the same system.",
        "Releases became routine, with Docker and GitHub Actions on Google Cloud and AWS.",
      ],
      stack: ["Laravel", "Vue.js", "GCP Cloud Run", "AWS", "MySQL", "Docker", "GitHub Actions"],
      architecture: [
        { id: "portals", step: "01", label: "Patients and doctors", role: "Dashboards", tech: ["Vue.js"], detail: "One view for booking, one for the clinic." },
        { id: "core-api", step: "02", label: "Scheduling", role: "Core API", tech: ["Laravel", "MySQL"], detail: "Open slots, assignments and medical records." },
        { id: "privacy", step: "03", label: "Patient data", role: "Access control", tech: ["Encryption", "Audit logs"], detail: "Least access, encrypted, and logged." },
        { id: "cloud-run", step: "04", label: "Cloud Run", role: "Hosting", tech: ["GCP Cloud Run", "Docker"], detail: "Containers that follow the clinics' day." },
      ],
    },
    {
      slug: "specc",
      index: "03",
      title: "Specc",
      subtitle: "API integrations without code",
      role: "Tech lead at Ymir",
      period: "2023 to 2024",
      region: "Norway",
      url: "https://specc.no/",
      headlineMetric: "People draw the connection. Gemini suggests the rest.",
      summary: "I led development of a visual builder that lets people connect APIs without writing code, with Google Gemini suggesting how the fields fit together.",
      problem: "Every new integration waited for a developer, and most of the work was the same each time.",
      solution: "A drag-and-drop studio in React on top of one shared engine, with Gemini proposing the field mapping.",
      tradeoffs: [
        "Gemini suggests and a person confirms. It never runs an integration by itself.",
        "What you draw is kept apart from what runs, which makes problems easier to find.",
      ],
      outcomes: ["People who don't code can set up an integration of several steps.", "Gemini's suggestions shipped to production."],
      stack: ["React", "Laravel", "Google Gemini", "MySQL", "Docker", "GitHub Actions"],
      architecture: [
        { id: "studio", step: "01", label: "Studio", role: "Visual editor", tech: ["React"], detail: "People draw the connection between two services." },
        { id: "gemini", step: "02", label: "Gemini", role: "Suggestions", tech: ["Google Gemini"], detail: "It reads both sides and proposes which field goes where." },
        { id: "crud-engine", step: "03", label: "Engine", role: "Execution", tech: ["Laravel", "MySQL"], detail: "One engine runs, checks and logs every integration." },
      ],
    },
    {
      slug: "ati-motors",
      index: "04",
      title: "ATI Motors",
      subtitle: "Map editor for autonomous vehicles",
      role: "Software developer, at first through MountBlue",
      period: "2019 to 2021",
      region: "Robotics",
      url: "https://atimotors.com/",
      headlineMetric: "The map a vehicle drives by, drawn in a browser.",
      summary: "I built the editor for the maps that autonomous industrial vehicles navigate by, and the screens for following the fleet live.",
      problem: "The vehicles need exact maps, and the people on the floor need to be able to change them.",
      solution: "A map editor on HTML canvas for zones, lanes and routes, and a live view of the fleet with trip booking.",
      tradeoffs: ["Canvas instead of page elements, to keep dense maps smooth.", "Simple controls, so operators could plan trips with little training."],
      outcomes: ["Engineers and operators edit routes themselves.", "Fleet tracking and trip booking in one place."],
      stack: ["React", "HTML5 Canvas", "JavaScript", "Node.js", "Express.js"],
      architecture: [
        { id: "canvas", step: "01", label: "Map editor", role: "Drawing", tech: ["React", "HTML5 Canvas"], detail: "People draw zones and lanes, and refine them." },
        { id: "routes", step: "02", label: "Routes", role: "Navigation", tech: ["Node.js"], detail: "The paths and stops that a vehicle follows." },
        { id: "fleet", step: "03", label: "Fleet", role: "Live operations", tech: ["React", "Express.js"], detail: "Every vehicle live, with its next trip booked from the same screen." },
      ],
    },
  ] as CaseStudy[],
  experience: [
    {
      id: "jboxai-cofounder",
      period: "Present",
      role: "Co-founder, AI Engineer",
      company: "JboxAI",
      location: "Remote",
      focus: "AI agents that build software",
      category: ["ai", "fullstack", "cloud"],
      highlight: true,
      url: "https://jboxai.com",
      bullets: [
        "Co-founded JboxAI and built most of the platform that turns a product brief into a hosted full-stack app.",
        "Designed the agents to map roles, screens, edge cases and data before writing any code.",
        "Working on agent harnesses, memory and guardrails, and on infrastructure that runs many sandboxed coding agents at once.",
        "People have shipped products with it in AI health, lending, fashion and HR.",
      ],
      technologies: ["AI agents", "Next.js", "TypeScript", "Supabase", "PostgreSQL", "GitHub API"],
    },
    {
      id: "ymir-tidli",
      period: "2024 to present",
      role: "Tech Lead, Tidli",
      company: "Ymir",
      location: "Norway, remote",
      focus: "Full-stack web",
      category: ["fullstack", "europe"],
      highlight: true,
      bullets: [
        "Lead frontend and backend development with React, NestJS and PostgreSQL.",
        "Own the architecture, API design and deployment, together with the Norwegian product team.",
      ],
      technologies: ["React", "NestJS", "TypeScript", "PostgreSQL", "Docker"],
    },
    {
      id: "ymir-specc",
      period: "2023 to 2024",
      role: "Tech Lead, Specc",
      company: "Ymir",
      location: "Norway, remote",
      focus: "No-code integrations with Gemini",
      category: ["ai", "fullstack", "europe"],
      url: "https://specc.no/",
      bullets: [
        "Built a drag-and-drop platform for connecting APIs without code.",
        "Added Google Gemini to suggest how fields map between services.",
      ],
      technologies: ["React", "Laravel", "PHP", "Google Gemini", "MySQL", "Docker", "GitHub Actions"],
    },
    {
      id: "ymir-drdropin",
      period: "2021 to 2023",
      role: "Tech Lead, Dr.Dropin",
      company: "Ymir",
      location: "Norway, remote",
      focus: "Healthcare on Cloud Run",
      category: ["cloud", "fullstack", "europe"],
      url: "https://booking.drdropin.no/?vertical=dermatologist",
      bullets: [
        "Built a booking and video consultation platform for patients and clinicians.",
        "Moved it to Google Cloud Run, so that it scales with clinic traffic.",
      ],
      technologies: ["Vue.js", "Laravel", "PHP", "GCP", "AWS", "MySQL", "Docker", "GitHub Actions"],
    },
    {
      id: "ati-motors",
      period: "2020 to 2021",
      role: "Software Developer",
      company: "ATI Motors",
      location: "India",
      focus: "Map editor for autonomous vehicles",
      category: ["autonomy", "fullstack"],
      url: "https://atimotors.com/",
      bullets: ["Built the map editor that autonomous vehicles get their maps and routes from."],
      technologies: ["React", "HTML5 Canvas", "JavaScript", "Node.js"],
    },
    {
      id: "mountblue-ati",
      period: "2019 to 2020",
      role: "Software Developer, for ATI Motors",
      company: "MountBlue",
      location: "India",
      focus: "Fleet tracking",
      category: ["autonomy", "fullstack"],
      bullets: ["Built live fleet tracking and trip booking for autonomous vehicles."],
      technologies: ["React", "Express.js", "Node.js", "JavaScript"],
    },
    {
      id: "assam-university",
      period: "2015 to 2019",
      role: "B.Tech in Computer Science and Engineering",
      company: "Assam University",
      location: "India",
      focus: "Education",
      category: ["fullstack"],
      bullets: ["B.Tech in Computer Science and Engineering."],
      technologies: ["C", "C++", "Java"],
    },
  ] as ExperienceItem[],
  stack: [
    {
      id: "ai_agents",
      label: "AI agents",
      items: [
        { name: "Agent harnesses and orchestration", provenIn: "JboxAI" },
        { name: "Sandboxed coding agents", provenIn: "JboxAI" },
        { name: "Agent memory and guardrails", provenIn: "JboxAI" },
        { name: "Model Context Protocol (MCP)", provenIn: "This site" },
        { name: "Google Gemini", provenIn: "Specc" },
      ],
    },
    {
      id: "frontend",
      label: "Frontend",
      items: [
        { name: "TypeScript", provenIn: "JboxAI, Tidli" },
        { name: "React and Next.js", provenIn: "JboxAI, Tidli, Specc, ATI Motors" },
        { name: "Vue.js", provenIn: "Dr.Dropin" },
        { name: "HTML5 Canvas", provenIn: "ATI Motors" },
      ],
    },
    {
      id: "backend",
      label: "Backend",
      items: [
        { name: "Node.js and NestJS", provenIn: "Tidli, ATI Motors" },
        { name: "Python", provenIn: "AI and backend services" },
        { name: "Laravel and PHP", provenIn: "Dr.Dropin, Specc" },
      ],
    },
    {
      id: "cloud_devops",
      label: "Cloud",
      items: [
        { name: "GCP and Cloud Run", provenIn: "Dr.Dropin" },
        { name: "AWS", provenIn: "Dr.Dropin" },
        { name: "Docker and GitHub Actions", provenIn: "Dr.Dropin, Specc" },
      ],
    },
    {
      id: "data",
      label: "Data",
      items: [
        { name: "PostgreSQL and Supabase", provenIn: "JboxAI, Tidli" },
        { name: "MySQL", provenIn: "Dr.Dropin, Specc" },
      ],
    },
  ] as StackCategory[],
  notes: [
    {
      slug: "flow-first-agent-planning",
      number: "01",
      title: "Plan the product before the code",
      readTime: "1 min read",
      tags: ["AI agents", "JboxAI"],
      summary: "AI app builders rarely fail because the model can't write code. They fail because nobody mapped the product first.",
      sections: [
        {
          heading: "What goes wrong",
          body: "An agent that writes code from a vague prompt makes up roles, data and error cases as it goes. A few screens in, its early guesses contradict the later ones.",
        },
        {
          heading: "What works",
          body: "Have it draw the map first: roles, screens, what can fail, what gets stored. A person can check a map in minutes. After that, fixed templates leave the agent less room to drift.",
        },
      ],
    },
    {
      slug: "zero-cost-agentic-interfaces-mcp",
      number: "02",
      title: "Why this site is an MCP server",
      readTime: "1 min read",
      tags: ["MCP"],
      summary: "A chatbot on a personal site costs money and can be talked into nonsense. An MCP server lets visitors bring their own AI.",
      sections: [
        {
          heading: "How it works",
          body: "The server only answers with facts, from the same file that fills this site, the resume and llms.txt. No model runs here, so there is nothing to pay for and little to break.",
        },
      ],
    },
    {
      slug: "shipping-with-coding-agents-as-tech-lead",
      number: "03",
      title: "Coding agents without the mess",
      readTime: "1 min read",
      tags: ["AI agents", "Leadership"],
      summary: "Agents make a team faster at everything, technical debt included. Clear limits keep the good part.",
      sections: [
        {
          heading: "Before",
          body: "Agents do well with clear data shapes and API contracts, and badly when they have to guess where a product ends. A short, tight brief saves hours of review.",
        },
        {
          heading: "After",
          body: "Treat what they write like any other pull request: strict types, real checks, small pieces.",
        },
      ],
    },
  ] as EngineeringNote[],
  testimonials: [
    {
      id: "rahul",
      name: "Rahul",
      role: "Lead Software Engineer at Ymir",
      location: "Ymir",
      group: "colleague",
      quote:
        "Outstanding Full Stack Developer with excellent DevOps and CI/CD skills. Saurav consistently delivers high-quality solutions and goes above and beyond to help teammates. His collaborative nature and quick learning ability make him invaluable to any team.",
      short: "Saurav consistently delivers high-quality solutions and goes above and beyond to help teammates.",
      linkedinUrl: "https://www.linkedin.com/in/saurav-chanda/",
    },
    {
      id: "renuka",
      name: "Renuka",
      role: "Founder at Soululu",
      location: "Colleague",
      group: "colleague",
      quote:
        "Saurav's dedication and natural curiosity drive successful projects. His proactive problem-solving skills and leadership foster collaborative environments. With his positive attitude and drive for growth, he would excel in any tech leadership role.",
      linkedinUrl: "https://www.linkedin.com/in/saurav-chanda/",
    },
    {
      id: "asbjorn",
      name: "Asbjørn Rørvik",
      role: "CTO / Co-Founder at Supportify",
      location: "Norway, built with JboxAI",
      group: "jbox-builder",
      quote:
        "Jbox turns app ideas into a fast MVP prototype on the first try.",
      linkedinUrl: "https://www.linkedin.com/in/asbjornrorvik",
    },
    {
      id: "angel",
      name: "Angel Bacareza",
      role: "Product Manager at Fronted",
      location: "Built with JboxAI",
      group: "jbox-builder",
      quote:
        "It finally builds the system, not just screens. Seeing the whole product as a connected map changed how we ship. We stopped guessing about edge cases.",
      short: "It finally builds the system, not just screens.",
      linkedinUrl: "https://www.linkedin.com/in/angel-b-412126176/",
    },
    {
      id: "tiaan",
      name: "Tiaan Alberts",
      role: "Chartered Quantity Surveyor at Turner & Townsend alinea",
      location: "UK, built with JboxAI",
      group: "jbox-builder",
      quote:
        "We could talk through the product with the whole team before anyone opened a code editor. The missing paths became obvious much earlier.",
      linkedinUrl: "https://www.linkedin.com/in/tiaan-alberts-7277076b",
    },
  ] as Testimonial[],
} as const;
