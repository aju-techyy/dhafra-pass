import { setRequestLocale } from "next-intl/server";
import { DeepLinkClaim } from "@/components/stamp/deep-link-claim";

// Opened from a host's QR with the phone's normal camera (or our scanner).
export default async function StampLinkPage({
  params,
}: PageProps<"/[locale]/s/[payload]">) {
  const { locale, payload } = await params;
  setRequestLocale(locale);
  return <DeepLinkClaim payload={decodeURIComponent(payload).slice(0, 300)} />;
}
