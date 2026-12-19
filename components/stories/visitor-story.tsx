"use client";

import { ChevronDown, Headphones } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SampleBadge } from "@/components/common/badges";
import { recordListen } from "@/lib/actions/visitor-stories";
import { attempt } from "@/lib/attempt";
import type { UnlockedStory } from "@/lib/data/hosts";
import { pick } from "@/lib/data/types";
import { StoryAudio } from "./story-audio";
import { StoryText } from "./story-content";

/**
 * An unlocked story. Playing the recording or opening the text counts as heard,
 * once. The text is a native <details>, so it also opens while the page's
 * scripts are still loading; the effect below then catches up.
 */
export function VisitorStory({
  story,
  heard: alreadyHeard,
  startOpen,
  counts,
}: {
  story: UnlockedStory;
  heard: boolean;
  /** The visitor tapped "Read <name>'s story" to get here. */
  startOpen: boolean;
  /** Only a visitor's passport collects stories. */
  counts: boolean;
}) {
  const t = useTranslations("host");
  const tc = useTranslations("claim");
  const locale = useLocale();
  const [heard, setHeard] = useState(alreadyHeard);
  const text = useRef<HTMLDetailsElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  // "waiting": it was heard, but there was no signal to save it.
  const progress = useRef<"new" | "sending" | "waiting" | "saved">(
    alreadyHeard ? "saved" : "new",
  );

  const record = useCallback(async () => {
    const { current } = progress;
    if (!counts || current === "sending" || current === "saved") return;
    progress.current = "sending";
    const result = await attempt(() => recordListen({ storyId: story.id }));
    if (!result.ok) {
      progress.current = result.error === "network" ? "waiting" : "new";
      return;
    }
    progress.current = "saved";
    setHeard(true);
    for (const c of result.earned.collections)
      toast.success(tc("collectionDone"), {
        description: pick(c.name, locale),
      });
    for (const a of result.earned.achievements)
      toast.success(tc("achievementEarned"), {
        description: pick(a.name, locale),
      });
  }, [counts, story.id, locale, tc]);

  useEffect(() => {
    if (text.current?.open || audio.current?.paused === false) void record();
    const onOnline = () => {
      if (progress.current === "waiting") void record();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [record]);

  return (
    <li
      id={`story-${story.id}`}
      className="flex scroll-mt-20 flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
      data-testid="visitor-story"
      data-heard={heard}
    >
      <h3 className="flex flex-wrap items-center gap-2 font-semibold">
        {pick(story.title, locale)}
        {story.isSample && <SampleBadge />}
        {heard && (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-success">
            <Headphones className="size-4" aria-hidden="true" />
            {t("heard")}
          </span>
        )}
      </h3>
      {story.audioUrl && (
        <StoryAudio
          ref={audio}
          url={story.audioUrl}
          onPlaying={() => void record()}
        />
      )}
      {(story.transcriptAr || story.subtitleEn) && (
        <details
          ref={text}
          open={startOpen}
          className="group"
          onToggle={(e) => {
            if (e.currentTarget.open) void record();
          }}
        >
          <summary className="flex min-h-touch cursor-pointer list-none items-center gap-2 rounded-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            <ChevronDown
              className="size-5 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
            {t("readText")}
          </summary>
          <div className="flex flex-col gap-3 pt-2">
            <StoryText story={story} />
          </div>
        </details>
      )}
    </li>
  );
}
