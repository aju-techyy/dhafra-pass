import { setRequestLocale } from "next-intl/server";
import { ScanView } from "./scan-view";

export default async function ScanPage({
  params,
}: PageProps<"/[locale]/scan">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ScanView />;
}
