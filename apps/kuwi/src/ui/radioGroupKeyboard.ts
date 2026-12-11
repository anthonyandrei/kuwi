import { useEffect } from "react";

let handlingRadioKeyNavigation = false;

export function isRadioGroupKeyNavigationActive() {
  return handlingRadioKeyNavigation;
}

/** Let custom radio groups follow the arrow-key behavior users expect. */
export function useRadioGroupKeyboardNavigation() {
  useEffect(() => {
    function moveSelection(event: KeyboardEvent) {
      const direction = event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
      if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;

      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const radio = target.closest<HTMLElement>('[role="radio"]');
      const group = radio?.closest<HTMLElement>('[role="radiogroup"]');
      if (!radio || !group) return;

      const radios = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]'))
        .filter((option) => option.getAttribute("aria-disabled") !== "true" && option.getClientRects().length > 0);
      const currentIndex = radios.indexOf(radio);
      if (currentIndex < 0 || radios.length < 2) return;

      event.preventDefault();
      const nextIndex = (currentIndex + direction + radios.length) % radios.length;
      const next = radios[nextIndex];
      next.focus();
      handlingRadioKeyNavigation = true;
      try {
        next.click();
      } finally {
        handlingRadioKeyNavigation = false;
      }
    }

    document.addEventListener("keydown", moveSelection);
    return () => document.removeEventListener("keydown", moveSelection);
  }, []);
}
