import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center gap-4 px-4 py-10">
        <h1 className="text-title font-semibold">{t("notFoundTitle")}</h1>
        <p className="text-muted-foreground">{t("notFoundBody")}</p>
        <Link
          href="/"
          className={buttonVariants({
            size: "lg",
            className: "min-h-touch px-5",
          })}
        >
          {t("goHome")}
        </Link>
      </main>
    </>
  );
}
