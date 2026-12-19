import { useTranslations } from "next-intl";
import type { ReviewStory } from "@/lib/data/types";

type Content = Pick<
  ReviewStory,
  "audioUrl" | "transcriptAr" | "subtitleEn" | "translated"
>;

/** The host's own words in Arabic, and the English below them. */
export function StoryText({ story }: { story: Omit<Content, "audioUrl"> }) {
  const t = useTranslations("host");
  return (
    <>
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
        <div className="flex flex-col gap-1" data-testid="story-english">
          <p className="text-xs font-medium text-muted-foreground">
            {story.translated ? t("inEnglishTranslated") : t("inEnglish")}
          </p>
          <p lang="en" dir="ltr" className="leading-relaxed">
            {story.subtitleEn}
          </p>
        </div>
      )}
    </>
  );
}

export function StoryAudio({
  url,
  ...events
}: { url: string } & Pick<React.ComponentProps<"audio">, "ref" | "onPlaying">) {
  return (
    <audio
      controls
      preload="none"
      src={url}
      className="w-full"
      data-testid="story-audio"
      {...events}
    >
      <track kind="captions" />
    </audio>
  );
}

/** A story's recording and text, for its host and for organisers. */
export function StoryContent({ story }: { story: Content }) {
  return (
    <>
      {story.audioUrl && <StoryAudio url={story.audioUrl} />}
      <StoryText story={story} />
    </>
  );
}
