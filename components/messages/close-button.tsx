"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { setEnquiryClosed } from "@/lib/actions/host-messages";
import { attempt } from "@/lib/attempt";

/** The host closes a conversation, or opens it again. */
export function CloseButton({
  enquiryId,
  hostId,
  closed,
}: {
  enquiryId: string;
  hostId: string;
  closed: boolean;
}) {
  const t = useTranslations("messages");
  const router = useRouter();
  const [busy, startBusy] = useTransition();
  return (
    <Button
      type="button"
      variant={closed ? "outline" : "ghost"}
      size="lg"
      className="min-h-12 px-4"
      disabled={busy}
      onClick={() =>
        startBusy(async () => {
          const result = await attempt(() =>
            setEnquiryClosed({ hostId, enquiryId, closed: !closed }),
          );
          if (!result.ok) toast.error(t(`errors.${result.error}`));
          router.refresh();
        })
      }
    >
      {closed ? t("reopen") : t("close")}
    </Button>
  );
}
