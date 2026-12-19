import { Gift, Lock } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostAvatar } from "@/components/common/avatar";
import { Pill, SampleBadge, YoungBadge } from "@/components/common/badges";
import { MotifIcon } from "@/components/stamp/motifs";
import { Stamp } from "@/components/stamp/stamp";
import { StoryContent } from "@/components/stories/story-content";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import {
  getHostProfile,
  getMyLastStampDay,
  getMyRewards,
  getOfferings,
  getStoryList,
  getUnlockedStories,
  type OfferingView,
  type RewardView,
  type StoryMeta,
  type UnlockedStory,
} from "@/lib/data/hosts";
import { pick } from "@/lib/data/types";
import { formatAmount, formatDay } from "@/lib/format";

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
  const [lastDay, offerings, rewards] = await Promise.all([
    viewer ? getMyLastStampDay(viewer.userId, host.id) : null,
    getOfferings(host.id),
    getMyRewards(host.id, viewer?.userId ?? null),
  ]);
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
                <StoryContent story={s} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {rewards.length > 0 && <Rewards rewards={rewards} locale={locale} />}
      {offerings.length > 0 && (
        <Offerings offerings={offerings} locale={locale} />
      )}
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

async function Rewards({
  rewards,
  locale,
}: {
  rewards: RewardView[];
  locale: string;
}) {
  const t = await getTranslations("host");
  return (
    <section aria-labelledby="rewards-heading" className="flex flex-col gap-3">
      <h2 id="rewards-heading" className="text-lg font-semibold">
        {t("rewards")}
      </h2>
      <ul className="flex flex-col gap-3">
        {rewards.map((r) => (
          <li
            key={r.id}
            className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
            data-testid="reward"
            data-ready={r.ready}
          >
            <h3 className="flex flex-wrap items-center gap-2 font-semibold">
              <Gift className="size-5 text-ink" aria-hidden="true" />
              {pick(r.title, locale)}
              {r.isSample && <SampleBadge />}
            </h3>
            <div
              role="progressbar"
              aria-label={pick(r.title, locale)}
              aria-valuemin={0}
              aria-valuemax={r.required}
              aria-valuenow={r.current}
              className="h-2.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-ink"
                style={{ width: `${(r.current / r.required) * 100}%` }}
              />
            </div>
            {r.ready ? (
              <>
                <p className="font-semibold">{t("rewardReady")}</p>
                <Link
                  href="/me/code"
                  className={buttonVariants({
                    size: "lg",
                    className: "min-h-12",
                  })}
                >
                  {t("showCode")}
                </Link>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("rewardProgress", {
                  current: r.current,
                  required: r.required,
                })}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Offerings({
  offerings,
  locale,
}: {
  offerings: OfferingView[];
  locale: string;
}) {
  const [t, tk, tc] = await Promise.all([
    getTranslations("host"),
    getTranslations("offeringKind"),
    getTranslations("common"),
  ]);
  return (
    <section
      aria-labelledby="offerings-heading"
      className="flex flex-col gap-3"
    >
      <h2 id="offerings-heading" className="text-lg font-semibold">
        {t("offerings")}
      </h2>
      <ul className="flex flex-col gap-2">
        {offerings.map((o) => (
          <li
            key={o.id}
            className="flex items-start justify-between gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
            data-testid="offering"
          >
            <div className="flex flex-col gap-0.5">
              <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                {pick(o.title, locale)}
                {o.isSample && <SampleBadge />}
              </h3>
              <p className="text-sm text-muted-foreground">
                {pick(o.description, locale) || tk(o.kind)}
              </p>
            </div>
            {o.priceAed !== null && (
              <p className="shrink-0 font-semibold">
                {tc("aed", { amount: formatAmount(o.priceAed, locale) })}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
