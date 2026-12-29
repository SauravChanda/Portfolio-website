/** The spider in art pixels: ten pictures of one stride with Saurav at the controls, taken from the 3D model as the world draws it. */
export const SPIDER_W = 114;
export const SPIDER_H = 102;
const FRAMES = 10;

interface SpiderStampIconProps {
  className?: string;
  /** Screen pixels per art pixel. Whole numbers keep it crisp. */
  scale: number;
  walking?: boolean;
}

export function SpiderStampIcon({ className = "", scale, walking = false }: SpiderStampIconProps) {
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 overflow-hidden ${className}`}
      style={{ width: SPIDER_W * scale, height: SPIDER_H * scale }}
    >
      <span
        className={`pixel-art block h-full bg-[image:var(--art-spider)] ${walking ? "spider-walk" : ""}`}
        style={{ width: `${FRAMES * 100}%` }}
      />
    </span>
  );
}
