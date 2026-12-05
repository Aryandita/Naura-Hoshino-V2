"use strict";

/**
 * Penjaga CSRF Origin / Fetch Metadata untuk mutasi dashboard.
 *
 * Untuk request mutasi (POST/PUT/PATCH/DELETE) yang membawa cookie sesi,
 * origin harus sama-host dengan target, atau Sec-Fetch-Site bernilai
 * same-origin bila header Origin tidak ada. Bila keduanya tidak dapat
 * diverifikasi untuk browser request bercookie, request ditolak 403.
 *
 * Pengecualian hanya jalur webhook provider yang sudah diverifikasi
 * signature/token di handlernya sendiri (vote, Saweria, Trakteer, dan
 * Discord entitlements). Webhook di-mount sebelum sesi di server.js,
 * sehingga tidak pernah membawa cookie sesi; pengecualian jalur ini
 * hanya menuliskan kontrak itu secara eksplisit agar tidak melebar.
 * Request mutasi tanpa cookie sesi dibiarkan lewat agar penjaga sesi di
 * handler tetap yang memutuskan 401/403 (dan webhook publik sah jalan).
 * GET dan metode aman tidak pernah disentuh middleware ini.
 */

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const WEBHOOK_SIGNATURE_PATHS = new Set([
  "/api/webhook/vote",
  "/api/webhook/saweria",
  "/api/webhook/trakteer",
  "/saweria",
  "/trakteer",
  "/api/discord/entitlements/webhook",
]);

function hasSessionCookie(req) {
  const cookie = req.headers?.cookie;
  if (typeof cookie === "string" && /(?:^|;\s*)naura\.sid=/.test(cookie)) {
    return true;
  }
  return Boolean(req.sessionID);
}

function originHost(origin) {
  if (!origin || origin === "null") return null;
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

function isSameHostOrigin(req) {
  const host = originHost(req.headers?.origin);
  if (!host) return false;
  const targetHost = req.headers?.host || req.get?.("host");
  return Boolean(targetHost) && host === targetHost;
}

function hasSameOriginFetchSite(req) {
  return req.headers?.["sec-fetch-site"] === "same-origin";
}

function hasUnverifiableFetchSite(req) {
  const site = req.headers?.["sec-fetch-site"];
  return site === "cross-site" || site === "same-site";
}

function isVerifiedWebhookPath(req) {
  const rawPath = req.path || req.url || "";
  const path = String(rawPath).split("?")[0];
  return WEBHOOK_SIGNATURE_PATHS.has(path);
}

function csrfProtection(req, res, next) {
  const method = String(req.method || "GET").toUpperCase();
  if (!MUTATION_METHODS.has(method)) return next();
  if (!hasSessionCookie(req)) return next();
  if (isVerifiedWebhookPath(req)) return next();

  if (isSameHostOrigin(req)) return next();
  if (!req.headers?.origin && hasSameOriginFetchSite(req)) return next();

  if (hasUnverifiableFetchSite(req)) {
    return res.status(403).json({
      success: false,
      error: "Permintaan lintas situs ditolak.",
      code: "CSRF_REJECTED",
    });
  }

  // Browser bercookie tanpa Origin same-host dan tanpa
  // Sec-Fetch-Site: same-origin tidak dapat diverifikasi: tolak.
  // Ini hanya menembus request yang membawa cookie naura.sid; API
  // non-browser tanpa cookie sesi tidak terpengaruh.
  return res.status(403).json({
    success: false,
    error: "Permintaan tidak terverifikasi. Muat ulang halaman lalu coba lagi.",
    code: "CSRF_REJECTED",
  });
}

module.exports = {
  csrfProtection,
  hasSessionCookie,
  isSameHostOrigin,
  hasSameOriginFetchSite,
  isVerifiedWebhookPath,
  WEBHOOK_SIGNATURE_PATHS,
};
