import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { pick } from "@/lib/data/types";
import { hashPairingToken, PAIRING_TOKEN_RE } from "@/lib/pairing/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { PairButton } from "./pair-button";

export default async function PairPage({
  params,
}: PageProps<"/[locale]/host/pair/[token]">) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pair");
  const te = await getTranslations("errors");

  // Look up (don't consume) the token, to show whose stamp this phone will carry.
  let hostName: string | null = null;
  if (PAIRING_TOKEN_RE.test(token)) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("pairing_tokens")
      .select("host:hosts(name_en, name_ar)")
      .eq("token_hash", hashPairingToken(token))
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    const host = Array.isArray(data?.host) ? data?.host[0] : data?.host;
    if (host) hostName = pick({ en: host.name_en, ar: host.name_ar }, locale);
  }

  const viewer = await getViewer();
  const showVisitorWarning = viewer?.role === "visitor";

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 py-10">
        <h1 className="text-title font-bold">{t("title")}</h1>
        {hostName ? (
          <>
            <p className="text-lg">{t("asHost", { name: hostName })}</p>
            {showVisitorWarning && (
              <p className="text-sm text-muted-foreground">
                {t("visitorWarning")}
              </p>
            )}
            <PairButton token={token} />
          </>
        ) : (
          <>
            <p
              role="alert"
              className="text-lg font-medium"
              data-testid="pair-expired"
            >
              {t("expired")}
            </p>
            <Link
              href="/"
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "min-h-12 px-6",
              })}
            >
              {te("goHome")}
            </Link>
          </>
        )}
      </main>
    </>
  );
}
