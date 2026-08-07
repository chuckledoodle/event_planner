// Public privacy policy. Linked from the app Settings + submitted as the
// Privacy Policy URL in App Store Connect. Kept plain-text — no auth, no
// heavy chrome — so App Store reviewers can access without an account.

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy — Our Atlas',
};

const LAST_UPDATED = 'August 5, 2026';
const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-[#F2F2F5]">
      <h1 className="font-display text-3xl">Privacy Policy</h1>
      <p className="mt-2 text-xs text-[#52525C]">Last updated {LAST_UPDATED}</p>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-[#8E8E98]">
        <p>
          Our Atlas is an event-planning app for New York City. This policy explains
          what personal data we collect, why we collect it, and who we share it
          with.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">What we collect</h2>
        <ul className="ml-4 list-disc space-y-2">
          <li><strong className="text-[#F2F2F5]">Account:</strong> email address, display name, optional bio, optional profile photo.</li>
          <li><strong className="text-[#F2F2F5]">Events you create or RSVP to:</strong> title, date, venue, description, coordinates.</li>
          <li><strong className="text-[#F2F2F5]">Friend graph:</strong> who you&apos;ve added, whose invites you accepted.</li>
          <li><strong className="text-[#F2F2F5]">Diagnostics:</strong> crash reports (Sentry) and product analytics (PostHog) for app quality.</li>
        </ul>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">What we do not collect</h2>
        <ul className="ml-4 list-disc space-y-2">
          <li>Device location. Our Atlas never asks for or records your GPS position.</li>
          <li>Contacts. We don&apos;t read your address book.</li>
          <li>Advertising identifiers. We don&apos;t track you across other apps or websites.</li>
        </ul>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Who processes your data</h2>
        <ul className="ml-4 list-disc space-y-2">
          <li><strong className="text-[#F2F2F5]">Supabase</strong> — auth, database, storage (US region).</li>
          <li><strong className="text-[#F2F2F5]">Mapbox</strong> — geocoding lookups when you create an event.</li>
          <li><strong className="text-[#F2F2F5]">Vercel AI Gateway (Google Gemini)</strong> — natural-language event descriptions you paste are sent for parsing.</li>
          <li><strong className="text-[#F2F2F5]">Apple / Google</strong> — sign-in providers, if you use them.</li>
          <li><strong className="text-[#F2F2F5]">Sentry, PostHog</strong> — error monitoring and product analytics.</li>
          <li><strong className="text-[#F2F2F5]">Vercel</strong> — web hosting.</li>
        </ul>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Your rights</h2>
        <p>
          You can delete your account at any time from the app&apos;s Profile → Settings tab.
          Deletion removes your account, your RSVPs, your friend graph, and any events you
          created. This is immediate and permanent.
        </p>
        <p>
          For any other request — data export, correction, or questions — email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="text-brand hover:underline">
            {SUPPORT_EMAIL}
          </a>.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Children</h2>
        <p>Our Atlas is not directed at children under 13 and we do not knowingly collect data from them.</p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Changes</h2>
        <p>
          We&apos;ll update the &ldquo;Last updated&rdquo; date above when this policy changes.
          Material changes will be surfaced in the app.
        </p>
      </section>
    </main>
  );
}
