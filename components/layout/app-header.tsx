import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "./language-switcher";

export async function AppHeader({ children }: { children?: React.ReactNode }) {
  const t = await getTranslations("app");
  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-4">
        <Link
          href="/"
          className="flex min-h-touch items-center text-base font-semibold"
        >
          {t("name")}
        </Link>
        <div className="flex items-center gap-1">
          {children}
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
