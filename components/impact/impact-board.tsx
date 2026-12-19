"use client";

import { Download } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link, usePathname } from "@/i18n/navigation";
import { pick } from "@/lib/data/types";
import { downloadCsv } from "@/lib/download-csv";
import { formatDayTime, intlLocale } from "@/lib/format";
import {
  boardCsv,
  type ImpactBoardData,
  type ImpactRow,
} from "@/lib/impact/board";
import { useImpactBoard } from "@/lib/impact/use-impact-board";
import { dubaiToday } from "@/lib/time/dubai";
import { cn } from "@/lib/utils";

const JUST_NOW_MS = 5 * 60_000;
const TICK_MS = 30_000;

/** The time, to the half minute; 0 until the page is running in the browser. */
function useNow(): number {
  return useSyncExternalStore(
    (onChange) => {
      const timer = window.setInterval(onChange, TICK_MS);
      return () => window.clearInterval(timer);
    },
    () => Math.floor(Date.now() / TICK_MS) * TICK_MS,
    () => 0,
  );
}

/**
 * The impact board: totals, people met by town and category, stamps per event
 * and the latest meetings, updating by itself. Sizes follow the board's own
 * width, so it fits a phone, the organiser pages and a big screen.
 */
export function ImpactBoard({
  initial,
  sample,
  exportable = false,
}: {
  initial: ImpactBoardData | null;
  /** Which numbers were asked for; null = real ones once there are any. */
  sample: boolean | null;
  exportable?: boolean;
}) {
  const t = useTranslations("impact");
  const locale = useLocale();
  const pathname = usePathname();
  const { board, live } = useImpactBoard(initial, sample);

  const number = new Intl.NumberFormat(intlLocale(locale));

  function download(data: ImpactBoardData) {
    downloadCsv(
      `dhafra-pass-impact-${data.sample ? "sample-" : ""}${dubaiToday()}.csv`,
      boardCsv(data),
    );
  }

  const totals = board && [
    {
      key: "stamps",
      value: board.totals.stamps,
      note:
        board.totals.synced_later > 0
          ? t("syncedLater", { count: board.totals.synced_later })
          : null,
    },
    { key: "people", value: board.totals.people },
    { key: "visitors", value: board.totals.visitors },
    { key: "returning", value: board.totals.returning_visitors },
    { key: "young", value: board.totals.young_hosts },
    { key: "stories", value: board.totals.stories_heard },
  ];

  return (
    <div className="@container flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-bold @5xl:text-4xl @[105rem]:text-5xl">
          {t("title")}
        </h1>
        <p
          role="status"
          className="flex items-center gap-2 text-sm font-semibold @5xl:text-base"
          data-testid="impact-status"
          data-live={live}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-2.5 rounded-full",
              live ? "bg-success" : "animate-pulse bg-warning",
            )}
          />
          {live ? t("live") : t("connecting")}
        </p>
      </div>

      {!board || !totals ? (
        <p role="status" className="text-muted-foreground">
          {t("loading")}
        </p>
      ) : (
        <>
          {(board.hasReal || exportable) && (
            <div className="flex flex-wrap items-center gap-2">
              {board.hasReal &&
                (["real", "sample"] as const).map((view) => {
                  const active = board.sample === (view === "sample");
                  return (
                    <Link
                      key={view}
                      href={`${pathname}?data=${view}`}
                      aria-current={active ? "page" : undefined}
                      className={buttonVariants({
                        variant: active ? "default" : "outline",
                        size: "lg",
                        className: "min-h-touch px-4",
                      })}
                    >
                      {t(`view.${view}`)}
                    </Link>
                  );
                })}
              {exportable && (
                <Button
                  size="lg"
                  variant="outline"
                  className="ms-auto min-h-touch px-4"
                  onClick={() => download(board)}
                >
                  <Download aria-hidden="true" />
                  {t("export")}
                </Button>
              )}
            </div>
          )}

          {board.sample && (
            <p
              className="rounded-xl bg-sample px-4 py-2.5 font-semibold text-sample-foreground @5xl:text-lg"
              data-testid="sample-banner"
            >
              {t("sampleBanner")}
            </p>
          )}

          <dl className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @5xl:grid-cols-6">
            {totals.map(({ key, value, note }) => (
              <div
                key={key}
                className="flex flex-col rounded-2xl bg-card p-4 shadow-card ring-1 ring-border"
                data-testid={`total-${key}`}
              >
                <dt className="text-sm text-muted-foreground @7xl:text-base @[105rem]:text-lg">
                  {t(`totals.${key}`)}
                </dt>
                <dd
                  // A new number slides in.
                  key={value}
                  className="mt-1 animate-in font-heading text-4xl font-bold text-ink duration-500 fade-in slide-in-from-bottom-2 @5xl:text-5xl @7xl:text-6xl @[105rem]:text-7xl"
                >
                  {number.format(value)}
                </dd>
                {note && (
                  <dd className="mt-1 text-sm text-muted-foreground">{note}</dd>
                )}
              </div>
            ))}
          </dl>

          <div className="grid items-start gap-5 @3xl:grid-cols-2 @6xl:grid-cols-3">
            <Feed
              recent={board.recent}
              className="@3xl:row-span-2 @6xl:order-last @6xl:row-span-1"
            />
            <BarTable
              title={t("byTown")}
              rows={board.towns}
              bar="people"
              testId="impact-towns"
            />
            <div className="flex flex-col gap-5">
              <BarTable
                title={t("byCategory")}
                rows={board.categories}
                bar="people"
                testId="impact-categories"
              />
              {board.events.length > 0 && (
                <BarTable
                  title={t("byEvent")}
                  rows={board.events}
                  bar="stamps"
                  testId="impact-events"
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Bars in a real table: the number is written at the end of each bar. */
function BarTable({
  title,
  rows,
  bar,
  testId,
}: {
  title: string;
  rows: ImpactRow[];
  bar: "people" | "stamps";
  testId: string;
}) {
  const t = useTranslations("impact");
  const locale = useLocale();
  const id = useId();
  const most = Math.max(1, ...rows.map((r) => r[bar]));
  const withStamps = bar === "people";

  return (
    <section
      aria-labelledby={id}
      className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-border @5xl:p-5"
      data-testid={testId}
    >
      <h2
        id={id}
        className="text-lg font-semibold @7xl:text-xl @[105rem]:text-2xl"
      >
        {title}
      </h2>
      <table className="mt-2 w-full text-sm @7xl:text-base @[105rem]:text-xl">
        <thead className={cn(!withStamps && "sr-only")}>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="sr-only">
              {t("name")}
            </th>
            <th scope="col" className="w-1/2 pb-1 text-start font-medium">
              {t(`column.${bar}`)}
            </th>
            {withStamps && (
              <th scope="col" className="pb-1 text-end font-medium">
                {t("column.stamps")}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.slug} data-testid={`row-${r.slug}`}>
              <th
                scope="row"
                className="py-1.5 pe-3 text-start leading-tight font-medium @[105rem]:py-2.5"
              >
                {pick(r.name, locale)}
              </th>
              <td className="w-1/2 py-1.5">
                <span className="flex items-center gap-2">
                  {r[bar] > 0 && (
                    <span
                      aria-hidden="true"
                      className="h-3.5 shrink-0 rounded-e-sm bg-ink transition-[width] duration-700 ease-out-soft @[105rem]:h-5"
                      // Room is kept for the number, so the longest bar fits too.
                      style={{
                        width: `calc((100% - 3.5rem) * ${(r[bar] / most).toFixed(3)} + 4px)`,
                      }}
                    />
                  )}
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      !r[bar] && "font-normal text-muted-foreground",
                    )}
                    data-value={bar}
                  >
                    {r[bar]}
                  </span>
                </span>
              </td>
              {withStamps && (
                <td
                  className="py-1.5 text-end text-muted-foreground tabular-nums"
                  data-value="stamps"
                >
                  {r.stamps}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Who was met, where and when. Never by whom: the data doesn't say. */
function Feed({
  recent,
  className,
}: {
  recent: ImpactBoardData["recent"];
  className?: string;
}) {
  const t = useTranslations("impact");
  const locale = useLocale();
  const id = useId();
  const now = useNow();

  return (
    <section
      aria-labelledby={id}
      className={cn(
        "rounded-2xl bg-card p-4 shadow-card ring-1 ring-border @5xl:p-5",
        className,
      )}
    >
      <h2
        id={id}
        className="text-lg font-semibold @7xl:text-xl @[105rem]:text-2xl"
      >
        {t("feed")}
      </h2>
      {recent.length === 0 ? (
        <p className="mt-2 text-muted-foreground">{t("feedEmpty")}</p>
      ) : (
        <ul
          aria-live="polite"
          className="mt-2 flex flex-col divide-y"
          data-testid="impact-feed"
        >
          {recent.map((r, i) => {
            // Two people can meet the same host in the same second.
            const same = recent
              .slice(i + 1)
              .filter((o) => o.host === r.host && o.at === r.at).length;
            return (
              <li
                key={`${r.host}-${r.at}-${same}`}
                className="animate-in py-2.5 duration-500 fade-in slide-in-from-top-2"
              >
                <p className="font-medium @7xl:text-lg @[105rem]:text-xl">
                  {t(now > 0 && now - r.at < JUST_NOW_MS ? "justMet" : "met", {
                    name: pick(r.name, locale),
                    town: pick(r.town, locale),
                  })}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatDayTime(r.at, locale)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
