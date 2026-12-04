import type { Metadata, Viewport } from "next";
import { Readex_Pro } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { defaultLocale, getMessages, localeDir } from "@/i18n";
import "./globals.css";

const readex = Readex_Pro({
  variable: "--font-readex",
  subsets: ["arabic", "latin"],
  display: "swap",
});

const t = getMessages();

export const metadata: Metadata = {
  title: { default: t.meta.title, template: `%s | ${t.meta.siteName}` },
  description: t.meta.description,
};

export const viewport: Viewport = {
  themeColor: "#2B1A6B",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={defaultLocale} dir={localeDir[defaultLocale]} className={`${readex.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
