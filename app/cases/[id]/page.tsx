import { Suspense } from "react";
import { notFound } from "next/navigation";
import { allCases, canPlay, getPublicCase } from "@/lib/cases";
import { getSolution } from "@/lib/cases/solutions";
import { getCurrentUser } from "@/lib/auth/session";
import { getBoughtHintIds, getInterrogation } from "@/lib/progress";
import { getQuestionableSuspectIds, QUESTIONS_PER_CASE } from "@/lib/cases/interrogations";
import { getGuestHintIds } from "@/lib/guest";
import { AnswerForm } from "./answer-form";
import { HintPanel } from "./hint-panel";
import { InterrogationPanel } from "./interrogation-panel";
import Link from "next/link";

export function generateStaticParams() {
  return allCases.map((c) => ({ id: c.id }));
}

async function CaseDetails({ params }: Pick<PageProps<"/cases/[id]">, "params">) {
  const { id } = await params;
  const caseFile = getPublicCase(id);

  if (!caseFile) {
    notFound();
  }

  const user = await getCurrentUser();

  // Ranked case and not logged in: show only the cover, never the suspects or evidence.
  if (!canPlay(caseFile, user !== null)) {
    return (
      <div className="card reveal mt-10 text-center">
        <p className="eyebrow">
          {caseFile.setting} · {caseFile.difficulty} · ranked
        </p>
        <h1 className="display mt-3 text-4xl">{caseFile.title}</h1>
        <p className="mx-auto mt-4 max-w-lg leading-7 text-paper/75">{caseFile.summary}</p>
        <p className="mt-8">
          <Link href="/signup" className="btn">
            Sign up to open this case
          </Link>
        </p>
        <p className="mt-4 text-sm text-muted">
          Already have an account?{" "}
          <Link href="/login" className="underline">
            Log in
          </Link>
        </p>
      </div>
    );
  }

  // Hints already bought, so they stay revealed after a reload: from the database for players,
  // from the guest cookie for guests. Only the texts of BOUGHT hints are passed to the browser.
  const bought = user ? await getBoughtHintIds(user.id, caseFile.id) : await getGuestHintIds(caseFile.id);
  const revealedHints: Record<string, string> = {};
  for (const hint of getSolution(caseFile.id)?.hints ?? []) {
    if (bought.includes(hint.id)) {
      revealedHints[hint.id] = hint.text;
    }
  }
  // Suspects who can be questioned, and this player's conversations so far.
  const questionableIds = getQuestionableSuspectIds(caseFile.id);
  const questionable = caseFile.suspects.filter((s) => questionableIds.includes(s.id));
  const lines = user && questionable.length > 0 ? await getInterrogation(user.id, caseFile.id) : [];
  const questionsLeft = QUESTIONS_PER_CASE - lines.filter((line) => line.role === "player").length;

  return (
    <>
      <p className="eyebrow reveal mt-10">
        {caseFile.setting} · {caseFile.difficulty}
      </p>
      <h1 className="display mt-3 text-4xl sm:text-5xl reveal">{caseFile.title}</h1>
      <p className="mt-6 text-lg leading-8 text-paper/80 reveal">{caseFile.briefing}</p>

      <h2 className="section-title">Suspects</h2>
      <ul className="grid gap-4 sm:grid-cols-3 reveal-list">
        {caseFile.suspects.map((suspect) => (
          <li key={suspect.id} className="card">
            <h3 className="display text-xl">{suspect.name}</h3>
            <p className="text-sm text-muted">
              {suspect.age} · {suspect.occupation}
            </p>
            <p className="mt-2 text-sm">{suspect.description}</p>
            <p className="mt-2 text-sm italic">Alibi: {suspect.alibi}</p>
          </li>
        ))}
      </ul>

      <h2 className="section-title">Evidence</h2>
      <ul className="space-y-4 reveal-list">
        {caseFile.evidence.map((item) => (
          <li key={item.id} className="card">
            <p className="eyebrow text-accent/90">{item.type.replace("_", " ")}</p>
            <h3 className="mt-1 font-semibold">{item.title}</h3>
            <pre className="mt-3 whitespace-pre-wrap font-mono text-[0.8rem] leading-6 text-paper/85">{item.content}</pre>
          </li>
        ))}
      </ul>
      {!user && (
        <p className="card mt-14 border-accent/40">
          <span className="font-semibold">Playing as a guest.</span> Nothing is saved, and practice cases don&apos;t count
          towards the leaderboard.{" "}
          <Link href="/signup" className="underline">
            Sign up
          </Link>{" "}
          to keep your scores, play ranked cases and question suspects properly.
        </p>
      )}
      {user && caseFile.access === "guest" && (
        <p className="mt-10 text-sm text-muted">Practice case: it doesn&apos;t count towards the leaderboard.</p>
      )}
      {questionable.length > 0 && (
        <>
          <h2 className="section-title">Question a suspect</h2>
          <InterrogationPanel
            caseId={caseFile.id}
            suspects={questionable}
            initialLines={lines}
            initialQuestionsLeft={user ? Math.max(0, questionsLeft) : null}
            guest={!user}
          />
        </>
      )}
      <h2 className="section-title">Hints</h2>
      <HintPanel caseId={caseFile.id} hints={caseFile.hints} initialRevealed={revealedHints} />
      <h2 className="section-title">Submit your theory</h2>
      <AnswerForm caseId={caseFile.id} suspects={caseFile.suspects} locations={caseFile.locations} whereQuestion={caseFile.whereQuestion} />
    </>
  );
}

export default function CasePage({ params }: PageProps<"/cases/[id]">) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href="/" className="back-link">
        ← All cases
      </Link>
      <Suspense fallback={<p className="text-muted">Opening case file…</p>}>
        <CaseDetails params={params} />
      </Suspense>
    </main>
  );
}

