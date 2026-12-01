export interface ViewportInputMode {
  /** Show virtual joystick & touch action pads (touch devices or narrow viewports). */
  showTouchControls: boolean;
  /** True only on compact phone viewports (< 1000 CSS px) where 56px bottom slots shrink below 44 CSS px. */
  useCompactPhoneHotbar: boolean;
}

/**
 * Distinguishes compact touch phones (< 1000px), touch tablets (>= 1000px), and fine-pointer desktops
 * (even Windows/Mac laptops with touchscreens) so tablets and laptops still display the 8-slot combat bar.
 */
export function resolveViewportInputMode(): ViewportInputMode {
  if (typeof window === 'undefined') {
    return { showTouchControls: false, useCompactPhoneHotbar: false };
  }

  const hasCoarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const hasFinePointer = Boolean(window.matchMedia?.('(pointer: fine)').matches);
  const hasAnyCoarsePointer = Boolean(window.matchMedia?.('(any-pointer: coarse)').matches);
  const hasTouchHardware =
    'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const narrowScreen = window.innerWidth <= 960;

  const showTouchControls =
    hasCoarsePointer ||
    narrowScreen ||
    (hasTouchHardware && (!hasFinePointer || (hasAnyCoarsePointer && window.innerWidth <= 1200)));

  const useCompactPhoneHotbar = showTouchControls && window.innerWidth < 1000;

  return { showTouchControls, useCompactPhoneHotbar };
}
