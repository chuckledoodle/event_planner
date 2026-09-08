// Single source of truth for the iOS App Store link.
//
// Live since 2026-09-08 (1.0.1). Everything that points at the App Store
// (the /get-app page, the web install banner, share-link landing pages)
// reads from here, so this is the only line to change.
export const APP_STORE_URL = 'https://apps.apple.com/us/app/our-atlas-friends-events/id6798724467';

export const APP_STORE_IS_PLACEHOLDER = APP_STORE_URL.includes('id0000000000');
