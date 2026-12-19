import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppHeader } from "@/components/layout/app-header";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/viewer";

export default async function AdminConsoleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await getViewer();
  if (!viewer || viewer.isAnonymous) {
    return redirect({
      href: `/admin/login?returnTo=${encodeURIComponent(`/${locale}/admin`)}`,
      locale,
    });
  }

  const t = await getTranslations("admin");

  if (viewer.role !== "admin") {
    return (
      <>
        <AppHeader>
          <SignOutButton />
        </AppHeader>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-10">
          <p role="alert" className="text-lg font-medium">
            {t("notAdmin")}
          </p>
        </main>
      </>
    );
  }

  return (
    <>
      <AppHeader>
        <SignOutButton />
      </AppHeader>
      <nav aria-label={t("overviewTitle")} className="border-b">
        <ul className="mx-auto flex w-full max-w-5xl gap-1 px-4">
          <li>
            <Link
              href="/admin"
              className="inline-flex min-h-touch items-center px-3 text-sm font-medium"
            >
              {t("navOverview")}
            </Link>
          </li>
          <li>
            <Link
              href="/admin/hosts"
              className="inline-flex min-h-touch items-center px-3 text-sm font-medium"
            >
              {t("navHosts")}
            </Link>
          </li>
          <li>
            <Link
              href="/admin/stories"
              className="inline-flex min-h-touch items-center px-3 text-sm font-medium"
            >
              {t("storiesTitle")}
            </Link>
          </li>
        </ul>
      </nav>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">
        {children}
      </main>
    </>
  );
}
