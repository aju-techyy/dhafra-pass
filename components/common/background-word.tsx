/**
 * A large, faint Arabic word in the empty space of a page. It takes only the
 * room that is left over, so it never sits behind text, a form or a QR code.
 */
export function BackgroundWord({ word }: { word: string }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative w-full flex-1 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 320 130"
        className="absolute inset-0 size-full max-h-56"
        fill="currentColor"
        opacity="0.07"
      >
        <text
          x="160"
          y="85"
          textAnchor="middle"
          direction="rtl"
          fontSize="76"
          fontWeight="700"
          fontFamily="var(--font-stack-display)"
          transform="rotate(-5 160 65)"
        >
          {word}
        </text>
      </svg>
    </div>
  );
}
