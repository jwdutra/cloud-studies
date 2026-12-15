import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CLOUD STUDIES",
  description: "Dashboard das nuvens locais do CLOUD STUDIES",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-primary-50 text-primary-950 dark:bg-primary-950 dark:text-primary-50">
        <div className="flex min-h-screen">
          <Suspense
            fallback={
              <aside className="w-64 shrink-0 border-r border-primary-200 bg-primary-100 dark:border-primary-800 dark:bg-primary-950" />
            }
          >
            <Sidebar />
          </Suspense>
          <main className="min-w-0 flex-1 px-6 py-8 sm:px-10">{children}</main>
        </div>
      </body>
    </html>
  );
}
