import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextRequest, NextResponse } from "next/server";
import { PORTFOLIO } from "@/data/portfolio";
import {
  createPortfolioMcpServer,
  MCP_CATALOG_SUMMARY,
  MCP_SERVER_INFO,
} from "@/lib/mcp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, MCP-Protocol-Version",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function getBaseUrl(request: NextRequest): string {
  const origin = request.nextUrl?.origin;
  if (origin && origin !== "null") {
    return origin;
  }
  return PORTFOLIO.meta.siteUrl;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const baseUrl = getBaseUrl(request);
  const accept = request.headers.get("accept") ?? "";

  // Per MCP Streamable HTTP stateless spec, standalone SSE GET returns 405
  // when requested explicitly by an MCP transport expecting SSE.
  if (accept.includes("text/event-stream") && !accept.includes("text/html")) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message: "Method not allowed: this MCP server runs in stateless POST JSON-RPC mode.",
        },
        id: null,
      },
      { status: 405, headers: { ...CORS_HEADERS, Allow: "POST, OPTIONS" } }
    );
  }

  // Human / discovery GET returns a clean capability manifest.
  return NextResponse.json(
    {
      name: MCP_SERVER_INFO.name,
      version: MCP_SERVER_INFO.version,
      protocol: "Model Context Protocol (Streamable HTTP · Stateless JSON-RPC)",
      runtimeCost: "$0 — read-only structured portfolio server (no hosted LLM)",
      owner: PORTFOLIO.profile.name,
      role: PORTFOLIO.profile.title,
      endpoint: `${baseUrl}/api/mcp`,
      llmsTxt: `${baseUrl}/llms.txt`,
      resume: `${baseUrl}/resume`,
      capabilities: {
        tools: MCP_CATALOG_SUMMARY.tools.map((t) => ({
          name: t.name,
          description: t.description,
        })),
        resources: MCP_CATALOG_SUMMARY.resources,
        prompts: MCP_CATALOG_SUMMARY.prompts.map((p) => ({
          name: p.name,
          description: p.description,
        })),
      },
      quickStart: {
        claudeOrCursorConfig: {
          mcpServers: {
            "saurav-chanda": {
              url: `${baseUrl}/api/mcp`,
            },
          },
        },
        curlExample: `curl -X POST ${baseUrl}/api/mcp -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
      },
    },
    { status: 200, headers: CORS_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  const baseUrl = getBaseUrl(request);
  const server = createPortfolioMcpServer(baseUrl);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);

    // Ensure compatibility with simple JSON/curl clients while remaining 100% spec-compliant
    // with Claude, Cursor, Antigravity, and official MCP SDK clients.
    const accept = request.headers.get("accept") ?? "";
    let normalizedRequest: Request = request;
    if (!accept.includes("application/json") || !accept.includes("text/event-stream")) {
      const clonedHeaders = new Headers(request.headers);
      clonedHeaders.set("accept", "application/json, text/event-stream");
      const rawBody = await request.text();
      normalizedRequest = new Request(request.url, {
        method: request.method,
        headers: clonedHeaders,
        body: rawBody,
      });
    }

    const response = await transport.handleRequest(normalizedRequest);
    return withCors(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal MCP server error";
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message,
        },
        id: null,
      },
      { status: 500, headers: CORS_HEADERS }
    );
  } finally {
    await server.close().catch(() => {});
  }
}

export async function DELETE() {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Stateless MCP server: no persistent sessions to terminate.",
      },
      id: null,
    },
    { status: 405, headers: { ...CORS_HEADERS, Allow: "GET, POST, OPTIONS" } }
  );
}
