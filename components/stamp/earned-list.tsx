"use client";

import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import {
  AchievementBadge,
  CollectionBadge,
} from "@/components/progress/badges";
import { pick } from "@/lib/data/types";
import type { NewlyEarned } from "@/lib/stamps/claim-service";

const FIRST_AT = 1.1; // seconds, after the stamp has landed
const EVERY = 0.75;

function earnedCount({ collections, achievements, level }: NewlyEarned) {
  return collections.length + achievements.length + (level ? 1 : 0);
}

/** Seconds until every new reward has appeared. */
export function earnedDuration(earned: NewlyEarned): number {
  const n = earnedCount(earned);
  return n === 0 ? 0 : FIRST_AT + n * EVERY;
}

/** New collections, achievements and level, popping in one by one. */
export function EarnedList({
  earned,
  reduce,
}: {
  earned: NewlyEarned;
  reduce: boolean;
}) {
  const t = useTranslations("claim");
  const tl = useTranslations("levels");
  const locale = useLocale();
  const count = earnedCount(earned);

  // A small buzz with each reward.
  useEffect(() => {
    if (reduce || !("vibrate" in navigator)) return;
    const timers = Array.from({ length: count }, (_, i) =>
      window.setTimeout(
        () => navigator.vibrate(12),
        (FIRST_AT + i * EVERY) * 1000,
      ),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [count, reduce]);

  if (count === 0) return null;

  const items = [
    ...earned.collections.map((c) => ({
      key: `c-${c.slug}`,
      testId: "earned-collection",
      badge: <CollectionBadge icon={c.icon} colorToken={c.colorToken} done />,
      kicker: t("collectionDone"),
      title: pick(c.name, locale),
      glow: `var(--${c.colorToken}, var(--ink))`,
    })),
    ...earned.achievements.map((a) => ({
      key: `a-${a.slug}`,
      testId: "earned-achievement",
      badge: <AchievementBadge icon={a.icon} earned />,
      kicker: t("achievementEarned"),
      title: pick(a.name, locale),
      glow: "var(--ink)",
    })),
  ];

  const pop = (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, scale: 0.6, y: 24 },
          animate: { opacity: 1, scale: 1, y: 0 },
          transition: {
            delay: FIRST_AT + i * EVERY,
            type: "spring" as const,
            stiffness: 380,
            damping: 17,
          },
        };

  return (
    <ul className="my-2 flex w-full flex-col gap-2" data-testid="earned">
      {items.map((item, i) => (
        <motion.li
          key={item.key}
          data-testid={item.testId}
          className="relative flex items-center gap-4 overflow-hidden rounded-2xl bg-card p-3 text-start shadow-raised ring-1 ring-border"
          {...pop(i)}
        >
          {!reduce && (
            <motion.span
              aria-hidden="true"
              className="absolute inset-0"
              style={{ background: item.glow }}
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.28, 0] }}
              transition={{ delay: FIRST_AT + i * EVERY, duration: 0.9 }}
            />
          )}
          {item.badge}
          <span className="relative flex min-w-0 flex-col">
            <span className="text-sm text-muted-foreground">{item.kicker}</span>
            <span className="text-lg leading-tight font-bold">
              {item.title}
            </span>
          </span>
        </motion.li>
      ))}
      {earned.level && (
        <motion.li
          data-testid="level-up"
          className="rounded-2xl border-2 border-dashed border-ink p-4 text-center text-lg font-bold text-ink"
          {...pop(items.length)}
        >
          {t("levelUp", { level: tl(earned.level) })}
        </motion.li>
      )}
    </ul>
  );
}
