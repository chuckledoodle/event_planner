# App Store Screenshots — Capture Plan

Apple's current requirement (as of iOS 17+): **6.7" iPhone screenshots are mandatory**. Everything else Apple can downscale from that. So we only need one set.

## Required sizes

| Display class | Pixel size | Devices |
|---|---|---|
| **6.9" (iPhone 16 Pro Max)** | 1320 × 2868 | iPhone 16/17 Pro Max |
| **6.5" (iPhone Xs Max / 11 Pro Max)** | 1242 × 2688 | Optional — Apple auto-scales from 6.9 |

Chuck's iPhone: whatever you have. If it's a 16 Pro Max, screenshots are the native res. Otherwise use the iOS Simulator (`Xcode > Open Developer Tool > Simulator`, boot an iPhone 16 Pro Max).

**Rule**: 3 minimum, 10 max. **Recommend shipping 6**: enough to tell a story, not so many that reviewers scroll past.

## Storyboard (6 screens)

Order matters — the first 3 show in the "featured" gallery of the App Store listing.

### 1. The map (hero)
- **Screen**: Friends map (home tab)
- **What to show**: Zoomed to Manhattan / Brooklyn with 8-12 event pins visible. At least one friend-cluster pin (multi-avatar) so the social layer reads immediately.
- **Overlay text (optional)**: "See where your crew is going"
- **Prep**: log in as a well-populated demo account. If pins are sparse, use the create-event flow to drop 5-6 fake events in different neighborhoods before capturing.

### 2. Event sheet open, showing "who's going"
- **Screen**: Friends map, tapped a pin, bottom sheet at 45% snap
- **What to show**: Event title clearly visible, 2-3 friend avatars in the Going/Interested section right below the header.
- **Overlay text**: "See who's in — before you commit"

### 3. Create event with natural language
- **Screen**: CreateEventSheet, Describe tab
- **What to show**: Textbox with something like: `Coffee at Devoción Williamsburg on Saturday morning`. Optionally show the extracted form fields just below (screenshot mid-flow).
- **Overlay text**: "Describe it. We'll do the rest."

### 4. Explore feed
- **Screen**: Explore tab
- **What to show**: For You section at top + This Weekend below. 4-5 event cards visible.
- **Overlay text**: "Discover events picked for you"

### 5. Long-press → pin drop
- **Screen**: Friends map with pin dropped mid-animation, create sheet sliding up
- **Overlay text**: "Tap-hold anywhere. That's your spot."
- (Slightly harder to capture — may need to fake it by opening create sheet after a long-press and screenshotting.)

### 6. Chart (identity view)
- **Screen**: Profile → Chart tab
- **What to show**: Vibe chips visible (`Bushwick regular`, `music soul`, `Weekend animal`), Attended count, category taste row, first bar chart.
- **Overlay text**: "Your NYC in numbers"

## Style guide

- **Background**: use the app's actual dark theme, no white borders / device frames.
- **Overlay text (if any)**: keep short (5-8 words), high contrast, san-serif, top or bottom edge of the screen. Don't cover the UI you're trying to show. Optional — plain screenshots often outperform annotated ones on the App Store.
- **Status bar**: full battery, full signal, 9:41 (Apple's convention). Simulator handles this automatically; on device use `xcrun simctl status_bar` or just accept your real status bar.
- **Personally identifiable info**: don't ship screenshots with real friends' names/photos. Use the demo account.

## How to capture

**Simulator (recommended)**:
```
open -a Simulator
# In Simulator: Device > iPhone 16 Pro Max
# In app: navigate to the screen you want
# Cmd+S saves a full-res PNG to Desktop
```

**Real device**:
- Sleep/Home button combo (or Volume-Up + Side button on Face ID phones)
- Screenshots land in Photos → AirDrop to your Mac
- These will be your device's native resolution — Apple will scale them but 6.9" native is safest

## Upload

In App Store Connect > This Version > iOS App > App Screenshots section. Drag PNGs in order. The first 3 are what most users see in the featured gallery — put your best foot forward first.
