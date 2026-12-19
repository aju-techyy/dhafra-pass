import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { ScanView } from "./scan-view";

export default async function ScanPage({
  params,
}: PageProps<"/[locale]/scan">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <ScanView />
    </Suspense>
  );
}
