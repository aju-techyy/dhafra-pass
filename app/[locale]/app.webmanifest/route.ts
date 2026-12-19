import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { directionFor, routing } from "@/i18n/routing";
import { BRAND_COLORS } from "@/lib/brand";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Makes the app installable, with its name in the visitor's language. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: asked } = await params;
  const locale = hasLocale(routing.locales, asked)
    ? asked
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "app" });
  const icon = (file: string, size: number, purpose: "any" | "maskable") => ({
    src: `/icons/${file}`,
    sizes: `${size}x${size}`,
    type: "image/png",
    purpose,
  });
  return Response.json(
    {
      id: "/",
      name: t("name"),
      short_name: t("name"),
      lang: locale,
      dir: directionFor(locale),
      // "/" leads each phone to its own home, also without signal.
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: BRAND_COLORS.background,
      theme_color: BRAND_COLORS.background,
      icons: [
        icon("icon-192.png", 192, "any"),
        icon("icon-512.png", 512, "any"),
        icon("maskable-512.png", 512, "maskable"),
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
