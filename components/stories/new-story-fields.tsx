"use client";

import { useTranslations } from "next-intl";
import { TextField } from "@/components/forms/field";
import {
  VoiceRecorder,
  type Recording,
} from "@/components/host/voice-recorder";
import { MAX_AUDIO_BYTES } from "@/lib/media/limits";

/** Recording, title and text of a new story, for hosts and for organisers. */
export function NewStoryFields({
  recording,
  onRecording,
  onBusy,
  recordLabel,
}: {
  recording: Recording | null;
  onRecording: (recording: Recording | null) => void;
  onBusy: (busy: boolean) => void;
  recordLabel: string;
}) {
  const t = useTranslations("manage.stories");
  const tm = useTranslations("manage");
  return (
    <>
      <VoiceRecorder
        value={recording}
        onChange={onRecording}
        onBusy={onBusy}
        recordLabel={recordLabel}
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
    </>
  );
}

/** Puts the recording in the form. False = too big to send. */
export function attachRecording(
  form: FormData,
  recording: Recording | null,
): boolean {
  if (!recording) return true;
  if (recording.blob.size > MAX_AUDIO_BYTES) return false;
  form.set("audio", recording.blob, "story");
  form.set("durationS", String(recording.seconds));
  return true;
}
