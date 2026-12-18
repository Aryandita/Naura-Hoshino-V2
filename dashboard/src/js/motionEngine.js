import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animate, hover, press } from "motion";
import Lenis from "lenis";
import {
  MOTION_PRESET,
  TACTILE_TILT_SELECTOR,
  isReducedMotionPreferred,
  normalizeMotionPath,
  shouldEnableLenis,
} from "./motionConfig.js";

gsap.registerPlugin(ScrollTrigger);

const INTERNAL_SCROLL_SELECTORS = [
  ".bot-console__sidebar",
  ".console-table-wrap",
  ".modal-body",
  "[data-scroll-lock]",
  "pre",
  "textarea",
  ".xterm",
  ".chat-messages",
];

const HERO_SELECTORS =
  "section.overview-hero, .page-header, .status-hero, .login-card, .hero-banner";
const STAT_TILE_SELECTORS =
  ".overview-stats .stat-tile, .stats-grid > *, .kpi-grid > *";
const PANEL_SELECTORS =
  ".overview-panel, .console-panel, .card-stellar, .status-card, .economy-card, .leaderboard-card, .section-card";
const PRESS_SELECTORS =
  '.overview-hero__btn, .overview-btn-secondary, .overview-btn-primary, .overview-seg__btn, .range-btn, .bot-console__nav-item, .bot-console__nav-link, .bot-console__theme-btn, .bot-console__auth-btn, .btn, button[type="submit"], .home-db-refresh';
const HOVER_LIFT_SELECTORS =
  ".stat-tile, .home-db-item, .home-leaderboard-row, .overview-panel__action";

let activeState = null;

function isTouchPrimaryDevice() {
  try {
    return Boolean(
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches &&
      !window.matchMedia("(pointer: fine)").matches,
    );
  } catch {
    return false;
  }
}

function hasInteractiveCanvasLock() {
  if (typeof document === "undefined") return false;
  if (document.documentElement?.hasAttribute("data-lenis-prevent")) return true;
  if (document.body?.hasAttribute("data-lenis-prevent")) return true;
  return Boolean(
    document.querySelector(
      "canvas[data-fullstage], #adishaMapCanvas, #loungeCanvas, #survivalMapCanvas",
    ),
  );
}

function stampInternalScrollGuards(root = document) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  for (const selector of INTERNAL_SCROLL_SELECTORS) {
    root.querySelectorAll(selector).forEach((el) => {
      if (!el.hasAttribute("data-lenis-prevent")) {
        el.setAttribute("data-lenis-prevent", "");
      }
    });
  }
}

function filterNonTiltVisible(selector, root = document) {
  if (!root || typeof root.querySelectorAll !== "function") return [];
  const list = [];
  root.querySelectorAll(selector).forEach((el) => {
    if (
      el.matches?.(TACTILE_TILT_SELECTOR) ||
      el.closest?.("[data-motion-skip]")
    ) {
      return;
    }
    if (el.disabled || el.getAttribute?.("aria-disabled") === "true") return;
    if (el.getClientRects?.().length > 0) {
      list.push(el);
    }
  });
  return list;
}

function bindMotionMicroInteractions(root = document, cleanupFns = []) {
  const pressTargets = filterNonTiltVisible(PRESS_SELECTORS, root).filter(
    (el) => el.dataset.motionPressBound !== "1",
  );
  if (pressTargets.length > 0) {
    pressTargets.forEach((el) => {
      el.dataset.motionPressBound = "1";
    });
    try {
      const stopPress = press(pressTargets, (el) => {
        animate(el, { scale: 0.97 }, MOTION_PRESET.springPress);
        return () => {
          animate(el, { scale: 1 }, MOTION_PRESET.springPress);
        };
      });
      if (typeof stopPress === "function") cleanupFns.push(stopPress);
    } catch {
      // Abaikan apabila elemen tidak mendukung gestur pointer Motion.
    }
  }

  const hoverTargets = filterNonTiltVisible(HOVER_LIFT_SELECTORS, root).filter(
    (el) => el.dataset.motionHoverBound !== "1",
  );
  if (hoverTargets.length > 0) {
    hoverTargets.forEach((el) => {
      el.dataset.motionHoverBound = "1";
    });
    try {
      const stopHover = hover(hoverTargets, (el) => {
        animate(el, { y: -2 }, MOTION_PRESET.springHover);
        return () => {
          animate(el, { y: 0 }, MOTION_PRESET.springHover);
        };
      });
      if (typeof stopHover === "function") cleanupFns.push(stopHover);
    } catch {
      // Abaikan apabila elemen tidak mendukung hover pointer Motion.
    }
  }
}

export function animateStatNumber(
  el,
  targetValue,
  formatter = (val) => String(Math.round(val)),
) {
  if (!el) return;
  const target = Number(targetValue);
  if (!Number.isFinite(target)) {
    el.textContent = "-";
    return;
  }

  if (isReducedMotionPreferred()) {
    el.dataset.motionValue = String(target);
    el.textContent = formatter(target);
    return;
  }

  const prevRaw = el.dataset.motionValue;
  const start =
    prevRaw !== undefined && Number.isFinite(Number(prevRaw))
      ? Number(prevRaw)
      : 0;

  if (prevRaw !== undefined && start === target) {
    el.textContent = formatter(target);
    return;
  }

  el.dataset.motionValue = String(target);
  const counter = { value: start };
  gsap.to(counter, {
    value: target,
    duration: 0.42,
    ease: "power2.out",
    overwrite: "auto",
    onUpdate: () => {
      el.textContent = formatter(counter.value);
    },
    onComplete: () => {
      el.textContent = formatter(target);
    },
  });
}

export function animateViewSwap(container) {
  if (!container || isReducedMotionPreferred()) return;
  const children = Array.from(container.children || []).filter(
    (el) => el.getClientRects?.().length > 0,
  );
  const targets = children.length > 0 ? children.slice(0, 8) : [container];
  gsap.from(targets, {
    y: 8,
    opacity: 0,
    duration: 0.28,
    stagger: 0.035,
    ease: MOTION_PRESET.ease,
    overwrite: "auto",
    clearProps: "transform,opacity",
  });
  ScrollTrigger.refresh();
}

export function animateListItems(
  container,
  selector = ".home-leaderboard-row, .leaderboard-row, tr",
) {
  if (!container) return;
  if (isReducedMotionPreferred() || container.dataset.motionRevealed === "1") {
    bindMotionMicroInteractions(container, activeState?.cleanupFns || []);
    return;
  }

  const items = Array.from(container.querySelectorAll(selector)).filter(
    (el) => el.getClientRects?.().length > 0,
  );
  if (items.length === 0) return;

  container.dataset.motionRevealed = "1";
  gsap.from(items.slice(0, 12), {
    y: 8,
    opacity: 0,
    duration: 0.26,
    stagger: MOTION_PRESET.stagger,
    ease: MOTION_PRESET.ease,
    overwrite: "auto",
    clearProps: "transform,opacity",
  });
  bindMotionMicroInteractions(container, activeState?.cleanupFns || []);
}

export function initNauraMotion(options = {}) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  if (activeState && window.__nauraMotion) {
    stampInternalScrollGuards(document);
    bindMotionMicroInteractions(document, activeState.cleanupFns);
    ScrollTrigger.refresh();
    return window.__nauraMotion;
  }

  const pathname = options.page
    ? normalizeMotionPath(
        options.page === "home"
          ? "/"
          : `/${String(options.page).replace(/^\/+/, "")}`,
      )
    : normalizeMotionPath(window.location.pathname);

  const reducedMotion = isReducedMotionPreferred(window);
  if (reducedMotion) {
    const disabledHandle = {
      ready: true,
      reducedMotion: true,
      page: pathname,
      libs: { gsap: true, motion: true, lenis: false },
      refresh: () => {},
      animateStatNumber,
      animateViewSwap,
      animateListItems,
      destroy: () => {},
    };
    window.__nauraMotion = disabledHandle;
    return disabledHandle;
  }

  const cleanupFns = [];
  stampInternalScrollGuards(document);

  let lenis = null;
  let tickerFn = null;
  const lenisAllowed = shouldEnableLenis(pathname, {
    reducedMotion,
    hasCanvasLock: hasInteractiveCanvasLock(),
    isTouchPrimary: isTouchPrimaryDevice(),
  });

  if (lenisAllowed) {
    try {
      lenis = new Lenis({
        lerp: MOTION_PRESET.lenisLerp,
        wheelMultiplier: MOTION_PRESET.lenisWheelMultiplier,
        smoothWheel: true,
        autoRaf: false,
      });
      lenis.on("scroll", ScrollTrigger.update);
      tickerFn = (time) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    } catch {
      lenis = null;
    }
  }

  const ctx = gsap.context(() => {
    const heroEls = filterNonTiltVisible(HERO_SELECTORS, document);
    if (heroEls.length > 0) {
      gsap.from(heroEls, {
        y: 10,
        opacity: 0,
        duration: MOTION_PRESET.entranceDuration,
        ease: MOTION_PRESET.ease,
        stagger: MOTION_PRESET.stagger,
        clearProps: "transform,opacity",
      });
    }

    const heroMediaImg = document.querySelector(".overview-hero__media img");
    const heroSection = document.querySelector(".overview-hero");
    if (heroMediaImg && heroSection) {
      gsap.fromTo(
        heroMediaImg,
        { yPercent: -3 },
        {
          yPercent: 3,
          ease: "none",
          scrollTrigger: {
            trigger: heroSection,
            start: "top bottom",
            end: "bottom top",
            scrub: 0.5,
          },
        },
      );
    }

    const statEls = filterNonTiltVisible(STAT_TILE_SELECTORS, document);
    if (statEls.length > 0) {
      gsap.from(statEls, {
        y: 12,
        opacity: 0,
        duration: 0.34,
        stagger: MOTION_PRESET.stagger,
        ease: MOTION_PRESET.ease,
        clearProps: "transform,opacity",
      });
    }

    const allPanels = filterNonTiltVisible(PANEL_SELECTORS, document);
    const foldY = (window.innerHeight || 900) * 0.94;
    const aboveFoldPanels = [];
    const belowFoldPanels = [];

    for (const panel of allPanels) {
      const rect = panel.getBoundingClientRect();
      if (rect.top <= foldY) {
        aboveFoldPanels.push(panel);
      } else {
        belowFoldPanels.push(panel);
      }
    }

    if (aboveFoldPanels.length > 0) {
      gsap.from(aboveFoldPanels, {
        y: 10,
        opacity: 0,
        duration: MOTION_PRESET.entranceDuration,
        stagger: MOTION_PRESET.stagger,
        ease: MOTION_PRESET.ease,
        clearProps: "transform,opacity",
      });
    }

    if (belowFoldPanels.length > 0) {
      ScrollTrigger.batch(belowFoldPanels, {
        start: "top 92%",
        once: true,
        onEnter: (batch) => {
          gsap.from(batch, {
            y: 12,
            opacity: 0,
            duration: MOTION_PRESET.revealDuration,
            stagger: MOTION_PRESET.stagger,
            ease: MOTION_PRESET.ease,
            overwrite: "auto",
            clearProps: "transform,opacity",
          });
        },
      });
    }
  }, document.body);

  bindMotionMicroInteractions(document, cleanupFns);

  const destroy = () => {
    for (const fn of cleanupFns) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors.
      }
    }
    ctx.revert();
    if (tickerFn) {
      gsap.ticker.remove(tickerFn);
    }
    if (lenis && typeof lenis.destroy === "function") {
      lenis.destroy();
    }
    activeState = null;
    if (window.__nauraMotion) {
      window.__nauraMotion = null;
    }
  };

  activeState = { cleanupFns, destroy };
  const handle = {
    ready: true,
    reducedMotion: false,
    page: pathname,
    libs: {
      gsap: true,
      motion: true,
      lenis: Boolean(lenis),
    },
    refresh: () => ScrollTrigger.refresh(),
    animateStatNumber,
    animateViewSwap,
    animateListItems,
    destroy,
  };
  window.__nauraMotion = handle;
  return handle;
}
