# App Store Connect Listing — Our Atlas

Paste-ready copy for each field. All lengths respect Apple's caps.

**Note on names**:
- **App Store name** (public, in search results): `Our Atlas` (Name field) + `Together in the City` (Subtitle field). Apple renders these on two lines; the em-dash convention used in docs is shorthand.
- **On-device icon caption** (from `app.json` `name` field): `Our Atlas`
- **Bundle ID** (permanent): `com.chuckgerard.atlas` — the lowercase `atlas` in the bundle ID is immutable post-submission and stays as-is.

## App identity

| Field | Value |
|---|---|
| App name | `Our Atlas` |
| Subtitle (30 chars) | `Together in the City` |
| Bundle ID | `com.chuckgerard.atlas` |
| SKU (any string) | `atlas-ios-1` |
| Primary language | English (U.S.) |
| Category — primary | Social Networking |
| Category — secondary | Lifestyle |
| Age rating | 12+ (see rationale below) |

## Promotional text (170 chars — updatable without a new build)

```
Plan nights out with your crew. Drop a pin, share the event, see who's in — all on one shared NYC map.
```

## Description (max 4000 chars — the main pitch)

```
Our Atlas is a shared event map for New York City.

Instead of scattered group chats and disappearing Instagram stories, Our Atlas gives your friend group one place to see what's happening, who's going, and where to meet up.

WHAT YOU CAN DO

• See a live map of events your friends and friends-of-friends have RSVP'd to
• Drop a pin anywhere in the city to create an event in seconds — paste a link, describe it in natural language, or fill in the details yourself
• RSVP as Going or Interested. Your crew sees it instantly on their map
• Share any event via iMessage, mail, or WhatsApp — recipient taps the link and lands right on the event
• Discover new events from Ticketmaster, NYC Parks, and other public sources — filtered to your neighborhoods and taste
• Track your event history in a personal Chart: top neighborhoods, top venues, your favorite crew, and a "vibe" summary of who you are as a New Yorker

BUILT FOR PRIVACY

• No cross-app tracking. No advertising IDs.
• No device location required. You decide when and where to drop a pin.
• Only your friends see your RSVPs by default. Friends-of-friends visibility is opt-in and toggleable in Settings.
• Delete your account any time — Profile → Settings → Delete account. It's permanent and immediate.

NYC ONLY (FOR NOW)

Our Atlas is optimized for New York City neighborhoods. Manhattan, Brooklyn, Queens, the Bronx, and Staten Island are fully supported with named-neighborhood tagging. Other cities work but with lower-resolution place names.

Made in NYC. Feedback welcome at cngerard1@gmail.com.
```

## Keywords (100 chars total, comma-separated, no spaces after commas — Apple counts them)

```
nyc,events,friends,social,map,plans,rsvp,brooklyn,manhattan,queens,concert,brunch,meetup,discover
```

## Support URL

```
https://event-planner-plum-chi.vercel.app/support
```

## Marketing URL (optional)

```
https://event-planner-plum-chi.vercel.app
```

## Privacy Policy URL

```
https://event-planner-plum-chi.vercel.app/privacy
```

## Age rating rationale (12+)

Choose 12+ because:
- User-generated event content may reference bars, nightlife, or adult venues (even if the app itself contains none)
- Users can add each other as friends (limited social features)
- No violence, no gambling, no sexual content, no explicit language moderated by us

Apple's questionnaire — expected answers:
- Cartoon or Fantasy Violence: **None**
- Realistic Violence: **None**
- Sexual Content or Nudity: **None**
- Profanity or Crude Humor: **Infrequent/Mild** (user-generated event titles)
- Alcohol, Tobacco, or Drug Use or References: **Infrequent/Mild** (user-generated venue names may include bars)
- Mature/Suggestive Themes: **None**
- Horror/Fear Themes: **None**
- Medical/Treatment Information: **None**
- Gambling: **None**
- Unrestricted Web Access: **No**
- Contests: **No**
- Made for Kids: **No**

## Privacy Nutrition Label (App Store Connect > App Privacy)

Follow this order — each item below is the Apple category → what to declare.

### Contact Info → Email Address
- Linked to identity: **Yes**
- Used for tracking: **No**
- Purposes: **App Functionality**

### Contact Info → Name
- Linked to identity: **Yes**
- Used for tracking: **No**
- Purposes: **App Functionality**

### User Content → Photos or Videos
- Linked to identity: **Yes**
- Used for tracking: **No**
- Purposes: **App Functionality**
- (Only when the user picks a profile photo.)

### User Content → Other User Content
- Linked to identity: **Yes**
- Used for tracking: **No**
- Purposes: **App Functionality**
- (Events they create, RSVPs, friendships.)

### Diagnostics → Crash Data
- Linked to identity: **No**
- Used for tracking: **No**
- Purposes: **App Functionality**
- (Sentry crash reports.)

### Usage Data → Product Interaction
- Linked to identity: **Yes**
- Used for tracking: **No**
- Purposes: **Analytics**
- (PostHog product usage.)

**Do NOT declare**: Location, Contacts, Health, Financial Info, Sensitive Info, Purchases, Search History, Browsing History. Our Atlas doesn't collect any of those.

## App Review Information (for Apple reviewers, private)

| Field | Value |
|---|---|
| Contact first name | Charlie |
| Contact last name | Gerard |
| Contact phone | *(add your phone)* |
| Contact email | cngerard1@gmail.com |
| Demo account username | *(create a test account, put email here)* |
| Demo account password | *(the password)* |
| Notes | Our Atlas is a shared event-planning app for NYC. Use the demo account to sign in via email/password. Try: (1) tap the "+" on the map to create an event, (2) tap any pin on the map to see event details + RSVP, (3) tap the Friends/Explore toggle in the top-left of the map to browse suggested events beyond your network. The pre-populated demo account has some friend connections and past RSVPs so Chart and social features are visible. |

## What's New (release notes — 4000 chars)

For the very first release:

```
Welcome to Our Atlas. This is v1.0.

• Shared event map: see where your friends and their friends are going, in real time
• Create events in seconds: paste a link, describe it, or fill it in
• Bottomless discovery: pull in events from Ticketmaster, NYC Parks, and more
• Personal Chart: a running "vibe" summary of who you are as a New Yorker

Made in NYC. cngerard1@gmail.com
```

## Placeholder to fix before submission

- Support email is currently `cngerard1@gmail.com` (personal). Fine for launch; consider setting up a dedicated support inbox later.
- Fill in the Demo Account section — create a fresh account, populate it with 2-3 friend connections and 5+ past RSVPs so reviewers can see the Chart tab and social features working.
