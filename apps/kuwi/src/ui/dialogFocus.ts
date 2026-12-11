import { useEffect, useRef } from "react";

/** Keep browser keyboard focus inside an open dialog and return it on dismissal. */
export function useDialogFocus(
  open: boolean,
  dialogId: string,
  onDismiss: () => void,
  returnFocusId?: string,
) {
  const wasOpen = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const dismiss = useRef(onDismiss);

  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!open) {
      if (!wasOpen.current) return;
      wasOpen.current = false;
      const previous = returnFocus.current;
      returnFocus.current = null;
      requestAnimationFrame(() => {
        if (previous?.isConnected) previous.focus({ preventScroll: true });
        else document.getElementById("route-heading")?.focus({ preventScroll: true });
      });
      return;
    }

    wasOpen.current = true;
    const preferredReturnTarget = returnFocusId
      ? document.getElementById(returnFocusId)
      : null;
    returnFocus.current = preferredReturnTarget ?? (
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    );
    const background = document.getElementById("root");
    const wasInert = background?.inert ?? false;
    const previousAriaHidden = background?.getAttribute("aria-hidden") ?? null;
    if (background) {
      background.inert = true;
      background.setAttribute("aria-hidden", "true");
    }
    const frame = requestAnimationFrame(() => {
      const dialog = document.getElementById(dialogId);
      const first = dialog?.querySelector<HTMLElement>(
        'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="radio"]:not([aria-disabled="true"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      (first ?? dialog)?.focus({ preventScroll: true });
    });

    function focusableItems(dialog: HTMLElement) {
      return Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="radio"]:not([aria-disabled="true"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )).filter((element) =>
        !element.closest('[hidden], [aria-hidden="true"]') && element.getClientRects().length > 0,
      );
    }

    function keepFocusInDialog(event: KeyboardEvent) {
      const dialog = document.getElementById(dialogId);
      if (!dialog) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        dismiss.current();
        return;
      }
      if (event.key !== "Tab") return;

      const items = focusableItems(dialog);
      if (!items.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", keepFocusInDialog, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", keepFocusInDialog, true);
      if (background) {
        background.inert = wasInert;
        if (previousAriaHidden === null) background.removeAttribute("aria-hidden");
        else background.setAttribute("aria-hidden", previousAriaHidden);
      }
    };
  }, [open, dialogId, returnFocusId]);
}
