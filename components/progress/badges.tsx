import {
  CalendarHeart,
  Check,
  Compass,
  Hand,
  Headphones,
  Layers,
  Lock,
  MapPinned,
  Sprout,
  Stamp as StampIcon,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { MotifIcon } from "@/components/stamp/motifs";
import type { CategoryIcon } from "@/lib/data/types";
import type { AchievementIcon } from "@/lib/progress/icons";
import { cn } from "@/lib/utils";

const ICONS: Record<AchievementIcon, LucideIcon> = {
  stamp: StampIcon,
  hand: Hand,
  headphones: Headphones,
  map: MapPinned,
  calendar: CalendarHeart,
  sprout: Sprout,
  compass: Compass,
  trophy: Trophy,
};

/** Scalloped medal edge in a 100×100 box. */
const MEDAL_PATH = (() => {
  const points = 16;
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const angle = (Math.PI * i) / points;
    const r = i % 2 === 0 ? 48 : 43;
    const x = (50 + r * Math.sin(angle)).toFixed(1);
    const y = (50 - r * Math.cos(angle)).toFixed(1);
    d += `${i === 0 ? "M" : "L"}${x} ${y}`;
  }
  return `${d}Z`;
})();

function Medal({
  color,
  earned,
  size,
  children,
}: {
  color: string;
  earned: boolean;
  size: number;
  children: React.ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        earned ? "text-background" : "text-muted-foreground",
      )}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        <path
          d={MEDAL_PATH}
          fill={earned ? color : "var(--muted)"}
          stroke={earned ? color : "var(--border)"}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle
          cx="50"
          cy="50"
          r="36"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray={earned ? "2 3" : undefined}
          opacity={earned ? 0.7 : 0.25}
        />
      </svg>
      <span className="relative flex" style={{ width: "46%", height: "46%" }}>
        {children}
      </span>
    </span>
  );
}

export function AchievementBadge({
  icon,
  earned,
  size = 64,
}: {
  icon: string;
  earned: boolean;
  size?: number;
}) {
  const Icon = ICONS[icon as AchievementIcon] ?? Trophy;
  return (
    <span className="relative inline-flex shrink-0">
      <Medal color="var(--ink)" earned={earned} size={size}>
        <Icon className="size-full" />
      </Medal>
      {!earned && (
        <span className="absolute -end-1 -bottom-1 rounded-full border bg-background p-1 text-muted-foreground">
          <Lock className="size-3" aria-hidden="true" />
        </span>
      )}
    </span>
  );
}

export function CollectionBadge({
  icon,
  colorToken,
  done,
  size = 64,
}: {
  icon: CategoryIcon | null;
  colorToken: string;
  done: boolean;
  size?: number;
}) {
  return (
    <Medal color={`var(--${colorToken}, var(--ink))`} earned={done} size={size}>
      {icon ? (
        <MotifIcon icon={icon} className="size-full" />
      ) : (
        <Layers className="size-full" />
      )}
    </Medal>
  );
}

/** One slot per stamp needed; slots fill up as people are met. */
export function ProgressSlots({
  current,
  target,
  colorToken,
  label,
}: {
  current: number;
  target: number;
  colorToken: string;
  label: string;
}) {
  const color = `var(--${colorToken}, var(--ink))`;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={current}
      className="flex flex-wrap gap-1.5"
    >
      {target <= 10 ? (
        Array.from({ length: target }, (_, i) => (
          <span
            key={i}
            className={cn(
              "flex size-7 items-center justify-center rounded-full border-2 text-background",
              i >= current && "border-dashed border-ink-muted",
            )}
            style={
              i < current
                ? { background: color, borderColor: color }
                : undefined
            }
          >
            {i < current && <Check className="size-4" aria-hidden="true" />}
          </span>
        ))
      ) : (
        <span className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <span
            className="block h-full rounded-full"
            style={{
              width: `${(current / target) * 100}%`,
              background: color,
            }}
          />
        </span>
      )}
    </div>
  );
}
