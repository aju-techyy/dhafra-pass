import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer, homeFor } from "@/lib/auth/viewer";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (viewer) redirect({ href: homeFor(viewer.role), locale });

  const [t, tp] = await Promise.all([
    getTranslations("home"),
    getTranslations("privacy"),
  ]);

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-4 py-10">
        <h1 className="text-display font-bold">{t("title")}</h1>
        <Link
          href="/start"
          className={buttonVariants({
            size: "lg",
            className: "min-h-14 w-full text-base sm:w-auto sm:px-8",
          })}
        >
          {t("start")}
        </Link>
        <Link
          href="/discover"
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "min-h-14 w-full text-base sm:w-auto sm:px-8",
          })}
        >
          {t("discover")}
        </Link>
      </main>
      <footer className="mx-auto flex w-full max-w-3xl flex-wrap gap-x-6 px-4 pb-6">
        <Link
          href="/host/apply"
          className="inline-flex min-h-touch items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {t("becomeHost")}
        </Link>
        <Link
          href="/admin/login"
          className="inline-flex min-h-touch items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {t("organiser")}
        </Link>
        <Link
          href="/privacy"
          className="inline-flex min-h-touch items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {tp("title")}
        </Link>
      </footer>
    </>
  );
}
