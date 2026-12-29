import type { Metadata } from "next";
import { PORTFOLIO } from "@/data/portfolio";
import { TIME_SCRIPT } from "@/lib/world/clock";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(PORTFOLIO.meta.siteUrl),
  title: `${PORTFOLIO.profile.name} — Full-Stack & AI Agent Engineer`,
  description:
    "I build full-stack apps, wrangle clouds, and teach AI agents to ship them too. Co-Founder of JboxAI & Tech Lead at Ymir. Live read-only MCP server at /api/mcp.",
  openGraph: {
    title: `${PORTFOLIO.profile.name} — Full-Stack & AI Agent Engineer`,
    description:
      "Co-Founder of JboxAI (4.6/5 G2) · Tech Lead at Ymir · Connect your AI directly via sauravchanda.dev/api/mcp.",
    url: PORTFOLIO.meta.siteUrl,
    siteName: "sauravchanda.dev",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${PORTFOLIO.profile.name} — Full-Stack & AI Agent Engineer`,
    description:
      "Co-Founder of JboxAI · Live read-only MCP server at sauravchanda.dev/api/mcp.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The script below adds the time of day to this element before React sees it
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TIME_SCRIPT }} />
        <meta name="theme-color" content="#e2dabb" />
        <link rel="describedby" href="/llms.txt" />
        <link rel="preload" href="/fonts/AnekLatin-Variable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
