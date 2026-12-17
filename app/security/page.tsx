import type { Metadata } from "next";
import { LegalPage, Section } from "../legal-page";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Security policy · Unveil" };

export default function SecurityPage() {
  return (
    <LegalPage
      title="Security policy"
      intro={`Found a security problem in ${SITE_NAME}? Thank you. This page explains how to report it, what's in scope, and what you can expect from us.`}
    >
      <Section title="How to report">
        <p>
          Email <a href={`mailto:${CONTACT_EMAIL}?subject=Security%20report`}>{CONTACT_EMAIL}</a> with &quot;Security report&quot;
          in the subject. Please include:
        </p>
        <ul>
          <li>what the problem is and where (the page or action),</li>
          <li>the steps to reproduce it,</li>
          <li>what an attacker could do with it.</li>
        </ul>
        <p>Please don&apos;t report it publicly until we&apos;ve had a chance to fix it.</p>
      </Section>

      <Section title="In scope">
        <ul>
          <li>The {SITE_NAME} website and its server actions.</li>
          <li>Accessing another player&apos;s account or data, or changing scores you shouldn&apos;t be able to.</li>
          <li>Getting a case&apos;s solution or hints without paying for them.</li>
          <li>
            Making the AI judge or a suspect reveal a solution, another player&apos;s data, or its instructions. (Getting a suspect
            to say something silly is fun, but not a security issue.)
          </li>
        </ul>
      </Section>

      <Section title="Out of scope">
        <ul>
          <li>Denial-of-service attacks or anything that slows the site down for others.</li>
          <li>High-volume automated scanning.</li>
          <li>Social engineering, phishing, or physical attacks.</li>
          <li>The services we use (Vercel, Supabase, Anthropic): report those to them directly.</li>
          <li>Reports from automated tools with no demonstrated impact.</li>
        </ul>
      </Section>

      <Section title="Rules for testing">
        <ul>
          <li>Use your own accounts. Only access the minimum data needed to show the problem, and never other players&apos; data.</li>
          <li>Don&apos;t change or delete data that isn&apos;t yours, and stop as soon as you have shown the problem.</li>
          <li>Give us a reasonable time to fix it (we aim for 90 days) before telling anyone else.</li>
        </ul>
      </Section>

      <Section title="What you can expect">
        <ul>
          <li>We&apos;ll reply within 7 days to confirm we got your report.</li>
          <li>We&apos;ll keep you updated and tell you when it&apos;s fixed.</li>
          <li>With your permission, we&apos;ll thank you by name once it&apos;s fixed.</li>
          <li>
            If you act in good faith and follow this policy, we will not take legal action against you or report you to the
            authorities for your research.
          </li>
        </ul>
        <p>{SITE_NAME} is a free student project, so there is no paid bug bounty.</p>
      </Section>
    </LegalPage>
  );
}
