(function (root) {
  "use strict";

  function escapeText(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character],
    );
  }

  function avatarUrl(value) {
    if (typeof value !== "string") return "";
    if (/^\/assets\/(?!\/)[a-zA-Z0-9_./% -]+$/.test(value)) {
      try {
        const decoded = decodeURIComponent(value);
        if (
          decoded.startsWith("/assets/") &&
          !decoded.includes("..") &&
          !decoded.includes("\\")
        )
          return value;
      } catch (_) {
        return "";
      }
    }
    try {
      const url = new URL(value);
      return url.protocol === "https:" &&
        url.hostname === "cdn.discordapp.com" &&
        !url.username &&
        !url.password
        ? url.href
        : "";
    } catch (_) {
      return "";
    }
  }

  const api = { escapeText, avatarUrl };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NauraHomeSafeRender = api;
})(typeof window !== "undefined" ? window : globalThis);
