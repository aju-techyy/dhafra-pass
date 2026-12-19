import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { getFormOptions, listHosts } from "@/lib/data/admin";
import { listCollections, listEvents } from "@/lib/data/admin-rules";
import { pick } from "@/lib/data/types";
import { CollectionsEditor } from "./collections-editor";

export default async function AdminCollectionsPage({
  params,
}: PageProps<"/[locale]/admin/collections">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const [t, collections, events, options, hosts] = await Promise.all([
    getTranslations("admin"),
    listCollections(),
    listEvents(),
    getFormOptions(),
    listHosts(),
  ]);
  // Approved ones, plus hosts that are in a collection already.
  const used = new Set(collections.flatMap((c) => c.hostIds));
  return (
    <>
      <h1 className="text-title font-bold">{t("navCollections")}</h1>
      <CollectionsEditor
        collections={collections}
        events={events}
        categories={options.categories}
        hosts={hosts
          .filter((h) => h.status === "approved" || used.has(h.id))
          .map((h) => ({
            value: h.id,
            label: `${pick(h.name, locale)} · ${pick(h.town.name, locale)}`,
          }))
          .sort((a, b) => a.label.localeCompare(b.label, locale))}
      />
    </>
  );
}
