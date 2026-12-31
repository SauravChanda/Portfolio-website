/**
 * The keyboard on a touch screen lies over the page and does not make it smaller. This says how much of the window is
 * still in view, for whatever has to fit in there: `data-keyboard` on the root, and `--seen-top` and `--seen-height`.
 */
const LEAST = 120;

export const typingIn = () => {
  const el = document.activeElement;
  return el instanceof HTMLElement && el.matches("input, textarea") ? el : null;
};

export function watchKeyboard() {
  const seen = window.visualViewport;
  const root = document.documentElement;
  if (!seen) return () => undefined;
  let open = false;
  const look = () => {
    const field = typingIn();
    const now = field !== null && seen.scale < 1.05 && window.innerHeight - seen.height > LEAST;
    root.style.setProperty("--seen-top", `${Math.round(seen.offsetTop)}px`);
    root.style.setProperty("--seen-height", `${Math.round(seen.height)}px`);
    root.toggleAttribute("data-keyboard", now);
    // Once there is less room, the field that is being filled in has to be found again
    if (now && !open) requestAnimationFrame(() => field.closest(".drawer-in") && field.scrollIntoView({ block: "center" }));
    open = now;
  };
  const events = ["resize", "scroll"] as const;
  events.forEach((e) => seen.addEventListener(e, look));
  window.addEventListener("focusin", look);
  window.addEventListener("focusout", look);
  look();
  return () => {
    events.forEach((e) => seen.removeEventListener(e, look));
    window.removeEventListener("focusin", look);
    window.removeEventListener("focusout", look);
    root.removeAttribute("data-keyboard");
  };
}
