import type { Metadata, Viewport } from "next";
import {
  Baloo_Bhaijaan_2,
  IBM_Plex_Sans,
  IBM_Plex_Sans_Arabic,
} from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PhoneSetup } from "@/components/offline/phone-setup";
import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { directionFor, routing } from "@/i18n/routing";
import { BRAND_COLORS } from "@/lib/brand";
import "../globals.css";

const fontLatin = IBM_Plex_Sans({
  variable: "--font-latin",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  // The stand-in font has Arabic letters of its own, which would be used before
  // fontArabic (see --font-stack-arabic).
  adjustFontFallback: false,
});

const fontArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "600"],
  display: "swap",
  // Two files that English pages rarely need. The browser gets each one when
  // there is text for it.
  preload: false,
});

// Headings and buttons, in both languages. One file per alphabet holds every
// weight; the browser gets only the alphabets on the page.
const fontDisplay = Baloo_Bhaijaan_2({
  variable: "--font-display",
  subsets: ["latin", "arabic"],
  display: "swap",
  preload: false,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: BRAND_COLORS.background,
};

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const known = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const t = await getTranslations({ locale: known, namespace: "app" });
  return {
    title: t("name"),
    manifest: `/${known}/app.webmanifest`,
    appleWebApp: { title: t("name"), statusBarStyle: "default" },
    icons: {
      icon: [{ url: "/icons/icon-192.png", sizes: "192x192" }],
      apple: "/icons/apple-touch-icon.png",
    },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const dir = directionFor(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${fontLatin.variable} ${fontArabic.variable} ${fontDisplay.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <DirectionProvider dir={dir}>
            {children}
            <Toaster position="top-center" dir={dir} />
            <PhoneSetup />
          </DirectionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
