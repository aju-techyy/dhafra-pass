"use client";

import { CircleCheck, Gift } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState, useTransition } from "react";
import { Scanner } from "@/components/qr/scanner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  lookupVisitor,
  redeemReward,
  type ScannedVisitor,
} from "@/lib/actions/host-scan";
import { attempt } from "@/lib/attempt";
import { pick } from "@/lib/data/types";

type Reward = ScannedVisitor["rewards"][number];

type Step =
  | { name: "scan" }
  | { name: "checking" }
  | { name: "problem" }
  | { name: "choose" }
  // requestId stays the same on a retry, so a reward is never used twice.
  | { name: "confirm"; reward: Reward; requestId: string }
  | { name: "done"; reward: Reward };

export function VisitorScan({ hostId }: { hostId: string }) {
  const t = useTranslations("visitorScan");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [step, setStep] = useState<Step>({ name: "scan" });
  const [code, setCode] = useState("");
  const [visitor, setVisitor] = useState<ScannedVisitor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const onScan = useCallback(
    async (scanned: string) => {
      setStep({ name: "checking" });
      const result = await attempt(() =>
        lookupVisitor({ hostId, code: scanned.slice(0, 200) }),
      );
      if (!result.ok) {
        setError(result.error);
        setStep({ name: "problem" });
        return;
      }
      setError(null);
      setCode(scanned);
      setVisitor(result.visitor);
      setStep({ name: "choose" });
    },
    [hostId],
  );

  function restart() {
    setVisitor(null);
    setCode("");
    setError(null);
    setStep({ name: "scan" });
  }

  function go(next: Step) {
    setError(null);
    setStep(next);
  }

  const name = visitor?.name ?? t("noName");

  function confirm(reward: Reward, requestId: string) {
    setError(null);
    startSaving(async () => {
      const result = await attempt(() =>
        redeemReward({ hostId, code, rewardId: reward.id, requestId }),
      );
      if (result.ok) setStep({ name: "done", reward });
      else setError(result.error);
    });
  }

  const problem = error && (
    <p role="alert" className="font-medium text-destructive">
      {t(`errors.${error}`)}
    </p>
  );

  switch (step.name) {
    case "scan":
      return (
        <div className="flex flex-col gap-4">
          <p className="text-lg">{t("hint")}</p>
          <Scanner onResult={onScan} namespace="visitorScan" />
        </div>
      );

    case "checking":
      return (
        <p role="status" className="py-16 text-center text-lg">
          {t("checking")}
        </p>
      );

    case "problem":
      return (
        <div className="flex flex-col gap-4 py-8 text-lg">
          {problem}
          <Button size="lg" className="min-h-14 text-base" onClick={restart}>
            {t("scanAgain")}
          </Button>
        </div>
      );

    case "choose": {
      if (!visitor) return null;
      const ready = visitor.rewards.filter((r) => r.ready);
      const counting = visitor.rewards.filter((r) => !r.ready);
      return (
        <div className="flex flex-col gap-5">
          <h2 className="text-title font-bold" data-testid="scanned-visitor">
            {t("greeting", { name })}
          </h2>
          {visitor.rewards.length === 0 && (
            <div className="flex flex-col gap-3 rounded-2xl bg-muted p-4">
              <p className="text-lg">{t("noRewards")}</p>
              <Link
                href={`/host/manage/rewards?h=${hostId}`}
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "min-h-12",
                })}
              >
                {t("addReward")}
              </Link>
            </div>
          )}
          {ready.length > 0 && (
            <section className="flex flex-col gap-3">
              <h3 className="text-lg font-semibold">{t("redeem")}</h3>
              {ready.map((reward) => (
                <Button
                  key={reward.id}
                  size="lg"
                  className="min-h-24 flex-col gap-2 rounded-2xl text-xl font-bold whitespace-normal"
                  onClick={() =>
                    go({
                      name: "confirm",
                      reward,
                      requestId: crypto.randomUUID(),
                    })
                  }
                >
                  <Gift className="size-8!" aria-hidden="true" />
                  {pick(reward.title, locale)}
                </Button>
              ))}
            </section>
          )}
          {counting.length > 0 && (
            <ul className="flex flex-col gap-2" data-testid="rewards-counting">
              {counting.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-muted p-4"
                >
                  <span className="font-medium">{pick(r.title, locale)}</span>
                  <span className="text-sm text-muted-foreground">
                    {t("stampsOf", {
                      current: r.current,
                      required: r.required,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Button
            size="lg"
            variant="outline"
            className="min-h-14 text-base"
            onClick={restart}
          >
            {t("scanNext")}
          </Button>
        </div>
      );
    }

    case "confirm": {
      const { reward, requestId } = step;
      return (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2 rounded-3xl bg-paper p-8 text-center ring-1 ring-border">
            <p className="text-display font-bold" data-testid="confirm-what">
              {pick(reward.title, locale)}
            </p>
            <p className="text-lg text-muted-foreground">
              {t("rewardFor", { name })}
            </p>
          </div>
          {problem}
          <Button
            size="lg"
            className="min-h-16 text-xl font-bold"
            disabled={saving}
            onClick={() => confirm(reward, requestId)}
          >
            {saving ? tc("saving") : t("confirm")}
          </Button>
          <Button
            size="lg"
            variant="ghost"
            className="min-h-12"
            disabled={saving}
            onClick={() => go({ name: "choose" })}
          >
            {tc("back")}
          </Button>
        </div>
      );
    }

    case "done":
      return (
        <div
          className="flex flex-col items-center gap-5 py-8 text-center"
          data-testid="scan-done"
        >
          <CircleCheck className="size-24 text-success" aria-hidden="true" />
          <h2 role="status" className="text-display font-bold">
            {t("rewardDone", { reward: pick(step.reward.title, locale) })}
          </h2>
          <p className="text-lg text-muted-foreground">
            {t("rewardFor", { name })}
          </p>
          <Button
            size="lg"
            className="min-h-14 w-full text-base"
            onClick={restart}
          >
            {t("scanNext")}
          </Button>
          <Link
            href={`/host?h=${hostId}`}
            className={buttonVariants({
              variant: "outline",
              size: "lg",
              className: "min-h-14 w-full text-base",
            })}
          >
            {t("done")}
          </Link>
        </div>
      );
  }
}
