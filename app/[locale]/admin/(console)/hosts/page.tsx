import { FileUp, Plus } from "lucide-react";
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
  searchParams,
}: PageProps<"/[locale]/admin/hosts">) {
  const { locale } = await params;
  const onlyPending = (await searchParams).status === "pending";
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const t = await getTranslations("admin");
  const all = await listHosts();
  const pending = all.filter((h) => h.status === "pending");
  const hosts = onlyPending ? pending : all;
  const filters = [
    ["/admin/hosts", t("filterAll"), all.length, !onlyPending],
    [
      "/admin/hosts?status=pending",
      t("statPendingHosts"),
      pending.length,
      onlyPending,
    ],
  ] as const;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-bold">{t("hostsTitle")}</h1>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/hosts/import"
            className={buttonVariants({
              variant: "outline",
              size: "lg",
              className: "min-h-touch px-4",
            })}
          >
            <FileUp aria-hidden="true" />
            {t("importHosts")}
          </Link>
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
      </div>

      <nav aria-label={t("hostsTitle")} className="flex flex-wrap gap-2">
        {filters.map(([href, label, count, active]) => (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={buttonVariants({
              variant: active ? "default" : "outline",
              size: "lg",
              className: "min-h-touch px-4",
            })}
          >
            {label} · {count}
          </Link>
        ))}
      </nav>

      {hosts.length === 0 ? (
        <p className="text-muted-foreground">
          {onlyPending ? t("nonePending") : t("noHosts")}
        </p>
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
                  {h.phone && (
                    <>
                      {" · "}
                      <bdi dir="ltr">+{h.phone}</bdi>
                    </>
                  )}
                </p>
                {h.storiesToReview > 0 && (
                  <Link
                    href={`/admin/hosts/${h.id}`}
                    className="inline-flex min-h-touch items-center self-start text-sm font-semibold underline underline-offset-4"
                  >
                    {t("storiesWaiting", { count: h.storiesToReview })}
                  </Link>
                )}
              </div>
              <HostRowActions
                hostId={h.id}
                name={pick(h.name, locale)}
                status={h.status}
                phone={h.phone}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
