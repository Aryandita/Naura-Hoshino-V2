"use strict";

/**
 * @file theme-switcher.js
 * @description Dynamic multi-theme switcher for Stellar Glass OS
 */

(function () {
  function normalizeThemeId(themeId) {
    if (!themeId || themeId === "stellar-dark" || themeId === "midnight") return "dark";
    if (themeId === "light-horizon") return "light";
    return themeId;
  }

  function applyTheme(themeId) {
    const clean = normalizeThemeId(themeId);
    document.documentElement.setAttribute("data-theme", clean);
    if (document.body) document.body.setAttribute("data-theme", clean);
    try {
      if (clean === "light" || clean === "dark") {
        localStorage.setItem("naura_console_theme_v1", clean);
      }
      localStorage.setItem("naura_theme", clean);
      localStorage.setItem("naura-theme", clean);
    } catch (_) {}
  }

  // Load saved theme immediately matching Bot Console preference + OS fallback
  const savedTheme = (function () {
    try {
      const consolePref = localStorage.getItem("naura_console_theme_v1");
      if (consolePref === "light" || consolePref === "dark") return consolePref;
      const legacy = localStorage.getItem("naura_theme") || localStorage.getItem("naura-theme");
      if (legacy) return normalizeThemeId(legacy);
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        return "dark";
      }
      return "light";
    } catch (_) {
      return "light";
    }
  })();
  applyTheme(savedTheme);

  window.setDashboardTheme = applyTheme;

  // Pastikan tidak ada widget terapung yang menghalangi sidebar atau area pandangan
  window.addEventListener("DOMContentLoaded", () => {
    const existing = document.getElementById("stellar-theme-widget");
    if (existing) {
      existing.remove();
    }
  });
})();

