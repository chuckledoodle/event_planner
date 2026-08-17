// Cold-start reveal that mirrors the app icon: dark grid backdrop first,
// then the two overlapping circles pop in one after the other — reading as
// "one friend signs up, then another joins." Fades out to hand off to the
// real UI. Rendered once per app launch by the root layout.
//
// Uses Reanimated's declarative layout-animation API (entering/exiting)
// rather than shared values, so the whole file plays nicely with React
// Compiler's immutability rules.

import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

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

const BG_FADE_IN_MS = 280;
const GREEN_DELAY_MS = 500;
const BLUE_DELAY_MS = 1050;
const POP_MS = 480;
const HOLD_MS = 750;
const FADE_OUT_MS = 380;
const TOTAL_MS = BLUE_DELAY_MS + POP_MS + HOLD_MS;

export default function AnimatedSplash({ onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const hide = setTimeout(() => setVisible(false), TOTAL_MS);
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
      <Animated.View
        entering={FadeIn.duration(BG_FADE_IN_MS).easing(Easing.out(Easing.cubic))}
        style={StyleSheet.absoluteFill}>
        <AtlasBackground intensity="full" />
      </Animated.View>

      <Animated.View
        entering={ZoomIn.delay(GREEN_DELAY_MS).duration(POP_MS).easing(Easing.out(Easing.back(1.4)))}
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
      <Animated.View
        entering={ZoomIn.delay(BLUE_DELAY_MS).duration(POP_MS).easing(Easing.out(Easing.back(1.4)))}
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
    // Matches the darkest end of AtlasBackground's base gradient so there
    // are no visible edges before the SVG paint lands.
    backgroundColor: '#0A1522',
    zIndex: 1000,
    elevation: 1000,
  },
});
