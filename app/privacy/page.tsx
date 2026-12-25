import type { Metadata } from "next";
import { LegalPage, Section } from "../legal-page";
import { CONTACT_EMAIL, MINIMUM_AGE, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy · Unveil" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={`${SITE_NAME} collects as little as it can to run the game. This page explains exactly what that is, why, how long it's kept, and how to get it deleted.`}
    >
      <Section title="The short version">
        <ul>
          <li>We store your username, a scrambled (hashed) version of your password, and your game progress.</li>
          <li>Your answers and questions to suspects are sent to Anthropic, the company behind the Claude AI, so the AI can reply.</li>
          <li>No adverts, no tracking, no analytics, and we never sell your data.</li>
          <li>You can download your data, or delete your account and your game data, at any time.</li>
        </ul>
      </Section>

      <Section title="What we collect">
        <p>
          <strong>Your account.</strong> Your username, your password stored only as an Argon2 hash (we never see or store the
          password itself), and the date you signed up. We don&apos;t ask for your name or email address.
        </p>
        <p>
          <strong>Your game progress.</strong> The hints you reveal, the theories you submit (including what you type as the
          motive), your scores, and your questions to suspects with their replies.
        </p>
        <p>
          <strong>Cases you write.</strong> Everything you put in a case: its story, suspects, evidence and locations, and its
          answer and marking notes. While it&apos;s a draft, only you can see it. When you send it for review, an admin reads all
          of it, including the answer. If it&apos;s published, logged-in players see everything except the answer and marking
          notes, together with your username. If we turn a case down or remove it, we keep our reason with the case so you can
          see it. Answers that players send to community cases are marked but not saved. If several players report your case,
          it may be hidden automatically until an admin looks at it.
        </p>
        <p>
          <strong>Reports.</strong> If you report a case, we store which case, your reason, any note you add, the time and your
          account. The case&apos;s author never sees who reported it, and our review page doesn&apos;t show it either. We keep the
          link to your account so we can stop reports being misused (for example the same person reporting a case twice), and
          because only accounts older than 24 hours count towards hiding a case automatically. When we deal with a report, we
          mark it as closed.
        </p>
        <p>
          <strong>Suspensions.</strong> If we suspend your account, we store when and why. We also keep a log of what admins do:
          which admin suspended, restored or deleted an account, when, and the reason. If an account is deleted, the log keeps
          that it happened, but not whose account it was. Admins can see your username, the date you joined, whether you&apos;re
          suspended, how many answers, reports and draft cases you have (numbers only), and the title and status of cases you sent for review. The admin pages
          don&apos;t show your answers or your questions to suspects.
        </p>
        <p>
          <strong>Your IP address, briefly.</strong> To stop abuse such as password guessing and spam, we count attempts per IP
          address for a short time. We store a one-way hash of the address rather than the address itself, and delete these
          records once the time limit for that count has passed (at most 24 hours).
        </p>
        <p>
          <strong>Security records.</strong> To spot attacks, we keep a short log of security events: for example a failed or
          successful log-in, a sign-up, an attempt being blocked, or a case being sent for review, approved, reported or hidden after reports, or your data being downloaded. Each record holds the type of event, the time, your
          account (where there is one) and the same one-way hash of your IP address. It never holds your password or anything
          you typed. If our safety checks show the support notice, we only count that it happened, with no account or IP
          address attached. These records are deleted after 30 days.
        </p>
        <p>
          <strong>Guests.</strong> If you play without an account, none of your answers or questions are saved. Hints you reveal
          are remembered in a cookie in your own browser for one day.
        </p>
        <p>
          <strong>Support messages.</strong> If something you type suggests you may be at risk of harming yourself, we show a
          list of support services instead of a game reply. That text is not saved.
        </p>
      </Section>

      <Section title="Cookies">
        <p>We only use cookies the game needs to work. There are no advertising or tracking cookies, so there is no cookie banner.</p>
        <ul>
          <li>
            <strong>session</strong>: keeps you logged in for up to 30 days. It holds a random code; our database only stores a
            hash of it.
          </li>
          <li>
            <strong>guest_hints</strong>: for guests only, remembers which hints you revealed, for one day.
          </li>
        </ul>
      </Section>

      <Section title="Who else handles your data">
        <ul>
          <li>
            <strong>Anthropic</strong> (the Claude AI) receives the case details, the motive you type and your questions to
            suspects, in order to mark answers and play the suspects. For a case written by a player, it also receives the
            author&apos;s answer and marking notes. It does not receive anyone&apos;s username or IP address. See{" "}
            <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noopener noreferrer">
              Anthropic&apos;s privacy policy
            </a>
            .
          </li>
          <li>
            <strong>Have I Been Pwned</strong> checks new passwords against passwords leaked in other websites&apos; data
            breaches. When you sign up, only the first 5 characters of a scrambled (SHA-1 hashed) form of your password are
            sent. That can&apos;t be used to work out your password, and your username and IP address are not sent.
          </li>
          <li>
            <strong>Vercel</strong> hosts the website and <strong>Supabase</strong> hosts the database. They store data on our
            behalf and may do so outside Australia.
          </li>
        </ul>
        <p>The fonts are served from our own site, so loading a page doesn&apos;t contact Google or any other font service.</p>
      </Section>

      <Section title="How long we keep it">
        <ul>
          <li>Your account and game progress: until you delete your account.</li>
          <li>
            Cases you write: until you delete them or your account. A case we removed stays, hidden from everyone, until you
            delete your account, so we have a record of what was removed and why.
          </li>
          <li>
            Reports: until the case is deleted. If you delete your account, the reports you sent stay but are no longer linked
            to you.
          </li>
          <li>Login sessions: until you log out, or 30 days at most.</li>
          <li>Rate-limit records (hashed IP addresses): deleted once their time window ends, within 24 hours.</li>
          <li>Security records: 30 days. If you delete your account, they stay until then but are no longer linked to you.</li>
          <li>
            Log of admin actions: 12 months. If your account is deleted, the entries about it stay until then but are no longer
            linked to you.
          </li>
          <li>
            Backups: before some updates we copy the database in case something goes wrong. We delete each copy after about 7 days, so
            deleted data can stay in one until then.
          </li>
        </ul>
      </Section>

      <Section title="Your choices and rights">
        <p>
          <strong>See and download your data.</strong> Your progress is on your profile page, where you can also download a file with
          the data linked to your account. We ask for your password first. The file leaves out your password hash, login
          session codes and hashed IP addresses, and it doesn&apos;t say who reported or reviewed your cases or suspended you.
        </p>
        <p>
          <strong>Delete your account.</strong> You can do this at any time from your profile page. Deleting
          it permanently removes your account, sessions, hints, answers, interrogations and the cases you wrote (and any reports about them). Reports you sent about other cases stay, without your account. 
        </p>
        <p>
          You can do both even if your account is suspended: log in and you&apos;ll see the options. For anything else, such as a
          correction, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
        <p>
          If you are unhappy with how we handle your data, please contact us first. In Australia you can also complain to the
          Office of the Australian Information Commissioner (oaic.gov.au).
        </p>
      </Section>

      <Section title="Age">
        <p>
          {SITE_NAME} is for people aged {MINIMUM_AGE} and over. If you believe a younger person has an account, email us. We
          will suspend it, check, and then delete it.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Passwords are hashed with Argon2, connections are encrypted (HTTPS), and access to the database is restricted. No system
          is perfectly secure; if you find a weakness, please tell us through our <a href="/security">security policy</a>.
        </p>
      </Section>

      <Section title="Changes and contact">
        <p>
          If this policy changes, we will update the date at the top of this page. Questions:{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
