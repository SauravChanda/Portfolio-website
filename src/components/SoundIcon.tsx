import { PixelIcon } from "@/components/PixelIcon";

/** A small speaker, drawn like the icons of the time and the weather beside it. */
const ART = {
  on: ["   w   y ", "  ww y  y", "wwww  y y", "wwww  y y", "wwww  y y", "  ww y  y", "   w   y "],
  held: ["   w   d ", "  ww d  d", "wwww  d d", "wwww  d d", "wwww  d d", "  ww d  d", "   w   d "],
  off: ["   s     ", "  ss     ", "ssss o o ", "ssss  o  ", "ssss o o ", "  ss     ", "   s     "],
};
const INK = { w: "#fff6e2", y: "#ffc94d", s: "#a9b6b5", o: "#e8662c", d: "#75655a" };

/** `held`: it is on, but there is nothing to hear yet. */
export function SoundIcon({ on, held = false, className = "" }: { on: boolean; held?: boolean; className?: string }) {
  return <PixelIcon art={ART[on ? (held ? "held" : "on") : "off"]} ink={INK} className={className} />;
}
