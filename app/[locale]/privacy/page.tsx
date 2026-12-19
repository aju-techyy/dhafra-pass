import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { formatDay } from "@/lib/format";
import { canTranslate } from "@/lib/stories/translate";

const UPDATED = "2026-12-19";
const SECTIONS = [
  "store",
  "google",
  "use",
  "see",
  "where",
  "phone",
  "delete",
] as const;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  const [t, ta] = await Promise.all([
    getTranslations({ locale, namespace: "privacy" }),
    getTranslations({ locale, namespace: "app" }),
  ]);
  return { title: `${t("title")} · ${ta("name")}` };
}

export default async function PrivacyPage({
  params,
}: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("privacy");
  // Kept out of the (public) code on purpose; set it in Vercel.
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8">
        <header className="flex flex-col gap-1">
          <h1 className="text-title font-bold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("updated", { date: formatDay(UPDATED, locale) })}
          </p>
        </header>
        {SECTIONS.map((key) => (
          <section key={key} className="flex flex-col gap-1.5">
            <h2 className="text-lg font-semibold">{t(`${key}.title`)}</h2>
            <p className="leading-relaxed">{t(`${key}.body`)}</p>
            {key === "where" && canTranslate() && (
              <p className="leading-relaxed">{t("where.translate")}</p>
            )}
          </section>
        ))}
        {contact && (
          <p data-testid="privacy-contact">
            {t("contact")}{" "}
            <a
              href={`mailto:${contact}`}
              dir="ltr"
              className="inline-flex min-h-touch items-center font-medium underline underline-offset-4"
            >
              {contact}
            </a>
          </p>
        )}
      </main>
    </>
  );
}
