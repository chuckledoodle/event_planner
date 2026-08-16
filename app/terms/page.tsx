// Public terms of service. Public route (no auth) so App Store review can
// reach it, and linked from Settings + app-store listing.

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service — Our Atlas',
};

const LAST_UPDATED = 'August 11, 2026';
const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-[#F2F2F5]">
      <h1 className="font-display text-3xl">Terms of Service</h1>
      <p className="mt-2 text-xs text-[#52525C]">Last updated {LAST_UPDATED}</p>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-[#8E8E98]">
        <p>
          By using Our Atlas you agree to these terms. If you don&apos;t agree, please don&apos;t
          use the app.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Your account</h2>
        <p>
          You must be at least 13 years old to use Our Atlas. You&apos;re responsible for
          anything done under your account. Don&apos;t share credentials. Notify us if
          your account is compromised.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Community guidelines</h2>
        <p>
          Our Atlas is a shared social space. To keep it useful and safe, please don&apos;t
          post or share:
        </p>
        <ul className="ml-4 list-disc space-y-2">
          <li>Harassment, hate speech, threats, or targeted abuse of any person or group.</li>
          <li>Sexual, violent, graphic, or otherwise obscene content.</li>
          <li>Content that is illegal, promotes illegal activity, or infringes others&apos; rights.</li>
          <li>Deceptive, misleading, or fraudulent events, or events you have no legitimate connection to.</li>
          <li>Impersonation of another person, brand, or organization.</li>
          <li>Personal information of others (contact details, addresses, private photos) without their consent.</li>
          <li>Spam, unsolicited promotion, or bulk-created events.</li>
          <li>Anything that scrapes, mines, or otherwise accesses data you&apos;re not authorized to see; anything that interferes with the service or attempts to bypass our security.</li>
        </ul>
        <p>
          We may remove content or suspend accounts that violate these guidelines, at our
          discretion and without notice.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Reporting and blocking</h2>
        <p>
          If you see content or a user that violates these guidelines, tap the
          <strong className="text-[#F2F2F5]"> Report</strong> link on the event or profile
          — it opens a prefilled email to us. We aim to respond within 48 hours.
        </p>
        <p>
          You can also <strong className="text-[#F2F2F5]">Block</strong> any user from
          their profile. Blocking is bidirectional: neither of you will see each other&apos;s
          profile, events, or activity in Our Atlas. You can unblock later from Profile
          → Settings → Blocked users.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Your content</h2>
        <p>
          You keep ownership of anything you post (event descriptions, comments, etc.).
          You grant us a limited license to display it inside Our Atlas as needed to
          operate the service. You&apos;re responsible for having the right to post
          what you post.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Third-party content</h2>
        <p>
          Some events surfaced in Our Atlas come from public sources such as NYC.gov and
          Ticketmaster. We don&apos;t control that content and don&apos;t guarantee accuracy;
          verify important details (date, price, cancellation) with the event source
          before showing up.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Termination</h2>
        <p>
          You can delete your account any time in Profile → Settings. We may suspend or
          terminate accounts that violate these terms.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">No warranty</h2>
        <p>
          Our Atlas is provided as-is. We make no warranties about availability, accuracy,
          or fitness for a particular purpose. To the fullest extent permitted by law,
          we&apos;re not liable for indirect, incidental, or consequential damages.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Changes</h2>
        <p>
          We may update these terms. The &ldquo;Last updated&rdquo; date will change and
          material updates will be surfaced in the app.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Contact</h2>
        <p>
          Questions?{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="text-brand hover:underline">
            {SUPPORT_EMAIL}
          </a>.
        </p>
      </section>
    </main>
  );
}
