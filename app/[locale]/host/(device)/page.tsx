import { MessageCircle, QrCode, ScanLine, Store, Users } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SampleBadge } from "@/components/common/badges";
import { NeedsSignalLink } from "@/components/host/needs-signal-link";
import { AppHeader } from "@/components/layout/app-header";
import { UnreadBadge } from "@/components/messages/unread-badge";
import { InstallButton } from "@/components/offline/install-button";
import { HostOfflineReady } from "@/components/offline/host-offline-ready";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts, visitorsToday } from "@/lib/data/host-device";
import { pick } from "@/lib/data/types";
import { selectHost } from "@/lib/hosts/select-host";
import { cn } from "@/lib/utils";

const bigButton =
  "flex min-h-36 flex-col gap-3 rounded-3xl text-2xl font-bold shadow-raised";

export default async function HostHomePage({
  params,
  searchParams,
}: PageProps<"/[locale]/host">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const t = await getTranslations("hostApp");
  const hosts = await getManagedHosts();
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
                        {x.id !== host.id && <UnreadBadge hostId={x.id} />}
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
              className={cn(buttonVariants({ size: "lg" }), bigButton)}
            >
              <QrCode className="size-12!" aria-hidden="true" />
              {t("showStamp")}
            </Link>

            {host.status === "approved" && (
              <NeedsSignalLink
                href={`/host/scan?h=${host.id}`}
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" }),
                  bigButton,
                )}
              >
                <ScanLine className="size-12!" aria-hidden="true" />
                {t("scanVisitor")}
              </NeedsSignalLink>
            )}

            <HostOfflineReady
              hosts={hosts.map(({ id, shortId }) => ({ id, shortId }))}
            />
            <InstallButton />

            <nav aria-label={t("more")} className="grid grid-cols-2 gap-3">
              <NeedsSignalLink
                href={`/host/messages?h=${host.id}`}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "lg" }),
                  "col-span-2 min-h-14 flex-wrap text-base ring-1 ring-border",
                )}
              >
                <MessageCircle aria-hidden="true" />
                {t("messages")}
                <UnreadBadge hostId={host.id} />
              </NeedsSignalLink>
              {(
                [
                  ["/host/visitors", t("myVisitors"), Users],
                  ["/host/manage", t("myPage"), Store],
                ] as const
              ).map(([href, label, Icon]) => (
                <NeedsSignalLink
                  key={href}
                  href={`${href}?h=${host.id}`}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "lg" }),
                    "min-h-14 flex-wrap ring-1 ring-border",
                  )}
                >
                  <Icon aria-hidden="true" />
                  {label}
                </NeedsSignalLink>
              ))}
            </nav>
          </>
        )}
      </main>
    </>
  );
}
