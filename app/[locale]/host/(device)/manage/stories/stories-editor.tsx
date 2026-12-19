"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { SampleBadge } from "@/components/common/badges";
import { TextField } from "@/components/forms/field";
import { ItemForm } from "@/components/host/item-editor";
import { useSave } from "@/components/host/use-save";
import {
  VoiceRecorder,
  type Recording,
} from "@/components/host/voice-recorder";
import { StoryContent } from "@/components/stories/story-content";
import { StoryStatus } from "@/components/stories/story-status";
import { Button } from "@/components/ui/button";
import { removeStory, saveStory } from "@/lib/actions/host-manage";
import { pick, type ReviewStory } from "@/lib/data/types";
import { MAX_AUDIO_BYTES } from "@/lib/media/limits";

export function StoriesEditor({
  hostId,
  stories,
}: {
  hostId: string;
  stories: ReviewStory[];
}) {
  const t = useTranslations("manage.stories");
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      {adding ? (
        <StoryForm hostId={hostId} close={() => setAdding(false)} />
      ) : (
        <Button
          size="lg"
          className="min-h-14 text-base"
          onClick={() => setAdding(true)}
        >
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      )}
      {stories.length === 0 && !adding && (
        <p className="text-lg">{t("empty")}</p>
      )}
      <ul className="flex flex-col gap-3">
        {stories.map((s) => (
          <StoryCard key={s.id} hostId={hostId} story={s} />
        ))}
      </ul>
    </div>
  );
}

function StoryForm({ hostId, close }: { hostId: string; close: () => void }) {
  const t = useTranslations("manage.stories");
  const tm = useTranslations("manage");
  const [recording, setRecording] = useState<Recording | null>(null);
  const [busy, setBusy] = useState(false);
  const { save, saving, error, setError } = useSave();
  return (
    <ItemForm
      saving={saving}
      disabled={busy}
      error={error}
      onCancel={close}
      onSubmit={(form) => {
        form.set("hostId", hostId);
        if (recording) {
          if (recording.blob.size > MAX_AUDIO_BYTES)
            return setError(tm("errors.audio"));
          form.set("audio", recording.blob, "story");
          form.set("durationS", String(recording.seconds));
        }
        save(() => saveStory(form), close, t("sent"));
      }}
    >
      <VoiceRecorder
        value={recording}
        onChange={setRecording}
        onBusy={setBusy}
      />
      <TextField
        name="titleAr"
        label={t("titleAr")}
        dir="rtl"
        maxLength={120}
      />
      <TextField
        name="titleEn"
        label={t("titleEn")}
        hint={tm("oneLanguage")}
        dir="ltr"
        maxLength={120}
      />
      <TextField
        name="textAr"
        label={t("textAr")}
        dir="rtl"
        multiline
        maxLength={5000}
      />
      <TextField
        name="textEn"
        label={t("textEn")}
        dir="ltr"
        multiline
        maxLength={5000}
      />
    </ItemForm>
  );
}

function StoryCard({ hostId, story }: { hostId: string; story: ReviewStory }) {
  const t = useTranslations("manage.stories");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { save, saving, error } = useSave();
  const [asking, setAsking] = useState(false);
  return (
    <li
      className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
      data-testid="own-story"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{pick(story.title, locale)}</h2>
        <StoryStatus status={story.status} />
        {story.isSample && <SampleBadge />}
      </div>
      <StoryContent story={story} />
      {story.status !== "published" &&
        (asking ? (
          <div className="flex gap-2">
            <Button
              variant="destructive"
              size="lg"
              className="min-h-touch flex-1"
              disabled={saving}
              onClick={() =>
                save(
                  () => removeStory({ hostId, id: story.id }),
                  undefined,
                  t("removed"),
                )
              }
            >
              {t("removeYes")}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="min-h-touch"
              disabled={saving}
              onClick={() => setAsking(false)}
            >
              {tc("cancel")}
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="lg"
            className="min-h-touch self-start"
            onClick={() => setAsking(true)}
          >
            {t("remove")}
          </Button>
        ))}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
