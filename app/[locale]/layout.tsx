import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { locales, isLocale, dir, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

/** Absolute origin for share images / canonical links. Env override first, then Vercel's production domain, then the real domain. */
function siteOrigin(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (env) return env.replace(/\/$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "https://www.neshatlearningcenter.com";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const dict = getDictionary(isLocale(locale) ? locale : "fa");
  const siteName = isLocale(locale) && locale === "en" ? "Neshat Learning Center" : "دانش‌سرای نشاط";
  const fa = !isLocale(locale) || locale === "fa";
  const image = { url: "/brand/og.png", width: 1200, height: 630, alt: siteName };
  return {
    metadataBase: new URL(siteOrigin()),
    title: { template: `%s — ${siteName}`, default: dict.meta.title },
    description: dict.meta.description,
    applicationName: siteName,
    openGraph: {
      type: "website",
      siteName,
      // no title/description here on purpose: each page's own <title> and description are used when a link is shared
      locale: fa ? "fa_IR" : "en_US",
      alternateLocale: fa ? ["en_US"] : ["fa_IR"],
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      images: [image.url],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed = locale as Locale;

  return (
    <html
      lang={typed}
      dir={dir[typed]}
      className="h-full antialiased"
    >
      {/* the two fonts every page needs, fetched early (self-hosted, same origin) */}
      <head>
        <link rel="preload" href="/fonts/vazirmatn-arabic.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full bg-canvas text-ink-soft">{children}</body>
    </html>
  );
}
