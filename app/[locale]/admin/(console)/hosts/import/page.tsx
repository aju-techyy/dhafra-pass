import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { getFormOptions } from "@/lib/data/admin";
import { pick } from "@/lib/data/types";
import { ImportHosts } from "./import-hosts";

export default async function ImportHostsPage({
  params,
}: PageProps<"/[locale]/admin/hosts/import">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  const [t, options] = await Promise.all([
    getTranslations("admin.import"),
    getFormOptions(),
  ]);
  return (
    <>
      <h1 className="text-title font-bold">{t("title")}</h1>
      <ImportHosts
        towns={options.towns.map((c) => pick(c.name, locale))}
        categories={options.categories.map((c) => pick(c.name, locale))}
      />
    </>
  );
}
