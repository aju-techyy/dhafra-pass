import { useTranslations } from "next-intl";
import type { ReviewStory } from "@/lib/data/types";

/** A story's recording and text, as visitors will get it. */
export function StoryContent({
  story,
}: {
  story: Pick<ReviewStory, "audioUrl" | "transcriptAr" | "subtitleEn">;
}) {
  const t = useTranslations("host");
  return (
    <>
      {story.audioUrl && (
        <audio
          controls
          preload="none"
          src={story.audioUrl}
          className="w-full"
          data-testid="story-audio"
        >
          <track kind="captions" />
        </audio>
      )}
      {story.transcriptAr && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">
            {t("inArabic")}
          </p>
          <p lang="ar" dir="rtl" className="text-lg leading-loose">
            {story.transcriptAr}
          </p>
        </div>
      )}
      {story.subtitleEn && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">
            {t("inEnglish")}
          </p>
          <p lang="en" dir="ltr" className="leading-relaxed">
            {story.subtitleEn}
          </p>
        </div>
      )}
    </>
  );
}
