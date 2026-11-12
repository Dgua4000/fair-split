import type { Metadata } from "next";
import Link from "next/link";
import { Tracker } from "@/components/Tracker";
import "./globals.css";

export const metadata: Metadata = {
  title: "FairSplit: split the bills that aren't 50/50",
  description:
    "Unequal rooms, bulk grocery runs, shared subscriptions. Get a fair answer and a link to share. No account, no app.",
};

/** The page frame shared by every route: header on top, page content in the middle. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <Tracker />
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
            <Link href="/" className="text-lg font-bold tracking-tight text-emerald-700">
              FairSplit
            </Link>
            <span className="text-sm text-slate-500">No account needed</span>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-3xl px-4 pb-10 text-sm text-slate-500">
          FairSplit only does the math. It never moves money. We count anonymous visits (no names, emails or IP
          addresses) to see how many people find it useful.
        </footer>
      </body>
    </html>
  );
}
