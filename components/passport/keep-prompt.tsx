import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { canKeepPassport } from "@/lib/auth/keep-options";
import type { Viewer } from "@/lib/auth/viewer";

/** In messages: a passport that lives on one phone only could miss a reply. */
export async function KeepPrompt({ viewer }: { viewer: Viewer }) {
  if (!viewer.isAnonymous || !canKeepPassport) return null;
  const [t, tk] = await Promise.all([
    getTranslations("messages"),
    getTranslations("keep"),
  ]);
  return (
    <aside
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-paper p-4 ring-1 ring-border"
      data-testid="keep-prompt"
    >
      <div className="min-w-48 flex-1">
        <p className="font-semibold">{t("keepTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("keepBody")}</p>
      </div>
      <Link
        href="/me#keep"
        className={buttonVariants({
          variant: "outline",
          size: "lg",
          className: "min-h-touch px-4",
        })}
      >
        {tk("title")}
      </Link>
    </aside>
  );
}
