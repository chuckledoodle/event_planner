// Public terms of service. Public route (see AuthGate exemption) so App Store
// review can reach it; linked from Settings + app-store listing. Ported from
// the Next.js app.

import { Bullet, Em, H2, LegalScreen, MailLink, P } from '@/components/legal/legal-screen';

const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export default function TermsScreen() {
  return (
    <LegalScreen title="Terms of Service" lastUpdated="August 11, 2026">
      <P>
        By using Our Atlas you agree to these terms. If you don&apos;t agree, please don&apos;t
        use the app.
      </P>

      <H2>Your account</H2>
      <P>
        You must be at least 13 years old to use Our Atlas. You&apos;re responsible for
        anything done under your account. Don&apos;t share credentials. Notify us if your
        account is compromised.
      </P>

      <H2>Community guidelines</H2>
      <P>
        Our Atlas is a shared social space. To keep it useful and safe, please don&apos;t post
        or share:
      </P>
      <Bullet>Harassment, hate speech, threats, or targeted abuse of any person or group.</Bullet>
      <Bullet>Sexual, violent, graphic, or otherwise obscene content.</Bullet>
      <Bullet>Content that is illegal, promotes illegal activity, or infringes others&apos; rights.</Bullet>
      <Bullet>Deceptive, misleading, or fraudulent events, or events you have no legitimate connection to.</Bullet>
      <Bullet>Impersonation of another person, brand, or organization.</Bullet>
      <Bullet>Personal information of others (contact details, addresses, private photos) without their consent.</Bullet>
      <Bullet>Spam, unsolicited promotion, or bulk-created events.</Bullet>
      <Bullet>Anything that scrapes, mines, or otherwise accesses data you&apos;re not authorized to see; anything that interferes with the service or attempts to bypass our security.</Bullet>
      <P>
        We may remove content or suspend accounts that violate these guidelines, at our
        discretion and without notice.
      </P>

      <H2>Reporting and blocking</H2>
      <P>
        If you see content or a user that violates these guidelines, tap the <Em>Report</Em>{' '}
        link on the event or profile — it opens a prefilled email to us. We aim to respond
        within 48 hours.
      </P>
      <P>
        You can also <Em>Block</Em> any user from their profile. Blocking is bidirectional:
        neither of you will see each other&apos;s profile, events, or activity in Our Atlas.
        You can unblock later from Profile → Settings → Blocked users.
      </P>

      <H2>Your content</H2>
      <P>
        You keep ownership of anything you post (event descriptions, comments, etc.). You
        grant us a limited license to display it inside Our Atlas as needed to operate the
        service. You&apos;re responsible for having the right to post what you post.
      </P>

      <H2>Third-party content</H2>
      <P>
        Some events surfaced in Our Atlas come from public sources such as NYC.gov and
        Ticketmaster. We don&apos;t control that content and don&apos;t guarantee accuracy;
        verify important details (date, price, cancellation) with the event source before
        showing up.
      </P>

      <H2>Termination</H2>
      <P>
        You can delete your account any time in Profile → Settings. We may suspend or
        terminate accounts that violate these terms.
      </P>

      <H2>No warranty</H2>
      <P>
        Our Atlas is provided as-is. We make no warranties about availability, accuracy, or
        fitness for a particular purpose. To the fullest extent permitted by law, we&apos;re
        not liable for indirect, incidental, or consequential damages.
      </P>

      <H2>Changes</H2>
      <P>
        We may update these terms. The “Last updated” date will change and material updates
        will be surfaced in the app.
      </P>

      <H2>Contact</H2>
      <P>
        Questions? <MailLink email={SUPPORT_EMAIL} />.
      </P>
    </LegalScreen>
  );
}
