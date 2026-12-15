import type { CategoryIcon } from "@/lib/data/types";

// One line-drawn motif per category, drawn in a 48×48 box with currentColor.
const PATHS: Record<CategoryIcon, React.ReactNode> = {
  // Palm & Date: palm tree with a date cluster
  palm: (
    <>
      <path d="M24 44 C23 36 25 28 24 20" />
      <path d="M24 20 C18 14 10 14 5 18" />
      <path d="M24 20 C30 14 38 14 43 18" />
      <path d="M24 20 C20 12 15 8 9 7" />
      <path d="M24 20 C28 12 33 8 39 7" />
      <path d="M24 20 C23 14 24 9 25 4" />
      <circle cx="21" cy="24" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="27" cy="24" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="24" cy="27" r="1.7" fill="currentColor" stroke="none" />
    </>
  ),
  // Hands of Al Dhafra: a Sadu band with zigzag and diamonds
  sadu: (
    <>
      <rect x="5" y="12" width="38" height="24" rx="1.5" />
      <path d="M5 24 L11 18 L17 24 L23 18 L29 24 L35 18 L43 26" />
      <path d="M5 30 L11 24 L17 30 L23 24 L29 30 L35 24 L43 32" />
      <path d="M9 8 L12 5 L15 8 L12 11 Z M21 8 L24 5 L27 8 L24 11 Z M33 8 L36 5 L39 8 L36 11 Z" />
      <path d="M9 40 L12 37 L15 40 L12 43 Z M21 40 L24 37 L27 40 L24 43 Z M33 40 L36 37 L39 40 L36 43 Z" />
    </>
  ),
  // Al Dhafra's Table: dallah coffee pot
  dallah: (
    <>
      <path d="M15 41 L33 41 L31 27 C30.5 22 17.5 22 17 27 Z" />
      <path d="M19.5 22.5 L21.5 14 L26.5 14 L28.5 22.5" />
      <path d="M20.5 14 L24 8 L27.5 14" />
      <circle cx="24" cy="6.5" r="1.6" />
      <path d="M17.5 28 C11 26 9 19 5 15" />
      <path d="M31 27 C39 27 39 37 31.5 37" />
    </>
  ),
  // The Sands: dunes under the sun
  dune: (
    <>
      <circle cx="33" cy="13" r="5.5" />
      <path d="M3 35 C11 26 20 26 28 35" />
      <path d="M17 35 C25 24 36 24 45 35" />
      <path d="M3 41 L45 41" />
      <path d="M8 45 L40 45" />
    </>
  ),
  // Keepers of Stories: falcon feather
  falcon: (
    <>
      <path d="M38 5 C40 20 30 34 10 43 C14 26 22 12 38 5 Z" />
      <path d="M38 5 C26 16 17 29 10 43" />
      <path d="M30 14 L34 19 M25 20 L30 26 M20 27 L25 33 M27 12 L22 13 M22 19 L16 20 M17 27 L12 28" />
    </>
  ),
  // Coast & Islands: dhow on the waves
  dhow: (
    <>
      <path d="M5 31 L43 31 L36 39 L12 39 Z" />
      <path d="M24 31 L24 5" />
      <path d="M24 7 C33 12 38 20 41 27 L24 27" />
      <path d="M4 44 C8 41 12 47 16 44 C20 41 24 47 28 44 C32 41 36 47 40 44 C42 43 43 43 44 44" />
    </>
  ),
};

export function CategoryMotif({
  icon,
  size = 48,
  x = 0,
  y = 0,
  strokeWidth = 2.2,
}: {
  icon: CategoryIcon;
  size?: number;
  x?: number;
  y?: number;
  strokeWidth?: number;
}) {
  const scale = size / 48;
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[icon]}
    </g>
  );
}

/** Standalone motif icon (e.g. category chips). */
export function MotifIcon({
  icon,
  className,
}: {
  icon: CategoryIcon;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <CategoryMotif icon={icon} />
    </svg>
  );
}
