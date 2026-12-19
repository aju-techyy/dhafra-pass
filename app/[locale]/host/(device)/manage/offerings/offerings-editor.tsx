"use client";

import { useLocale, useTranslations } from "next-intl";
import { selectClass, TextField } from "@/components/forms/field";
import { ItemEditor, ItemForm } from "@/components/host/item-editor";
import { useSave } from "@/components/host/use-save";
import { Label } from "@/components/ui/label";
import { saveOffering } from "@/lib/actions/host-manage";
import type { EditableOffering } from "@/lib/data/host-device";
import { pick } from "@/lib/data/types";
import { formatAmount } from "@/lib/format";

export function OfferingsEditor({
  hostId,
  offerings,
}: {
  hostId: string;
  offerings: EditableOffering[];
}) {
  const t = useTranslations("manage.offerings");
  const tk = useTranslations("offeringKind");
  const tc = useTranslations("common");
  const locale = useLocale();
  return (
    <ItemEditor
      hostId={hostId}
      table="offerings"
      items={offerings}
      labels={{ add: t("add"), empty: t("empty") }}
      describe={(o) => ({
        title: pick(o.title, locale),
        detail: [
          tk(o.kind),
          o.priceAed !== null &&
            tc("aed", { amount: formatAmount(o.priceAed, locale) }),
        ]
          .filter(Boolean)
          .join(" · "),
      })}
      form={(item, close) => (
        <OfferingForm hostId={hostId} item={item} close={close} />
      )}
    />
  );
}

function OfferingForm({
  hostId,
  item,
  close,
}: {
  hostId: string;
  item: EditableOffering | null;
  close: () => void;
}) {
  const t = useTranslations("manage.offerings");
  const tm = useTranslations("manage");
  const tk = useTranslations("offeringKind");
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
            saveOffering({
              hostId,
              id: item?.id ?? null,
              kind: text("kind"),
              titleEn: text("titleEn"),
              titleAr: text("titleAr"),
              descriptionEn: text("descriptionEn"),
              descriptionAr: text("descriptionAr"),
              price: text("price"),
            }),
          close,
        );
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="offering-kind">{t("kind")}</Label>
        <select
          id="offering-kind"
          name="kind"
          defaultValue={item?.kind ?? "product"}
          className={selectClass}
        >
          {(["product", "experience", "service"] as const).map((k) => (
            <option key={k} value={k}>
              {tk(k)}
            </option>
          ))}
        </select>
      </div>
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
        name="price"
        label={t("price")}
        defaultValue={item?.priceAed?.toString()}
        dir="ltr"
        inputMode="decimal"
        maxLength={12}
      />
      <TextField
        name="descriptionAr"
        label={t("descriptionAr")}
        defaultValue={item?.description.ar}
        dir="rtl"
        multiline
        maxLength={300}
      />
      <TextField
        name="descriptionEn"
        label={t("descriptionEn")}
        defaultValue={item?.description.en}
        dir="ltr"
        multiline
        maxLength={300}
      />
    </ItemForm>
  );
}
