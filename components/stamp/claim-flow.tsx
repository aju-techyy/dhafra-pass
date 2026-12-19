"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { ClaimDone } from "@/lib/stamps/claim-outcome";
import { submitClaim, type ClaimSource } from "@/lib/stamps/submit-claim";
import { QueuedMoment } from "./queued-moment";
import { StampMoment } from "./stamp-moment";

type State =
  | { kind: "claiming" }
  | { kind: "error"; error: string }
  | { kind: "queued" }
  | { kind: "done"; done: ClaimDone };

/**
 * Claims one stamp: makes sure there is a passport (silent anonymous start if
 * needed), posts the code with the moment it was scanned, then shows the stamp
 * moment. Without signal the scan is kept on the phone and sent later.
 */
export function ClaimFlow({
  source,
  scannedAt,
  onReset,
}: {
  source: ClaimSource;
  scannedAt: number;
  onReset?: () => void;
}) {
  const t = useTranslations("claim");
  const ts = useTranslations("scan");
  const [state, setState] = useState<State>({ kind: "claiming" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // run once (StrictMode double-invokes effects in dev)
    started.current = true;

    void submitClaim(source, scannedAt).then(setState);
  }, [source, scannedAt]);

  if (state.kind === "claiming") {
    return (
      <div
        className="flex flex-1 flex-col items-center justify-center gap-3 py-16"
        role="status"
      >
        <h1 className="sr-only">{ts("title")}</h1>
        <Loader2
          className="size-8 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
        <p className="text-muted-foreground">{t("claiming")}</p>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
        <h1 className="sr-only">{ts("title")}</h1>
        <p
          role="alert"
          className="max-w-sm text-lg font-medium"
          data-testid="claim-error"
          data-error={state.error}
        >
          {t(`errors.${state.error}` as "errors.unknown")}
        </p>
        {onReset ? (
          <button
            type="button"
            onClick={onReset}
            className={buttonVariants({
              size: "lg",
              className: "min-h-12 px-6",
            })}
          >
            {t("scanAgain")}
          </button>
        ) : (
          <Link
            href="/scan"
            className={buttonVariants({
              size: "lg",
              className: "min-h-12 px-6",
            })}
          >
            {t("scanAgain")}
          </Link>
        )}
      </div>
    );
  }

  if (state.kind === "queued") return <QueuedMoment onReset={onReset} />;

  return <StampMoment {...state.done} onCollectAnother={onReset} />;
}
