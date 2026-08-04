// Apple App Site Association (AASA) for iOS Universal Links.
// Served at /.well-known/apple-app-site-association via next.config rewrite,
// with Content-Type: application/json (Apple's strict requirement).
//
// The Team ID placeholder must be replaced with the real Apple Developer Team ID
// before Universal Links resolve to the app on device. Get the Team ID from
// Apple Developer Portal → Membership once signup completes.
//
// After changing this file: Apple caches AASA aggressively (~24 hrs). To force
// refresh on device, delete + reinstall the app.

const TEAM_ID = '__TEAM_ID__' // TODO: replace with real Apple Team ID
const BUNDLE_ID = 'com.chuckgerard.atlas'

export function GET() {
  const body = {
    applinks: {
      details: [
        {
          appIDs: [`${TEAM_ID}.${BUNDLE_ID}`],
          components: [
            { '/': '/auth/callback*', comment: 'OAuth PKCE callback' },
            { '/': '/events/*', comment: 'Event detail deep links' },
            { '/': '/friends/*', comment: 'Friend profile deep links' },
            { '/': '/invite/*', comment: 'Invite redemption deep links' },
          ],
        },
      ],
    },
  }

  return new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  })
}
