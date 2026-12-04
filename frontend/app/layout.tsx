import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "KlarNAV – forstå brevene fra NAV",
  description: "Last opp brev fra NAV og få en oversikt over status, frister og hva du må gjøre.",
  robots: { index: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nb">
      <body className="min-h-screen">
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-xl font-bold text-brand-700">
              Klar<span className="text-slate-900">NAV</span>
            </Link>
            <div className="flex gap-4 text-sm font-medium">
              <Link href="/cases" className="hover:text-brand-700">Mine saker</Link>
              <Link href="/personvern" className="hover:text-brand-700">Personvern</Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-slate-500">
          KlarNAV er en uavhengig tjeneste og er ikke tilknyttet NAV. KlarNAV gir oversikt, ikke juridisk rådgivning.
        </footer>
      </body>
    </html>
  );
}
