import { getTranslations, setRequestLocale } from "next-intl/server";
import { EnquiryList, EnquiryRow } from "@/components/messages/enquiry-row";
import { LiveRefresh } from "@/components/messages/live-refresh";
import { KeepPrompt } from "@/components/passport/keep-prompt";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { getMyEnquiries } from "@/lib/data/network";
import { pick } from "@/lib/data/types";

export default async function MessagesPage({
  params,
}: PageProps<"/[locale]/messages">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host")
    return redirect({ href: "/host/messages", locale });

  const [t, td, list] = await Promise.all([
    getTranslations("messages"),
    getTranslations("discover"),
    getMyEnquiries(viewer.userId),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <LiveRefresh seconds={30} />
      <h1 className="text-title font-bold">{t("title")}</h1>
      <KeepPrompt viewer={viewer} />
      {list.length === 0 ? (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-dashed p-8 text-center">
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="text-muted-foreground">{t("emptyBody")}</p>
          <Link
            href="/discover"
            className={buttonVariants({
              size: "lg",
              className: "min-h-12 px-6",
            })}
          >
            {td("seeEveryone")}
          </Link>
        </section>
      ) : (
        <EnquiryList>
          {list.map(({ enquiry, host, messages }) => (
            <EnquiryRow
              key={enquiry.id}
              href={`/messages/${enquiry.id}`}
              name={host ? pick(host.name, locale) : t("pausedHost")}
              isSample={host?.isSample}
              enquiry={enquiry}
              last={messages.at(-1)}
              side="visitor"
            />
          ))}
        </EnquiryList>
      )}
    </div>
  );
}
