"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

/** Links to recordings stop working after a while, so a failure says what to do. */
export function StoryAudio({
  url,
  ...events
}: { url: string } & Pick<React.ComponentProps<"audio">, "ref" | "onPlaying">) {
  const t = useTranslations("host");
  const [failed, setFailed] = useState(false);
  return (
    <>
      <audio
        controls
        preload="none"
        src={url}
        className="w-full"
        data-testid="story-audio"
        onError={() => setFailed(true)}
        {...events}
      >
        <track kind="captions" />
      </audio>
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("audioError")}
        </p>
      )}
    </>
  );
}
