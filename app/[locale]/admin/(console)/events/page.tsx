import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { getFormOptions } from "@/lib/data/admin";
import { listEvents } from "@/lib/data/admin-rules";
import { EventsEditor } from "./events-editor";

export default async function AdminEventsPage({
  params,
}: PageProps<"/[locale]/admin/events">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const [t, events, options] = await Promise.all([
    getTranslations("admin"),
    listEvents(),
    getFormOptions(),
  ]);
  return (
    <>
      <h1 className="text-title font-bold">{t("navEvents")}</h1>
      <EventsEditor events={events} towns={options.towns} />
    </>
  );
}
