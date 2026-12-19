"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import {
  ActiveField,
  EditList,
  TextsFields,
} from "@/components/admin/edit-list";
import { CheckList, RuleFields } from "@/components/admin/rule-fields";
import { selectClass } from "@/components/forms/field";
import { ItemForm } from "@/components/host/item-editor";
import { useSave } from "@/components/host/use-save";
import { Label } from "@/components/ui/label";
import { saveCollection } from "@/lib/actions/admin-rules";
import type { AdminCollection, AdminEvent } from "@/lib/data/admin-rules";
import { pick, type CategoryView } from "@/lib/data/types";
import {
  COLLECTION_KINDS,
  ruleFields,
  typeOfKind,
  type CollectionKind,
} from "@/lib/progress/rule-form";

type Options = {
  events: AdminEvent[];
  categories: CategoryView[];
  hosts: { value: string; label: string }[];
};

export function CollectionsEditor({
  collections,
  ...options
}: Options & { collections: AdminCollection[] }) {
  const t = useTranslations("admin.rules");
  const locale = useLocale();
  return (
    <EditList
      items={collections}
      addLabel={t("addCollection")}
      testId="admin-collection"
      row={(c) => (
        <div className="min-w-0">
          <p className="font-semibold">{pick(c.name, locale)}</p>
          <p className="text-sm text-muted-foreground">
            {pick(c.description, locale) || t(`kind.${c.kind}`)}
          </p>
        </div>
      )}
      form={(collection, close) => (
        <CollectionForm collection={collection} close={close} {...options} />
      )}
    />
  );
}

function CollectionForm({
  collection,
  close,
  events,
  categories,
  hosts,
}: Options & { collection: AdminCollection | null; close: () => void }) {
  const t = useTranslations("admin.rules");
  const id = useId();
  const [kind, setKind] = useState<CollectionKind>(
    collection?.kind ?? "category_set",
  );
  const { save, saving, error } = useSave();

  return (
    <ItemForm
      saving={saving}
      error={error}
      onCancel={close}
      onSubmit={(form) => save(() => saveCollection(form), close)}
    >
      <input type="hidden" name="id" value={collection?.id ?? ""} />
      <TextsFields
        name={collection?.name}
        description={collection?.description}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{t("kindLabel")}</Label>
        <select
          id={id}
          name="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as CollectionKind)}
          className={selectClass}
        >
          {COLLECTION_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`kind.${k}`)}
            </option>
          ))}
        </select>
      </div>
      {kind === "curated" && (
        <CheckList
          name="hostIds"
          legend={t("whichHosts")}
          items={hosts}
          selected={collection?.hostIds ?? []}
        />
      )}
      <RuleFields
        type={typeOfKind(kind)}
        initial={ruleFields(collection?.rule ?? null, typeOfKind(kind))}
        categories={categories}
        events={events}
        anyCategory={false}
      />
      <ActiveField active={collection?.active ?? true} />
    </ItemForm>
  );
}
