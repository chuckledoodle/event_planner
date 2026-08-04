import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      // Universal Links / App Links well-known files. Dot-prefixed URL paths
      // don't map cleanly to Next.js file-based routing, so rewrite them to
      // regular routes/static files.
      { source: '/.well-known/apple-app-site-association', destination: '/api/well-known/aasa' },
      { source: '/.well-known/assetlinks.json', destination: '/assetlinks.json' },
    ]
  },
};

export default nextConfig;
