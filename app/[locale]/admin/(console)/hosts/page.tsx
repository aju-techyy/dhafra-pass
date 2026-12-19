import { Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { SampleBadge } from "@/components/common/badges";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { listHosts } from "@/lib/data/admin";
import { pick } from "@/lib/data/types";
import { HostRowActions } from "./host-row-actions";

export default async function AdminHostsPage({
  params,
}: PageProps<"/[locale]/admin/hosts">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const t = await getTranslations("admin");
  const hosts = await listHosts();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-bold">{t("hostsTitle")}</h1>
        <Link
          href="/admin/hosts/new"
          className={buttonVariants({
            size: "lg",
            className: "min-h-touch px-4",
          })}
        >
          <Plus aria-hidden="true" />
          {t("addHost")}
        </Link>
      </div>

      {hosts.length === 0 ? (
        <p className="text-muted-foreground">{t("noHosts")}</p>
      ) : (
        <ul
          className="flex flex-col divide-y rounded-2xl bg-card ring-1 ring-border"
          data-testid="admin-hosts"
        >
          {hosts.map((h) => (
            <li
              key={h.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {pick(h.name, locale)}
                  <span
                    className="font-normal text-muted-foreground"
                    lang={locale === "ar" ? "en" : "ar"}
                  >
                    {locale === "ar" ? h.name.en : h.name.ar}
                  </span>
                  {h.isSample && <SampleBadge />}
                </p>
                <p className="text-sm text-muted-foreground">
                  {pick(h.town.name, locale)} ·{" "}
                  <span
                    className={
                      h.status === "approved"
                        ? "text-success"
                        : h.status === "suspended"
                          ? "text-destructive"
                          : "text-warning"
                    }
                  >
                    {t(`status.${h.status}`)}
                  </span>
                </p>
              </div>
              <HostRowActions
                hostId={h.id}
                name={pick(h.name, locale)}
                status={h.status}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
