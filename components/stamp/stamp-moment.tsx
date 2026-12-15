"use client";

import { motion, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { SampleBadge } from "@/components/common/badges";
import { NamePrompt } from "@/components/passport/name-prompt";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { pick, type StampView } from "@/lib/data/types";
import type { Level } from "@/lib/progress/levels";
import { Stamp } from "./stamp";

export type StampMomentProps = {
  stamp: StampView;
  duplicate: boolean;
  isFirst: boolean;
  level: Level | null;
  needsName: boolean;
  onCollectAnother?: () => void;
};

/**
 * Full-screen stamp moment: the stamp presses down with an ink burst (+ haptic),
 * then the host's name, the story link and any new level appear one by one.
 */
export function StampMoment({
  stamp,
  duplicate,
  isFirst,
  level,
  needsName,
  onCollectAnother,
}: StampMomentProps) {
  const t = useTranslations("claim");
  const tl = useTranslations("levels");
  const locale = useLocale();
  const reduce = useReducedMotion() ?? false;
  const [askName, setAskName] = useState(needsName);
  const name = pick(stamp.host.name, locale);

  useEffect(() => {
    if (
      !duplicate &&
      typeof navigator !== "undefined" &&
      "vibrate" in navigator
    ) {
      navigator.vibrate?.([18, 40, 28]);
    }
  }, [duplicate]);

  const headline = duplicate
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
      role="dialog"
      aria-modal="true"
      aria-labelledby="stamp-moment-title"
      className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-paper px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
      data-testid="stamp-moment"
    >
      <div className="relative mt-4 flex items-center justify-center">
        {!reduce && !duplicate && (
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
        <motion.div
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
          className="text-title font-bold"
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
        {level && (
          <motion.p
            className="text-lg font-semibold"
            {...reveal(3)}
            data-testid="level-up"
          >
            {t("levelUp", { level: tl(level) })}
          </motion.p>
        )}

        <motion.div className="mt-2 flex w-full flex-col gap-2" {...reveal(4)}>
          <Link
            href={`/people/${stamp.host.slug}#stories`}
            className={buttonVariants({
              size: "lg",
              className: "min-h-14 text-base",
            })}
          >
            {t("readStory", { name })}
          </Link>
          {askName ? (
            <NamePrompt
              onSaved={() => setAskName(false)}
              onLater={() => setAskName(false)}
            />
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
        </motion.div>
      </div>
    </section>
  );
}
