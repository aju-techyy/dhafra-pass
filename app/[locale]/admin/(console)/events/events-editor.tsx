"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { EditList, TextsFields } from "@/components/admin/edit-list";
import { SampleBadge } from "@/components/common/badges";
import { selectClass } from "@/components/forms/field";
import { ItemForm } from "@/components/host/item-editor";
import { useSave } from "@/components/host/use-save";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveEvent } from "@/lib/actions/admin-rules";
import type { AdminEvent } from "@/lib/data/admin-rules";
import type { FormOptions } from "@/lib/data/form-options";
import { pick } from "@/lib/data/types";
import { EVENT_COLORS } from "@/lib/events/event-form";
import { formatDay } from "@/lib/format";

export function EventsEditor({
  events,
  towns,
}: {
  events: AdminEvent[];
  towns: FormOptions["towns"];
}) {
  const t = useTranslations("admin.events");
  const locale = useLocale();
  return (
    <EditList
      items={events}
      addLabel={t("add")}
      testId="admin-event"
      row={(e) => {
        const town = towns.find((x) => x.id === e.townId);
        return (
          <>
            <span
              aria-hidden="true"
              className="size-5 shrink-0 rounded-full"
              style={{ background: `var(--${e.color})` }}
            />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {pick(e.name, locale)}
                {e.isSample && <SampleBadge />}
              </p>
              <p className="text-sm text-muted-foreground">
                {formatDay(e.firstDay, locale)} – {formatDay(e.lastDay, locale)}
                {" · "}
                {town ? pick(town.name, locale) : t("everywhere")}
              </p>
            </div>
          </>
        );
      }}
      form={(event, close) => (
        <EventForm event={event} towns={towns} close={close} />
      )}
    />
  );
}

function EventForm({
  event,
  towns,
  close,
}: {
  event: AdminEvent | null;
  towns: FormOptions["towns"];
  close: () => void;
}) {
  const t = useTranslations("admin.events");
  const tf = useTranslations("admin.form");
  const locale = useLocale();
  const id = useId();
  const { save, saving, error } = useSave();

  return (
    <ItemForm
      saving={saving}
      error={error}
      onCancel={close}
      onSubmit={(form) => save(() => saveEvent(form), close)}
    >
      <input type="hidden" name="id" value={event?.id ?? ""} />
      <TextsFields name={event?.name} description={null} />
      <div className="grid gap-4 sm:grid-cols-2">
        {(["firstDay", "lastDay"] as const).map((field) => (
          <div key={field} className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-${field}`}>{t(field)}</Label>
            <Input
              id={`${id}-${field}`}
              name={field}
              type="date"
              defaultValue={event?.[field]}
              className="h-11 text-base"
            />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-town`}>{tf("town")}</Label>
        <select
          id={`${id}-town`}
          name="townId"
          defaultValue={event?.townId ?? ""}
          className={selectClass}
        >
          <option value="">{t("everywhere")}</option>
          {towns.map((town) => (
            <option key={town.id} value={town.id}>
              {pick(town.name, locale)}
            </option>
          ))}
        </select>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("color")}</legend>
        <div className="flex flex-wrap gap-2">
          {EVENT_COLORS.map((color) => (
            <label
              key={color}
              className="flex min-h-touch items-center gap-2 rounded-lg px-3 text-sm ring-1 ring-border has-checked:bg-accent"
            >
              <input
                type="radio"
                name="color"
                value={color}
                defaultChecked={color === (event?.color ?? "event-default")}
                className="size-5"
              />
              <span
                aria-hidden="true"
                className="size-5 rounded-full"
                style={{ background: `var(--${color})` }}
              />
              {t(`colors.${color}`)}
            </label>
          ))}
        </div>
      </fieldset>
    </ItemForm>
  );
}
