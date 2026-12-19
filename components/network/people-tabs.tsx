import { useTranslations } from "next-intl";
import { LinkTabs } from "@/components/layout/link-tabs";

export function PeopleTabs() {
  const t = useTranslations("nav");
  return (
    <LinkTabs
      label={t("people")}
      tabs={[
        { href: "/people", label: t("myPeople") },
        { href: "/discover", label: t("discover") },
      ]}
    />
  );
}
