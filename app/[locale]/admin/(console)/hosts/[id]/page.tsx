import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { isAdmin } from "@/lib/auth/require-admin";
import {
  getFormOptions,
  getHostForEdit,
  listHostStories,
} from "@/lib/data/admin";
import { canTranslate } from "@/lib/stories/translate";
import { HostForm } from "../host-form";
import { StoryReview } from "../../stories/story-review";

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
      <section className="flex flex-col items-start gap-3">
        <h2 className="text-lg font-semibold">{t("storiesTitle")}</h2>
        {stories.length === 0 && (
          <p className="text-muted-foreground">{t("storiesNone")}</p>
        )}
        <StoryReview stories={stories} canDraft={canTranslate()} />
        <Link
          href={`/admin/stories/new?host=${host.id}`}
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "min-h-touch px-4",
          })}
        >
          {t("addStory")}
        </Link>
      </section>
      <HostForm initial={host} options={options} />
    </>
  );
}
