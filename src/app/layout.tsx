import type { Metadata } from "next";
import { PORTFOLIO } from "@/data/portfolio";
import { TIME_SCRIPT } from "@/lib/world/clock";
import "./globals.css";

const TITLE = `${PORTFOLIO.profile.name}, ${PORTFOLIO.profile.title}`;
const DESCRIPTION = `${PORTFOLIO.profile.tagline} Co-founder of JboxAI, tech lead at Ymir.`;

export const metadata: Metadata = {
  metadataBase: new URL(PORTFOLIO.meta.siteUrl),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: PORTFOLIO.meta.siteUrl,
    siteName: "sauravchanda.dev",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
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
        <link rel="preload" href="/fonts/CrabSerif-24.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/CrabItalic-20.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/AnekLatin-Variable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
