import type { MetadataRoute } from "next";
import { PORTFOLIO } from "@/data/portfolio";

/** For whoever puts it on the home screen of a phone: there it opens without the browser round it. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PORTFOLIO.profile.name,
    short_name: PORTFOLIO.profile.name,
    description: PORTFOLIO.profile.tagline,
    start_url: "/",
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    background_color: "#82b6c0",
    theme_color: "#82b6c0",
    icons: [
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
