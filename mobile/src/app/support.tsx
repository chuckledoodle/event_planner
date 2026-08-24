// Public support page. Required by App Store (a real reachable URL). Public
// route (see AuthGate exemption). Ported from the Next.js app.

import { Em, H2, LegalScreen, MailLink, P } from '@/components/legal/legal-screen';

const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export default function SupportScreen() {
  return (
    <LegalScreen title="Support">
      <P>
        Need help with Our Atlas? Email <MailLink email={SUPPORT_EMAIL} /> and we&apos;ll get
        back to you.
      </P>

      <H2>Common questions</H2>

      <P>
        <Em>How do I add a friend?{'\n'}</Em>
        Go to Profile → Friends. You can search by email or share your invite link. Both
        people need Our Atlas accounts.
      </P>

      <P>
        <Em>How do I create an event?{'\n'}</Em>
        On the Friends map, tap the “+” button (or long-press a spot on the map). You can
        paste a link to an event page, describe it in natural language, or fill in the form
        manually.
      </P>

      <P>
        <Em>Who can see my RSVPs?{'\n'}</Em>
        Your direct friends always. If “Show me to friends of friends” is on in your profile,
        friends of your friends can also see your event activity.
      </P>

      <P>
        <Em>How do I delete my account?{'\n'}</Em>
        Profile → Settings → Delete account. This permanently removes your account, RSVPs,
        friendships, and any events you created.
      </P>

      <P>
        <Em>The map is showing my area as no-name.{'\n'}</Em>
        Our Atlas is optimized for New York City neighborhoods. Areas outside NYC still work
        (you can drop a pin anywhere) but only get a general place name from Mapbox rather
        than a specific neighborhood tag.
      </P>
    </LegalScreen>
  );
}
