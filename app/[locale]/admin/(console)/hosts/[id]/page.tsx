import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { z } from "zod";
import {
  getFormOptions,
  getHostForEdit,
  listHostStories,
} from "@/lib/data/admin";
import { HostForm } from "../host-form";
import { StoryReview } from "../story-review";

export default async function EditHostPage({
  params,
}: PageProps<"/[locale]/admin/hosts/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!(await isAdmin())) return null;
  if (!z.uuid().safeParse(id).success) notFound();

  const [t, options, host, stories] = await Promise.all([
    getTranslations("admin"),
    getFormOptions(),
    getHostForEdit(id),
    listHostStories(id),
  ]);
  if (!host) notFound();

  return (
    <>
      <h1 className="text-title font-bold">
        {t("editHostTitle", {
          name: locale === "ar" ? host.nameAr : host.nameEn,
        })}
      </h1>
      <StoryReview stories={stories} />
      <HostForm initial={host} options={options} />
    </>
  );
}
