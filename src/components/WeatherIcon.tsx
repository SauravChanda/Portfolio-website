import type { Weather } from "@/lib/world/weather";

/** A windsock, for the menu under a clear sky, where a second sun next to the clock would say nothing. */
const SOCK = ["p        ", "poowwoo  ", "poowwoowo", "poowwoowo", "p  wwoo  ", "p        ", "p        "];
/** Nine by seven squares each, drawn at the same size as the sun on the route bar. */
const ART: Record<Exclude<Weather, "clear">, string[]> = {
  cloudy: ["     yy  ", "  ww yyy ", " wwwwyyy ", "wwwwwwww ", "wwwwwwwww", " sssssss ", "         "],
  fog: ["  www    ", " wwwwww  ", "wwwwwwwww", "         ", "sssssss  ", "         ", "  sssssss"],
  rain: ["  www    ", " wwwwww  ", "wwwwwwwww", " sssssss ", "         ", "  b  b  b", " b  b  b "],
  snow: ["  www    ", " wwwwww  ", "wwwwwwwww", " sssssss ", "w   w   w", "  w   w  ", "w   w   w"],
  storm: ["  sss    ", " ssssss  ", "sssssssss", " dddyddd ", "   yy    ", "    yy b ", " b  y  b "],
};
const INK: Record<string, string> = { w: "#fff6e2", s: "#a9b6b5", d: "#6b7f86", y: "#ffc94d", b: "#8fc1c9", o: "#e8662c", p: "#8a725a" };

export function WeatherIcon({ kind, menu = false, className = "" }: { kind: Weather; menu?: boolean; className?: string }) {
  if (kind === "clear" && !menu) {
    return <span aria-hidden="true" className={`pixel-art block h-[21px] w-[21px] bg-[image:var(--art-sun)] ${className}`} />;
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 9 7" width={27} height={21} shapeRendering="crispEdges" className={`block ${className}`}>
      {(kind === "clear" ? SOCK : ART[kind]).flatMap((row, y) => [...row].map((c, x) => c !== " " && <rect key={`${x} ${y}`} x={x} y={y} width={1} height={1} fill={INK[c]} />))}
    </svg>
  );
}
