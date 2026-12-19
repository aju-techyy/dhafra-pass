import { BookHeart, ChevronRight, Gift, ShoppingBag, User } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { Link, redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts } from "@/lib/data/host-device";
import { selectHost } from "@/lib/hosts/select-host";

const SECTIONS = [
  ["profile", User],
  ["offerings", ShoppingBag],
  ["rewards", Gift],
  ["stories", BookHeart],
] as const;

export default async function HostManagePage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/manage">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const t = await getTranslations("manage");

  return (
    <HostPage host={host} locale={locale} title={t("title")} back="/host">
      <ul className="flex flex-col gap-3">
        {SECTIONS.map(([key, Icon]) => (
          <li key={key}>
            <Link
              href={`/host/manage/${key}?h=${host.id}`}
              className="flex min-h-20 items-center gap-4 rounded-2xl bg-card p-4 shadow-card ring-1 ring-border"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-accent">
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <span className="flex-1 text-lg font-semibold">
                {t(`${key}.title`)}
              </span>
              <ChevronRight
                className="size-5 text-muted-foreground rtl:rotate-180"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
      {host.status === "approved" && (
        <Link
          href={`/people/${host.slug}`}
          className="inline-flex min-h-touch items-center self-start font-medium underline underline-offset-4"
        >
          {t("seePublic")}
        </Link>
      )}
    </HostPage>
  );
}
