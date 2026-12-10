import { useId, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useDialogFocus } from "./dialogFocus";

const ink = "var(--kuwi-ink)";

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
