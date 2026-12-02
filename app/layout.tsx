import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import { Onest } from "next/font/google";
import "./globals.css";
import { Providers } from "@/app/providers";
import { PageCacheReporter } from "@/shared/pwa/page-cache-reporter";
import { PwaManager } from "@/shared/pwa/pwa-manager";

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Холодильник",
  description: "Виртуальный холодильник для контроля сроков годности продуктов",
  applicationName: "Холодильник",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Холодильник",
  },
  icons: {
    icon: [
      { url: "/fridge192.png", sizes: "192x192", type: "image/png" },
      { url: "/fridge512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/fridge192.png", sizes: "192x192", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#f5f5f2",
  colorScheme: "light",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={onest.variable}>
      <body>
        <Providers>
          {children}
          <PwaManager />
        </Providers>
        <Suspense fallback={null}>
          <PageCacheReporter />
        </Suspense>
      </body>
    </html>
  );
}
