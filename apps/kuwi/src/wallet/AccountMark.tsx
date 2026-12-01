import { StyleSheet, Text, View } from "react-native";

type Brand = {
  label: string;
  background: string;
  foreground: string;
  shape?: "circle" | "square";
};

const brands: { match: RegExp; mark: Brand }[] = [
  { match: /gcash|g-cash/i, mark: { label: "G", background: "#007DFE", foreground: "#ffffff", shape: "circle" } },
  { match: /maya|paymaya/i, mark: { label: "M", background: "#17231e", foreground: "#9fe870", shape: "circle" } },
  { match: /bpi/i, mark: { label: "BPI", background: "#c91f3a", foreground: "#ffffff" } },
  { match: /bdo/i, mark: { label: "BDO", background: "#0875bd", foreground: "#ffffff" } },
  { match: /gotyme|go tyme/i, mark: { label: "Go", background: "#713e9e", foreground: "#ffffff", shape: "circle" } },
  { match: /union\s?bank/i, mark: { label: "UB", background: "#e23b42", foreground: "#ffffff" } },
  { match: /coins\.ph|coins ph/i, mark: { label: "C", background: "#167f82", foreground: "#ffffff", shape: "circle" } },
];

/** Show a familiar local wallet mark when the account name identifies a provider. */
export function AccountMark({ name, type }: { name: string; type: string }) {
  const brand = brands.find(({ match }) => match.test(name))?.mark;
  const initial = name.trim().slice(0, 1).toUpperCase() || (type === "credit" ? "C" : "₱");
  const mark = brand ?? {
    label: initial,
    background: "var(--kuwi-mark-bg)",
    foreground: "var(--kuwi-mark-fg)",
    shape: "circle" as const,
  };

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.frame}
    >
      <View
        style={[
          styles.mark,
          mark.shape === "circle" && styles.circle,
          { backgroundColor: mark.background },
        ]}
      >
        <Text style={[styles.label, { color: mark.foreground }]}>{mark.label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  mark: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  circle: { borderRadius: 19 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: "900", letterSpacing: -0.2 },
});
