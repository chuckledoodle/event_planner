# Our Atlas → TestFlight Submission Guide

Everything you (Chuck) need to do to get Our Atlas onto TestFlight and eventually the App Store. Assumes you're enrolled in Apple Developer Program with Team ID `9XERV27879`.

## 1. Create the app record in App Store Connect (one-time)

1. Go to [https://appstoreconnect.apple.com](https://appstoreconnect.apple.com) → **Apps** → **+** → **New App**
2. Fill in:
   - **Platforms**: iOS
   - **Name**: `Our Atlas`
   - **Primary Language**: English (U.S.)
   - **Bundle ID**: `com.chuckgerard.atlas` (dropdown will show it if Apple has registered your dev cert)
   - **SKU**: `atlas-ios-1`
   - **User Access**: Full Access
3. Click **Create**.

If the Bundle ID isn't in the dropdown, run this first from `mobile/`:
```
eas credentials
```
Follow the prompts to register the bundle ID with Apple via EAS.

## 2. Fill in the store listing

Once the app record exists, App Store Connect will show a sidebar with sections. Go through each:

- **App Information**: paste from `docs/app-store-listing.md` (name, subtitle, categories, age rating).
- **Pricing and Availability**: Free, all countries (or restrict to US for v1).
- **App Privacy**: click **Get Started** and follow the nutrition-label checkboxes in `docs/app-store-listing.md`.
- **1.0 Prepare for Submission**: paste description, keywords, promotional text, support URL, marketing URL, privacy policy URL. Screenshots go here too.

## 3. Build & upload

Once the app record exists AND the App Store listing sections are filled in, build:

```bash
cd mobile
eas build --profile production --platform ios
```

This takes ~15 minutes. When done, EAS gives you a build ID. Then submit:

```bash
eas submit --profile production --platform ios --latest
```

`eas submit` will prompt for:
- Apple ID (your developer account email)
- App-specific password (create one at [appleid.apple.com](https://appleid.apple.com) → Sign-In and Security → App-Specific Passwords → generate one for "eas submit")
- Apple Team ID: `9XERV27879`
- App Store Connect app selection: pick Our Atlas

After upload, the build takes ~15-30 minutes to process on Apple's side before it's visible in TestFlight.

## 4. Enable TestFlight

Once processed:

1. App Store Connect → **Our Atlas** → **TestFlight** tab → **iOS** section
2. Your build will be listed. Click it, fill in the missing **Export Compliance** answer (usually: "No, this app does not use encryption beyond what's exempt" — Our Atlas doesn't).
3. In **Test Information**, fill in:
   - **What to Test**: `First internal build. Try creating an event and RSVPing.`
   - **Email**: your support email
4. Click **Save**.

At this point the build is **available to Internal Testers only** (up to 100 people on your team). To go wider:
- **External Testing**: add up to 10,000 testers. Requires a one-time Apple review of the build (~24-48 hours) but each subsequent build ships instantly to external testers.

## 5. Invite testers

**Internal (fast, up to 100)**:
- Users → **Add Testers**. Add by App Store Connect account email. They get a TestFlight invite immediately.

**External (public link, up to 10k)**:
- TestFlight → **External Testing** → **+ New Group** → name it (e.g. "Beta Testers")
- Add the build to the group
- Wait for Apple review (24-48h first time)
- After approval: enable **Public Link** to get a shareable URL anyone can use to join

## 6. Iterate

Every new build:
```
eas build --profile production --platform ios
eas submit --profile production --platform ios --latest
```

Then in App Store Connect > TestFlight, the new build auto-becomes available. External testers on the same group get it instantly (no re-review) unless you bumped the version number in `app.json`, which triggers a new review.

## 7. Submit to the App Store (when ready)

When you're happy with TestFlight feedback:

1. App Store Connect → **App Store** tab → **iOS App 1.0** section
2. Attach the TestFlight build you want to ship (dropdown at top)
3. Fill in any remaining fields
4. Click **Add for Review** → **Submit to App Store**

Apple review is typically 24-48 hours. If they reject, they explain why in the Resolution Center — you fix and resubmit.

## Estimated timeline

| Step | Time |
|---|---|
| Create app record | 15 min |
| Fill listing | 30-60 min |
| First production build (EAS) | 15 min |
| Apple processing | 15-30 min |
| First external test group review | 24-48h |
| App Store review (final submission) | 24-48h |

**Total to first users in TestFlight (internal only): ~2 hours today.**
**Total to public TestFlight link: 2-3 days.**
**Total to App Store: 4-5 days including feedback.**

## Common gotchas

- **`eas submit` asks for App Store Connect API Key**: skip — the App-Specific Password flow works and is simpler for a solo dev.
- **Missing icon sizes**: EAS handles this automatically from `app.json` `ios.icon`. If it errors, Apple's tooling wants a specific set — regenerate icons at [https://icon.kitchen](https://icon.kitchen) or [https://appicon.co](https://appicon.co).
- **"Missing Push Notification Entitlement"**: don't panic — we haven't added push notifications yet. Apple's checker complains but doesn't block if you're not actually using them. If they do block, add `"UIBackgroundModes": []` and remove any leftover Sentry push metadata.
- **Export Compliance flapping**: if the field disappears from TestFlight, edit `app.json` `ios.infoPlist.ITSAppUsesNonExemptEncryption` — currently set to `false`, which is correct.

## Files I created for this

- `docs/app-store-listing.md` — copy-paste text for every App Store Connect field
- `docs/app-store-screenshots.md` — screenshot storyboard + capture instructions
- `docs/testflight-guide.md` — this file
- `mobile/app.json` — bumped to `1.0.0`, added iOS Privacy Manifest
- `app/privacy/page.tsx`, `app/terms/page.tsx`, `app/support/page.tsx` — legal pages
- `proxy.ts` — updated to leave the three legal routes public
