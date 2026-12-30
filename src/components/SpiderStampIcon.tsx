/** The spider in art pixels, taken from the 3D model as the world draws it. */
export const SPIDER_W = 114;
export const SPIDER_H = 102;

interface SpiderStampIconProps {
  className?: string;
  /** Screen pixels per art pixel. Whole numbers keep it crisp. */
  scale: number;
}

export function SpiderStampIcon({ className = "", scale }: SpiderStampIconProps) {
  return (
    <span
      aria-hidden="true"
      className={`pixel-art block shrink-0 bg-[image:var(--art-spider)] ${className}`}
      style={{ width: SPIDER_W * scale, height: SPIDER_H * scale }}
    />
  );
}
