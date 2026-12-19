import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { loadFormOptions } from "@/lib/data/form-options";
import { ApplyForm } from "./apply-form";

/** Public: anyone can ask to become a host. An organiser approves first. */
export default async function ApplyPage({
  params,
}: PageProps<"/[locale]/host/apply">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, options] = await Promise.all([
    getTranslations("apply"),
    loadFormOptions(),
  ]);
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8">
        <h1 className="text-title font-bold">{t("title")}</h1>
        <ApplyForm options={options} />
      </main>
    </>
  );
}
