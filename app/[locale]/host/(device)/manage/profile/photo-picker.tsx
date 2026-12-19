"use client";

import { Camera } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { HostAvatar } from "@/components/common/avatar";
import { useSave } from "@/components/host/use-save";
import { Button, buttonVariants } from "@/components/ui/button";
import { savePhoto } from "@/lib/actions/host-manage";
import { resizePhoto } from "@/lib/media/resize-photo";
import { cn } from "@/lib/utils";

export function PhotoPicker({
  hostId,
  name,
  photoUrl,
}: {
  hostId: string;
  name: string;
  photoUrl: string | null;
}) {
  const t = useTranslations("manage");
  const tc = useTranslations("common");
  const { save, saving, error, setError } = useSave();
  const [preparing, setPreparing] = useState(false);
  const busy = saving || preparing;

  function send(photo: Blob | null) {
    const form = new FormData();
    form.set("hostId", hostId);
    if (photo) form.set("photo", photo, "photo.jpg");
    save(() => savePhoto(form));
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same picture can be picked again
    if (!file) return;
    setPreparing(true);
    const photo = await resizePhoto(file);
    setPreparing(false);
    if (photo) send(photo);
    else setError(t("errors.photo"));
  }

  return (
    <section className="flex items-center gap-4">
      <HostAvatar name={name} photoUrl={photoUrl} size={96} />
      <div className="flex flex-col items-start gap-2">
        <label
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "min-h-12 cursor-pointer px-4 focus-within:ring-3 focus-within:ring-ring/50",
            busy && "pointer-events-none opacity-50",
          )}
        >
          <Camera aria-hidden="true" />
          {busy
            ? tc("saving")
            : photoUrl
              ? t("profile.changePhoto")
              : t("profile.addPhoto")}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={onPick}
          />
        </label>
        {photoUrl && (
          <Button
            variant="ghost"
            size="lg"
            className="min-h-touch"
            disabled={busy}
            onClick={() => send(null)}
          >
            {t("profile.removePhoto")}
          </Button>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
