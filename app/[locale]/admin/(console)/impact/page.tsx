import { setRequestLocale } from "next-intl/server";
import { ImpactBoard } from "@/components/impact/impact-board";
import { isAdmin } from "@/lib/auth/require-admin";
import { createImpactClient, loadBoard } from "@/lib/impact/load";
import { readView } from "@/lib/impact/view";

/** The public board with a CSV download of the same totals. */
export default async function AdminImpactPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/impact">) {
  const { locale } = await params;
  const sample = readView((await searchParams).data);
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const board = await loadBoard(createImpactClient(), sample).catch(() => null);
  return (
    <ImpactBoard
      key={String(sample)}
      initial={board}
      sample={sample}
      exportable
    />
  );
}
