"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { SampleBadge } from "@/components/common/badges";
import { areaClass } from "@/components/forms/field";
import { useSave } from "@/components/host/use-save";
import { StoryContent } from "@/components/stories/story-content";
import { StoryStatus } from "@/components/stories/story-status";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import {
  draftSubtitle,
  reviewStory,
  saveSubtitle,
} from "@/lib/actions/admin-stories";
import { pick, type AdminStory, type ReviewStory } from "@/lib/data/types";
import { formatDay } from "@/lib/format";

type Story = ReviewStory & { host?: AdminStory["host"] };

/**
 * Listen, read, look after the English, then publish or reject. Visitors only
 * ever get published stories, and only English a person has approved.
 */
export function StoryReview({
  stories,
  canDraft,
}: {
  stories: Story[];
  /** A translation service is set up on the server. */
  canDraft: boolean;
}) {
  return (
    <ul className="flex max-w-2xl flex-col gap-3">
      {stories.map((s) => (
        <StoryCard key={s.id} story={s} canDraft={canDraft} />
      ))}
    </ul>
  );
}

function StoryCard({ story, canDraft }: { story: Story; canDraft: boolean }) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const { save, saving, error } = useSave();
  const [editing, setEditing] = useState(false);
  const { host } = story;

  const review = (status: "published" | "rejected") =>
    save(
      () => reviewStory({ storyId: story.id, status }),
      undefined,
      t("storySaved"),
    );

  return (
    <li
      className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border"
      data-testid="review-story"
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{pick(story.title, locale)}</h2>
          <StoryStatus status={story.status} />
          {story.isSample && <SampleBadge />}
        </div>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          {host && (
            <Link
              href={`/admin/hosts/${host.id}`}
              className="inline-flex min-h-touch items-center font-semibold text-foreground underline underline-offset-4"
              data-testid="story-host"
            >
              {pick(host.name, locale)}
            </Link>
          )}
          {host && host.status !== "approved" && (
            <span className="text-warning">{t(`status.${host.status}`)}</span>
          )}
          <span>{formatDay(story.day, locale)}</span>
        </p>
      </div>

      {/* The English has its own block below, with its status. */}
      <StoryContent story={{ ...story, subtitleEn: null }} />

      {editing ? (
        <EnglishForm story={story} close={() => setEditing(false)} />
      ) : (
        <>
          <English
            story={story}
            canDraft={canDraft}
            edit={() => setEditing(true)}
          />
          {error && (
            <p role="alert" className="font-medium text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            {story.status !== "published" && (
              <Button
                size="lg"
                className="min-h-touch px-5"
                disabled={saving}
                onClick={() => review("published")}
              >
                {t("publish")}
              </Button>
            )}
            {story.status !== "rejected" && (
              <Button
                size="lg"
                variant="outline"
                className="min-h-touch px-5"
                disabled={saving}
                onClick={() => review("rejected")}
              >
                {t("reject")}
              </Button>
            )}
          </div>
        </>
      )}
    </li>
  );
}

function English({
  story,
  canDraft,
  edit,
}: {
  story: Story;
  canDraft: boolean;
  edit: () => void;
}) {
  const t = useTranslations("admin.english");
  const th = useTranslations("host");
  const { save, saving, error } = useSave();
  const { subtitleEn: text, subtitleStatus: status } = story;
  return (
    <section
      className="flex flex-col gap-2 rounded-xl bg-paper p-3 ring-1 ring-border"
      data-testid="story-subtitles"
      data-status={status}
    >
      <p className="text-xs font-medium text-muted-foreground">
        {story.translated ? th("inEnglishTranslated") : th("inEnglish")}
        {" · "}
        {t(`status.${status}`)}
      </p>
      {text && (
        <p lang="en" dir="ltr" className="leading-relaxed">
          {text}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {text && status === "draft" && (
          <Button
            size="lg"
            className="min-h-touch px-4"
            disabled={saving}
            onClick={() =>
              save(
                () => saveSubtitle({ storyId: story.id, text, approve: true }),
                undefined,
                t("approved"),
              )
            }
          >
            {t("approve")}
          </Button>
        )}
        <Button
          size="lg"
          variant="outline"
          className="min-h-touch px-4"
          disabled={saving}
          onClick={edit}
        >
          {text ? t("edit") : t("add")}
        </Button>
        {canDraft && !text && story.transcriptAr && (
          <Button
            size="lg"
            variant="outline"
            className="min-h-touch px-4"
            disabled={saving}
            onClick={() =>
              save(
                () => draftSubtitle({ storyId: story.id }),
                undefined,
                t("drafted"),
              )
            }
          >
            {saving ? t("drafting") : t("machineDraft")}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function EnglishForm({ story, close }: { story: Story; close: () => void }) {
  const t = useTranslations("admin.english");
  const tc = useTranslations("common");
  const id = useId();
  const { save, saving, error } = useSave();
  const [text, setText] = useState(story.subtitleEn ?? "");
  const send = (approve: boolean) =>
    save(() => saveSubtitle({ storyId: story.id, text, approve }), close);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        send(true);
      }}
    >
      <Label htmlFor={id}>{t("label")}</Label>
      <textarea
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        lang="en"
        dir="ltr"
        maxLength={5000}
        className={areaClass}
      />
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="lg"
          className="min-h-touch px-4"
          disabled={saving}
        >
          {t("saveApproved")}
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="min-h-touch px-4"
          disabled={saving}
          onClick={() => send(false)}
        >
          {t("saveDraft")}
        </Button>
        <Button
          type="button"
          size="lg"
          variant="ghost"
          className="min-h-touch px-4"
          disabled={saving}
          onClick={close}
        >
          {tc("cancel")}
        </Button>
      </div>
    </form>
  );
}
