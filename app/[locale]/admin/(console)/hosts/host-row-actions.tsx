"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { setHostStatus } from "@/lib/actions/admin-hosts";
import { PairDialog } from "./pair-dialog";

export function HostRowActions({
  hostId,
  name,
  status,
  phone,
}: {
  hostId: string;
  name: string;
  status: "pending" | "approved" | "suspended";
  phone: string | null;
}) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function changeStatus(next: "approved" | "suspended") {
    startTransition(async () => {
      const result = await setHostStatus({ hostId, status: next });
      if (result.ok) {
        toast.success(t("statusUpdated"));
        router.refresh();
      } else {
        toast.error(tc("tryAgain"));
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      {status !== "approved" ? (
        <Button
          size="lg"
          className="min-h-touch"
          disabled={pending}
          onClick={() => changeStatus("approved")}
        >
          {t("approve")}
        </Button>
      ) : (
        <Button
          size="lg"
          variant="outline"
          className="min-h-touch"
          disabled={pending}
          onClick={() => changeStatus("suspended")}
        >
          {t("suspend")}
        </Button>
      )}
      <PairDialog hostId={hostId} name={name} phone={phone} />
      <Link
        href={`/admin/hosts/${hostId}`}
        // One per host: preloading them all would load the whole list.
        prefetch={false}
        className={buttonVariants({
          variant: "ghost",
          size: "lg",
          className: "min-h-touch",
        })}
      >
        {t("edit")}
      </Link>
    </div>
  );
}
