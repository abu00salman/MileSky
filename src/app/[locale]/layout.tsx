import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { AppProviders } from "@/components/providers";
import { BottomNav, Footer, Header } from "@/components/Chrome";
import { MaintenanceBanner } from "@/components/Banner";
import { dir, getDictionary, isLocale, LOCALES } from "@/lib/i18n";

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return {
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
    title: { default: t.meta.title, template: `%s · MileSky` },
    description: t.meta.description,
    applicationName: "MileSky",
    manifest: "/manifest.webmanifest",
    alternates: { languages: { ar: "/ar", en: "/en" } },
    icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "MileSky", statusBarStyle: "default" },
    openGraph: { title: t.meta.title, description: t.meta.description, siteName: "MileSky", locale: locale === "ar" ? "ar_SA" : "en_US", type: "website" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F7FA" },
    { media: "(prefers-color-scheme: dark)", color: "#050F1E" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Applies the saved theme before first paint to avoid a flash (light | dark | system).
const themeScript = `(function(){try{var t=localStorage.getItem('ms-theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark')}catch(e){}})()`;

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <html lang={locale} dir={dir(locale)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preload" href={locale === "ar" ? "/fonts/plex-arabic-arabic-400.woff2" : "/fonts/plex-arabic-latin-400.woff2"} as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[var(--surface)] focus:px-4 focus:py-2">
          {t.nav.skip}
        </a>
        <AppProviders locale={locale} dict={t}>
          <Header />
          <MaintenanceBanner />
          <main id="main" className="mx-auto min-h-dvh max-w-6xl px-4 pt-6">
            {children}
          </main>
          <Footer />
          <BottomNav />
        </AppProviders>
      </body>
    </html>
  );
}
