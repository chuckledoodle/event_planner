// Public privacy policy. Submitted as the Privacy Policy URL in App Store
// Connect + linked from Settings. Public route (see AuthGate exemption) so
// reviewers can reach it without an account. Ported from the Next.js app.

import { Bullet, H2, LegalScreen, MailLink, P } from '@/components/legal/legal-screen';

const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export default function PrivacyScreen() {
  return (
    <LegalScreen title="Privacy Policy" lastUpdated="September 15, 2026">
      <P>
        Our Atlas is an event-planning app for New York City. This policy explains what
        personal data we collect, why we collect it, and who we share it with.
      </P>

      <H2>What we collect</H2>
      <Bullet label="Account:">email address, display name, optional bio, optional profile photo, optional phone number.</Bullet>
      <Bullet label="Events you create or RSVP to:">title, date, venue, description, coordinates.</Bullet>
      <Bullet label="Friend graph:">who you&apos;ve added, whose invites you accepted.</Bullet>
      <Bullet label="Notifications:">if you turn them on, a push token that identifies your device to the notification service, so we can deliver friend requests and shared events.</Bullet>
      <Bullet label="Diagnostics:">crash reports (Sentry) and product analytics (PostHog) for app quality.</Bullet>

      <H2>What we do not collect</H2>
      <Bullet>Device location. Our Atlas never asks for or records your GPS position.</Bullet>
      <Bullet>
        Your address book. Finding friends from contacts is optional, and when you use it your
        contacts are read only on your device — see below.
      </Bullet>
      <Bullet>Advertising identifiers. We don&apos;t track you across other apps or websites.</Bullet>

      <H2>Phone number and finding friends from contacts</H2>
      <P>
        Adding a phone number is optional. We text you a code to confirm the number is yours,
        and only a confirmed number can be used to find you — so nobody can make themselves
        findable under someone else&apos;s number. We store it for that purpose alone. It is
        never displayed on your profile and never shared with other users or with anyone
        outside Our Atlas. You can remove it at any time from Profile → Settings, and being
        findable this way also requires the &ldquo;Discoverable&rdquo; setting to be on.
      </P>
      <P>
        If you choose to find friends from your contacts, your address book is read on your
        device only. Each phone number and email address is converted into a scrambled
        fingerprint (a SHA-256 hash) on your phone, and only those fingerprints are sent to us
        — never names, and never the addresses or numbers themselves. We compare them against
        the accounts we hold, return the people who matched, and discard the fingerprints
        immediately. Contacts who aren&apos;t on Our Atlas are never revealed to us and nothing
        about them is stored. We never write to your address book, and we never send messages
        to your contacts.
      </P>

      <H2>Who processes your data</H2>
      <Bullet label="Supabase">— auth, database, storage (US region).</Bullet>
      <Bullet label="Twilio">— sends the one-time code when you verify a phone number. Twilio receives the number for that text only.</Bullet>
      <Bullet label="Expo">— delivers push notifications to your device, if you turn them on.</Bullet>
      <Bullet label="Mapbox">— geocoding lookups when you create an event.</Bullet>
      <Bullet label="Vercel AI Gateway (Google Gemini)">— natural-language event descriptions you paste are sent for parsing.</Bullet>
      <Bullet label="Apple / Google">— sign-in providers, if you use them.</Bullet>
      <Bullet label="Sentry, PostHog">— error monitoring and product analytics.</Bullet>
      <Bullet label="Vercel">— web hosting.</Bullet>

      <H2>Your rights</H2>
      <P>
        You can delete your account at any time from the app&apos;s Profile → Settings tab.
        Deletion removes your account, your phone number, your notification tokens, your
        RSVPs, your friend graph, and any events you created. This is immediate and permanent.
      </P>
      <P>
        For any other request — data export, correction, or questions — email{' '}
        <MailLink email={SUPPORT_EMAIL} />.
      </P>

      <H2>Children</H2>
      <P>
        Our Atlas is not directed at children under 13 and we do not knowingly collect data
        from them.
      </P>

      <H2>Changes</H2>
      <P>
        We&apos;ll update the “Last updated” date above when this policy changes. Material
        changes will be surfaced in the app.
      </P>
    </LegalScreen>
  );
}
