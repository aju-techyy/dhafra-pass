"use client";

import { Check, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setFollowing } from "@/lib/actions/visitor-network";
import { attempt } from "@/lib/attempt";

/**
 * A form, so a tap that comes before the page has finished loading (weak signal)
 * is kept by React and carried out, instead of being lost.
 */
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
  const [following, toggle, busy] = useActionState(async (now: boolean) => {
    const follow = !now;
    const result = await attempt(() => setFollowing({ hostId, follow }));
    if (!result.ok) {
      toast.error(tm(`errors.${result.error}`));
      return now;
    }
    if (follow) toast.success(t("followed", { name }));
    return follow;
  }, initial);
  const Icon = following ? Check : Plus;
  return (
    <form action={toggle}>
      <Button
        type="submit"
        size="lg"
        variant={following ? "outline" : "default"}
        className="min-h-12 px-5"
        aria-pressed={following}
        disabled={busy}
      >
        <Icon aria-hidden="true" />
        {following ? t("following") : t("follow")}
      </Button>
    </form>
  );
}
