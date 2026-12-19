import { getTranslations, setRequestLocale } from "next-intl/server";
import { CollectionCard } from "@/components/progress/collection-card";
import { ProgressTabs } from "@/components/progress/progress-tabs";
import { redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getMyProgress, type CollectionProgress } from "@/lib/data/progress";
import { getMyStamps } from "@/lib/data/visitor";

/** Completed first, then the ones still open, then events that are over. */
function order(c: CollectionProgress): number {
  if (c.done) return 0;
  return c.eventDates?.state === "ended" ? 2 : 1;
}

export default async function CollectionsPage({
  params,
}: PageProps<"/[locale]/collections">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host") return redirect({ href: "/host", locale });

  const t = await getTranslations("collections");
  const { collections } = await getMyProgress(
    viewer.userId,
    await getMyStamps(viewer.userId),
  );
  const done = collections.filter((c) => c.done).length;
  const sorted = [...collections].sort((a, b) => order(a) - order(b));

  return (
    <div className="flex flex-col gap-5">
      <ProgressTabs />
      {sorted.length === 0 ? (
        <p role="status" className="text-muted-foreground">
          {t("unavailable")}
        </p>
      ) : (
        <>
          <h1 className="text-title font-bold">
            {t("title", { done, total: collections.length })}
          </h1>
          <ul className="flex flex-col gap-3">
            {sorted.map((c) => (
              <CollectionCard key={c.slug} collection={c} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
