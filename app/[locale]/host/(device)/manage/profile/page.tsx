import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { redirect } from "@/i18n/navigation";
import { isHost } from "@/lib/auth/require-host";
import { loadFormOptions } from "@/lib/data/form-options";
import { getEditableProfile, getManagedHosts } from "@/lib/data/host-device";
import { pick } from "@/lib/data/types";
import { selectHost } from "@/lib/hosts/select-host";
import { PhotoPicker } from "./photo-picker";
import { ProfileForm } from "./profile-form";

export default async function HostProfileEditPage({
  params,
  searchParams,
}: PageProps<"/[locale]/host/manage/profile">) {
  const { locale } = await params;
  const { h } = await searchParams;
  setRequestLocale(locale);
  if (!(await isHost())) return null;

  const host = selectHost(await getManagedHosts(), h);
  if (!host) return redirect({ href: "/host", locale });
  const [t, profile, options] = await Promise.all([
    getTranslations("manage.profile"),
    getEditableProfile(host.id),
    loadFormOptions(),
  ]);
  if (!profile) return redirect({ href: "/host", locale });

  return (
    <HostPage
      host={host}
      locale={locale}
      title={t("title")}
      back="/host/manage"
    >
      <PhotoPicker
        hostId={host.id}
        name={pick(host.name, locale)}
        photoUrl={profile.photoUrl}
      />
      <ProfileForm
        hostId={host.id}
        profile={profile}
        categories={options.categories}
      />
    </HostPage>
  );
}
