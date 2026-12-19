import { ChevronLeft } from "lucide-react";
import { notFound, redirect as redirectTo } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SampleBadge } from "@/components/common/badges";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getHostProfile, getOfferings } from "@/lib/data/hosts";
import { pick } from "@/lib/data/types";
import { lastBookingDay } from "@/lib/messages/rules";
import { dubaiToday } from "@/lib/time/dubai";
import { AskForm } from "./ask-form";

/** ?kind=booking for a booking request, ?offering=<id> to choose one already. */
export default async function AskPage({
  params,
  searchParams,
}: PageProps<"/[locale]/people/[slug]/ask">) {
  const { locale, slug } = await params;
  const query = await searchParams;
  setRequestLocale(locale);

  const [viewer, host] = await Promise.all([getViewer(), getHostProfile(slug)]);
  if (!host) notFound();
  if (viewer && viewer.role !== "visitor")
    return redirect({ href: `/people/${slug}`, locale });

  const offerings = await getOfferings(host.id);
  const offering = offerings.find((o) => o.id === query.offering);
  // A booking is always for something the host offers.
  const kind =
    query.kind === "booking" && offerings.length > 0 ? "booking" : "question";

  // The host sees who is asking, so a name comes first.
  if (!viewer?.displayName) {
    const search = new URLSearchParams({ kind });
    if (offering) search.set("offering", offering.id);
    const here = `/${locale}/people/${slug}/ask?${search}`;
    return redirectTo(`/${locale}/start?returnTo=${encodeURIComponent(here)}`);
  }

  const [t, tc] = await Promise.all([
    getTranslations("ask"),
    getTranslations("common"),
  ]);
  const name = pick(host.name, locale);
  const today = dubaiToday();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <header className="flex flex-col gap-1">
        <Link
          href={`/people/${slug}`}
          className="inline-flex min-h-touch items-center gap-1 self-start pe-3 text-sm font-medium text-muted-foreground"
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          {tc("back")}
        </Link>
        <h1 className="text-title font-bold">
          {kind === "booking"
            ? t("bookingTitle", { name })
            : t("title", { name })}
        </h1>
        {host.isSample && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <SampleBadge />
            {t("sampleNote")}
          </p>
        )}
      </header>
      <AskForm
        key={kind}
        kind={kind}
        hostId={host.id}
        hostName={name}
        offerings={offerings.map(({ id, title }) => ({
          id,
          title: pick(title, locale),
        }))}
        offeringId={offering?.id ?? ""}
        firstDay={today}
        lastDay={lastBookingDay(today)}
      />
    </div>
  );
}
