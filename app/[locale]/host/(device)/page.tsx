import { QrCode } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SampleBadge } from "@/components/common/badges";
import { AppHeader } from "@/components/layout/app-header";
import { HostOfflineReady } from "@/components/offline/host-offline-ready";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import {
  getManagedHosts,
  selectHost,
  visitorsToday,
} from "@/lib/data/host-device";
import { pick } from "@/lib/data/types";
import { cn } from "@/lib/utils";

export default async function HostHomePage({
  params,
  searchParams,
}: PageProps<"/[locale]/host">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);

  const viewer = await getViewer();
  const t = await getTranslations("hostApp");
  const hosts = viewer ? await getManagedHosts(viewer.userId) : [];
  const host = selectHost(hosts, h);
  const today = host ? await visitorsToday(host.id) : 0;

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
        {!host ? (
          <p className="text-lg" role="status">
            {t("noHosts")}
          </p>
        ) : (
          <>
            {hosts.length > 1 && (
              <nav aria-label={t("hostingAs")} className="flex flex-col gap-2">
                <p className="text-sm font-medium text-muted-foreground">
                  {t("hostingAs")}
                </p>
                <ul className="flex flex-wrap gap-2">
                  {hosts.map((x) => (
                    <li key={x.id}>
                      <Link
                        href={`/host?h=${x.id}`}
                        aria-current={x.id === host.id ? "true" : undefined}
                        className={cn(
                          buttonVariants({
                            variant: x.id === host.id ? "default" : "outline",
                            size: "lg",
                          }),
                          "min-h-12 px-4",
                        )}
                      >
                        {pick(x.name, locale)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}

            <header className="flex flex-col gap-1">
              <h1 className="flex flex-wrap items-center gap-2 text-display font-bold">
                {pick(host.name, locale)}
                {host.isSample && <SampleBadge />}
              </h1>
              <p
                className="text-lg text-muted-foreground"
                data-testid="visitors-today"
              >
                {t("visitorsToday", { count: today })}
              </p>
            </header>

            {host.status !== "approved" && (
              <p role="status" className="rounded-xl bg-muted p-4 font-medium">
                {host.status === "pending" ? t("pending") : t("suspended")}
              </p>
            )}

            <Link
              href={`/host/stamp?h=${host.id}`}
              className={cn(
                buttonVariants({ size: "lg" }),
                "flex min-h-40 flex-col gap-3 rounded-3xl text-2xl font-bold shadow-raised",
              )}
            >
              <QrCode className="size-12!" aria-hidden="true" />
              {t("showStamp")}
            </Link>

            <HostOfflineReady
              hosts={hosts.map(({ id, shortId }) => ({ id, shortId }))}
            />
          </>
        )}
      </main>
    </>
  );
}
