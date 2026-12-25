import type { Metadata } from "next";
import { LegalPage, Section } from "../legal-page";
import { CONTACT_EMAIL, MINIMUM_AGE, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of use · Unveil" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      intro={`By playing ${SITE_NAME} you agree to these terms. They're written to be read, so they're short.`}
    >
      <Section title="Who can play">
        <p>
          You must be {MINIMUM_AGE} or older to create an account. One account per person, please, and keep your password to
          yourself: you are responsible for what happens on your account.
        </p>
      </Section>

      <Section title="Play fair">
        <ul>
          <li>Don&apos;t use bots, scripts or automated tools to play, submit answers or question suspects.</li>
          <li>Don&apos;t use extra accounts to find answers, to climb the leaderboard or to play your own cases.</li>
          <li>
            Don&apos;t share case solutions publicly. Other people are still playing.
          </li>
          <li>Don&apos;t write abusive, hateful or illegal content in your answers or questions.</li>
        </ul>
        <p>We may remove leaderboard scores, or suspend or delete accounts that break these rules.</p>
      </Section>

      <Section title="Suspended and deleted accounts">
        <p>
          We can suspend an account that breaks these terms: for example for harassment, inappropriate content or usernames,
          cheating, spam, or misusing reports. An account that belongs to someone under {MINIMUM_AGE} is suspended and then deleted.
        </p>
        <p>
          While an account is suspended, you can&apos;t play, and your cases and leaderboard place are hidden. You can still log in
          to see the reason, download your data or delete your account. Please don&apos;t open another account to get around it.
        </p>
        <p>
          We only delete an account ourselves for serious reasons: the player is under {MINIMUM_AGE}, inappropriate content, spam or a
          fake account, or something equally serious. Deleting can&apos;t be undone.
        </p>
        <p>
          If you think we got it wrong, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we&apos;ll look at it again.
          If we agree, we lift the suspension, and your cases and scores come back.
        </p>
      </Section>

      <Section title="Cases you write">
        <p>Members can write their own cases. Every case is checked by us before other players can see it.</p>
        <p>Your case must:</p>
        <ul>
          <li>be fiction, with made-up characters. Don&apos;t base it on real people, including public figures, classmates or anyone you know;</li>
          <li>contain no hateful, harassing or sexual content, and no more violence than a typical mystery story;</li>
          <li>contain nothing illegal, and nothing that encourages self-harm or harm to others;</li>
          <li>contain no personal details (names of real people, addresses, phone numbers, email addresses or links), and no advertising;</li>
          <li>be your own work, or something you have the right to use;</li>
          <li>not try to trick the AI judge, for example by putting instructions in the marking notes.</li>
        </ul>
        <p>
          We can turn a case down, or remove one that is already published, at any time, and we&apos;ll tell you why. We may suspend
          accounts that keep breaking these rules. If you see a case that breaks them, use the Report button on the case, or email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
        <p>
          If several players report a published case, it may be hidden automatically until we look at it. Being hidden this way
          doesn&apos;t mean the case broke the rules: we then either restore it or remove it.
        </p>
        <p>
          Please use reports honestly. Don&apos;t report a case just because you don&apos;t like it, and don&apos;t use extra accounts
          to report. We may suspend accounts that misuse reports.
        </p>
        <p>
          You keep the rights to your case. By sending it for review, you let {SITE_NAME} store it, show it to players and send it
          to the AI judge to mark answers, for free and for as long as it&apos;s published. That permission ends when you withdraw
          or delete the case, or delete your account.
        </p>
      </Section>

      <Section title="Security testing">
        <p>
          Please don&apos;t attack, overload or try to break into {SITE_NAME}. If you find a security problem, report it through
          our <a href="/security">security policy</a>. Research that follows that policy is welcome.
        </p>
      </Section>

      <Section title="The AI">
        <p>
          Motives are marked by an AI judge, and suspects are played by an AI. Both are powered by Claude, made by Anthropic. AI can
          make mistakes, so a mark may occasionally be wrong. If you think it was, email us. In cases written by players, the judge
          marks your motive against the author&apos;s answer.
        </p>
        <p>
          Everything a suspect says is fiction, made up for the game. Don&apos;t rely on it for anything real.
        </p>
      </Section>

      <Section title="The cases are fiction">
        <p>
          All cases, characters, places and events are made up. Any resemblance to real people or events is a coincidence. Cases
          written by players are their authors&apos; work, not ours: we check them, but we can&apos;t promise every one is accurate
          or solvable.
        </p>
      </Section>

      <Section title="The service">
        <p>
          {SITE_NAME} is a free, non-commercial project, provided as it is. We try to keep it running and your progress safe, but
          we can&apos;t promise it will always be available or error-free, and we may change or end features. You can stop playing
          and delete your account at any time.
        </p>
      </Section>

      <Section title="Law and contact">
        <p>
          These terms are governed by the laws of New South Wales, Australia. Nothing in them limits rights you have under the
          Australian Consumer Law. Questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
