import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { Link, redirect } from "@/i18n/navigation";
import { canKeepPassport } from "@/lib/auth/keep-options";
import { getViewer } from "@/lib/auth/viewer";
import { StartForm } from "./start-form";

export default async function StartPage({
  params,
}: PageProps<"/[locale]/start">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (viewer?.displayName) redirect({ href: "/passport", locale });

  const [t, tk] = await Promise.all([
    getTranslations("start"),
    getTranslations("keep"),
  ]);
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
        <h1 className="text-title font-bold">{t("title")}</h1>
        <StartForm />
        {canKeepPassport && (
          <Link
            href="/start/open"
            className="inline-flex min-h-touch items-center justify-center text-sm font-medium underline underline-offset-4"
          >
            {tk("haveOne")}
          </Link>
        )}
      </main>
    </>
  );
}
