import { JELLY_VARIANTS, jellyRects } from "./sprites/jelly";
import type { MascotId } from "@/lib/progress";

const RECTS = jellyRects();

export function Jelly({
  variant = "jelly",
  size = 48,
  bob = true,
  className = "",
  title,
}: {
  variant?: MascotId;
  size?: number;
  bob?: boolean;
  className?: string;
  title?: string;
}) {
  const pal = JELLY_VARIANTS[variant].palette;
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={`pixelated ${bob ? "animate-bob" : ""} ${className}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {RECTS.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={pal[r.c]} />
      ))}
    </svg>
  );
}
