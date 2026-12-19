import { ChevronLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SampleBadge } from "@/components/common/badges";
import { AppHeader } from "@/components/layout/app-header";
import { Link } from "@/i18n/navigation";
import type { ManagedHost } from "@/lib/data/host-device";
import { pick } from "@/lib/data/types";

/** Frame of the host screens behind the host home: back link, whose page, title. */
export async function HostPage({
  host,
  locale,
  title,
  back,
  children,
}: {
  host: ManagedHost;
  locale: string;
  title: string;
  back: "/host" | "/host/manage" | "/host/messages";
  children: React.ReactNode;
}) {
  const t = await getTranslations("common");
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-3 pb-10">
        <header className="flex flex-col gap-1">
          <Link
            href={`${back}?h=${host.id}`}
            className="inline-flex min-h-touch items-center gap-1 self-start pe-3 text-sm font-medium text-muted-foreground"
          >
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("back")}
          </Link>
          <h1 className="text-title font-bold">{title}</h1>
          <p className="flex items-center gap-2 text-muted-foreground">
            {pick(host.name, locale)}
            {host.isSample && <SampleBadge />}
          </p>
        </header>
        {children}
      </main>
    </>
  );
}
