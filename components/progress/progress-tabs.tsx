import { useTranslations } from "next-intl";
import { LinkTabs } from "@/components/layout/link-tabs";

export function ProgressTabs() {
  const t = useTranslations("nav");
  return (
    <LinkTabs
      label={t("progress")}
      tabs={[
        { href: "/collections", label: t("collections") },
        { href: "/achievements", label: t("achievements") },
      ]}
    />
  );
}
