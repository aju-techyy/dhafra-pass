import { AppHeader } from "@/components/layout/app-header";
import { BottomNav } from "@/components/layout/bottom-nav";
import { OfflineSync } from "@/components/offline/offline-sync";

export default function VisitorLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <AppHeader />
      <OfflineSync />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pt-6 pb-28">
        {children}
      </main>
      <BottomNav />
    </>
  );
}
