import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";

// Host device area: only users with role 'host' (set by pairing).
export default async function HostDeviceLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "host") return redirect({ href: "/", locale });
  return <>{children}</>;
}
