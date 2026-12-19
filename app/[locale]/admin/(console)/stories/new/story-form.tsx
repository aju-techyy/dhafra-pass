"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { selectClass } from "@/components/forms/field";
import { ItemForm } from "@/components/host/item-editor";
import { useSave } from "@/components/host/use-save";
import type { Recording } from "@/components/host/voice-recorder";
import {
  attachRecording,
  NewStoryFields,
} from "@/components/stories/new-story-fields";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { addStory } from "@/lib/actions/admin-stories";
import type { HostChoice } from "@/lib/data/admin-stories";
import { pick } from "@/lib/data/types";

/** A story an organiser sends in for a host. */
export function StoryForm({
  hosts,
  selected,
}: {
  hosts: HostChoice[];
  selected: string;
}) {
  const t = useTranslations("admin.newStory");
  const tm = useTranslations("manage");
  const locale = useLocale();
  const router = useRouter();
  const hostField = useId();
  const [recording, setRecording] = useState<Recording | null>(null);
  const [busy, setBusy] = useState(false);
  const { save, saving, error, setError } = useSave();

  return (
    <div className="max-w-2xl">
      <ItemForm
        saving={saving}
        disabled={busy}
        error={error}
        onCancel={() => router.push("/admin/stories")}
        onSubmit={(form) => {
          if (!attachRecording(form, recording))
            return setError(tm("errors.audio"));
          const publish = form.get("publish") === "on";
          save(
            () => addStory(form),
            () =>
              router.push(
                `/admin/stories?status=${publish ? "published" : "pending"}`,
              ),
            publish ? t("published") : t("saved"),
          );
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={hostField}>{t("host")}</Label>
          <select
            id={hostField}
            name="hostId"
            defaultValue={selected}
            className={selectClass}
          >
            <option value="" disabled>
              {t("chooseHost")}
            </option>
            {hosts.map((h) => (
              <option key={h.id} value={h.id}>
                {pick(h.name, locale)} · {pick(h.town, locale)}
              </option>
            ))}
          </select>
        </div>
        <NewStoryFields
          recording={recording}
          onRecording={setRecording}
          onBusy={setBusy}
          recordLabel={t("record")}
        />
        <label className="flex min-h-touch items-center gap-3">
          <input type="checkbox" name="publish" className="size-5" />
          {t("publish")}
        </label>
      </ItemForm>
    </div>
  );
}
