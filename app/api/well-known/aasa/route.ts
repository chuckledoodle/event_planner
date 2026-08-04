// Apple App Site Association (AASA) for iOS Universal Links.
// Served at /.well-known/apple-app-site-association via next.config rewrite,
// with Content-Type: application/json (Apple's strict requirement).
//
// Apple caches AASA aggressively (~24 hrs). After changing this file, to force
// refresh on a device delete + reinstall the app.

const TEAM_ID = '9XERV27879'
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
