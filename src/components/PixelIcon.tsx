/** A small picture made of letters: every letter is a square, coloured by `ink`. */
export function PixelIcon({ art, ink, px = 3, className = "" }: { art: string[]; ink: Record<string, string>; px?: number; className?: string }) {
  const [w, h] = [Math.max(...art.map((row) => row.length)), art.length];
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${w} ${h}`} width={w * px} height={h * px} shapeRendering="crispEdges" className={`block ${className}`}>
      {art.flatMap((row, y) => [...row].map((c, x) => c !== " " && <rect key={`${x} ${y}`} x={x} y={y} width={1} height={1} fill={ink[c]} />))}
    </svg>
  );
}
