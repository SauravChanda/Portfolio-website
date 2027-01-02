"use client";

import { Check, CheckCircle2, Code2, Copy, ExternalLink, Play, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PORTFOLIO } from "@/data/portfolio";
import { MCP_CATALOG_SUMMARY } from "@/lib/mcp-catalog";
import type { RoleFitResult } from "@/lib/role-fit";

interface PaperMcpDrawerProps {
  open: boolean;
  onClose: () => void;
}

type DrawerMode = "connect" | "test";
type ClientTab = "claude" | "cursor" | "antigravity" | "curl";
type Pillar = "tools" | "resources" | "prompts";

const PRESETS = [
  { label: "Staff AI Engineer", roleTitle: "Staff AI Engineer", region: "Remote", skills: "AI agents, TypeScript, Next.js, PostgreSQL, GCP" },
  { label: "Agent platform", roleTitle: "Senior Agent Platform Engineer", region: "Europe", skills: "Agents, Sandboxes, Docker, Node.js" },
  { label: "AI and robotics", roleTitle: "Senior AI Engineer, Robotics", region: "Anywhere", skills: "AI agents, React, Canvas, Autonomous vehicles" },
];

/** An iPhone zooms in on a field with letters smaller than 16px. */
const FIELD = "min-w-0 border-2 border-[#b9a27a] bg-[#fffbf0] px-2.5 py-2 text-sm text-ink focus:border-tangerine focus:outline-none pointer-coarse:text-[16px]";

export function PaperMcpDrawer({ open, onClose }: PaperMcpDrawerProps) {
  const [mode, setMode] = useState<DrawerMode>("connect");
  const [clientTab, setClientTab] = useState<ClientTab>("claude");
  const [pillar, setPillar] = useState<Pillar>("tools");
  const [selectedTool, setSelectedTool] = useState("evaluate_role_fit");
  const [selectedResource, setSelectedResource] = useState<string>(
    MCP_CATALOG_SUMMARY.resources[0].uri
  );
  const [selectedPrompt, setSelectedPrompt] = useState<string>(
    MCP_CATALOG_SUMMARY.prompts[0].name
  );
  const [roleTitle, setRoleTitle] = useState(PRESETS[0].roleTitle);
  const [region, setRegion] = useState(PRESETS[0].region);
  const [skills, setSkills] = useState(PRESETS[0].skills);
  const [showRaw, setShowRaw] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [origin, setOrigin] = useState<string>(PORTFOLIO.meta.siteUrl);

  const [loading, setLoading] = useState(false);
  const answerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [rawJson, setRawJson] = useState<unknown>(null);
  const [parsedText, setParsedText] = useState<string | null>(null);
  const [parsedJson, setParsedJson] = useState<unknown>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const executeRpc = useCallback(async (payload: Record<string, unknown>) => {
    setLoading(true);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify(payload),
      });
      const dt = Math.max(1, Math.round(performance.now() - t0));
      const data = await res.json();
      setStatus(res.status);
      setLatencyMs(dt);
      setRawJson(data);

      const text =
        data?.result?.content?.[0]?.text ??
        data?.result?.contents?.[0]?.text ??
        data?.result?.messages?.[0]?.content?.text ??
        null;
      setParsedText(text);
      if (text) {
        try {
          setParsedJson(JSON.parse(text));
        } catch {
          setParsedJson(null);
        }
      } else {
        setParsedJson(null);
      }
    } catch {
      setStatus(500);
    } finally {
      setLoading(false);
    }
  }, []);

  const runSelection = useCallback(
    (overrides?: {
      pillar?: Pillar;
      tool?: string;
      resource?: string;
      prompt?: string;
      roleTitle?: string;
      region?: string;
      skills?: string;
    }) => {
      const p = overrides?.pillar ?? pillar;
      if (p === "tools") {
        const t = overrides?.tool ?? selectedTool;
        let args: Record<string, unknown> = {};
        if (t === "evaluate_role_fit") {
          args = {
            roleTitle: overrides?.roleTitle ?? roleTitle,
            region: overrides?.region ?? region,
            requiredSkills: (overrides?.skills ?? skills)
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          };
        } else if (t === "get_case_study") {
          args = { slug: "jboxai" };
        }
        void executeRpc({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: { name: t, arguments: args },
        });
      } else if (p === "resources") {
        void executeRpc({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "resources/read",
          params: { uri: overrides?.resource ?? selectedResource },
        });
      } else {
        const pr = overrides?.prompt ?? selectedPrompt;
        const promptArgs =
          pr === "evaluate_candidate_for_role"
            ? { roleTitle: "Staff AI Engineer", region: "Remote" }
            : pr === "summarize_for_my_team"
            ? { audience: "an engineering team" }
            : { focusArea: "AI agents" };
        void executeRpc({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "prompts/get",
          params: { name: pr, arguments: promptArgs },
        });
      }
    },
    [pillar, selectedTool, selectedResource, selectedPrompt, roleTitle, region, skills, executeRpc]
  );

  useEffect(() => {
    if (open && mode === "test" && !rawJson) {
      runSelection();
    }
  }, [open, mode, rawJson, runSelection]);

  if (!open) return null;

  const mcpUrl = `${origin}/api/mcp`;
  const snippets: Record<ClientTab, { label: string; hint: string; code: string }> = {
    claude: {
      label: "Claude",
      hint: "Claude Code CLI / Remote MCP",
      code: `claude mcp add --transport http saurav ${mcpUrl}`,
    },
    cursor: {
      label: "Cursor",
      hint: ".cursor/mcp.json",
      code: JSON.stringify({ mcpServers: { saurav: { url: mcpUrl } } }, null, 2),
    },
    antigravity: {
      label: "Antigravity",
      hint: "mcp_config.json",
      code: JSON.stringify({ mcpServers: { saurav: { serverUrl: mcpUrl } } }, null, 2),
    },
    curl: {
      label: "cURL",
      hint: "Direct JSON-RPC call",
      code: `curl -s -X POST ${mcpUrl} \\\n  -H "Content-Type: application/json" \\\n  -H "Accept: application/json, text/event-stream" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
    },
  };

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  }

  const roleFit =
    pillar === "tools" &&
    selectedTool === "evaluate_role_fit" &&
    parsedJson &&
    typeof parsedJson === "object" &&
    "scorePercent" in parsedJson
      ? (parsedJson as RoleFitResult)
      : null;

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex justify-end bg-[#150d08]/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ask your AI about me"
    >
      <div
        className="reads drawer-in relative flex h-full w-full max-w-[640px] flex-col overflow-y-auto border-l-4 border-verdigris bg-[#f8ebd0] text-ink"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-1 flex-col px-5 py-6 sm:px-9 sm:py-8">
          {/* Header */}
          <div className="flex items-start justify-between gap-6">
            <h2 className="headline text-[48px]">Ask your AI about me</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close MCP drawer"
              className="plate flex h-11 w-11 shrink-0 items-center justify-center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Pills */}
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => setMode("connect")}
              className={`plate px-4 py-3 text-[15px] font-semibold leading-none ${
                mode === "connect"
                  ? "plate-orange"
                  : "plate-cream"
              }`}
            >
              Connect your AI
            </button>
            <button
              type="button"
              onClick={() => setMode("test")}
              className={`plate px-4 py-3 text-[15px] font-semibold leading-none ${
                mode === "test"
                  ? "plate-orange"
                  : "plate-cream"
              }`}
            >
              Try the tools
            </button>
          </div>

          {mode === "connect" ? (
            <div className="mt-6 space-y-6">
              <p className="text-base leading-relaxed text-ink">
                This site is also a read-only MCP server. Connect your AI, then ask it about my work.
              </p>

              {/* Dark code snippet card */}
              <div className="plate plate-dark p-1">
                <div className="flex flex-wrap items-center justify-between gap-y-1 border-b border-white/15 px-4 py-2.5 tall:px-2">
                  <div className="flex gap-1.5 tall:gap-0">
                    {(Object.keys(snippets) as ClientTab[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setClientTab(k)}
                        className={`px-2.5 py-1.5 text-sm font-medium ${
                          clientTab === k
                            ? "bg-stencil text-ink"
                            : "text-stencil-dim hover:text-white"
                        }`}
                      >
                        {snippets[k].label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => copy("snippet", snippets[clientTab].code)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-sm font-medium text-stencil hover:text-gold"
                  >
                    {copiedKey === "snippet" ? (
                      <>
                        <Check className="h-3 w-3 text-mint" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="p-4">
                  <p className="mb-2 text-sm text-stencil-dim">
                    {snippets[clientTab].hint}
                  </p>
                  <pre className="whitespace-pre-wrap break-words font-mono-code text-[13px] leading-relaxed text-gold">
                    {snippets[clientTab].code}
                  </pre>
                </div>
              </div>

              {/* Quick-run tool links */}
              <div>
                <p className="font-title text-xl font-bold">
                  Run a tool
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MCP_CATALOG_SUMMARY.tools.map((tool) => (
                    <button
                      key={tool.name}
                      type="button"
                      onClick={() => {
                        setSelectedTool(tool.name);
                        setPillar("tools");
                        setMode("test");
                        runSelection({ pillar: "tools", tool: tool.name });
                      }}
                      className="plate plate-cream flex items-center justify-between gap-3 px-4 py-3 text-left"
                    >
                      <code className="truncate font-mono-code text-[13px] text-ink">
                        {tool.name}
                      </code>
                      <Play className="h-3 w-3 shrink-0 text-tangerine" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-5 border-t-2 border-[#dcc498] pt-5 text-[15px] text-ink-soft">
                <a
                  href="/llms.txt"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  /llms.txt <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/api/mcp"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  /api/mcp manifest <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {/* Pillar selector */}
              <div className="flex gap-1.5">
                {(["tools", "resources", "prompts"] as Pillar[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPillar(p);
                      runSelection({ pillar: p });
                    }}
                    className={`plate px-3.5 py-2.5 text-sm font-semibold capitalize leading-none ${
                      pillar === p
                        ? ""
                        : "plate-cream"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {/* Item chips */}
              <div className="flex flex-wrap gap-1.5">
                {pillar === "tools" &&
                  MCP_CATALOG_SUMMARY.tools.map((t) => (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => {
                        setSelectedTool(t.name);
                        runSelection({ pillar: "tools", tool: t.name });
                      }}
                      className={`px-2.5 py-1.5 font-mono-code text-xs ${
                        selectedTool === t.name
                          ? "bg-bark text-stencil"
                          : "bg-[#ecd8ae] text-ink hover:bg-[#e2c890]"
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}

                {pillar === "resources" &&
                  MCP_CATALOG_SUMMARY.resources.map((r) => (
                    <button
                      key={r.uri}
                      type="button"
                      onClick={() => {
                        setSelectedResource(r.uri);
                        runSelection({ pillar: "resources", resource: r.uri });
                      }}
                      className={`px-2.5 py-1.5 font-mono-code text-xs ${
                        selectedResource === r.uri
                          ? "bg-bark text-stencil"
                          : "bg-[#ecd8ae] text-ink hover:bg-[#e2c890]"
                      }`}
                    >
                      {r.uri}
                    </button>
                  ))}

                {pillar === "prompts" &&
                  MCP_CATALOG_SUMMARY.prompts.map((pr) => (
                    <button
                      key={pr.name}
                      type="button"
                      onClick={() => {
                        setSelectedPrompt(pr.name);
                        runSelection({ pillar: "prompts", prompt: pr.name });
                      }}
                      className={`px-2.5 py-1.5 font-mono-code text-xs ${
                        selectedPrompt === pr.name
                          ? "bg-bark text-stencil"
                          : "bg-[#ecd8ae] text-ink hover:bg-[#e2c890]"
                      }`}
                    >
                      {pr.name}
                    </button>
                  ))}
              </div>

              {/* Role Fit inputs */}
              {pillar === "tools" && selectedTool === "evaluate_role_fit" && (
                <div className="space-y-2.5 border-2 border-[#dcc498] bg-[#f0dfbb] p-3.5">
                  <div className="flex flex-wrap gap-1.5">
                    {PRESETS.map((pr) => (
                      <button
                        key={pr.label}
                        type="button"
                        onClick={() => {
                          setRoleTitle(pr.roleTitle);
                          setRegion(pr.region);
                          setSkills(pr.skills);
                          runSelection({
                            pillar: "tools",
                            tool: "evaluate_role_fit",
                            roleTitle: pr.roleTitle,
                            region: pr.region,
                            skills: pr.skills,
                          });
                        }}
                        className="bg-[#fffaec] px-2.5 py-1.5 text-[13px] font-medium text-ink hover:bg-white"
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                  <form
                    className="space-y-2.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      runSelection();
                      // The keyboard goes, and the answer comes into view
                      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                      window.setTimeout(() => answerRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 350);
                    }}
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} aria-label="Role" enterKeyHint="go" autoComplete="off" className={FIELD} />
                      <input value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region" enterKeyHint="go" autoComplete="off" className={FIELD} />
                    </div>
                    <div className="flex gap-2">
                      <input value={skills} onChange={(e) => setSkills(e.target.value)} aria-label="Skills" enterKeyHint="go" autoComplete="off" className={`flex-1 ${FIELD}`} />
                      <button type="submit" disabled={loading} className="plate plate-orange px-5 py-2.5 text-sm font-semibold leading-none">
                        Run
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Dark Terminal Response Output */}
              <div ref={answerRef} className="scroll-mb-4 plate plate-dark p-1">
                <div className="flex items-center justify-between border-b border-white/15 px-4 py-2.5 font-mono-code text-xs">
                  <div className="flex items-center gap-2">
                    <span>POST /api/mcp</span>
                    {status && (
                      <span className="text-mint">
                        {status}, {latencyMs} ms
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRaw((v) => !v)}
                    className="inline-flex items-center gap-1 text-stencil-dim hover:text-white"
                  >
                    <Code2 className="h-3 w-3" />
                    {showRaw ? "Formatted" : "JSON-RPC"}
                  </button>
                </div>

                <div className="max-h-[360px] overflow-y-auto p-4">
                  {loading ? (
                    <p className="font-mono-code text-[13px] text-stencil-dim">Calling /api/mcp…</p>
                  ) : !showRaw && roleFit ? (
                    <div className="space-y-3">
                      <div className="flex items-baseline justify-between border-b border-white/15 pb-3">
                        <div>
                          <p className="font-display text-2xl font-bold text-stencil">
                            {roleFit.roleTitle}
                          </p>
                          <p className="text-sm text-mint">
                            {roleFit.alignmentLevel}, {roleFit.region}
                          </p>
                        </div>
                        <span className="font-display text-[48px] font-bold text-gold">
                          {roleFit.scorePercent}%
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {roleFit.matchedSkills.map((m) => (
                          <div key={m.skill} className="flex items-start gap-2 text-sm">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                            <span className="text-stencil">{m.skill}</span>
                          </div>
                        ))}
                      </div>
                      {roleFit.unverifiedOrGapSkills.length > 0 && (
                        <p className="text-sm text-gold">
                          Gaps noted: {roleFit.unverifiedOrGapSkills.join(", ")}
                        </p>
                      )}
                    </div>
                  ) : showRaw ? (
                    <pre className="whitespace-pre-wrap break-words font-mono-code text-xs leading-relaxed text-gold">
                      {JSON.stringify(rawJson, null, 2)}
                    </pre>
                  ) : (
                    <pre className="whitespace-pre-wrap break-words font-mono-code text-xs leading-relaxed text-stencil">
                      {parsedText ?? "Pick a tool above."}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
