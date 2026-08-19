// Static startup splash: the full-screen grid backdrop with the two brand
// circles centered. Shown instantly at cold start (no pop / zoom / entrance
// animation) and dismissed with a short fade once handed off to the app.
// Rendered once per cold start by the root layout.

import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeOut } from 'react-native-reanimated';

import AtlasBackground from './atlas-background';

type Props = {
  onDone: () => void;
};

const GREEN = '#1FA574';
const BLUE = '#3B7DD8';
const CIRCLE_RADIUS = 66;
// How far each circle sits from center — tuned so the two overlap by ~40%,
// matching the Venn-style app icon composition.
const CIRCLE_OFFSET = 44;

// Brief brand hold, then a short fade to hand off to the UI. No entrance
// animation — the circles are simply present.
const HOLD_MS = 650;
const FADE_OUT_MS = 250;

export default function StartupSplash({ onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const hide = setTimeout(() => setVisible(false), HOLD_MS);
    return () => clearTimeout(hide);
  }, []);

  // Fade-out has no built-in completion callback — fire onDone on a matched
  // timer so the parent can drop us from the tree after the exit finishes.
  useEffect(() => {
    if (visible) return;
    const done = setTimeout(onDone, FADE_OUT_MS + 40);
    return () => clearTimeout(done);
  }, [visible, onDone]);

  if (!visible) return null;

  const cx = width / 2;
  const cy = height / 2;
  const circleBase = {
    position: 'absolute' as const,
    width: CIRCLE_RADIUS * 2,
    height: CIRCLE_RADIUS * 2,
    borderRadius: CIRCLE_RADIUS,
    top: cy - CIRCLE_RADIUS,
  };

  return (
    <Animated.View
      pointerEvents="none"
      exiting={FadeOut.duration(FADE_OUT_MS).easing(Easing.in(Easing.cubic))}
      style={[StyleSheet.absoluteFill, styles.root]}>
      <AtlasBackground intensity="full" />

      <View
        style={[
          circleBase,
          {
            left: cx - CIRCLE_OFFSET - CIRCLE_RADIUS,
            backgroundColor: GREEN,
            // 'screen' blend so the overlap with the blue circle brightens
            // into a pale mint, matching the icon's Venn intersection.
            mixBlendMode: 'screen' as const,
          },
        ]}
      />
      <View
        style={[
          circleBase,
          {
            left: cx + CIRCLE_OFFSET - CIRCLE_RADIUS,
            backgroundColor: BLUE,
            mixBlendMode: 'screen' as const,
          },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    // Matches the darkest end of AtlasBackground's base gradient (and the
    // native splash backgroundColor) so the cold-start hand-off is seamless.
    backgroundColor: '#0A1522',
    zIndex: 1000,
    elevation: 1000,
  },
});
