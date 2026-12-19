import { useId } from "react";
import type { CategoryIcon, EventView, HostSummary } from "@/lib/data/types";
import { CategoryMotif } from "./motifs";

/** Small deterministic hash (FNV-1a) so the same host + day always looks the same. */
function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

/** "2026-12-15" → "15 DEC 2026" (DD MMM YYYY, BUILD_SPEC §6). */
export function stampDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}`;
}

const C = 120; // centre of the 240×240 viewBox

function arc(r: number, top: boolean): string {
  // Top: left → right over the top. Bottom: left → right under the bottom
  // (so bottom text also reads left to right, upright).
  return top
    ? `M ${C - r},${C} A ${r},${r} 0 0 1 ${C + r},${C}`
    : `M ${C - r},${C} A ${r},${r} 0 0 0 ${C + r},${C}`;
}

export type StampProps = {
  host: Pick<HostSummary, "id" | "name" | "town" | "categories">;
  /** Left out: no date and clean edges, for a stamp not collected yet. */
  day?: string;
  event?: EventView | null;
  /** Rendered width/height in px (the art scales). */
  size?: number;
  /** Greyed "waiting to sync" look. */
  pending?: boolean;
  className?: string;
  /** Accessible label; the stamp is decorative if omitted. */
  label?: string;
};

export function Stamp({
  host,
  day,
  event,
  size = 160,
  pending,
  className,
  label,
}: StampProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const seed = hash(`${host.id}|${day ?? ""}`);
  const rotation = (seed % 15) - 7; // −7°…+7°
  const primary = host.categories[0];
  const icon: CategoryIcon = primary?.icon ?? "sadu";
  const ink = pending
    ? "var(--ink-muted)"
    : `var(--cat-${primary?.slug ?? "crafts"}, var(--ink))`;
  const ring = event
    ? `var(--${event.colorToken}, var(--event-default))`
    : null;

  const nameEn = host.name.en.toUpperCase();
  const town = host.town.name.en.toUpperCase();
  const bottom = day ? `${town} · ${stampDate(day)}` : town;
  const nameSize = nameEn.length > 18 ? 11 : 13.5;

  return (
    <svg
      viewBox="0 0 240 240"
      width={size}
      height={size}
      className={className}
      overflow="visible"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <filter id={`ink-${uid}`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.75"
            numOctaves="2"
            seed={seed % 997}
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="2.4"
            xChannelSelector="R"
            yChannelSelector="G"
            result="rough"
          />
          <feTurbulence
            type="fractalNoise"
            baseFrequency="1.6"
            numOctaves="1"
            seed={(seed >> 3) % 997}
            result="speck"
          />
          <feColorMatrix
            in="speck"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.6 0 0 0 2.25"
            result="mask"
          />
          <feComposite in="rough" in2="mask" operator="in" />
        </filter>
        <path id={`top-${uid}`} d={arc(77, true)} />
        <path id={`bottom-${uid}`} d={arc(87, false)} />
        {event && <path id={`event-${uid}`} d={arc(104, true)} />}
        {event && <path id={`event-b-${uid}`} d={arc(107, false)} />}
      </defs>

      {/* A collected stamp is a sticker: white, thick outline, hard shadow. */}
      {day && !pending && (
        <>
          <circle
            cx={C}
            cy={C + 4}
            r={event ? 119 : 99}
            fill="var(--outline)"
            opacity={0.22}
          />
          <circle
            cx={C}
            cy={C}
            r={event ? 118 : 98}
            fill="#fff"
            stroke="var(--outline)"
            strokeWidth={3}
          />
        </>
      )}

      <g
        transform={`rotate(${rotation} ${C} ${C})`}
        filter={day ? `url(#ink-${uid})` : undefined}
        opacity={pending ? 0.6 : 0.92}
      >
        {ring && event && (
          <g style={{ color: ring }} fill="currentColor" stroke="currentColor">
            <circle cx={C} cy={C} r={113.5} fill="none" strokeWidth={3} />
            <circle
              cx={C}
              cy={C}
              r={99}
              fill="none"
              strokeWidth={1.4}
              strokeDasharray="2 3"
            />
            <text
              fontSize={11}
              fontWeight={700}
              letterSpacing={1.5}
              stroke="none"
              fontFamily="var(--font-stack-latin)"
            >
              <textPath
                href={`#event-${uid}`}
                startOffset="50%"
                textAnchor="middle"
              >
                {event.name.en.toUpperCase()}
              </textPath>
            </text>
            <text
              fontSize={10.5}
              fontWeight={600}
              stroke="none"
              fontFamily="var(--font-stack-arabic)"
              direction="rtl"
            >
              <textPath
                href={`#event-b-${uid}`}
                startOffset="50%"
                textAnchor="middle"
              >
                ★ {event.name.ar} ★
              </textPath>
            </text>
          </g>
        )}

        <g style={{ color: ink }} fill="currentColor" stroke="currentColor">
          <circle cx={C} cy={C} r={94} fill="none" strokeWidth={4} />
          <circle cx={C} cy={C} r={70} fill="none" strokeWidth={1.6} />
          <circle cx={C - 82} cy={C} r={2.2} stroke="none" />
          <circle cx={C + 82} cy={C} r={2.2} stroke="none" />

          <text
            fontSize={nameSize}
            fontWeight={700}
            letterSpacing={1.6}
            stroke="none"
            fontFamily="var(--font-stack-latin)"
          >
            <textPath
              href={`#top-${uid}`}
              startOffset="50%"
              textAnchor="middle"
            >
              {nameEn}
            </textPath>
          </text>
          <text
            fontSize={10}
            fontWeight={600}
            letterSpacing={1.2}
            stroke="none"
            fontFamily="var(--font-stack-latin)"
          >
            <textPath
              href={`#bottom-${uid}`}
              startOffset="50%"
              textAnchor="middle"
            >
              {bottom}
            </textPath>
          </text>

          <CategoryMotif
            icon={icon}
            size={54}
            x={C - 27}
            y={C - 46}
            strokeWidth={2.4}
          />

          <text
            x={C}
            y={C + 36}
            textAnchor="middle"
            fontSize={host.name.ar.length > 12 ? 15 : 18}
            fontWeight={700}
            stroke="none"
            fontFamily="var(--font-stack-arabic)"
            direction="rtl"
          >
            {host.name.ar}
          </text>
        </g>
      </g>
    </svg>
  );
}
