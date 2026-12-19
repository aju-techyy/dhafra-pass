"use client";

import { Eye, EyeOff, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { setVisible } from "@/lib/actions/host-manage";
import { cn } from "@/lib/utils";
import { useSave } from "./use-save";

/** List with add, edit and hide/show, shared by offerings and rewards. */
export function ItemEditor<T extends { id: string; active: boolean }>({
  hostId,
  table,
  items,
  labels,
  describe,
  form,
}: {
  hostId: string;
  table: "offerings" | "rewards";
  items: T[];
  labels: { add: string; empty: string };
  describe: (item: T) => { title: string; detail: string };
  form: (item: T | null, close: () => void) => React.ReactNode;
}) {
  const t = useTranslations("manage");
  const { save, saving, error } = useSave();
  // An item's id, "new", or nothing open.
  const [open, setOpen] = useState<string | null>(null);
  const close = () => setOpen(null);

  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 && open !== "new" && (
        <p className="text-lg">{labels.empty}</p>
      )}
      {error && (
        <p role="alert" className="font-medium text-destructive">
          {error}
        </p>
      )}
      {items.length > 0 && (
        <ul className="flex flex-col gap-3">
          {items.map((item) => {
            const { title, detail } = describe(item);
            if (open === item.id)
              return <li key={item.id}>{form(item, close)}</li>;
            return (
              <li
                key={item.id}
                className={cn(
                  "flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border",
                  !item.active && "bg-muted",
                )}
                data-testid={`${table}-item`}
                data-active={item.active}
              >
                <div>
                  <p className="text-lg font-semibold">{title}</p>
                  <p className="text-muted-foreground">
                    {detail}
                    {!item.active && ` · ${t("hidden")}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="lg"
                    className="min-h-touch flex-1"
                    onClick={() => setOpen(item.id)}
                  >
                    <Pencil aria-hidden="true" />
                    {t("edit")}
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    className="min-h-touch flex-1"
                    disabled={saving}
                    onClick={() =>
                      save(() =>
                        setVisible({
                          hostId,
                          table,
                          id: item.id,
                          active: !item.active,
                        }),
                      )
                    }
                  >
                    {item.active ? (
                      <EyeOff aria-hidden="true" />
                    ) : (
                      <Eye aria-hidden="true" />
                    )}
                    {item.active ? t("hide") : t("show")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {open === "new" ? (
        form(null, close)
      ) : (
        <Button
          size="lg"
          className="min-h-14 text-base"
          onClick={() => setOpen("new")}
        >
          <Plus aria-hidden="true" />
          {labels.add}
        </Button>
      )}
    </div>
  );
}

/** Frame of an add/edit form: fields, error, Save and Cancel. */
export function ItemForm({
  onSubmit,
  onCancel,
  saving,
  disabled,
  error,
  children,
}: {
  onSubmit: (form: FormData) => void;
  onCancel: () => void;
  saving: boolean;
  disabled?: boolean;
  error: string | null;
  children: React.ReactNode;
}) {
  const tc = useTranslations("common");
  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-card ring-1 ring-border"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(new FormData(e.currentTarget));
      }}
    >
      {children}
      {error && (
        <p role="alert" className="font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <SubmitButton
          size="lg"
          className="min-h-12 flex-1"
          disabled={saving || disabled}
        >
          {saving ? tc("saving") : tc("save")}
        </SubmitButton>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          className="min-h-12"
          disabled={saving}
          onClick={onCancel}
        >
          {tc("cancel")}
        </Button>
      </div>
    </form>
  );
}
