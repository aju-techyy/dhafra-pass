"use client";

import { Flashlight, FlashlightOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type QrScannerType from "qr-scanner";
import { Button } from "@/components/ui/button";

type CameraState = "starting" | "running" | "denied" | "none" | "insecure";

/**
 * Camera QR scanner (qr-scanner: uses the native BarcodeDetector when present,
 * otherwise a small web worker). Calls onResult once per new code.
 */
export function Scanner({
  onResult,
  namespace = "scan",
}: {
  onResult: (text: string) => void;
  /** Whose words to use: visitors can type a code instead, hosts can't. */
  namespace?: "scan" | "visitorScan";
}) {
  const t = useTranslations(namespace);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScannerType | null>(null);
  const onResultRef = useRef(onResult);
  const [state, setState] = useState<CameraState>("starting");
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    let cancelled = false;
    let lastText = "";

    (async () => {
      // Browsers only allow the camera on https (or localhost).
      if (!window.isSecureContext) {
        setState("insecure");
        return;
      }
      const { default: QrScanner } = await import("qr-scanner");
      if (cancelled || !videoRef.current) return;
      if (!(await QrScanner.hasCamera())) {
        if (!cancelled) setState("none");
        return;
      }
      const scanner = new QrScanner(
        videoRef.current,
        (result) => {
          if (result.data && result.data !== lastText) {
            lastText = result.data;
            onResultRef.current(result.data);
          }
        },
        {
          preferredCamera: "environment",
          highlightScanRegion: true,
          highlightCodeOutline: true,
          maxScansPerSecond: 8,
          returnDetailedScanResult: true,
        },
      );
      scannerRef.current = scanner;
      try {
        await scanner.start();
        if (cancelled) return;
        setState("running");
        setHasTorch(await scanner.hasFlash());
      } catch {
        if (!cancelled) setState("denied");
      }
    })();

    return () => {
      cancelled = true;
      scannerRef.current?.destroy();
      scannerRef.current = null;
    };
  }, []);

  async function toggleTorch() {
    const scanner = scannerRef.current;
    if (!scanner) return;
    await scanner.toggleFlash();
    setTorchOn(scanner.isFlashOn());
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-foreground/90">
        <video
          ref={videoRef}
          className="size-full object-cover"
          muted
          playsInline
          aria-hidden="true"
        />
        {state !== "running" && (
          <p
            className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-background"
            role="status"
          >
            {state === "starting"
              ? t("starting")
              : state === "denied"
                ? t("denied")
                : state === "insecure"
                  ? t("insecure")
                  : t("noCamera")}
          </p>
        )}
      </div>
      {hasTorch && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="min-h-12 self-start"
          onClick={toggleTorch}
        >
          {torchOn ? (
            <FlashlightOff aria-hidden="true" />
          ) : (
            <Flashlight aria-hidden="true" />
          )}
          {torchOn ? t("torchOff") : t("torchOn")}
        </Button>
      )}
    </div>
  );
}
