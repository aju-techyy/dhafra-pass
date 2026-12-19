import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Simulation } from "@/components/demo/simulation";
import { AppHeader } from "@/components/layout/app-header";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/demo">): Promise<Metadata> {
  const { locale } = await params;
  const [t, ta] = await Promise.all([
    getTranslations({ locale, namespace: "demo" }),
    getTranslations({ locale, namespace: "app" }),
  ]);
  return { title: `${t("label")} · ${ta("name")}` };
}

/** Made-up people and data, all inside the page. A real stamp is on /try. */
export default async function DemoPage({
  params,
}: PageProps<"/[locale]/demo">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("demo");

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-1 px-4 py-4 md:py-2">
        {/* Stays in sight under the header, however far the page is scrolled. */}
        <p
          className="sticky top-[4.5rem] z-20 self-center rounded-full bg-sample px-3 py-1 text-sm font-semibold text-sample-foreground"
          data-testid="demo-label"
        >
          {t("label")} · {t("madeUp")}
        </p>
        <h1 className="text-center text-title font-bold">{t("title")}</h1>
        <Simulation />
      </main>
    </>
  );
}
