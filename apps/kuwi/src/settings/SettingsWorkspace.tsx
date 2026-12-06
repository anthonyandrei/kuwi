import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { BackButton } from "../ui/ScreenControls";

const ink = "var(--kuwi-ink)";

export function SettingsWorkspace({
  onBack,
  onOpenRecovery,
}: {
  onBack: () => void;
  onOpenRecovery: () => void;
}) {
  return (
    <View style={styles.workspace}>
      <View style={styles.header}>
        <BackButton label="Back to Home" onPress={onBack} />
        <Text accessibilityRole="header" nativeID="route-heading" style={styles.title}>Settings</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onOpenRecovery} style={styles.row}>
        <Text style={styles.rowTitle}>Data &amp; recovery</Text>
        <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
          <Path d="m9 18 6-6-6-6" fill="none" stroke="var(--kuwi-secondary-text)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  workspace: { gap: 18 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { color: ink, fontSize: 28, lineHeight: 34, fontWeight: "800" },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, borderWidth: 1, borderColor: "var(--kuwi-border)", borderRadius: 16, backgroundColor: "var(--kuwi-surface)" },
  rowTitle: { color: ink, fontSize: 16, fontWeight: "700" },
});
