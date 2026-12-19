import { CloudOff } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { OfflineChoices } from "./offline-choices";

/**
 * Kept on every phone (phone-setup.tsx) and opened by the service worker when a
 * page needs signal and there is none, instead of the browser's error page.
 */
export default async function OfflinePage({
  params,
}: PageProps<"/[locale]/offline">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("offline");
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center">
        <CloudOff
          className="size-16 text-muted-foreground"
          aria-hidden="true"
        />
        <h1 className="text-title font-bold">{t("offline")}</h1>
        <p className="text-lg text-muted-foreground">{t("pageNeedsSignal")}</p>
        <Suspense>
          <OfflineChoices />
        </Suspense>
      </main>
    </>
  );
}
