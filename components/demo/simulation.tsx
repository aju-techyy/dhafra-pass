"use client";

import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Stamp } from "@/components/stamp/stamp";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { pick } from "@/lib/data/types";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { HostScreen, VisitorScreen } from "./screens";
import { FIRST_DAY, HOST, SCENE_MS, SCENES, VISITOR } from "./story";

const REDUCED = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(REDUCED);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/**
 * Two phones playing one story by themselves. The screens are pictures (inert):
 * the captions tell the same story to screen readers.
 */
export function Simulation() {
  const t = useTranslations("demo");
  const th = useTranslations("home");
  const locale = useLocale();
  const ready = useHydrated();
  const reduce = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  // null: nobody chose yet, so it plays unless the phone asks for less motion.
  const [paused, setPaused] = useState<boolean | null>(null);
  const playing = paused === null ? !reduce : !paused;
  const ended = index >= SCENES.length;
  const endTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!playing || ended) return;
    const timer = window.setTimeout(() => setIndex((i) => i + 1), SCENE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, ended, index]);

  // The Next button is gone at the end: keep keyboard users on the page.
  useEffect(() => {
    if (ended) endTitle.current?.focus({ preventScroll: true });
  }, [ended]);

  if (ended)
    return (
      <section
        className="flex flex-1 flex-col items-center justify-center gap-5 text-center"
        data-testid="demo-end"
      >
        <Stamp host={HOST} day={FIRST_DAY} size={180} />
        <h2
          ref={endTitle}
          tabIndex={-1}
          className="text-title font-bold outline-none"
        >
          {t("endTitle")}
        </h2>
        {/* No prefetch: that page reads the database, this one never does. */}
        <Link
          href="/try"
          prefetch={false}
          className={buttonVariants({
            size: "lg",
            className: "min-h-14 w-full max-w-xs text-base",
          })}
        >
          {th("try")}
        </Link>
        <Button
          size="lg"
          variant="outline"
          className="min-h-12 px-5"
          onClick={() => {
            setIndex(0);
            setPaused(false);
          }}
        >
          <RotateCcw aria-hidden="true" />
          {t("replay")}
        </Button>
      </section>
    );

  const scene = SCENES[index];
  const phones = [
    { id: "visitor", name: VISITOR, Screen: VisitorScreen },
    { id: "host", name: HOST.name, Screen: HostScreen },
  ] as const;

  return (
    <section
      className="flex flex-col items-center gap-4"
      data-testid="demo"
      data-scene={scene.key}
    >
      <p
        aria-live="polite"
        className="flex min-h-14 items-center text-center text-lg font-medium md:min-h-8"
        data-testid="demo-caption"
      >
        {t(`scenes.${scene.key}`)}
      </p>

      <div className="flex w-full justify-center gap-10">
        {phones.map(({ id, name, Screen }) => (
          <div
            key={id}
            className={cn(
              "flex w-full max-w-72 flex-col items-center gap-2",
              id !== scene.phone && "max-md:hidden",
            )}
            data-testid={`demo-phone-${id}`}
          >
            <p className="font-heading font-semibold">
              {t("phoneOf", { name: pick(name, locale) })}
            </p>
            <div
              inert
              className={cn(
                "h-[29rem] w-full overflow-hidden rounded-[2rem] border-8 border-outline bg-background transition-shadow md:h-[27.5rem]",
                id === scene.phone && "shadow-raised",
              )}
            >
              <div
                key={scene.key}
                className="flex h-full animate-in flex-col gap-3 p-4 duration-300 fade-in"
              >
                <Screen scene={scene.key} reduce={reduce} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex w-full max-w-72 gap-1" aria-hidden="true">
        {SCENES.map(({ key }, i) => (
          <span
            key={key}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              i <= index ? "bg-ink" : "bg-press",
            )}
          />
        ))}
      </div>

      <div className="flex gap-3">
        <Button
          size="lg"
          variant="outline"
          className="min-h-12 min-w-28 px-4"
          disabled={!ready}
          onClick={() => setPaused(playing)}
        >
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? t("pause") : t("play")}
        </Button>
        <Button
          size="lg"
          className="min-h-12 min-w-28 px-4"
          disabled={!ready}
          onClick={() => setIndex((i) => i + 1)}
        >
          {t("next")}
          <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
