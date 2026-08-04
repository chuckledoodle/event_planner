// TypeScript resolution stub for @/components/map.
// Metro prefers platform-suffixed files at build time:
//   web build → map.web.tsx
//   ios/android build → map.native.tsx
// This file is never actually bundled — it exists so TS resolves `import from './map'`.

export type { MapMarker, MapProps } from './map.native'
export { Map } from './map.native'
