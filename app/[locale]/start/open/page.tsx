import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { KeepPassport } from "@/components/passport/keep-passport";
import { KeepProblem } from "@/components/passport/keep-problem";
import { Link, redirect } from "@/i18n/navigation";
import { canKeepPassport } from "@/lib/auth/keep-options";
import { getViewer } from "@/lib/auth/viewer";

/** Open a kept passport on this phone. */
export default async function OpenPassportPage({
  params,
  searchParams,
}: PageProps<"/[locale]/start/open">) {
  const { locale } = await params;
  const { problem } = await searchParams;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (viewer && !viewer.isAnonymous) redirect({ href: "/", locale });
  if (!canKeepPassport && !problem) redirect({ href: "/start", locale });

  const t = await getTranslations("keep");
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
        <h1 className="text-title font-bold">{t("openTitle")}</h1>
        <KeepProblem reason={problem} />
        <KeepPassport mode="open" />
        <Link
          href="/start"
          className="inline-flex min-h-touch items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {t("startNew")}
        </Link>
      </main>
    </>
  );
}
