// Public terms of service. Public route (no auth) so App Store review can
// reach it, and linked from Settings + app-store listing.

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service — Our Atlas',
};

const LAST_UPDATED = 'August 5, 2026';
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
          You&apos;re responsible for anything done under your account. Don&apos;t share
          credentials. Notify us if your account is compromised.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Acceptable use</h2>
        <p>Please don&apos;t:</p>
        <ul className="ml-4 list-disc space-y-2">
          <li>Post events that are illegal, harassing, hateful, deceptive, or that violate the rights of others.</li>
          <li>Impersonate anyone or misrepresent your identity.</li>
          <li>Scrape, mine, or otherwise attempt to access data you&apos;re not authorized to see.</li>
          <li>Interfere with the service or attempt to bypass our security.</li>
          <li>Use the service to send spam or unsolicited messages.</li>
        </ul>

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
