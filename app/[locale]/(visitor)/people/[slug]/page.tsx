import { Lock } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostAvatar } from "@/components/common/avatar";
import { Pill, SampleBadge, YoungBadge } from "@/components/common/badges";
import { MotifIcon } from "@/components/stamp/motifs";
import { Stamp } from "@/components/stamp/stamp";
import { getViewer } from "@/lib/auth/viewer";
import {
  getHostProfile,
  getMyLastStampDay,
  getStoryList,
  getUnlockedStories,
  type StoryMeta,
  type UnlockedStory,
} from "@/lib/data/hosts";
import { pick } from "@/lib/data/types";
import { formatDay } from "@/lib/format";

export default async function HostProfilePage({
  params,
}: PageProps<"/[locale]/people/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const host = await getHostProfile(slug);
  if (!host) notFound();

  const [t, viewer, stories] = await Promise.all([
    getTranslations("host"),
    getViewer(),
    getStoryList(host.id),
  ]);
  const lastDay = viewer
    ? await getMyLastStampDay(viewer.userId, host.id)
    : null;
  const unlocked: UnlockedStory[] | null = lastDay
    ? await getUnlockedStories(host.id, stories)
    : null;
  const name = pick(host.name, locale);
  const otherName = locale === "ar" ? host.name.en : host.name.ar;
  const bio = pick(host.bio, locale);

  return (
    <article className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <HostAvatar name={name} photoUrl={host.photoUrl} size={72} />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-title font-bold">{name}</h1>
          <p
            className="text-muted-foreground"
            lang={locale === "ar" ? "en" : "ar"}
          >
            {otherName}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Pill>{t("fromTown", { town: pick(host.town.name, locale) })}</Pill>
            {host.categories.map((c) => (
              <Pill key={c.slug}>
                <MotifIcon icon={c.icon} className="size-4" />
                {pick(c.name, locale)}
              </Pill>
            ))}
            {host.isYoung && <YoungBadge />}
            {host.isSample && <SampleBadge />}
          </div>
        </div>
      </header>

      {bio && <p className="text-base leading-relaxed">{bio}</p>}

      {lastDay && (
        <div className="flex items-center gap-4 rounded-2xl bg-paper p-4 ring-1 ring-border">
          <Stamp host={host} day={lastDay} size={96} />
          <p className="font-medium">
            {t("unlocked", { name, date: formatDay(lastDay, locale) })}
          </p>
        </div>
      )}

      <section
        id="stories"
        aria-labelledby="stories-heading"
        className="flex scroll-mt-20 flex-col gap-3"
      >
        <h2 id="stories-heading" className="text-lg font-semibold">
          {t("stories")}
        </h2>
        {stories.length === 0 && (
          <p className="text-muted-foreground">{t("storiesNone")}</p>
        )}
        {stories.length > 0 && !unlocked && (
          <div className="flex flex-col gap-3">
            <p
              className="flex items-center gap-2 rounded-xl bg-muted p-4 text-sm font-medium"
              data-testid="stories-locked"
            >
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              {t("locked", { name })}
            </p>
            <ul className="flex flex-col gap-2">
              {stories.map((s) => (
                <LockedStory key={s.id} story={s} locale={locale} />
              ))}
            </ul>
          </div>
        )}
        {unlocked && (
          <ul className="flex flex-col gap-4" data-testid="stories-unlocked">
            {unlocked.map((s) => (
              <li
                key={s.id}
                className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
              >
                <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                  {pick(s.title, locale)}
                  {s.isSample && <SampleBadge />}
                </h3>
                {s.audioUrl && (
                  <audio
                    controls
                    preload="none"
                    src={s.audioUrl}
                    className="w-full"
                  >
                    <track kind="captions" />
                  </audio>
                )}
                {s.transcriptAr && (
                  <div className="flex flex-col gap-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("inArabic")}
                    </p>
                    <p lang="ar" dir="rtl" className="text-lg leading-loose">
                      {s.transcriptAr}
                    </p>
                  </div>
                )}
                {s.subtitleEn && (
                  <div className="flex flex-col gap-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("inEnglish")}
                    </p>
                    <p lang="en" dir="ltr" className="leading-relaxed">
                      {s.subtitleEn}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}

function LockedStory({ story, locale }: { story: StoryMeta; locale: string }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-xl p-3 ring-1 ring-border">
      <span className="flex items-center gap-2 text-muted-foreground">
        <Lock className="size-4" aria-hidden="true" />
        {pick(story.title, locale)}
      </span>
      {story.isSample && <SampleBadge />}
    </li>
  );
}
