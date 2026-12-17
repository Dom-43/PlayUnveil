import Link from "next/link";
import { allCases } from "@/lib/cases";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-24">
      <section className="py-10 text-center sm:py-16">
        <p className="eyebrow reveal">Every case has a truth</p>
        <h1 className="display reveal mt-5 text-5xl sm:text-7xl">Who did it?</h1>
        <p className="reveal mx-auto mt-6 max-w-xl text-lg leading-8 text-muted">
          Read the evidence, question the suspects, and work out who did it, why, and where.
        </p>
      </section>

      <h2 className="section-title">Open cases</h2>
      <ul className="space-y-4 reveal-list">
        {allCases.map((c) => {
          const maxPoints = c.points.who + c.points.why + c.points.where;
          return (
            <li key={c.id}>
              <Link
                href={`/cases/${c.id}`}
                className="block card card-link"
              >
                <div className="flex items-center justify-between gap-4">
                  <h3 className="display text-2xl">{c.title}</h3>
                  <span className="flex shrink-0 gap-2">
                    <span className={c.access === "guest" ? "badge border-accent/50 text-paper" : "badge"}>
                      {c.access === "guest" ? "Free to try" : "Ranked"}
                    </span>
                    <span className="badge">{c.difficulty}</span>
                  </span>
                </div>
                <p className="eyebrow mt-2">{c.setting}</p>
                <p className="mt-3 leading-7 text-paper/75">{c.summary}</p>
                <p className="mt-3 text-sm text-muted">
                  {c.suspects.length} suspects · {c.evidence.length} pieces of evidence · {maxPoints} points
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
