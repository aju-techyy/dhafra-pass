"use client";

import {
  CalendarPlus,
  Check,
  CircleCheck,
  Gift,
  QrCode,
  ScanLine,
} from "lucide-react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { HostAvatar } from "@/components/common/avatar";
import { Thread } from "@/components/messages/thread";
import { QrSvg } from "@/components/qr/qr-svg";
import { EarnedList } from "@/components/stamp/earned-list";
import { Stamp } from "@/components/stamp/stamp";
import { StoryText } from "@/components/stories/story-content";
import { buttonVariants } from "@/components/ui/button";
import { pick } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import {
  BOOKING,
  EARNED,
  FIRST_DAY,
  HOST,
  QR_TEXT,
  REWARD,
  SECOND_DAY,
  STORY,
  thread,
  VISITOR,
  type SceneKey,
} from "./story";

type ScreenProps = { scene: SceneKey; reduce: boolean };

/** A picture of a button; `tapped` shows the finger on it. */
function Pressed({
  children,
  tapped = false,
  variant,
  className,
}: {
  children: React.ReactNode;
  tapped?: boolean;
  variant?: "default" | "outline";
  className?: string;
}) {
  return (
    <span
      className={buttonVariants({
        variant,
        size: "lg",
        className: cn("relative min-h-12 w-full text-base", className),
      })}
    >
      {children}
      {tapped && (
        <span className="absolute end-5 bottom-1 size-7 animate-ping rounded-full bg-foreground/40" />
      )}
    </span>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-center font-heading text-xl leading-tight font-bold">
      {children}
    </p>
  );
}

function Qr({ size = "size-52" }: { size?: string }) {
  return (
    <div className={cn("mx-auto rounded-2xl bg-white p-2 shadow-card", size)}>
      <QrSvg value={QR_TEXT} />
    </div>
  );
}

/** Two stamps needed, so the second visit earns the gift. */
function RewardCard({ ready }: { ready: boolean }) {
  const t = useTranslations("host");
  const locale = useLocale();
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-card p-3 ring-1 ring-border">
      <p className="flex items-center gap-2 font-semibold">
        <Gift className="size-5 text-ink" />
        {pick(REWARD, locale)}
      </p>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full bg-ink", ready ? "w-full" : "w-1/2")} />
      </div>
      <p className="text-sm">
        {ready
          ? t("rewardReady")
          : t("rewardProgress", { current: 1, required: 2 })}
      </p>
    </div>
  );
}

export function VisitorScreen({ scene, reduce }: ScreenProps) {
  const ts = useTranslations("start");
  const tc = useTranslations("scan");
  const tl = useTranslations("claim");
  const th = useTranslations("host");
  const tp = useTranslations("passport");
  const tm = useTranslations("myCode");
  const locale = useLocale();
  const host = pick(HOST.name, locale);
  const me = pick(VISITOR, locale);

  switch (scene) {
    case "start":
      return (
        <>
          <Title>{ts("title")}</Title>
          <span className="flex min-h-12 items-center rounded-xl border border-input bg-card px-3 text-lg">
            {me}
          </span>
          <Pressed tapped>{ts("submit")}</Pressed>
        </>
      );
    case "show":
    case "scan":
      return (
        <>
          <Title>{tc("title")}</Title>
          <div className="relative flex aspect-square items-center justify-center rounded-2xl bg-outline p-6">
            {scene === "scan" && <Qr size="size-40" />}
            <span className="absolute inset-6 rounded-2xl border-4 border-primary" />
          </div>
          <p className="text-center text-sm text-muted-foreground">
            {tc("hint")}
          </p>
        </>
      );
    case "stamp":
      return (
        <>
          <motion.div
            className="flex justify-center"
            initial={reduce ? false : { scale: 1.8, opacity: 0, rotate: -14 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 18 }}
          >
            <Stamp host={HOST} day={FIRST_DAY} size={170} />
          </motion.div>
          <Title>{tl("firstStamp")}</Title>
          {/* Still, because the real list also makes the phone vibrate. */}
          <EarnedList earned={EARNED} reduce />
        </>
      );
    case "story":
      return (
        <>
          <Title>{pick(STORY.title, locale)}</Title>
          <div className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
            <StoryText story={STORY} />
          </div>
        </>
      );
    case "follow":
      return (
        <>
          <div className="flex items-center gap-3">
            <HostAvatar name={host} size={56} />
            <div>
              <p className="font-heading text-xl font-bold">{host}</p>
              <p className="text-muted-foreground">
                {pick(HOST.town.name, locale)}
              </p>
            </div>
          </div>
          <Pressed variant="outline" tapped>
            <Check />
            {th("following")}
          </Pressed>
          <Pressed variant="outline">
            <CalendarPlus />
            {th("book")}
          </Pressed>
          <RewardCard ready={false} />
        </>
      );
    case "book":
    case "reply":
      return <Conversation side="visitor" replied={scene === "reply"} />;
    case "back":
      return (
        <>
          <Title>{tp("title", { name: me })}</Title>
          <div className="flex justify-center gap-3">
            <Stamp host={HOST} day={FIRST_DAY} size={112} />
            <motion.div
              initial={reduce ? false : { scale: 1.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 18 }}
            >
              <Stamp host={HOST} day={SECOND_DAY} size={112} />
            </motion.div>
          </div>
          <RewardCard ready />
          <Pressed tapped>{th("showCode")}</Pressed>
        </>
      );
    case "reward":
      return (
        <>
          <Title>{tm("title")}</Title>
          <Qr />
          <p className="text-center text-sm text-muted-foreground">
            {tm("hint")}
          </p>
        </>
      );
  }
}

export function HostScreen({ scene }: ScreenProps) {
  const t = useTranslations("hostApp");
  const tv = useTranslations("visitorScan");
  const locale = useLocale();
  const host = pick(HOST.name, locale);

  switch (scene) {
    case "show":
    case "scan":
    case "back":
      return (
        <>
          <Title>{host}</Title>
          <p className="text-center">{t("scanToCollect")}</p>
          <Qr />
        </>
      );
    case "book":
    case "reply":
      return <Conversation side="host" replied={scene === "reply"} />;
    case "reward":
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <CircleCheck className="size-20 text-success" />
          <Title>{tv("rewardDone", { reward: pick(REWARD, locale) })}</Title>
          <p>{tv("rewardFor", { name: pick(VISITOR, locale) })}</p>
        </div>
      );
    default:
      return (
        <>
          <p className="font-heading text-2xl font-bold">{host}</p>
          <p className="text-muted-foreground">
            {t("visitorsToday", { count: scene === "start" ? 0 : 1 })}
          </p>
          <Pressed className="min-h-24 flex-col">
            <QrCode className="size-8!" />
            {t("showStamp")}
          </Pressed>
          <Pressed variant="outline" className="min-h-24 flex-col">
            <ScanLine className="size-8!" />
            {t("scanVisitor")}
          </Pressed>
        </>
      );
  }
}

function Conversation({
  side,
  replied,
}: {
  side: "visitor" | "host";
  replied: boolean;
}) {
  const locale = useLocale();
  return (
    <>
      <Title>{pick(side === "host" ? VISITOR : HOST.name, locale)}</Title>
      <Thread
        enquiry={{ ...BOOKING, status: replied ? "replied" : "new" }}
        messages={thread(locale, replied)}
        side={side}
      />
    </>
  );
}
