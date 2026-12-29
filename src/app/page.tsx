import { PortfolioShell } from "@/components/PortfolioShell";
import { generateLlmsTxt } from "@/lib/llms";

export default function HomePage() {
  const llmsTxt = generateLlmsTxt();
  return <PortfolioShell llmsTxt={llmsTxt} />;
}
