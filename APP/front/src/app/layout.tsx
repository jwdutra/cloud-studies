import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { CliTerminal } from "@/components/cli-terminal";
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
        <div className="flex h-screen overflow-hidden">
          <Suspense
            fallback={
              <aside className="h-full w-64 shrink-0 border-r border-primary-200 bg-primary-100 dark:border-primary-800 dark:bg-primary-950" />
            }
          >
            <Sidebar />
          </Suspense>
          <div className="flex min-w-0 flex-1 flex-col">
            <main className="min-h-0 flex-1 overflow-auto px-6 py-8 sm:px-10">{children}</main>
            <Suspense fallback={null}>
              <CliTerminal />
            </Suspense>
          </div>
        </div>
      </body>
    </html>
  );
}
