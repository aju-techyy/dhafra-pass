import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ImpactBoard } from "@/components/impact/impact-board";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Link } from "@/i18n/navigation";
import { createImpactClient, loadBoard } from "@/lib/impact/load";
import { readView } from "@/lib/impact/view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/impact">): Promise<Metadata> {
  const { locale } = await params;
  const [t, ta] = await Promise.all([
    getTranslations({ locale, namespace: "impact" }),
    getTranslations({ locale, namespace: "app" }),
  ]);
  return { title: `${t("title")} · ${ta("name")}` };
}

/** Public, for a big screen. Totals only; see impact_board() in 0010. */
export default async function ImpactPage({
  params,
  searchParams,
}: PageProps<"/[locale]/impact">) {
  const { locale } = await params;
  const sample = readView((await searchParams).data);
  setRequestLocale(locale);
  const [t, board] = await Promise.all([
    getTranslations("app"),
    loadBoard(createImpactClient(), sample).catch(() => null),
  ]);

  return (
    <div className="theme-night night-sky flex flex-1 flex-col bg-background text-foreground">
      <div className="sadu-band h-3" aria-hidden="true" />
      <div className="mx-auto flex w-full max-w-[120rem] flex-1 flex-col gap-4 px-4 py-3 lg:px-8">
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex min-h-touch items-center font-heading text-lg font-bold lg:text-xl"
          >
            {t("name")}
          </Link>
          <LanguageSwitcher />
        </header>
        <main>
          <ImpactBoard key={String(sample)} initial={board} sample={sample} />
        </main>
      </div>
    </div>
  );
}
