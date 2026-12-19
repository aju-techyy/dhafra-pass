import { redirect as redirectTo } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { Link } from "@/i18n/navigation";
import { canKeepPassport } from "@/lib/auth/keep-options";
import { safeReturnTo } from "@/lib/auth/return-to";
import { getViewer } from "@/lib/auth/viewer";
import { loadFormOptions } from "@/lib/data/form-options";
import { StartForm } from "./start-form";

/** ?returnTo=<path>: where to go once the passport exists, e.g. a host's page. */
export default async function StartPage({
  params,
  searchParams,
}: PageProps<"/[locale]/start">) {
  const { locale } = await params;
  const { returnTo } = await searchParams;
  setRequestLocale(locale);

  const viewer = await getViewer();
  const next = safeReturnTo(
    typeof returnTo === "string" ? returnTo : null,
    `/${locale}/passport`,
  );
  if (viewer?.displayName) redirectTo(next);

  const [t, tk, categories] = await Promise.all([
    getTranslations("start"),
    getTranslations("keep"),
    // Picking interests is optional, so it never stops someone from starting.
    loadFormOptions().then(
      (o) => o.categories,
      () => [],
    ),
  ]);
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
        <h1 className="text-title font-bold">{t("title")}</h1>
        <StartForm categories={categories} next={next} />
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
