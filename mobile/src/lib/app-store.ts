// Single source of truth for the iOS App Store link.
//
// TODO: once the app is published, replace `id0000000000` with the real
// numeric App ID from App Store Connect. Everything that points at the App
// Store (the /get-app page, the web install banner) reads from here, so this
// is the only line to change.
export const APP_STORE_URL = 'https://apps.apple.com/app/our-atlas/id0000000000';

export const APP_STORE_IS_PLACEHOLDER = APP_STORE_URL.includes('id0000000000');
