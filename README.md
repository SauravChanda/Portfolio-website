# sauravchanda.dev — v2 (Human + Live MCP Server Portfolio)

Personal portfolio for **Saurav Chanda** — Co-Founder of [JboxAI](https://jboxai.com) & Technical Lead at Ymir (Norway).

Built with **Next.js (App Router), TypeScript, Tailwind CSS, and the official `@modelcontextprotocol/sdk`** — operating at **\$0 recurring AI API cost**.

## Architecture

One single source of truth ([`src/data/portfolio.ts`](./src/data/portfolio.ts)) drives four synchronized surfaces:

1. **Human Portfolio (`/`)** — A scroll-driven 3D walk with a 3D pixel-art spider mech, from tea hills to northern lights, with case studies for JboxAI, Dr.Dropin, Specc and ATI Motors, live in-browser MCP Inspector, deterministic Role-Fit Evaluator, filterable career timeline, and AI agent engineering notes.
2. **Live Read-Only MCP Server (`/api/mcp`)** — Stateless Streamable HTTP JSON-RPC 2.0 endpoint exposing **9 Tools**, **3 Resources**, and **3 Prompts**. No hosted LLM runs on this server; connecting clients supply their own AI tokens.
3. **Machine-Readable Digest (`/llms.txt`)** — Auto-generated plain-text Markdown summary for AI agents and crawlers.
4. **Print-Ready ATS Resume (`/resume`)** — Clean light-mode print stylesheet (`Print / Save PDF`) always synced with the portfolio.

## Local Development

```bash
pnpm install
pnpm dev
```

Visit `http://localhost:3000`.

### Test the Live MCP Endpoint via cURL

```bash
# List available MCP tools
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# Run deterministic role-fit check ($0 cost)
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"evaluate_role_fit","arguments":{"roleTitle":"Staff AI Engineer","region":"Norway","requiredSkills":["AI Agents","TypeScript","Next.js","GCP"]}}}'
```

## Deploy (Vercel Free Tier)

1. Push this repo to GitHub.
2. Import the repository in Vercel (zero environment variables required).
3. Attach `sauravchanda.dev` — `/api/mcp`, `/llms.txt`, and `/resume` work out of the box with zero AI API spend.
