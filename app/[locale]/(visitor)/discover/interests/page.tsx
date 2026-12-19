import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { loadFormOptions } from "@/lib/data/form-options";
import { getMyInterests } from "@/lib/data/network";
import { InterestsForm } from "./interests-form";

export default async function InterestsPage({
  params,
}: PageProps<"/[locale]/discover/interests">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role !== "visitor") return redirect({ href: "/discover", locale });
  const [t, options, selected] = await Promise.all([
    getTranslations("discover"),
    loadFormOptions(),
    getMyInterests(viewer.userId),
  ]);
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <h1 className="text-title font-bold">{t("interestsTitle")}</h1>
      <InterestsForm categories={options.categories} selected={selected} />
    </div>
  );
}
