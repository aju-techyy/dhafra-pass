import { setRequestLocale } from "next-intl/server";
import { RotatingCode } from "@/components/qr/rotating-code";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts } from "@/lib/data/host-device";
import { selectHost } from "@/lib/hosts/select-host";

export default async function HostStampPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/stamp">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });

  return (
    <RotatingCode
      hostId={host.id}
      shortId={host.shortId}
      name={host.name}
      isSample={host.isSample}
    />
  );
}
