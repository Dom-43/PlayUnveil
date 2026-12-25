import Link from "next/link";
import { POLICIES_UPDATED } from "@/lib/site";

// Shared layout for the privacy, terms and security pages.
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-10">
      <Link href="/" className="back-link">
        ← All cases
      </Link>
      <p className="eyebrow reveal mt-10">Last updated {POLICIES_UPDATED}</p>
      <h1 className="display reveal mt-3 text-4xl sm:text-5xl">{title}</h1>
      <p className="reveal mt-6 text-lg leading-8 text-paper/80">{intro}</p>
      {children}
    </main>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="section-title">{title}</h2>
      <div className="space-y-4 leading-7 text-paper/80 [&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-paper">
        {children}
      </div>
    </section>
  );
}
