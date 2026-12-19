import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { listHostChoices } from "@/lib/data/admin-stories";
import { StoryForm } from "./story-form";

export default async function NewStoryPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/stories/new">) {
  const { locale } = await params;
  const { host } = await searchParams;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const [t, hosts] = await Promise.all([
    getTranslations("admin"),
    listHostChoices(),
  ]);
  return (
    <>
      <h1 className="text-title font-bold">{t("addStory")}</h1>
      <StoryForm
        hosts={hosts}
        selected={hosts.find((h) => h.id === host)?.id ?? ""}
      />
    </>
  );
}
