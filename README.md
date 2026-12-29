# sauravchanda.dev

Portfolio of **Saurav Chanda**, co-founder of [JboxAI](https://jboxai.com) and tech lead at Ymir.

Built with Next.js, TypeScript, Tailwind CSS, three.js and the official `@modelcontextprotocol/sdk`.

## How it fits together

Every fact lives in [`src/data/portfolio.ts`](./src/data/portfolio.ts). Change it there and it changes everywhere:

1. **The site (`/`)**: a scroll-driven 3D pixel-art walk with a spider mech. Its short captions are in `src/components/PortfolioShell.tsx`.
2. **The MCP server (`/api/mcp`)**: read-only, with 9 tools, 3 resources and 3 prompts. No LLM runs here; visitors bring their own.
3. **Plain text (`/llms.txt`)**: the same content for AI agents and crawlers.
4. **The resume (`/resume`)**: made for printing.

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

# Compare with a role
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"evaluate_role_fit","arguments":{"roleTitle":"Staff AI Engineer","region":"Remote","requiredSkills":["AI Agents","TypeScript","Next.js","GCP"]}}}'
```

## Deploy (Vercel Free Tier)

1. Push this repo to GitHub.
2. Import the repository in Vercel (zero environment variables required).
3. Attach `sauravchanda.dev`. `/api/mcp`, `/llms.txt` and `/resume` need no keys or extra services.
