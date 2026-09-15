// Public support page. Required by App Store (a real reachable URL). Public
// route (see AuthGate exemption). Also opened from Settings → Help & support.
import { Em, H2, LegalScreen, MailLink, P } from '@/components/legal/legal-screen';
import { SUPPORT_EMAIL } from '@/lib/support';

export default function SupportScreen() {
  return (
    <LegalScreen title="Support">
      <H2>Getting around</H2>
      <P>
        <Em>What&apos;s the difference between the map and Discover?{'\n'}</Em>
        The map (first tab) shows events your friends are going to or interested in, and
        friends of friends too when you widen the toggle at the top. Discover shows everything
        else happening in the city. Filter it by date, time of day, and category, or search by
        name.
      </P>
      <P>
        <Em>How do I find friends?{'\n'}</Em>
        Profile → Friends → Find friends from contacts. We match people already on Our Atlas
        and let you invite the rest. You can also send your invite link from the same
        screen. Both people need Our Atlas accounts.
      </P>
      <P>
        <Em>How do I create an event?{'\n'}</Em>
        On the map, tap the “+” button, or long-press the exact spot to pin it there. Paste
        a link to an event page, describe it in plain words, or fill in the form.
      </P>

      <H2>Plans and RSVPs</H2>
      <P>
        <Em>Who can see my RSVPs?{'\n'}</Em>
        Your direct friends always. If “Discoverable to friends of friends” is on in Settings,
        friends of your friends can also see your event activity.
      </P>
      <P>
        <Em>What does “Be a bridge” do?{'\n'}</Em>
        When it&apos;s on, your friends who don&apos;t know each other can find each other
        through you. They see “via your name” in their friend-of-friend list, so you&apos;re
        always visible as the connection. Turn it off and your friends stay separate. Both
        switches are in Profile → Settings.
      </P>
      <P>
        <Em>Why can&apos;t I mark myself Going on some events?{'\n'}</Em>
        Events that need a ticket or a signup, like concerts and volunteer shifts, only offer
        Interested up front. Get your ticket or sign up on the source site, then open the
        event and mark yourself going from there. That keeps “Going” honest for your friends.
      </P>
      <P>
        <Em>How do I share an event with a friend?{'\n'}</Em>
        Open the event and tap Share, then pick friends. It lands in their My Plans under
        Shared with me, and they get a notification if they have those turned on.
      </P>

      <H2>Account</H2>
      <P>
        <Em>Do I need to add my phone number?{'\n'}</Em>
        No. It&apos;s optional, lives in Profile → Settings, and is only used so friends who
        have your number can find you from their contacts. It&apos;s never shown on your
        profile.
      </P>
      <P>
        <Em>How do I control notifications?{'\n'}</Em>
        Profile → Settings → Notifications. Separate switches for shares, friend requests,
        and RSVPs to events you created.
      </P>
      <P>
        <Em>I&apos;m outside New York City.{'\n'}</Em>
        Our Atlas only works in New York City for now. Let us know where you&apos;d like to
        see it next: <MailLink email={SUPPORT_EMAIL} />.
      </P>
      <P>
        <Em>How do I delete my account?{'\n'}</Em>
        Profile → Settings → Delete account. This permanently removes your account, RSVPs,
        friendships, and any events you created.
      </P>

      <H2>Still stuck? Or have any feedback to share?</H2>
      <P>
        Email <MailLink email={SUPPORT_EMAIL} /> and we&apos;ll get back to you.
      </P>
    </LegalScreen>
  );
}
