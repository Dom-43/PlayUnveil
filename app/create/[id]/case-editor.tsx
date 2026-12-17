"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { EvidenceType } from "@/lib/case-types";
import { LIMITS, type CaseDraft } from "@/lib/community/validate";
import { saveCase } from "../actions";

type Draft = CaseDraft;
const EVIDENCE_TYPES: { value: EvidenceType; label: string }[] = [
  { value: "statement", label: "Statement" },
  { value: "document", label: "Document" },
  { value: "photo", label: "Photo (described in words)" },
  { value: "email", label: "Email" },
  { value: "chat_log", label: "Chat log" },
  { value: "system_log", label: "System log" },
  { value: "object", label: "Object" },
];

// Removing item `removed` from a list: positions after it move down by one.
function shift(position: number | null, removed: number): number | null {
  if (position === null || position === removed) return null;
  return position > removed ? position - 1 : position;
}

function Field({
  label,
  value,
  onChange,
  max,
  long = false,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  long?: boolean;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      {long ? (
        <textarea value={value} maxLength={max} rows={4} onChange={(e) => onChange(e.target.value)} className="field mt-1.5" />
      ) : (
        <input value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} className="field mt-1.5" />
      )}
      <span className="mt-1 block text-xs text-muted">
        {hint ? `${hint} · ` : ""}
        {value.length}/{max}
      </span>
    </label>
  );
}

export function CaseEditor({
  caseId,
  initialDraft,
  initialProblems,
}: {
  caseId: string;
  initialDraft: Draft;
  initialProblems: string[];
}) {
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [problems, setProblems] = useState(initialProblems);
  const [message, setMessage] = useState<{ error?: string; saved?: boolean }>({});
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const update = (change: (d: Draft) => void) => {
    setDraft((current) => {
      const next = structuredClone(current);
      change(next);
      return next;
    });
    setMessage({});
  };

  const save = () =>
    startTransition(async () => {
      const result = await saveCase(caseId, draft);
      setMessage(result);
      if (result.problems) setProblems(result.problems);
      // Re-check the page on the server, so "Send for review" turns on once nothing is missing.
      if (result.saved) router.refresh();
    });

  const removeSuspect = (i: number) =>
    update((d) => {
      d.suspects.splice(i, 1);
      d.solution.culprit = shift(d.solution.culprit, i);
      for (const e of d.evidence) {
        e.relatedSuspects = e.relatedSuspects.flatMap((s) => {
          const moved = shift(s, i);
          return moved === null ? [] : [moved];
        });
      }
    });
  const removeLocation = (i: number) =>
    update((d) => {
      d.locations.splice(i, 1);
      d.solution.location = shift(d.solution.location, i);
    });

  return (
    <div className="mt-6 space-y-10">
      <section className="space-y-4">
        <h1 className="display text-4xl">Edit your case</h1>
        <p className="text-sm text-muted">
          Write everything as plain text. Links, email addresses and real people&apos;s names aren&apos;t allowed.
        </p>
        <Field label="Title" value={draft.title} max={80} onChange={(v) => update((d) => void (d.title = v))} />
        <Field
          label="Setting"
          value={draft.setting}
          max={60}
          hint='When and where, e.g. "Hobart, 1952"'
          onChange={(v) => update((d) => void (d.setting = v))}
        />
        <label className="block">
          <span className="font-semibold">Difficulty</span>
          <select
            value={draft.difficulty}
            onChange={(e) => update((d) => void (d.difficulty = e.target.value as Draft["difficulty"]))}
            className="field mt-1.5"
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <Field label="Summary" value={draft.summary} max={300} long hint="Shown on the case list" onChange={(v) => update((d) => void (d.summary = v))} />
        <Field label="Briefing" value={draft.briefing} max={2000} long hint="What the detective is told at the start" onChange={(v) => update((d) => void (d.briefing = v))} />
        <Field
          label='The "where" question'
          value={draft.whereQuestion}
          max={120}
          hint='e.g. "Where was the manuscript hidden?"'
          onChange={(v) => update((d) => void (d.whereQuestion = v))}
        />
      </section>

      <section className="space-y-4">
        <h2 className="section-title">
          Suspects ({draft.suspects.length}/{LIMITS.suspects})
        </h2>
        {draft.suspects.map((s, i) => (
          <div key={i} className="card space-y-3">
            <p className="font-semibold">Suspect {i + 1}</p>
            <Field label="Name" value={s.name} max={60} onChange={(v) => update((d) => void (d.suspects[i].name = v))} />
            <label className="block">
              <span className="font-semibold">Age</span>
              <input
                type="number"
                min={1}
                max={120}
                value={s.age}
                onChange={(e) => update((d) => void (d.suspects[i].age = Number(e.target.value)))}
                className="field mt-1.5"
              />
            </label>
            <Field label="Occupation" value={s.occupation} max={60} onChange={(v) => update((d) => void (d.suspects[i].occupation = v))} />
            <Field
              label="Relationship to the victim"
              value={s.relationshipToVictim}
              max={80}
              onChange={(v) => update((d) => void (d.suspects[i].relationshipToVictim = v))}
            />
            <Field label="Alibi" value={s.alibi} max={500} long onChange={(v) => update((d) => void (d.suspects[i].alibi = v))} />
            <Field label="Description" value={s.description} max={600} long onChange={(v) => update((d) => void (d.suspects[i].description = v))} />
            <button type="button" className="btn-ghost" onClick={() => removeSuspect(i)}>
              Remove suspect
            </button>
          </div>
        ))}
        {draft.suspects.length < LIMITS.suspects && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() =>
              update((d) =>
                void d.suspects.push({
                  name: `Suspect ${d.suspects.length + 1}`,
                  age: 30,
                  occupation: "",
                  relationshipToVictim: "",
                  alibi: "",
                  description: "",
                }),
              )
            }
          >
            Add a suspect
          </button>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="section-title">
          Evidence ({draft.evidence.length}/{LIMITS.evidence})
        </h2>
        {draft.evidence.map((e, i) => (
          <div key={i} className="card space-y-3">
            <p className="font-semibold">Evidence {i + 1}</p>
            <Field label="Title" value={e.title} max={80} onChange={(v) => update((d) => void (d.evidence[i].title = v))} />
            <label className="block">
              <span className="font-semibold">Type</span>
              <select
                value={e.type}
                onChange={(ev) => update((d) => void (d.evidence[i].type = ev.target.value as EvidenceType))}
                className="field mt-1.5"
              >
                {EVIDENCE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <Field label="What it says or shows" value={e.content} max={2000} long onChange={(v) => update((d) => void (d.evidence[i].content = v))} />
            {draft.suspects.length > 0 && (
              <fieldset>
                <legend className="font-semibold">Linked suspects</legend>
                <div className="mt-1.5 flex flex-wrap gap-4 text-sm">
                  {draft.suspects.map((s, si) => (
                    <label key={si} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={e.relatedSuspects.includes(si)}
                        onChange={(ev) =>
                          update((d) => {
                            const list = d.evidence[i].relatedSuspects.filter((x) => x !== si);
                            d.evidence[i].relatedSuspects = ev.target.checked ? [...list, si].sort() : list;
                          })
                        }
                        className="size-4 accent-accent"
                      />
                      {s.name || `Suspect ${si + 1}`}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <button type="button" className="btn-ghost" onClick={() => update((d) => void d.evidence.splice(i, 1))}>
              Remove evidence
            </button>
          </div>
        ))}
        {draft.evidence.length < LIMITS.evidence && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() =>
              update((d) =>
                void d.evidence.push({ title: `Evidence ${d.evidence.length + 1}`, type: "document", content: "Describe it here.", relatedSuspects: [] }),
              )
            }
          >
            Add evidence
          </button>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="section-title">
          Locations ({draft.locations.length}/{LIMITS.locations})
        </h2>
        {draft.locations.map((l, i) => (
          <div key={i} className="card space-y-3">
            <p className="font-semibold">Location {i + 1}</p>
            <Field label="Name" value={l.name} max={60} onChange={(v) => update((d) => void (d.locations[i].name = v))} />
            <Field label="Description" value={l.description} max={300} long onChange={(v) => update((d) => void (d.locations[i].description = v))} />
            <button type="button" className="btn-ghost" onClick={() => removeLocation(i)}>
              Remove location
            </button>
          </div>
        ))}
        {draft.locations.length < LIMITS.locations && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => update((d) => void d.locations.push({ name: `Location ${d.locations.length + 1}`, description: "" }))}
          >
            Add a location
          </button>
        )}
      </section>

      <section className="card space-y-4">
        <h2 className="text-xl font-semibold">The solution (only you and our reviewers see this)</h2>
        <label className="block">
          <span className="font-semibold">Who did it?</span>
          <select
            value={draft.solution.culprit ?? ""}
            onChange={(e) => update((d) => void (d.solution.culprit = e.target.value === "" ? null : Number(e.target.value)))}
            className="field mt-1.5"
          >
            <option value="">Choose a suspect</option>
            {draft.suspects.map((s, i) => (
              <option key={i} value={i}>
                {s.name || `Suspect ${i + 1}`}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="font-semibold">Where?</span>
          <select
            value={draft.solution.location ?? ""}
            onChange={(e) => update((d) => void (d.solution.location = e.target.value === "" ? null : Number(e.target.value)))}
            className="field mt-1.5"
          >
            <option value="">Choose a location</option>
            {draft.locations.map((l, i) => (
              <option key={i} value={i}>
                {l.name || `Location ${i + 1}`}
              </option>
            ))}
          </select>
        </label>
        <Field label="Motive" value={draft.solution.motive} max={300} long onChange={(v) => update((d) => void (d.solution.motive = v))} />
        <Field
          label="How to mark the motive"
          value={draft.solution.whyGuide}
          max={600}
          long
          hint='e.g. "Full marks for the debt. Half marks for just money."'
          onChange={(v) => update((d) => void (d.solution.whyGuide = v))}
        />
        <Field
          label="The full story"
          value={draft.solution.explanation}
          max={3000}
          long
          hint="Shown to players after they solve it"
          onChange={(v) => update((d) => void (d.solution.explanation = v))}
        />
      </section>

      <div className="sticky bottom-4 card flex flex-wrap items-center gap-4">
        <button type="button" className="btn" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save draft"}
        </button>
        {message.saved && <p className="text-sm">Saved.</p>}
        {message.error && <p className="error">{message.error}</p>}
      </div>

      {problems.length > 0 && (
        <section className="card">
          <p className="font-semibold">Still to do before you can send it for review</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
