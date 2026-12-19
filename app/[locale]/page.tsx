import { CirclePlay } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BackgroundWord } from "@/components/common/background-word";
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

  const links = [
    ["/try", t("try")],
    ["/impact", t("board")],
    ["/host/apply", t("becomeHost")],
    ["/admin/login", t("organiser")],
    ["/privacy", tp("title")],
  ] as const;

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-5 px-4 py-10">
        <BackgroundWord word="حياكم" />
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
        <Link
          href="/demo"
          className={buttonVariants({
            variant: "ghost",
            size: "lg",
            className: "min-h-14 w-full text-base sm:w-auto sm:px-8",
          })}
        >
          <CirclePlay className="size-5!" aria-hidden="true" />
          {t("demo")}
        </Link>
        <BackgroundWord word="الظفرة" />
      </main>
      <footer className="mx-auto flex w-full max-w-3xl flex-wrap gap-x-6 px-4 pb-6">
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-touch items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            {label}
          </Link>
        ))}
      </footer>
    </>
  );
}
