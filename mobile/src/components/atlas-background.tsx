// Reusable "app icon" backdrop: dark navy field with a subtle vertical
// gradient, faint grid, and a soft diagonal light streak. Colors sampled
// from icon.png so the recreation reads as an extension of the app icon
// rather than a plain black canvas.
//
// - `intensity="full"`  — used by the animated splash. Paints the base
//   navy gradient + brighter grid/streak.
// - `intensity="faint"` — used as ambient decoration behind non-map
//   content screens. Skips the base so the screen's own bg shows through
//   and only overlays the grid + streak at reduced strength.
//
// Sits inside StyleSheet.absoluteFill with pointer-events none so it can
// be dropped in behind any layout without swallowing touches.

import { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

type Props = {
  intensity?: 'full' | 'faint';
};

// Sampled from icon.png averages.
const BASE_TOP = '#0F2843';
const BASE_BOTTOM = '#0A1522';
const GRID_COLOR = '#9EC4EA';
const STREAK_COLOR = '#CFE3F5';
const GRID_SPACING = 60;
const STREAK_ANGLE_DEG = 22; // descends left-to-right, matches app icon

export default function AtlasBackground({ intensity = 'faint' }: Props) {
  const { width, height } = useWindowDimensions();
  const full = intensity === 'full';

  const gridOpacity = full ? 0.24 : 0.12;
  const streakPeak = full ? 0.5 : 0.18;

  // Position the streak gradient perpendicular to the streak line so the
  // bright band runs along the diagonal. Computed in userSpaceOnUse so we
  // don't depend on the SVG's bounding box aspect ratio.
  const { g1, g2 } = useMemo(() => {
    const rad = (STREAK_ANGLE_DEG * Math.PI) / 180;
    const perpX = Math.sin(rad);
    const perpY = -Math.cos(rad);
    const span = Math.max(width, height) * 0.55;
    const cx = width / 2;
    const cy = height / 2;
    return {
      g1: { x: cx - perpX * span, y: cy - perpY * span },
      g2: { x: cx + perpX * span, y: cy + perpY * span },
    };
  }, [width, height]);

  const vLines = Math.ceil(width / GRID_SPACING) + 1;
  const hLines = Math.ceil(height / GRID_SPACING) + 1;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="atlas-base" x1="0" y1="0" x2="0" y2={height} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={BASE_TOP} stopOpacity="1" />
            <Stop offset="1" stopColor={BASE_BOTTOM} stopOpacity="1" />
          </LinearGradient>
          <LinearGradient
            id="atlas-streak"
            gradientUnits="userSpaceOnUse"
            x1={g1.x}
            y1={g1.y}
            x2={g2.x}
            y2={g2.y}>
            <Stop offset="0" stopColor={STREAK_COLOR} stopOpacity="0" />
            <Stop offset="0.44" stopColor={STREAK_COLOR} stopOpacity="0" />
            <Stop offset="0.5" stopColor={STREAK_COLOR} stopOpacity={streakPeak} />
            <Stop offset="0.56" stopColor={STREAK_COLOR} stopOpacity="0" />
            <Stop offset="1" stopColor={STREAK_COLOR} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        {full ? <Rect x={0} y={0} width={width} height={height} fill="url(#atlas-base)" /> : null}
        {Array.from({ length: vLines }, (_, i) => (
          <Line
            key={`v${i}`}
            x1={i * GRID_SPACING}
            y1={0}
            x2={i * GRID_SPACING}
            y2={height}
            stroke={GRID_COLOR}
            strokeWidth={0.7}
            opacity={gridOpacity}
          />
        ))}
        {Array.from({ length: hLines }, (_, i) => (
          <Line
            key={`h${i}`}
            x1={0}
            y1={i * GRID_SPACING}
            x2={width}
            y2={i * GRID_SPACING}
            stroke={GRID_COLOR}
            strokeWidth={0.7}
            opacity={gridOpacity}
          />
        ))}
        <Rect x={0} y={0} width={width} height={height} fill="url(#atlas-streak)" />
      </Svg>
    </View>
  );
}
