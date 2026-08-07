// Public support page. Required by App Store (must be a real reachable URL).
// Kept small and email-forward.

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Support — Our Atlas',
};

const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export default function SupportPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-[#F2F2F5]">
      <h1 className="font-display text-3xl">Support</h1>

      <section className="mt-8 space-y-4 text-sm leading-relaxed text-[#8E8E98]">
        <p>
          Need help with Our Atlas? Email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="text-brand hover:underline">
            {SUPPORT_EMAIL}
          </a>{' '}
          and we&apos;ll get back to you.
        </p>

        <h2 className="mt-8 text-base font-semibold text-[#F2F2F5]">Common questions</h2>

        <div className="mt-4 space-y-6">
          <div>
            <p className="font-semibold text-[#F2F2F5]">How do I add a friend?</p>
            <p className="mt-1">
              Go to Profile → Friends. You can search by email or share your invite link.
              Both people need Our Atlas accounts.
            </p>
          </div>

          <div>
            <p className="font-semibold text-[#F2F2F5]">How do I create an event?</p>
            <p className="mt-1">
              On the Friends map, tap the &ldquo;+&rdquo; button (or long-press a spot on the map).
              You can paste a link to an event page, describe it in natural language, or fill in
              the form manually.
            </p>
          </div>

          <div>
            <p className="font-semibold text-[#F2F2F5]">Who can see my RSVPs?</p>
            <p className="mt-1">
              Your direct friends always. If &ldquo;Show me to friends of friends&rdquo; is on in
              your profile, friends of your friends can also see your event activity.
            </p>
          </div>

          <div>
            <p className="font-semibold text-[#F2F2F5]">How do I delete my account?</p>
            <p className="mt-1">
              Profile → Settings → Delete account. This permanently removes your account,
              RSVPs, friendships, and any events you created.
            </p>
          </div>

          <div>
            <p className="font-semibold text-[#F2F2F5]">The map is showing my area as no-name.</p>
            <p className="mt-1">
              Our Atlas is optimized for New York City neighborhoods. Areas outside NYC still work
              (you can drop a pin anywhere) but only get a general place name from Mapbox rather
              than a specific neighborhood tag.
            </p>
          </div>
        </div>

        <p className="mt-10 text-xs text-[#52525C]">
          See our{' '}
          <a href="/privacy" className="text-brand hover:underline">Privacy Policy</a>
          {' '}and{' '}
          <a href="/terms" className="text-brand hover:underline">Terms of Service</a>.
        </p>
      </section>
    </main>
  );
}
