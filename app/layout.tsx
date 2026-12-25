import type { Metadata } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "./user-menu";

// next/font downloads these at build time and serves them from our own site,
// so visitors' browsers never contact Google (better privacy, and the CSP stays 'self').
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Unveil",
  description: "Read the evidence, question the suspects, solve the case.",
  // Beta: ask search engines not to list the site yet. Remove this line at launch.
  robots: { index: false, follow: false },
};


export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <header className="border-b border-line/70 bg-ink/60 backdrop-blur">
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4">
            <Link href="/" className="font-display text-base tracking-[0.25em] text-paper sm:text-lg sm:tracking-[0.35em]">
              UNVEIL<span className="text-accent">.</span>
            </Link>
            <Suspense fallback={null}>
              <UserMenu />
            </Suspense>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line/70">
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted">
            <p>All cases and characters are fictional.</p>
            <nav className="flex gap-5">
              <Link href="/privacy" className="transition hover:text-paper">
                Privacy
              </Link>
              <Link href="/terms" className="transition hover:text-paper">
                Terms
              </Link>
              <Link href="/security" className="transition hover:text-paper">
                Security
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}

