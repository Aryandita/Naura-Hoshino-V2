"use strict";

/**
 * Validate redirect targets strictly as same-origin relative paths (CWE-601).
 */
function sanitizeRedirectUrl(rawUrl, fallback = "/") {
  if (typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://naura.local");
    if (parsed.origin !== "https://naura.local") return fallback;
    const decodedPath = decodeURIComponent(parsed.pathname);
    if (decodedPath.startsWith("//") || decodedPath.includes("\\")) {
      return fallback;
    }
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return fallback;
  }
}

module.exports = { sanitizeRedirectUrl };
