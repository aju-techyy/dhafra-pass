import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { getManagedHosts, listOwnStories } from "@/lib/data/host-device";
import { selectHost } from "@/lib/hosts/select-host";
import { StoriesEditor } from "./stories-editor";

export default async function HostStoriesPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/manage/stories">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const [t, stories] = await Promise.all([
    getTranslations("manage.stories"),
    listOwnStories(host.id),
  ]);

  return (
    <HostPage
      host={host}
      locale={locale}
      title={t("title")}
      back="/host/manage"
    >
      <StoriesEditor hostId={host.id} stories={stories} />
    </HostPage>
  );
}
