"use client";

import { Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { TextField } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { Bilingual } from "@/lib/data/types";
import { cn } from "@/lib/utils";

/** A list where each item opens as a form in its place, with an "Add" button. */
export function EditList<T extends { id: string; active?: boolean }>({
  items,
  addLabel,
  row,
  form,
  testId,
}: {
  items: T[];
  addLabel: string;
  row: (item: T) => React.ReactNode;
  form: (item: T | null, close: () => void) => React.ReactNode;
  testId: string;
}) {
  const t = useTranslations("admin");
  // An item's id, "new", or nothing open.
  const [open, setOpen] = useState<string | null>(null);
  const close = () => setOpen(null);

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {open === "new" ? (
        form(null, close)
      ) : (
        <Button
          size="lg"
          className="min-h-12 self-start px-5"
          onClick={() => setOpen("new")}
        >
          <Plus aria-hidden="true" />
          {addLabel}
        </Button>
      )}
      <ul className="flex flex-col gap-3">
        {items.map((item) =>
          open === item.id ? (
            <li key={item.id}>{form(item, close)}</li>
          ) : (
            <li
              key={item.id}
              className={cn(
                "flex items-center gap-4 rounded-2xl bg-card p-4 ring-1 ring-border",
                item.active === false && "bg-muted",
              )}
              data-testid={testId}
            >
              <div className="flex min-w-0 flex-1 items-center gap-4">
                {row(item)}
              </div>
              {item.active === false && (
                <span className="text-sm text-muted-foreground">
                  {t("rules.hidden")}
                </span>
              )}
              <Button
                variant="outline"
                size="lg"
                className="min-h-touch"
                onClick={() => setOpen(item.id)}
              >
                <Pencil aria-hidden="true" />
                {t("edit")}
              </Button>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

/** Name, and description if asked for, in both languages. */
export function TextsFields({
  name,
  description,
}: {
  name?: Bilingual;
  /** null = this item has no description. */
  description: Bilingual | undefined | null;
}) {
  const t = useTranslations("admin.rules");
  const tf = useTranslations("admin.form");
  const tm = useTranslations("manage");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="nameEn"
          label={tf("nameEn")}
          dir="ltr"
          maxLength={80}
          defaultValue={name?.en}
        />
        <TextField
          name="nameAr"
          label={tf("nameAr")}
          dir="rtl"
          maxLength={80}
          defaultValue={name?.ar}
        />
        {description !== null && (
          <>
            <TextField
              name="descriptionEn"
              label={t("descriptionEn")}
              dir="ltr"
              maxLength={300}
              defaultValue={description?.en}
            />
            <TextField
              name="descriptionAr"
              label={t("descriptionAr")}
              dir="rtl"
              maxLength={300}
              defaultValue={description?.ar}
            />
          </>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{tm("oneLanguage")}</p>
    </>
  );
}

export function ActiveField({ active }: { active: boolean }) {
  const t = useTranslations("admin.rules");
  return (
    <label className="flex min-h-touch items-center gap-3">
      <input
        type="checkbox"
        name="active"
        defaultChecked={active}
        className="size-5"
      />
      {t("active")}
    </label>
  );
}
