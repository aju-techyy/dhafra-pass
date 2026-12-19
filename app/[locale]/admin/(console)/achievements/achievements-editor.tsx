"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import {
  ActiveField,
  EditList,
  TextsFields,
} from "@/components/admin/edit-list";
import { RuleFields } from "@/components/admin/rule-fields";
import { selectClass } from "@/components/forms/field";
import { ItemForm } from "@/components/host/item-editor";
import { useSave } from "@/components/host/use-save";
import { AchievementBadge } from "@/components/progress/badges";
import { Label } from "@/components/ui/label";
import { saveAchievement } from "@/lib/actions/admin-rules";
import type { AdminAchievement, AdminEvent } from "@/lib/data/admin-rules";
import { pick, type CategoryView } from "@/lib/data/types";
import { ACHIEVEMENT_ICONS } from "@/lib/progress/icons";
import { ACHIEVEMENT_TYPES, ruleFields } from "@/lib/progress/rule-form";

type Options = { events: AdminEvent[]; categories: CategoryView[] };

export function AchievementsEditor({
  achievements,
  ...options
}: Options & { achievements: AdminAchievement[] }) {
  const t = useTranslations("admin.rules");
  const locale = useLocale();
  return (
    <EditList
      items={achievements}
      addLabel={t("addAchievement")}
      testId="admin-achievement"
      row={(a) => (
        <>
          <AchievementBadge icon={a.icon} earned size={44} />
          <div className="min-w-0">
            <p className="font-semibold">{pick(a.name, locale)}</p>
            <p className="text-sm text-muted-foreground">
              {pick(a.description, locale) ||
                (a.rule && t(`type.${a.rule.type}`))}
            </p>
          </div>
        </>
      )}
      form={(achievement, close) => (
        <AchievementForm achievement={achievement} close={close} {...options} />
      )}
    />
  );
}

function AchievementForm({
  achievement,
  close,
  events,
  categories,
}: Options & { achievement: AdminAchievement | null; close: () => void }) {
  const t = useTranslations("admin.rules");
  const id = useId();
  const initial = ruleFields(achievement?.rule ?? null, "distinct_hosts");
  const [type, setType] = useState(initial.type);
  const { save, saving, error } = useSave();

  return (
    <ItemForm
      saving={saving}
      error={error}
      onCancel={close}
      onSubmit={(form) => save(() => saveAchievement(form), close)}
    >
      <input type="hidden" name="id" value={achievement?.id ?? ""} />
      <TextsFields
        name={achievement?.name}
        description={achievement?.description}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{t("typeLabel")}</Label>
        <select
          id={id}
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          className={selectClass}
        >
          {ACHIEVEMENT_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`type.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <RuleFields
        // The highest number depends on the type, so start that field again.
        key={type}
        type={type}
        initial={initial}
        categories={categories}
        events={events}
        anyCategory
      />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("icon")}</legend>
        <div className="flex flex-wrap gap-2">
          {ACHIEVEMENT_ICONS.map((icon) => (
            <label
              key={icon}
              className="flex items-center rounded-xl p-2 ring-1 ring-border has-checked:bg-accent has-checked:ring-2 has-checked:ring-ring has-focus-visible:ring-3"
            >
              <input
                type="radio"
                name="icon"
                value={icon}
                defaultChecked={icon === (achievement?.icon ?? "stamp")}
                aria-label={t(`icons.${icon}`)}
                className="sr-only"
              />
              <AchievementBadge icon={icon} earned size={44} />
            </label>
          ))}
        </div>
      </fieldset>
      <ActiveField active={achievement?.active ?? true} />
    </ItemForm>
  );
}
