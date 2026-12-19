import { getTranslations, setRequestLocale } from "next-intl/server";
import { PeopleTabs } from "@/components/network/people-tabs";
import { getViewer } from "@/lib/auth/viewer";
import { loadFormOptions } from "@/lib/data/form-options";
import { getApprovedHosts, getMyInterests } from "@/lib/data/network";
import { getMyStamps } from "@/lib/data/visitor";
import { DiscoverView } from "./discover-view";

/** Public: everyone you could meet, by category and town. */
export default async function DiscoverPage({
  params,
  searchParams,
}: PageProps<"/[locale]/discover">) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);

  const viewer = await getViewer();
  const visitor = viewer?.role === "visitor" ? viewer : null;
  const noInterests: string[] = [];
  const [t, options, hosts, stamps, interestIds] = await Promise.all([
    getTranslations("discover"),
    loadFormOptions(),
    getApprovedHosts(),
    visitor ? getMyStamps(visitor.userId) : [],
    visitor ? getMyInterests(visitor.userId) : noInterests,
  ]);
  const known = (list: { slug: string }[], slug: unknown) =>
    list.find((x) => x.slug === slug)?.slug ?? null;

  return (
    <div className="flex flex-col gap-5">
      {viewer && <PeopleTabs />}
      <h1 className="text-title font-bold">{t("title")}</h1>
      <DiscoverView
        hosts={hosts}
        categories={options.categories}
        towns={options.towns}
        interests={options.categories
          .filter((c) => interestIds.includes(c.id))
          .map((c) => c.slug)}
        met={[...new Set(stamps.map((s) => s.host.id))]}
        initial={{
          category: known(options.categories, query.category),
          town: known(options.towns, query.town),
        }}
        canPick={visitor !== null}
      />
    </div>
  );
}
