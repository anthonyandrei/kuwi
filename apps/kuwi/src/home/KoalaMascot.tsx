import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from "react-native-svg";
import { useReducedMotion } from "react-native-reanimated";

type Pose = "greeting" | "wallet-peek" | "budget-peek" | "welcome";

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
  const waving = pose === "greeting" && !reducedMotion;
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
      const timer = setTimeout(() => {
        blinkTimers.delete(timer);
        setTwitchingEar(false);
      }, 230);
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
      pointerEvents="none"
      accessibilityRole="image"
      accessibilityLabel={pose === "greeting" ? "Kuwi koala greeting" : pose === "welcome" ? "Kuwi koala mascot" : "Kuwi peeking over the navigation"}
      style={[styles.frame, { width: size, height: size * 158 / 162 }]}
    >
      <Animated.View
        style={[
          styles.art,
          { transform: [{ rotate: animated ? idleTilt : peekRotation }, { scaleY: animated ? breathScale : 1 }] },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 162 158" accessible={false}>
          <Defs>
            <LinearGradient id={`fur-${pose}`} x1="25%" y1="0%" x2="75%" y2="100%">
              <Stop offset="0" stopColor="#e7e3dc" />
              <Stop offset="0.5" stopColor="#c3c5bc" />
              <Stop offset="1" stopColor="#939f92" />
            </LinearGradient>
            <LinearGradient id={`ear-${pose}`} x1="0%" y1="0%" x2="80%" y2="100%">
              <Stop offset="0" stopColor="#f8d5c7" />
              <Stop offset="1" stopColor="#c89591" />
            </LinearGradient>
            <LinearGradient id={`nose-${pose}`} x1="15%" y1="0%" x2="80%" y2="100%">
              <Stop offset="0" stopColor="#62716a" />
              <Stop offset="1" stopColor="#242f2c" />
            </LinearGradient>
          </Defs>
          <Ellipse cx="81" cy="149" rx="49" ry="5" fill="var(--kuwi-shadow)" />
          <G stroke="#283132" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M63 131c-12 2-21 9-16 14 4 5 19 4 26-1l17-1c9 5 24 7 28 1 3-6-7-12-16-13" fill="#7b8d8e" />
            <Path d="M57 115c6-13 14-20 26-20 15 0 25 9 30 22 7 19-6 29-30 29-25 0-34-10-26-31Z" fill={`url(#fur-${pose})`} />
            <Path d="M65 114c-6 2-12 9-12 16 0 5 3 8 7 7 5 0 11-5 13-10 3-6 0-11-4-13-1-1-3-1-4 0Z" fill="#97a9a7" />
            {animated && waving ? (
              <>
                <G id="koala-wave-arm">
                  <Path d="M107 125c7-12 13-19 20-25" fill="none" stroke="#7b8d8e" strokeWidth={8} />
                  <Path d="M121 99c-6-3-8-11-5-17 2-4 6-5 9-2 3-6 10-5 11 1 5-2 9 2 7 7-2 8-9 14-18 16Z" fill="#97a9a7" />
                  <Path d="m125 88 2-2m7 1 2 2" fill="none" stroke="#283132" strokeWidth={1.5} />
                  <Path d="m138 83 4-5m2 12 6-1" fill="none" stroke="#538c36" strokeWidth={2} />
                </G>
              </>
            ) : <Path d="M101 114c-6 2-9 7-6 13 2 5 8 10 13 10 4 1 7-2 7-7 0-7-6-14-12-16-1-1-2-1-2 0Z" fill="#97a9a7" />}
            <Path d="M71 132c0-10 5-16 13-16 10 0 17 8 17 16 0 7-7 11-16 11-8 0-14-4-14-11Z" fill="#e2ebe2" stroke="none" />
            <Path d="M55 108c15 4 39 6 56-1l3 9c-6 4-14 7-23 7l-12 12-7-13c-7-1-14-3-19-7Z" fill="#64834b" />
            <Path d="M61 111c15 4 31 5 44 0M76 122l4 7" fill="none" stroke="#b8cc8e" strokeWidth={1.6} />
          </G>
          <G stroke="#283132" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <G transform={animated && twitchingEar ? "rotate(-4 46 71)" : undefined}>
              <Path d="M52 59c-8-17-19-25-32-21C8 42 4 54 8 65l-4 4 5 2-1 5 6 2c6 12 17 16 30 11Z" fill={`url(#fur-${pose})`} />
              <Path d="M43 61c-4-11-13-16-21-12-8 4-9 14-4 22 5 9 13 13 22 8Z" fill={`url(#ear-${pose})`} stroke="none" />
              <Path d="M19 56q7-7 15 1m-13 5q5-3 9 2" fill="none" stroke="#fff0e1" strokeWidth={1.6} />
            </G>
            <G transform="rotate(0 116 71)">
              <Path d="M108 58c5-16 18-25 31-20 12 4 17 15 13 27l5 5-6 2 1 5-6 2c-6 11-16 15-27 10Z" fill={`url(#fur-${pose})`} />
              <Path d="M118 61c5-11 13-15 21-11 9 4 10 14 4 22-5 9-13 13-21 7Z" fill={`url(#ear-${pose})`} stroke="none" />
              <Path d="M127 57q9-8 15 1m-12 6q5-5 10-1" fill="none" stroke="#fff0e1" strokeWidth={1.6} />
            </G>
            <Path d="M35 73c3-14 15-23 32-27l-5-6c8-1 14 1 18 5 4-6 13-9 20-7l-4 8c16 4 28 14 32 28 7 23-12 42-46 42-33 0-53-18-47-43Z" fill={`url(#fur-${pose})`} />
            <Path d="M42 72c4-9 11-14 19-17m-17 7 6-4m46-9 6 2m-27 1 5 3 5-4" fill="none" stroke="#f7f3e8" strokeWidth={2.2} />
            <Path d="M67 92c4-5 11-7 16-6 9-2 17 3 18 10 0 8-8 13-18 13-11 0-19-7-16-17Z" fill="#e7eee4" stroke="none" />
            <Path d="M51 71q6-5 13-2m34-2q7-3 13 3" fill="none" stroke="#68756a" strokeWidth={1.8} />
            {animated && blink ? (
              <Path d="M54 81q5 5 10 0m34 0q5 5 10 0" fill="none" stroke="#283132" strokeWidth={2.8} />
            ) : (
              <>
                <Ellipse cx="58" cy="81" rx="6.5" ry="8" fill="#272e2b" stroke="none" />
                <Circle cx="56.5" cy="78" r="2.5" fill="#fffdf2" stroke="none" />
                <Circle cx="61" cy="84" r="1.2" fill="#b0b9a8" stroke="none" />
                <Ellipse cx="104" cy="81" rx="6.5" ry="8" fill="#272e2b" stroke="none" />
                <Circle cx="102.5" cy="78" r="2.5" fill="#fffdf2" stroke="none" />
                <Circle cx="107" cy="84" r="1.2" fill="#b0b9a8" stroke="none" />
              </>
            )}
            <Path d="M73 82c0-7 5-12 11-12 7 0 11 6 10 13l-1 8c-1 5-6 7-11 6-6-1-9-6-9-15Z" fill={`url(#nose-${pose})`} stroke="none" />
            <Path d="M78 78c2-3 5-4 8-3" fill="none" stroke="#aeb8aa" strokeWidth={2} />
            <Path d="M76 99q7 5 15 0c-1 9-11 11-15 0Z" fill="#3c3c33" stroke="none" />
            <Path d="M81 105q3-3 7-2" fill="none" stroke="#e6ac9e" strokeWidth={1.8} />
            <Ellipse cx="53" cy="92" rx="6.5" ry="3.5" fill="#dba39a" stroke="none" />
            <Ellipse cx="111" cy="92" rx="6.5" ry="3.5" fill="#dba39a" stroke="none" />
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

export function KoalaPeek({ pose, testID }: { pose: "wallet-peek" | "budget-peek"; testID?: string }) {
  return (
    <View testID={testID} nativeID={pose === "wallet-peek" ? "koala-wallet-peek" : "koala-budget-peek"} pointerEvents="none" accessibilityElementsHidden style={styles.peekClip}>
      <KoalaMascot pose={pose} size={82} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "visible", alignItems: "center", justifyContent: "center" },
  art: { width: "100%", height: "100%" },
  peekClip: { position: "absolute", right: 72, bottom: "calc(76px + env(safe-area-inset-bottom, 0px))", width: 82, height: 54, overflow: "hidden", alignItems: "center", justifyContent: "flex-start" },
});
