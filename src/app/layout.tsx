import type { Metadata, Viewport } from "next";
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

/** The scene goes right up to the edges, also beside the camera of a phone on its side. The rest keeps clear of them. */
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

/** On a poor connection a piece of the page may fail to arrive, and it would load for ever. Then it tries once more. */
const AGAIN_SCRIPT = `addEventListener("error",function(e){try{var s=e.target;if(s&&s.tagName==="SCRIPT"&&s.src&&!sessionStorage.getItem("again")){sessionStorage.setItem("again","1");location.reload()}}catch(x){}},true)`;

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
        <script dangerouslySetInnerHTML={{ __html: AGAIN_SCRIPT }} />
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
