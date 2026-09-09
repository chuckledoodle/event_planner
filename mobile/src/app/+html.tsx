// Web-only HTML shell for the static export (expo-router). Exists to point
// browsers and the iOS share sheet at the real app icon instead of Expo's
// default favicon: the share sheet's site icon comes from apple-touch-icon.
// Native builds ignore this file entirely.

import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#080D16" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        {/* Link previews (iOS share sheet header, iMessage, Slack): an
            Open Graph *image* renders full-bleed; a favicon/touch *icon*
            is always drawn small inside a white tile. Static export, so
            these are site-wide rather than per profile. */}
        <meta property="og:site_name" content="Our Atlas" />
        <meta property="og:title" content="Our Atlas" />
        <meta property="og:description" content="Meet up with friends, or friends of friends. Do stuff near you." />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://ouratlas.world/og-image.png" />
        <meta property="og:image:width" content="1024" />
        <meta property="og:image:height" content="1024" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:image" content="https://ouratlas.world/og-image.png" />
        <ScrollViewStyleReset />
      </head>
      <body style={{ backgroundColor: '#080D16' }}>{children}</body>
    </html>
  );
}
