"use client";

import { useLocale, useTranslations } from "next-intl";
import { TextField } from "@/components/forms/field";
import { ItemEditor, ItemForm } from "@/components/host/item-editor";
import { useSave } from "@/components/host/use-save";
import { saveReward } from "@/lib/actions/host-manage";
import type { EditableReward } from "@/lib/data/host-device";
import { pick } from "@/lib/data/types";
import { parseAmount } from "@/lib/amount";

export function RewardsEditor({
  hostId,
  rewards,
}: {
  hostId: string;
  rewards: EditableReward[];
}) {
  const t = useTranslations("manage.rewards");
  const locale = useLocale();
  return (
    <ItemEditor
      hostId={hostId}
      table="rewards"
      items={rewards}
      labels={{ add: t("add"), empty: t("empty") }}
      describe={(r) => ({
        title: pick(r.title, locale),
        detail: t("after", { count: r.stampsRequired }),
      })}
      form={(item, close) => (
        <RewardForm hostId={hostId} item={item} close={close} />
      )}
    />
  );
}

function RewardForm({
  hostId,
  item,
  close,
}: {
  hostId: string;
  item: EditableReward | null;
  close: () => void;
}) {
  const t = useTranslations("manage.rewards");
  const tm = useTranslations("manage");
  const { save, saving, error } = useSave();
  return (
    <ItemForm
      saving={saving}
      error={error}
      onCancel={close}
      onSubmit={(form) => {
        const text = (name: string) => String(form.get(name) ?? "");
        save(
          () =>
            saveReward({
              hostId,
              id: item?.id ?? null,
              titleEn: text("titleEn"),
              titleAr: text("titleAr"),
              // Reads Arabic digits too; the server checks the range.
              stampsRequired: parseAmount(text("stamps")),
            }),
          close,
        );
      }}
    >
      <TextField
        name="titleAr"
        label={tm("nameAr")}
        defaultValue={item?.title.ar}
        dir="rtl"
        maxLength={80}
      />
      <TextField
        name="titleEn"
        label={tm("nameEn")}
        hint={tm("oneLanguage")}
        defaultValue={item?.title.en}
        dir="ltr"
        maxLength={80}
      />
      <TextField
        name="stamps"
        label={t("stamps")}
        hint={t("stampsHint")}
        defaultValue={String(item?.stampsRequired ?? 3)}
        dir="ltr"
        inputMode="numeric"
        maxLength={2}
      />
    </ItemForm>
  );
}
