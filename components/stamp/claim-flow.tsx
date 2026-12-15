"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { StampView } from "@/lib/data/types";
import type { Level } from "@/lib/progress/levels";
import { ensureVisitorSession } from "@/lib/supabase/ensure-session";
import { StampMoment } from "./stamp-moment";

type ClaimSource = { payload: string } | { code: string };

type State =
  | { kind: "claiming" }
  | { kind: "error"; error: string }
  | {
      kind: "done";
      stamp: StampView;
      duplicate: boolean;
      isFirst: boolean;
      level: Level | null;
      needsName: boolean;
    };

const KNOWN_ERRORS = new Set([
  "expired",
  "not_yet_valid",
  "future_scan",
  "too_old",
  "invalid_code",
  "unknown_host",
  "own_stamp",
  "rate_limited",
  "offline_limit",
  "no_session",
  "network",
]);

/**
 * Claims one stamp: makes sure there is a passport (silent anonymous start if
 * needed), posts the code with the moment it was scanned, then shows the stamp moment.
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
  const [state, setState] = useState<State>({ kind: "claiming" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // run once (StrictMode double-invokes effects in dev)
    started.current = true;

    (async () => {
      const session = await ensureVisitorSession().catch(() => ({
        ok: false as const,
        error: "failed" as const,
      }));
      if (!session.ok) {
        setState({
          kind: "error",
          error:
            session.error === "rate_limited" ? "rate_limited" : "no_session",
        });
        return;
      }
      try {
        const res = await fetch("/api/stamps/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...source,
            ...("payload" in source ? { scannedAt } : {}),
          }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.ok || !body.stamp) {
          const error =
            typeof body?.error === "string" && KNOWN_ERRORS.has(body.error)
              ? body.error
              : "unknown";
          setState({ kind: "error", error });
          return;
        }
        setState({
          kind: "done",
          stamp: body.stamp,
          duplicate: body.duplicate,
          isFirst: body.isFirst === true,
          level: body.newlyEarned?.level ?? null,
          needsName: body.needsName === true,
        });
      } catch {
        // Phase 2 adds the offline queue; for now ask the visitor to retry online.
        setState({ kind: "error", error: "network" });
      }
    })();
  }, [source, scannedAt]);

  if (state.kind === "claiming") {
    return (
      <div
        className="flex flex-1 flex-col items-center justify-center gap-3 py-16"
        role="status"
      >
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

  return (
    <StampMoment
      stamp={state.stamp}
      duplicate={state.duplicate}
      isFirst={state.isFirst}
      level={state.level}
      needsName={state.needsName}
      onCollectAnother={onReset}
    />
  );
}
