# App Store Connect Listing — Our Atlas

Paste-ready copy for each field. All lengths respect Apple's caps.

**Note on names**:
- **App Store name** (public, in search results): `Our Atlas` (Name field) + `See what's on. See who's going` (Subtitle field, 30 chars exactly; was `Together in the City` until 2026-10-01). Apple renders these on two lines; the em-dash convention used in docs is shorthand.
- **On-device icon caption** (from `app.json` `name` field): `Our Atlas`
- **Bundle ID** (permanent): `com.chuckgerard.atlas` — the lowercase `atlas` in the bundle ID is immutable post-submission and stays as-is.

## App identity

| Field | Value |
|---|---|
| App name | `Our Atlas` |
| Subtitle (30 chars) | `See what's on. See who's going` |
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
• Finding friends from your contacts is optional — matching uses scrambled fingerprints made on your phone; names and your address book are never uploaded.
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
https://ouratlas.world/support
```

## Marketing URL (optional)

```
https://ouratlas.world
```

## Privacy Policy URL

```
https://ouratlas.world/privacy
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

### Contact Info → Phone Number
- Linked to identity: **Yes**
- Used for tracking: **No**
- Purposes: **App Functionality**
- (Optional. Stored so friends who already have the number can find the user. Never displayed on
  a profile, never shared. Removable from Profile → Settings.)

### Contacts → Contacts
- Linked to identity: **No**
- Used for tracking: **No**
- Purposes: **App Functionality**
- (Only when the user opts into "Find friends from contacts". The address book is read on-device;
  each number is SHA-256 hashed locally and only the hashes are sent. Names and raw numbers never
  leave the device, hashes are never persisted, and non-matches are never revealed. Declared
  conservatively — the hashes do transit our server, even though nothing is retained.)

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
- (Sentry crash reports. `Sentry.setUser` is never called, so reports carry no account identity.)

### Diagnostics → Performance Data
- Linked to identity: **No**
- Used for tracking: **No**
- Purposes: **App Functionality**
- (Sentry performance tracing — `tracesSampleRate: 0.2` in production. Must be declared; the old label missed this.)

### Identifiers → Device ID
- Linked to identity: **Yes**
- Used for tracking: **No**
- Purposes: **App Functionality**
- (The Expo push token stored in `notification_tokens`, keyed to the user, so notifications can be delivered. Device-level identifier → declare it.)

### Usage Data → Product Interaction
- Linked to identity: **No**
- Used for tracking: **No**
- Purposes: **Analytics**
- (PostHog product usage. `identify()` is never called, so events are tied only to an anonymous device id, not the account — hence "No". If you ever call `posthog.identify(userId)`, flip this to **Yes**.)

**Do NOT declare**: Location, Health, Financial Info, Sensitive Info, Purchases, Search History, Browsing History. (Contacts IS declared as of 1.0.2 — see above.) Verified in code — the app requests no device location (no `expo-location`, no `showsUserLocation`), uses no IDFA/advertising, and has no App Tracking Transparency prompt. Event pins are venue locations the user enters (User Content), not the user's own device location.

## App Review Information (for Apple reviewers, private)

| Field | Value |
|---|---|
| Contact first name | Charlie |
| Contact last name | Gerard |
| Contact phone | *(add your phone)* |
| Contact email | cngerard1@gmail.com |
| Demo account username | *(create a test account, put email here)* |
| Demo account password | *(the password)* |
| Notes | See **Review Notes** below — paste-ready. |

### Review Notes (paste into the App Review Notes box)

```
Our Atlas is a shared event map for New York City. An account is required to
use the app; demo credentials are provided in the Sign-In Information fields
above. You can also sign in with Apple or Google.

To review the core features after signing in with the demo account:
1. "Our Atlas" tab (map): tap the "+" floating button to create an event
   (try "Describe it" — e.g. "drinks in Williamsburg this Friday at 8pm").
2. Tap any map pin to open the event sheet and RSVP (Going / Interested).
3. "Discover" tab: browse events pulled from public sources (Ticketmaster,
   NYC Parks, and others), filtered to NYC neighborhoods.
4. Top-left "Friends / Extended" toggle on the map switches between events a
   direct friend is attending vs. also including friends-of-friends.
5. Profile → Chart shows a personal summary (top neighborhoods, venues, crew).

The demo account is pre-populated with friend connections and past RSVPs so the
map, Chart, and social features are visibly working.

Permissions: notifications are optional (used to tell you when a friend shares
an event or sends a friend request); photo-library access is only used if you
choose a profile picture. The app does not collect device location — event pins
are locations the user enters. No third-party tracking or ads.

Phone number (optional): Profile → Settings → Phone sends a one-time
SMS code so friends who have your number can find you. To test without a
real phone, enter +1 212 555 0001 and use code 123456 (a test number on our
side; no SMS is sent). The number is never shown on a profile and can be
removed from the same screen.

Find friends from contacts (optional): Profile → Friends → Find friends →
"Find friends from contacts" asks for Contacts permission. Matching is done with SHA-256
hashes computed on the device; names and raw numbers are not uploaded and
nothing from the address book is stored. Declining the permission leaves
every other feature working.

Account deletion: Profile → Settings → Delete account (immediate and permanent).

Contact: cngerard1@gmail.com
```

## What's New (release notes — 4000 chars)

For 1.0.2:

```
• Find friends from your contacts — matched privately on your phone, nothing from your address book is uploaded
• Add a phone number in Settings so friends who already have it can find you (optional, verified by text)
• Bug fixes and polish
```
(The 09-13 commits — ranked sign-in providers, foreground-notification fix, My Plans day sheet — landed the same day as build 7; add them here only if they are in the build you submit.)

For the very first release:

```
Welcome to Our Atlas. This is v1.0.

• Shared event map: see where your friends and their friends are going, in real time
• Create events in seconds: paste a link, describe it, or fill it in
• Bottomless discovery: pull in events from Ticketmaster, NYC Parks, and more
• Personal Chart: a running "vibe" summary of who you are as a New Yorker

Made in NYC. cngerard1@gmail.com
```

## Export compliance

- Encryption question → **"No"** (uses only standard HTTPS/exempt encryption). `app.json` already sets `ios.infoPlist.ITSAppUsesNonExemptEncryption: false`, so App Store Connect should auto-answer; if it re-asks, choose the exempt option.

## Content rights & third-party content

- The "Content Rights" question asks if the app contains third-party content. Answer **Yes** — Our Atlas surfaces publicly listed events (Ticketmaster, NYC.gov/Parks, and public venue calendars). It links out to the original source/ticketing for each; it does not host media or claim ownership. Keep the description's "from public sources" wording consistent with this.

## App Store submission — order of operations

1. `eas submit --profile production --platform ios --latest` → wait ~15–30 min for processing.
2. App Store tab → current version (1.0.2) → **attach the processed build**.
3. Upload **screenshots** (required — see below) + paste description / promo / keywords / URLs.
4. Complete **App Privacy** questionnaire (matches the Nutrition Label section above). For 1.0.2 this means **adding two data types** that 1.0.1 did not declare: Contact Info → Phone Number, and Contacts → Contacts. App Privacy is app-level, not per-version: App Store Connect → the app → **App Privacy** → Edit → add the types → Publish. Do this before or with the 1.0.2 submission; Apple compares it against the binary's privacy manifest.
5. Fill **App Review Information** (phone + demo account + Review Notes above).
6. Set **Age rating** (12+) and **Pricing** (Free).
7. **Add for Review → Submit to App Store.**

## Screenshots — required

- App Store requires screenshots for at least the **6.9" iPhone** display size (App Store Connect up-scales it to smaller sizes, or provide 6.5" too). 3 minimum, 10 max — ship ~6. Storyboard + capture steps in `docs/app-store-screenshots.md`. Capture from the demo account so no real friends' names/photos appear.

## Rejection-risk pre-checks (confirm before submitting)

- ✅ **Sign in with Apple** offered (required since Google login is offered — Guideline 4.8).
- ✅ **Account deletion** in-app (Profile → Settings → Delete account — Guideline 5.1.1(v)).
- ⬜ **Demo account logs in on the prod build** and shows friends + RSVPs (empty account = common rejection).
- ⬜ **Privacy label matches reality** (no Location, no tracking; Performance Data + Device ID declared).
- ⬜ **Phone Number + Contacts declared in App Store Connect → App Privacy** (the binary's privacy manifest in `app.json` and this doc already list them; the ASC questionnaire has not been updated since 1.0.1. `NSContactsUsageDescription` set via the `expo-contacts` config plugin, `WRITE_CONTACTS` blocked on Android).
- ⬜ **No crashes / placeholder content** in the core flows (create, RSVP, share, deep link) — the store review is stricter than TestFlight's.

## Placeholders / must-fix before submission

**Hard blockers (App Review will reject without these):**
- **Contact phone** — still `*(add your phone)*` in App Review Information.
- **Demo account username + password** — still placeholders. Reviewers WILL sign in; use the account you recovered, confirm it logs in on the **prod** build, and make sure it has friend connections + past RSVPs so Chart/social are visible.

**Nice-to-have (not blocking):**
- Support email is `cngerard1@gmail.com` (personal) — fine for launch; a dedicated inbox is cleaner later.

**Already fixed in this pass:**
- Reviewer Notes rewritten to match the current UI (was referencing a removed "Friends/Explore" map toggle).
- Privacy Nutrition Label corrected: added Diagnostics → Performance Data and Identifiers → Device ID; set Usage Data "Linked to identity" to No (no `identify()` in code).
