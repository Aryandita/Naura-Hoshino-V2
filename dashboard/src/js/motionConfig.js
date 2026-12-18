export const MOTION_PRESET = {
  entranceDuration: 0.36,
  revealDuration: 0.38,
  stagger: 0.045,
  ease: "power3.out",
  springPress: { type: "spring", stiffness: 420, damping: 28, mass: 0.7 },
  springHover: { type: "spring", stiffness: 420, damping: 30, mass: 0.7 },
  lenisLerp: 0.11,
  lenisWheelMultiplier: 0.95,
};

export const LENIS_SKIP_PATHS = new Set([
  "/lounge",
  "/world",
  "/adisha-map",
  "/adisha",
  "/survival-map",
  "/room",
  "/realm",
  "/chat",
]);

export const TACTILE_TILT_SELECTOR = [
  ".card-interactive",
  ".stat-card-stellar",
  '.card-stellar[data-interactive="true"]',
  ".card-stellar.is-interactive",
  ".metric-card",
  ".rpg-item-card",
  "naura-card[interactive]",
  "naura-card[clickable]",
  "naura-stat-card[interactive]",
].join(", ");

export function normalizeMotionPath(pathname) {
  const raw = String(pathname || "/")
    .split("?")[0]
    .trim()
    .toLowerCase();
  if (!raw || raw === "/") return "/";
  const trimmed = raw.replace(/\/+$/, "");
  return trimmed || "/";
}

export function isReducedMotionPreferred(
  win = typeof window !== "undefined" ? window : null,
) {
  try {
    return Boolean(
      win &&
      typeof win.matchMedia === "function" &&
      win.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  } catch {
    return false;
  }
}

export function shouldEnableLenis(
  pathname,
  { reducedMotion = false, hasCanvasLock = false, isTouchPrimary = false } = {},
) {
  if (reducedMotion || hasCanvasLock || isTouchPrimary) return false;
  const normalized = normalizeMotionPath(pathname);
  return !LENIS_SKIP_PATHS.has(normalized);
}
