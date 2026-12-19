import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { getFormOptions } from "@/lib/data/admin";
import { HostForm } from "../host-form";

export default async function NewHostPage({
  params,
}: PageProps<"/[locale]/admin/hosts/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const [t, options] = await Promise.all([
    getTranslations("admin"),
    getFormOptions(),
  ]);
  return (
    <>
      <h1 className="text-title font-bold">{t("newHostTitle")}</h1>
      <HostForm towns={options.towns} categories={options.categories} />
    </>
  );
}
