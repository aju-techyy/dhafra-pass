import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getManagedHosts, selectHost } from "@/lib/data/host-device";
import { RotatingCode } from "@/components/qr/rotating-code";

export default async function HostStampPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/stamp">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);

  const viewer = await getViewer();
  const hosts = viewer ? await getManagedHosts(viewer.userId) : [];
  const host = selectHost(hosts, h);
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
