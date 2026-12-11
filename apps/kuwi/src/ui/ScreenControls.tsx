import { useId, useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useDialogFocus } from "./dialogFocus";

const ink = "var(--kuwi-ink)";

const actionPaths = {
  add: "M12 5v14M5 12h14",
  next: "M5 12h14m-6-6 6 6-6 6",
  down: "M6 9l6 6 6-6",
  check: "m5 12 4 4L19 6",
  edit: "m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4",
  delete: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5",
  transfer: "M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4",
  income: "M17 7 7 17m0-8v8h8",
  expense: "M7 17 17 7m-8 0h8v8",
  history: "M3 12a9 9 0 1 1 3 7M3 6v6h6m3-5v5l3 2",
  refresh: "M20 11a8 8 0 0 0-14.9-4M5 3v4h4M4 13a8 8 0 0 0 14.9 4M19 21v-4h-4",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  upload: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4",
  folder: "M3 6h7l2 3h9v10H3Z",
  keypad: "M5 4h14v16H5Zm4 4h6m-6 4h.01m6 0h.01m-6 4h.01m6 0h.01",
} as const;

export type ActionIconName = keyof typeof actionPaths;

/** Draw an icon whose accessible name comes from its containing button. */
export function ActionIcon({ name, color = ink }: { name: ActionIconName; color?: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" accessible={false} aria-hidden>
      <Path d={actionPaths[name]} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Place an action icon beside its visible label. */
export function ActionLabel({ icon, color, children }: { icon: ActionIconName; color?: string; children: ReactNode }) {
  return (
    <View style={styles.actionLabel}>
      <ActionIcon name={icon} color={color} />
      {children}
    </View>
  );
}

function CloseIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
      <Path d="m6 6 12 12M18 6 6 18" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function BackIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
      <Path d="m15 18-6-6 6-6" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function BackButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={styles.iconButton}>
      <BackIcon />
    </Pressable>
  );
}

export function ActionConfirmation({
  visible,
  title,
  message,
  cancelLabel = "Cancel",
  confirmLabel,
  onCancel,
  onConfirm,
  disabled = false,
}: {
  visible: boolean;
  title: string;
  message: string;
  cancelLabel?: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const dialogId = `confirmation-${useId()}`;
  useDialogFocus(visible, dialogId, onCancel);
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View
          nativeID={dialogId}
          accessibilityRole="dialog"
          accessibilityLabel={title}
          accessibilityViewIsModal
          aria-modal={true}
          tabIndex={-1}
          style={styles.dialog}
        >
          <Text accessibilityRole="header" style={styles.dialogTitle}>{title}</Text>
          <Text style={styles.dialogMessage}>{message}</Text>
          <View style={styles.dialogActions}>
            <Pressable accessibilityRole="button" disabled={disabled} onPress={onCancel} style={styles.secondaryButton}>
              <Text style={styles.secondaryText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={disabled} onPress={onConfirm} style={[styles.primaryButton, disabled && styles.disabled]}>
              <Text style={styles.primaryText}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function FormHeader({
  title,
  dirty,
  onClose,
  disabled = false,
}: {
  title: string;
  dirty: boolean;
  onClose: () => void;
  disabled?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <View style={styles.header}>
        <Text accessibilityRole="header" nativeID="route-heading" style={styles.title}>{title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          disabled={disabled}
          onPress={() => dirty ? setConfirming(true) : onClose()}
          style={styles.iconButton}
        >
          <CloseIcon />
        </Pressable>
      </View>
      <ActionConfirmation
        visible={confirming}
        title="Discard changes?"
        message="Your unsaved changes will be lost."
        cancelLabel="Keep editing"
        confirmLabel="Discard"
        onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); onClose(); }}
        disabled={disabled}
      />
    </>
  );
}

export function SuccessToast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <Text accessibilityRole="status" accessibilityLiveRegion="polite" nativeID="kuwi-save-toast" style={styles.toast}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  actionLabel: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { flex: 1, color: ink, fontSize: 26, lineHeight: 32, fontWeight: "800" },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: "var(--kuwi-selected)" },
  overlay: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "color-mix(in srgb, var(--kuwi-ink) 42%, transparent)" },
  dialog: { width: "100%", maxWidth: 440, alignSelf: "center", gap: 14, padding: 22, borderRadius: 22, backgroundColor: "var(--kuwi-page)" },
  dialogTitle: { color: ink, fontSize: 21, lineHeight: 27, fontWeight: "800" },
  dialogMessage: { color: ink, fontSize: 15, lineHeight: 22 },
  dialogActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 10, marginTop: 4 },
  primaryButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 12, backgroundColor: "var(--kuwi-accent-button)" },
  primaryText: { color: "var(--kuwi-accent-on)", fontSize: 15, fontWeight: "700" },
  secondaryButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: "var(--kuwi-border)", backgroundColor: "var(--kuwi-surface)" },
  secondaryText: { color: ink, fontSize: 15, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  toastWrap: { position: "absolute", top: 8, left: 12, right: 12, zIndex: 30, alignItems: "center", pointerEvents: "none" },
  toast: { maxWidth: 520, color: "var(--kuwi-success-fg)", backgroundColor: "var(--kuwi-surface)", borderWidth: 1, borderColor: "var(--kuwi-border)", borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, lineHeight: 20, fontWeight: "700", shadowColor: ink, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
});
