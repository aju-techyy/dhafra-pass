import { MessageCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { UnreadBadge } from "./unread-badge";

/** Header shortcut to the visitor's messages. */
export async function MessagesLink() {
  const t = await getTranslations("messages");
  return (
    <Link
      href="/messages"
      className="relative flex size-11 items-center justify-center rounded-lg hover:bg-muted"
    >
      <MessageCircle className="size-5" aria-hidden="true" />
      <span className="sr-only">{t("title")}</span>
      <UnreadBadge className="absolute end-0 top-0" />
    </Link>
  );
}
