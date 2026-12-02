import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import { useReducedMotion } from "react-native-reanimated";

type Pose = "greeting" | "wallet-peek" | "budget-peek";

/** Draw Kuwi's koala and give the home greeting one short wave. */
export function KoalaMascot({
  pose = "greeting",
  size = 128,
  testID,
}: {
  pose?: Pose;
  size?: number;
  testID?: string;
}) {
  const reducedMotion = useReducedMotion();
  const [waving, setWaving] = useState(pose === "greeting" && !reducedMotion);
  const [blink, setBlink] = useState(false);
  const [twitchingEar, setTwitchingEar] = useState(false);
  const [breathing] = useState(() => new Animated.Value(0));
  const [tilt] = useState(() => new Animated.Value(0));
  const peekRotation = pose === "wallet-peek" ? "-13deg" : pose === "budget-peek" ? "10deg" : "0deg";
  const animated = pose === "greeting" && !reducedMotion;

  useEffect(() => {
    if (!animated) {
      breathing.setValue(0);
      tilt.setValue(0);
      return;
    }

    const waveTimer = setTimeout(() => setWaving(false), 1500);
    const blinkTimers = new Set<ReturnType<typeof setTimeout>>();
    const blinkInterval = setInterval(() => {
      setBlink(true);
      const timer = setTimeout(() => {
        blinkTimers.delete(timer);
        setBlink(false);
      }, 145);
      blinkTimers.add(timer);
    }, 4100);
    const earInterval = setInterval(() => {
      setTwitchingEar(true);
      const timer = setTimeout(() => setTwitchingEar(false), 230);
      blinkTimers.add(timer);
    }, 6200);

    const breatheLoop = Animated.loop(Animated.sequence([
      Animated.timing(breathing, { toValue: 1, duration: 1900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(breathing, { toValue: 0, duration: 1900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]));
    const tiltLoop = Animated.loop(Animated.sequence([
      Animated.timing(tilt, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(tilt, { toValue: 0, duration: 3000, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]));
    breatheLoop.start();
    tiltLoop.start();

    return () => {
      clearTimeout(waveTimer);
      clearInterval(blinkInterval);
      clearInterval(earInterval);
      for (const timer of blinkTimers) clearTimeout(timer);
      breatheLoop.stop();
      tiltLoop.stop();
    };
  }, [animated, breathing, tilt]);

  const breathScale = breathing.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
  const idleTilt = tilt.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "1.4deg"] });

  return (
    <View
      testID={testID}
      accessibilityRole="image"
      accessibilityLabel={pose === "greeting" ? "Kuwi koala greeting" : "Kuwi peeking over the navigation"}
      style={[styles.frame, { width: size, height: size * 158 / 162 }]}
    >
      <Animated.View
        style={[
          styles.art,
          { transform: [{ rotate: animated ? idleTilt : peekRotation }, { scaleY: animated ? breathScale : 1 }] },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 162 158" accessible={false}>
          <Ellipse cx="81" cy="149" rx="49" ry="5" fill="var(--kuwi-shadow)" />
          <G stroke="#283132" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M63 131c-12 2-21 9-16 14 4 5 19 4 26-1l17-1c9 5 24 7 28 1 3-6-7-12-16-13" fill="#7b8d8e" />
            <Path d="M57 115c6-13 14-20 26-20 15 0 25 9 30 22 7 19-6 29-30 29-25 0-34-10-26-31Z" fill="#aabbb9" />
            {!(animated && waving) ? <Path d="M65 114c-6 2-12 9-12 16 0 5 3 8 7 7 5 0 11-5 13-10 3-6 0-11-4-13-1-1-3-1-4 0ZM101 114c-6 2-9 7-6 13 2 5 8 10 13 10 4 1 7-2 7-7 0-7-6-14-12-16-1-1-2-1-2 0Z" fill="#97a9a7" /> : (
              <>
                <Path d="M107 125c7-12 13-19 20-25" fill="none" stroke="#7b8d8e" strokeWidth={8} />
                <Path d="M121 99c-6-3-8-11-5-17 2-4 6-5 9-2 3-6 10-5 11 1 5-2 9 2 7 7-2 8-9 14-18 16Z" fill="#97a9a7" />
                <Path d="m125 88 2-2m7 1 2 2" fill="none" stroke="#283132" strokeWidth={1.5} />
                <Path d="m138 83 4-5m2 12 6-1" fill="none" stroke="#538c36" strokeWidth={2} />
              </>
            )}
            <Path d="M71 132c0-10 5-16 13-16 10 0 17 8 17 16 0 7-7 11-16 11-8 0-14-4-14-11Z" fill="#e2ebe2" stroke="none" />
          </G>
          <G stroke="#283132" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <G transform={animated && twitchingEar ? "rotate(-4 46 71)" : undefined}>
              <Path d="M52 59c-5-13-17-21-28-17-11 3-18 13-15 25l-3 4 5 2-1 5 5 1c6 12 17 15 29 10Z" fill="#aabbb9" />
              <Path d="M43 62c-5-10-12-14-19-11-8 3-10 12-6 20 4 9 13 14 21 9Z" fill="#e8b7ae" stroke="none" />
            </G>
            <G transform="rotate(0 116 71)">
              <Path d="M108 58c5-14 18-21 30-16 11 4 16 14 13 26l4 4-5 2 1 5-6 1c-6 10-16 13-25 9Z" fill="#aabbb9" />
              <Path d="M118 62c5-10 13-14 20-11 8 4 10 13 5 21-5 9-13 13-20 8Z" fill="#e8b7ae" stroke="none" />
            </G>
            <Path d="M37 75c3-14 13-24 31-29l-4-4c8 0 14 2 17 4 4-3 11-5 16-4l-2 5c16 4 28 14 31 29 5 22-12 39-44 39-31 0-49-16-45-40Z" fill="#b9c9c4" />
            <Path d="M67 92c4-5 11-7 16-6 9-2 17 3 18 10 0 8-8 13-18 13-11 0-19-7-16-17Z" fill="#e7eee4" stroke="none" />
            {animated && blink ? (
              <Path d="M54 81q5 5 10 0m34 0q5 5 10 0" fill="none" stroke="#283132" strokeWidth={2.8} />
            ) : (
              <>
                <Ellipse cx="59" cy="81" rx="3.8" ry="4.6" fill="#283132" stroke="none" />
                <Circle cx="60" cy="79.5" r="1.15" fill="#f5faf3" stroke="none" />
                <Ellipse cx="103" cy="81" rx="3.8" ry="4.6" fill="#283132" stroke="none" />
                <Circle cx="104" cy="79.5" r="1.15" fill="#f5faf3" stroke="none" />
              </>
            )}
            <Path d="M76 81c0-5 3-9 8-9 6 0 8 5 8 11l-1 8c-1 4-5 6-9 4-5-1-6-5-6-14Z" fill="#354046" stroke="none" />
            <Path d="M81 78c1-2 3-3 5-2" fill="none" stroke="#718181" strokeWidth={1.8} />
            <Path d="M79 100c3 3 7 3 10 0" fill="none" strokeWidth={1.8} />
            <Ellipse cx="56" cy="91" rx="5" ry="2.6" fill="#dba39a" stroke="none" />
            <Ellipse cx="109" cy="91" rx="5" ry="2.6" fill="#dba39a" stroke="none" />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

export function KoalaPeek({ pose, testID }: { pose: "wallet-peek" | "budget-peek"; testID?: string }) {
  return (
    <View testID={testID} pointerEvents="none" accessibilityElementsHidden style={styles.peekClip}>
      <KoalaMascot pose={pose} size={82} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "visible", alignItems: "center", justifyContent: "center" },
  art: { width: "100%", height: "100%" },
  peekClip: { position: "absolute", right: 72, bottom: "calc(76px + env(safe-area-inset-bottom, 0px))", width: 82, height: 54, overflow: "hidden", alignItems: "center", justifyContent: "flex-start" },
});
