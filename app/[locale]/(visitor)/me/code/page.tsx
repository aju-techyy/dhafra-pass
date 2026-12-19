import { getTranslations, setRequestLocale } from "next-intl/server";
import { QrSvg } from "@/components/qr/qr-svg";
import { buttonVariants } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { buildVisitorCode, visitorCodeSecret } from "@/lib/crypto/visitor-code";

/** The visitor's own code: a host scans it to hand over a reward. */
export default async function MyCodePage({
  params,
}: PageProps<"/[locale]/me/code">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer) return redirect({ href: "/start", locale });
  if (viewer.role === "host") return redirect({ href: "/host", locale });
  const t = await getTranslations("myCode");
  const code = buildVisitorCode(visitorCodeSecret(), viewer.userId);

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <h1 className="text-title font-bold">
        {viewer.displayName ?? t("title")}
      </h1>
      <div
        className="w-full max-w-[min(88vw,56dvh)] rounded-3xl bg-white p-3 shadow-raised"
        data-testid="visitor-code"
        data-code={code}
      >
        <QrSvg
          value={code}
          label={t("qrLabel")}
          className="w-full rounded-2xl"
        />
      </div>
      <p className="max-w-sm text-lg">{t("hint")}</p>
      <Link
        href="/me"
        className={buttonVariants({
          variant: "outline",
          size: "lg",
          className: "min-h-12 px-8",
        })}
      >
        {t("done")}
      </Link>
    </div>
  );
}
