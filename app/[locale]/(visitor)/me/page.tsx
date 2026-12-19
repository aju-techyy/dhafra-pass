import { CircleCheck, MessageCircle, QrCode } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { UnreadBadge } from "@/components/messages/unread-badge";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { InstallButton } from "@/components/offline/install-button";
import { KeepPassport } from "@/components/passport/keep-passport";
import { KeepProblem } from "@/components/passport/keep-problem";
import { NamePrompt } from "@/components/passport/name-prompt";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { canKeepPassport } from "@/lib/auth/keep-options";
import { getViewer } from "@/lib/auth/viewer";
import { getMyStamps, passportStats } from "@/lib/data/visitor";

export default async function MePage({
  params,
  searchParams,
}: PageProps<"/[locale]/me">) {
  const { locale } = await params;
  const { problem, kept } = await searchParams;
  setRequestLocale(locale);

  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host") return redirect({ href: "/host", locale });

  const [t, tk, tp, stamps] = await Promise.all([
    getTranslations("me"),
    getTranslations("keep"),
    getTranslations("privacy"),
    getMyStamps(viewer.userId),
  ]);
  const stats = passportStats(stamps);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-title font-bold">
          {viewer.displayName ?? t("title")}
        </h1>
        <p className="text-lg" data-testid="my-impact">
          {stats.peopleMet > 0
            ? t("impact", { people: stats.peopleMet, towns: stats.towns })
            : t("impactNone")}
        </p>
      </header>

      <Link
        href="/me/code"
        className={buttonVariants({
          size: "lg",
          className: "min-h-16 gap-3 text-lg font-bold",
        })}
      >
        <QrCode className="size-7!" aria-hidden="true" />
        {t("myCode")}
      </Link>
      <Link
        href="/messages"
        className={buttonVariants({
          variant: "outline",
          size: "lg",
          className: "min-h-14 gap-2 text-base",
        })}
      >
        <MessageCircle className="size-5!" aria-hidden="true" />
        {t("messages")}
        <UnreadBadge />
      </Link>
      <InstallButton />

      {!viewer.displayName && <NamePrompt />}

      {viewer.isAnonymous ? (
        <>
          <KeepProblem reason={problem} />
          {canKeepPassport && (
            <section
              id="keep"
              aria-labelledby="keep-heading"
              className="flex scroll-mt-20 flex-col gap-4 rounded-2xl bg-card p-5 shadow-card ring-1 ring-border"
            >
              <div className="flex flex-col gap-1">
                <h2 id="keep-heading" className="text-lg font-semibold">
                  {tk("title")}
                </h2>
                <p className="text-muted-foreground">{tk("body")}</p>
              </div>
              <KeepPassport mode="link" />
            </section>
          )}
        </>
      ) : (
        <section
          className="flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-card ring-1 ring-border"
          data-testid="passport-kept"
        >
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CircleCheck className="size-5 text-success" aria-hidden="true" />
            {kept === "1" ? tk("justKept") : tk("kept")}
          </h2>
          {viewer.email && (
            <p className="text-muted-foreground">
              <bdi>{viewer.email}</bdi>
            </p>
          )}
          <div>
            <SignOutButton />
          </div>
        </section>
      )}

      <Link
        href="/privacy"
        className="inline-flex min-h-touch items-center self-start text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        {tp("title")}
      </Link>
    </div>
  );
}
