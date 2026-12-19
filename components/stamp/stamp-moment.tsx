"use client";

import { motion, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { SampleBadge } from "@/components/common/badges";
import { NamePrompt } from "@/components/passport/name-prompt";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { canKeepPassport } from "@/lib/auth/keep-options";
import { pick } from "@/lib/data/types";
import type { ClaimDone } from "@/lib/stamps/claim-outcome";
import { useModal } from "@/lib/use-modal";
import { EarnedList, earnedDuration } from "./earned-list";
import { Stamp } from "./stamp";

/** Ink splash: where each drop lands, its size and its palette colour. */
const DROPS = Array.from({ length: 12 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 12 + (i % 3) * 0.12;
  const reach = 150 + (i % 4) * 14;
  return {
    x: Math.round(Math.cos(angle) * reach),
    y: Math.round(Math.sin(angle) * reach),
    size: 8 + (i % 3) * 5,
    color: ["var(--primary)", "var(--ink)", "var(--success)"][i % 3],
  };
});

export type StampMomentProps = ClaimDone & {
  onCollectAnother?: () => void;
  /** Scanned without signal earlier; shown once it reached the passport. */
  synced?: boolean;
  /** Synced stamps are shown one after the other. */
  onContinue?: () => void;
};

/**
 * Full-screen stamp moment: the stamp presses down with an ink burst (+ haptic),
 * then the host's name and any new collections, achievements and level pop in
 * one by one, followed by the story link.
 */
export function StampMoment({
  stamp,
  duplicate,
  isFirst,
  needsName,
  isAnonymous,
  newlyEarned,
  story,
  onCollectAnother,
  synced = false,
  onContinue,
}: StampMomentProps) {
  const t = useTranslations("claim");
  const tk = useTranslations("keep");
  const tp = useTranslations("passport");
  const locale = useLocale();
  const reduce = useReducedMotion() ?? false;
  const [askName, setAskName] = useState(needsName);
  const name = pick(stamp.host.name, locale);
  const screen = useModal<HTMLElement>();

  useEffect(() => {
    if (
      !duplicate &&
      typeof navigator !== "undefined" &&
      "vibrate" in navigator
    ) {
      navigator.vibrate?.([18, 40, 28]);
    }
  }, [duplicate]);

  const headline = synced
    ? t("synced", { name })
    : duplicate
      ? t("duplicate", { name })
      : isFirst
        ? t("firstStamp")
        : t("metHost", { name });

  // Staggered reveal; instant when the user prefers reduced motion.
  const reveal = (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { delay: 0.55 + i * 0.18, duration: 0.35 },
        };

  return (
    <section
      ref={screen}
      role="dialog"
      aria-modal="true"
      aria-labelledby="stamp-moment-title"
      className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-paper px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
      data-testid="stamp-moment"
    >
      <div className="relative mt-4 flex items-center justify-center">
        {!reduce && (synced || !duplicate) && (
          <motion.span
            aria-hidden="true"
            className="absolute size-64 rounded-full"
            style={{
              background: `var(--cat-${stamp.host.categories[0]?.slug ?? "crafts"})`,
            }}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1.35, opacity: [0, 0.18, 0] }}
            transition={{ delay: 0.28, duration: 0.7, ease: "easeOut" }}
          />
        )}
        {!reduce &&
          (synced || !duplicate) &&
          DROPS.map((d, i) => (
            <motion.span
              key={i}
              aria-hidden="true"
              className="absolute rounded-full"
              style={{ width: d.size, height: d.size, background: d.color }}
              initial={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
              animate={{ x: d.x, y: d.y, scale: 1, opacity: [0, 1, 0] }}
              transition={{ delay: 0.22, duration: 0.6, ease: "easeOut" }}
            />
          ))}
        <motion.div
          className="relative"
          initial={reduce ? false : { scale: 1.9, opacity: 0, rotate: -14 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{
            type: "spring",
            stiffness: 420,
            damping: 18,
            mass: 0.9,
          }}
        >
          <Stamp
            host={stamp.host}
            day={stamp.stampDay}
            event={stamp.event}
            size={260}
            label={`${stamp.host.name.en} · ${stamp.host.name.ar}`}
          />
        </motion.div>
      </div>

      <div className="mt-6 flex w-full max-w-md flex-col items-center gap-3 text-center">
        <motion.h1
          id="stamp-moment-title"
          tabIndex={-1}
          data-autofocus
          className="text-title font-bold outline-none"
          {...reveal(0)}
        >
          {headline}
        </motion.h1>
        <motion.p
          className="flex items-center gap-2 text-muted-foreground"
          {...reveal(1)}
        >
          <span>{pick(stamp.host.town.name, locale)}</span>
          {stamp.host.isSample && <SampleBadge />}
        </motion.p>
        {stamp.event && (
          <motion.p
            className="rounded-full px-3 py-1 text-sm font-semibold text-white"
            style={{
              background: `var(--${stamp.event.colorToken}, var(--event-default))`,
            }}
            {...reveal(2)}
          >
            {t("eventEdition", { event: pick(stamp.event.name, locale) })}
          </motion.p>
        )}
        <EarnedList earned={newlyEarned} reduce={reduce} />

        <motion.div
          className="mt-2 flex w-full flex-col gap-2"
          {...(reduce
            ? {}
            : {
                initial: { opacity: 0 },
                animate: { opacity: 1 },
                transition: {
                  delay: Math.max(1.2, earnedDuration(newlyEarned)),
                  duration: 0.3,
                },
              })}
        >
          <Link
            href={
              story
                ? `/people/${stamp.host.slug}?story=${story.id}#story-${story.id}`
                : `/people/${stamp.host.slug}`
            }
            className={buttonVariants({
              size: "lg",
              className: "min-h-14 text-base",
            })}
          >
            {!story
              ? tp("viewHost", { name })
              : story.hasAudio
                ? t("listenStory", { name })
                : t("readStory", { name })}
          </Link>
          {askName ? (
            <NamePrompt
              onSaved={() => setAskName(false)}
              onLater={() => setAskName(false)}
            />
          ) : onContinue ? (
            <button
              type="button"
              onClick={onContinue}
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "min-h-12",
              })}
            >
              {t("continue")}
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/passport"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "min-h-12",
                })}
              >
                {t("toPassport")}
              </Link>
              {onCollectAnother ? (
                <button
                  type="button"
                  onClick={onCollectAnother}
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "min-h-12",
                  })}
                >
                  {t("collectAnother")}
                </button>
              ) : (
                <Link
                  href="/scan"
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "min-h-12",
                  })}
                >
                  {t("collectAnother")}
                </Link>
              )}
            </div>
          )}
          {isFirst && isAnonymous && canKeepPassport && !askName && (
            <Link
              href="/me#keep"
              className="mt-2 flex min-h-touch flex-col gap-0.5 rounded-2xl bg-card p-4 text-start ring-1 ring-border"
              data-testid="keep-offer"
            >
              <span className="font-semibold">{tk("title")}</span>
              <span className="text-sm text-muted-foreground">
                {tk("body")}
              </span>
            </Link>
          )}
        </motion.div>
      </div>
    </section>
  );
}
