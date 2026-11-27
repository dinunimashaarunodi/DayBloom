import { cn } from "@/lib/utils"

/**
 * The growth garden's plant, drawn for a stage level from 0 (seed) to
 * 4 (in full bloom). Decorative: the card states the stage in words.
 */
export function GardenPlant({
  level,
  className,
}: {
  level: number
  className?: string
}) {
  const stemTop = [86, 70, 56, 44, 36][level] ?? 86
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={cn("size-28 shrink-0", className)}
    >
      {/* Soil and pot */}
      <ellipse cx="60" cy="90" rx="30" ry="5" className="fill-sage-ink/25" />
      <path
        d="M36 90 h48 l-6 24 h-36 z"
        className="fill-sage stroke-sage-ink/40"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {level === 0 && (
        <ellipse cx="60" cy="87" rx="5" ry="3.5" className="fill-sage-ink" />
      )}

      {level >= 1 && (
        <g className="origin-bottom animate-in duration-500 zoom-in-50">
          <path
            d={`M60 90 C 60 ${(90 + stemTop) / 2}, 58 ${stemTop + 8}, 60 ${stemTop}`}
            className="fill-none stroke-primary"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <Leaf x={60} y={stemTop + 10} side="left" />
          <Leaf x={60} y={stemTop + 10} side="right" />
          {level >= 2 && (
            <>
              <Leaf x={60} y={stemTop + 26} side="left" size={1.2} />
              <Leaf x={60} y={stemTop + 22} side="right" size={1.1} />
            </>
          )}
          {level >= 3 && (
            <Leaf x={60} y={stemTop + 38} side="right" size={1.25} />
          )}
          {level === 3 && (
            <ellipse
              cx="60"
              cy={stemTop - 4}
              rx="6"
              ry="8"
              className="fill-rose stroke-rose-ink/50"
              strokeWidth="1.5"
            />
          )}
          {level >= 4 && (
            <g transform={`translate(60 ${stemTop - 6})`}>
              {[0, 72, 144, 216, 288].map((angle) => (
                <ellipse
                  key={angle}
                  cx="0"
                  cy="-10"
                  rx="7"
                  ry="11"
                  transform={`rotate(${angle})`}
                  className="fill-rose stroke-rose-ink/50"
                  strokeWidth="1.5"
                />
              ))}
              <circle r="6" className="fill-gold" />
            </g>
          )}
        </g>
      )}
    </svg>
  )
}

function Leaf({
  x,
  y,
  side,
  size = 1,
}: {
  x: number
  y: number
  side: "left" | "right"
  size?: number
}) {
  const dir = side === "left" ? -1 : 1
  const w = 16 * size * dir
  const h = 8 * size
  return (
    <path
      d={`M${x} ${y} q ${w / 2} ${-h} ${w} ${-h / 2} q ${-w / 2} ${h} ${-w} ${h / 2} z`}
      className="fill-primary/80"
    />
  )
}
