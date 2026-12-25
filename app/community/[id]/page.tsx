import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getPlayableCase } from "@/lib/community/play";
import { CommunityAnswerForm } from "./community-answer-form";
import { ReportForm } from "./report-form";

export const metadata = { title: "Community case · Unveil" };

async function CaseDetails({ params }: Pick<PageProps<"/community/[id]">, "params">) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="card mt-10 text-center">
        <p>Community cases are open to members.</p>
        <p className="mt-6">
          <Link href="/signup" className="btn">
            Sign up to play
          </Link>
        </p>
      </div>
    );
  }

  const { id } = await params;
  const found = await getPlayableCase(id);
  if (!found) {
    notFound();
  }
  const c = found.content;
  const own = found.authorId === user.id;

  // Everything below was written by a player: React shows it as plain text, nothing in it can run.
  return (
    <>
      <p className="eyebrow mt-10">
        {c.setting} · {c.difficulty} · community case by {found.author}
      </p>
      <h1 className="display mt-3 text-4xl break-words sm:text-5xl">{c.title}</h1>
      <p className="mt-6 whitespace-pre-line break-words text-lg leading-8 text-paper/80">{c.briefing}</p>

      <h2 className="section-title">Suspects</h2>
      <ul className="grid gap-4 sm:grid-cols-3">
        {c.suspects.map((suspect) => (
          <li key={suspect.id} className="card break-words">
            <h3 className="display text-xl">{suspect.name}</h3>
            <p className="text-sm text-muted">
              {suspect.age} · {suspect.occupation}
            </p>
            <p className="mt-2 text-sm">{suspect.relationshipToVictim}</p>
            <p className="mt-2 text-sm">{suspect.description}</p>
            <p className="mt-2 text-sm italic">Alibi: {suspect.alibi}</p>
          </li>
        ))}
      </ul>

      <h2 className="section-title">Evidence</h2>
      <ul className="space-y-4">
        {c.evidence.map((item) => (
          <li key={item.id} className="card break-words">
            <p className="eyebrow text-accent/90">{item.type.replace("_", " ")}</p>
            <h3 className="mt-1 font-semibold">{item.title}</h3>
            <pre className="mt-3 whitespace-pre-wrap font-mono text-[0.8rem] leading-6 text-paper/85">{item.content}</pre>
          </li>
        ))}
      </ul>

      <h2 className="section-title">Submit your theory</h2>
      {own ? (
        <p className="card mt-4">This is your case, so you can&apos;t play it. Other players can.</p>
      ) : (
        <CommunityAnswerForm
          caseId={found.id}
          suspects={c.suspects}
          locations={c.locations}
          whereQuestion={c.whereQuestion}
        />
      )}
      <p className="mt-10 text-sm text-muted">
        Community case: it doesn&apos;t count towards the leaderboard, and your answers aren&apos;t saved.
      </p>
      {!own && <ReportForm caseId={found.id} />}
    </>
  );
}

export default function CommunityCasePage({ params }: PageProps<"/community/[id]">) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href="/community" className="back-link">
        ← Community cases
      </Link>
      <Suspense fallback={<p className="text-muted">Opening case file…</p>}>
        <CaseDetails params={params} />
      </Suspense>
    </main>
  );
}
