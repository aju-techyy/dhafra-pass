import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getTryHost } from "@/lib/try/try-host";
import { TryView } from "./try-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/try">): Promise<Metadata> {
  const { locale } = await params;
  const [t, ta] = await Promise.all([
    getTranslations({ locale, namespace: "try" }),
    getTranslations({ locale, namespace: "app" }),
  ]);
  return { title: `${t("metaTitle")} · ${ta("name")}` };
}

/** A real stamp from a sample host, with or without a phone. */
export default async function TryPage({ params }: PageProps<"/[locale]/try">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, host] = await Promise.all([
    getTranslations("try"),
    getTryHost().catch((e) => {
      console.error("try page", e);
      return null;
    }),
  ]);

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center gap-5 px-4 py-6 text-center">
        {host ? (
          <TryView host={host} />
        ) : (
          <>
            <h1 className="text-title font-bold">{t("awayTitle")}</h1>
            <Link
              href="/discover"
              className={buttonVariants({
                size: "lg",
                className: "min-h-12 px-6 text-base",
              })}
            >
              {t("awayDiscover")}
            </Link>
          </>
        )}
      </main>
    </>
  );
}
