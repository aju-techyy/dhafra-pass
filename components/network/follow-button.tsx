"use client";

import { Check, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setFollowing } from "@/lib/actions/visitor-network";
import { attempt } from "@/lib/attempt";

export function FollowButton({
  hostId,
  name,
  following: initial,
}: {
  hostId: string;
  name: string;
  following: boolean;
}) {
  const t = useTranslations("host");
  const tm = useTranslations("messages");
  const [following, setFollowingState] = useState(initial);
  const [busy, startBusy] = useTransition();
  const Icon = following ? Check : Plus;
  return (
    <Button
      type="button"
      size="lg"
      variant={following ? "outline" : "default"}
      className="min-h-12 px-5"
      aria-pressed={following}
      disabled={busy}
      onClick={() =>
        startBusy(async () => {
          const follow = !following;
          const result = await attempt(() => setFollowing({ hostId, follow }));
          if (!result.ok) {
            toast.error(tm(`errors.${result.error}`));
            return;
          }
          setFollowingState(follow);
          if (follow) toast.success(t("followed", { name }));
        })
      }
    >
      <Icon aria-hidden="true" />
      {following ? t("following") : t("follow")}
    </Button>
  );
}
