"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Renders text as a QR code (SVG, generated locally by `qrcode`).
 * Pure black on white is a scanning requirement, not a theme choice.
 */
export function QrSvg({
  value,
  className,
  label,
}: {
  value: string;
  className?: string;
  label?: string;
}) {
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(value, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 2,
      color: { dark: "#000000ff", light: "#ffffffff" },
    }).then((out) => {
      if (!cancelled) setSvg(out);
    });
    return () => {
      cancelled = true;
    };
  }, [value]);

  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "aspect-square bg-white [&>svg]:block [&>svg]:size-full",
        className,
      )}
      // Trusted: SVG markup produced by the qrcode library from our own string.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
