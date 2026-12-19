import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { getFormOptions } from "@/lib/data/admin";
import { listAchievements, listEvents } from "@/lib/data/admin-rules";
import { AchievementsEditor } from "./achievements-editor";

export default async function AdminAchievementsPage({
  params,
}: PageProps<"/[locale]/admin/achievements">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const [t, achievements, events, options] = await Promise.all([
    getTranslations("admin"),
    listAchievements(),
    listEvents(),
    getFormOptions(),
  ]);
  return (
    <>
      <h1 className="text-title font-bold">{t("navAchievements")}</h1>
      <AchievementsEditor
        achievements={achievements}
        events={events}
        categories={options.categories}
      />
    </>
  );
}
