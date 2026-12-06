"use strict";

/**
 * Titik masuk Dashboard Naura.
 *
 * Berkas ini dulu berisi 64 KB kode: webhook, seluruh endpoint API, seluruh
 * handler socket, dan penyiapan Express dalam satu tumpukan. Sekarang isinya
 * hanya perakitan; logikanya tinggal di:
 *
 *   middleware/auth.js   - penjaga login, owner, dan izin Kelola Server
 *   utils/format.js      - pembantu format uptime & memori
 *   utils/httpGuard.js   - token konstan-waktu, pembatas laju, penanda sekali-pakai
 *   routes/webhooks.js   - server webhook vote / Saweria / Trakteer
 *   routes/public.js     - statistik, ekonomi, item, leaderboard
 *   routes/user.js       - sesi, bahasa, profil, inventory
 *   routes/guild.js      - pengaturan server, welcomer, jembatan Minecraft
 *   routes/owner.js      - God Mode
 *   sockets/index.js     - siaran realtime & kendali musik
 *
 * Satu perbaikan penting ikut dibawa: dulu beberapa endpoint API didaftarkan
 * SEBELUM middleware session/passport dipasang, sehingga `req.isAuthenticated`
 * belum ada di sana dan pemeriksaan hak akses mustahil dilakukan. Urutan di
 * bawah ini menempatkan sesi lebih dulu, baru seluruh rute.
 */

const express = require("express");
const fs = require("fs");
const http = require("http");
const path = require("path");
const crypto = require("crypto");
const cors = require("cors");
const session = require("express-session");
const passport = require("passport");
const DiscordStrategy = require("./middleware/discordStrategy");
const { Server } = require("socket.io");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const env = require("../src/config/env");

const { logger } = require("../src/managers/logger");
const { requireLogin, requireApiLogin } = require("./middleware/auth");
const { sanitizeRedirectUrl } = require("./middleware/redirectSafety");
const {
  getDashboardAccess,
  protectDashboardDocuments,
  registerPrivilegedPages,
} = require("./middleware/dashboardAccess");
const { RedisSessionStore } = require("./middleware/redisSessionStore");
const { safeCompare, readToken } = require("./utils/httpGuard");
const { csrfProtection } = require("./middleware/csrf");

/** Daftar origin yang boleh memanggil dashboard dari domain lain. */
function parseOrigins() {
  return String(env.DASHBOARD_ORIGIN || "")
    .split(/[\s,]+/)
    .filter((origin) => origin && origin !== "*");
}

/** Tandai respons sesi login sebagai privat. Dipasang setelah sesi. */
function setPrivateNoStoreWhenAuthenticated(req, res, next) {
  const authenticated =
    typeof req.isAuthenticated === "function"
      ? req.isAuthenticated() && !!req.user
      : !!req.user;
  if (authenticated) res.setHeader("Cache-Control", "private, no-store");
  return next();
}

/**
 * Suntikkan nonce CSP ke tag script/style inline halaman.
 * Tag eksternal (punya src) dan tag yang sudah bernonce tidak diubah.
 */
function injectCspNonce(html, nonce) {
  if (!nonce) return html;
  return html
    .replace(/<script(?![^>]*\bsrc\s*=)([^>]*)>/gi, (match, attrs) => {
      if (/\bnonce\s*=/.test(attrs)) return match;
      return `<script${attrs} nonce="${nonce}">`;
    })
    .replace(/<style(?![^>]*\bnonce\s*=)([^>]*)>/gi, (match, attrs) => {
      if (/\bnonce\s*=/.test(attrs)) return match;
      return `<style${attrs} nonce="${nonce}">`;
    });
}

module.exports = (containerOrClient, opts = {}) => {
  let client;
  let container = null;
  let eventBus;
  let redisManager;

  if (containerOrClient && typeof containerOrClient.resolve === "function") {
    container = containerOrClient;
    client = container.resolve("client");
    eventBus = container.has("eventBus")
      ? container.resolve("eventBus")
      : require("../src/core/eventBus");
    redisManager = container.has("redisManager")
      ? container.resolve("redisManager")
      : require("../src/managers/redisManager");
  } else {
    client = containerOrClient;
    eventBus = require("../src/core/eventBus");
    redisManager = require("../src/managers/redisManager");
  }

  const isProduction = env.NODE_ENV === "production";

  // ==================================================================
  // 1. Prasyarat keamanan
  // ==================================================================
  //
  // Kunci sesi menentukan siapa yang dipercaya sebagai Owner. Bila nilainya
  // adalah string tetap yang tertulis di dalam repo, siapa pun yang membaca
  // kode ini bisa menandatangani cookie sesinya sendiri, mengaku sebagai
  // Owner, dan membuka seluruh God Mode di /api/owner. Di produksi, itu bukan
  // peringatan; itu alasan untuk tidak menyalakan dashboard sama sekali.
  if (!env.SESSION_SECRET) {
    if (isProduction) {
      logger.error(
        "[DASHBOARD] SESSION_SECRET belum diatur. Dashboard TIDAK dinyalakan " +
          "karena sesi Owner bisa dipalsukan. Isi SESSION_SECRET di .env lalu jalankan ulang.",
      );
      return {
        webApp: null,
        webServer: null,
        io: null,
        webhookServer: null,
        close: async () => {},
      };
    }
    logger.warn(
      "[DASHBOARD] SESSION_SECRET belum diatur. Memakai kunci acak sementara " +
        "(sesi akan hilang setiap restart). Wajib diisi sebelum produksi.",
    );
  }

  // Kunci acak per proses jauh lebih baik daripada nilai tetap yang bisa ditebak.
  const sessionSecret =
    env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

  // ==================================================================
  // 3. Server web utama
  // ==================================================================
  const webApp = express();
  webApp.locals.discordClient = client;
  const webPort = env.DASHBOARD_PORT;

  webApp.set("trust proxy", env.TRUST_PROXY);

  // --- Header keamanan dasar ---
  // Nonce per-request untuk script/style inline yang memang diperlukan
  // halaman MPA. Handler inline di atribut (script-src-attr) masih memakai
  // unsafe-inline sebagai transisi karena atribut handler tidak bisa
  // memakai nonce; penghapusannya mengikuti pekerjaan frontend terpisah.
  webApp.use((req, res, next) => {
    const nonce = crypto.randomBytes(16).toString("base64");
    res.locals.cspNonce = nonce;
    req.cspNonce = nonce;
    next();
  });
  webApp.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'self'"],
          formAction: ["'self'"],
          scriptSrc: [
            "'self'",
            (req, res) => `'nonce-${res.locals.cspNonce}'`,
            "'unsafe-inline'",
            "https://cdn.jsdelivr.net",
          ],
          scriptSrcAttr: ["'unsafe-inline'"],
          styleSrc: [
            "'self'",
            (req, res) => `'nonce-${res.locals.cspNonce}'`,
            "'unsafe-inline'",
            "https://fonts.googleapis.com",
            "https://cdnjs.cloudflare.com",
          ],
          styleSrcAttr: ["'unsafe-inline'"],
          styleSrcElem: [
            "'self'",
            "'unsafe-inline'",
            "https://fonts.googleapis.com",
            "https://cdnjs.cloudflare.com",
          ],
          fontSrc: [
            "'self'",
            "data:",
            "https://fonts.gstatic.com",
            "https://cdnjs.cloudflare.com",
          ],
          imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
          mediaSrc: ["'self'", "data:", "blob:", "https:", "http:"],
          workerSrc: ["'self'", "blob:"],
          connectSrc: ["'self'", "blob:", "data:", "ws:", "wss:"],
          frameSrc: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
      strictTransportSecurity: false,
      frameguard: { action: "sameorigin" },
      crossOriginResourcePolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
    }),
  );

  // Kelola HSTS & pengalihan HTTPS opsional bila berjalan di belakang reverse proxy TLS
  // HSTS penuh hanya untuk respons yang memang HTTPS. Respons HTTP selalu
  // membawa penghapus max-age=0 agar localhost dev tidak terikat HSTS.
  webApp.use((req, res, next) => {
    if (req.secure) {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
      return next();
    }
    if (
      env.HTTPS_REDIRECT &&
      env.TRUST_PROXY &&
      req.path !== "/api/health" &&
      req.path !== "/health" &&
      req.headers.host
    ) {
      return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    }
    res.setHeader("Strict-Transport-Security", "max-age=0");
    return next();
  });

  // --- CORS ---
  // Hanya domain yang didaftarkan di DASHBOARD_ORIGIN yang diizinkan.
  // Bila belum terdaftar, origin asing tidak dipantulkan bersama
  // credentials (fail-closed), di produksi maupun pengembangan.
  // Permintaan tanpa header Origin (curl, health check) tetap jalan.
  const allowedOrigins = parseOrigins();
  if (allowedOrigins.length === 0) {
    logger.warn(
      "[DASHBOARD] DASHBOARD_ORIGIN kosong. Semua akses lintas domain ditolak (fail-closed).",
    );
  }

  const originChecker = (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  };

  webApp.use(cors({ origin: originChecker, credentials: true }));

  // --- Parser & aset statis ---
  // Batas ukuran badan permintaan menutup upaya menghabiskan memori proses.
  webApp.use(
    express.json({
      limit: "256kb",
      verify: (req, res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  webApp.use(express.urlencoded({ extended: true, limit: "256kb" }));

  // --- Request Timeout Middleware ---
  // Mencegah request menggantung terlalu lama (mis. query DB berat, API eksternal lambat).
  // Default 60 detik, bisa di-override per-route via req.timeoutMs.
  webApp.use((req, res, next) => {
    const timeoutMs = req.timeoutMs || 60000;
    const timer = setTimeout(() => {
      if (!res.headersSent) {
        res.status(504).json({
          error: "Request timeout",
          message: `Request melebihi batas waktu ${timeoutMs}ms`,
          code: "REQUEST_TIMEOUT",
        });
      }
      req.destroy();
    }, timeoutMs);

    // Hapus timer saat response selesai
    res.on("finish", () => clearTimeout(timer));
    res.on("close", () => clearTimeout(timer));
    next();
  });

  // Static assets: Dashboard dist sebagai prioritas utama, didukung asset publik & bot.
  //
  // PENTING: `index: false` mencegah express.static menyajikan dist/index.html
  // untuk path "/". Sebelumnya file itu dilayani duluan, sebelum handler view()
  // sempat berjalan, sehingga perbandingan mtime di view() tidak pernah dipakai
  // dan halaman "/" selalu menyajikan build lama walau src/ sudah lebih baru.
  // Static assets: /src dipetakan duluan agar perubahan dev langsung aktif
  webApp.use(protectDashboardDocuments);
  webApp.get("/favicon.ico", (_req, res) =>
    res.sendFile(
      path.join(
        __dirname,
        "..",
        "assets",
        "discord_profile",
        "naura_discord_avatar.png",
      ),
    ),
  );
  // Aset frontend yang memang disajikan ke browser.
  // Dev memakai sumber langsung, produksi memakai salinan dist bila ada.
  const assetSubdirs = ["js", "css", "components", "lib"];
  const hasDistAssets =
    isProduction &&
    assetSubdirs.some((name) =>
      fs.existsSync(path.join(__dirname, "dist/src", name)),
    );
  const frontendAssetHandlers = Object.fromEntries(
    assetSubdirs
      .map((prefix) => {
        const distDir = path.join(__dirname, "dist/src", prefix);
        const srcDir = path.join(__dirname, "src", prefix);
        const targetDir =
          hasDistAssets && fs.existsSync(distDir)
            ? distDir
            : fs.existsSync(srcDir)
              ? srcDir
              : null;
        return targetDir
          ? [
              prefix,
              express.static(targetDir, { index: false, dotfiles: "deny" }),
            ]
          : null;
      })
      .filter(Boolean),
  );
  // Hanya js/css/components/lib yang disajikan. Semua URL /src lain
  // (pages HTML mentah, dotfile) ditolak 404.
  webApp.use("/src", (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    let pathname = "";
    try {
      pathname = decodeURIComponent(req.path || "").replaceAll("\\", "/");
    } catch {
      return res.sendStatus(404);
    }
    const match = /^\/(js|css|components|lib)(\/[^/].*)$/i.exec(pathname);
    if (
      !match ||
      pathname.split("/").some((segment) => segment.startsWith("."))
    ) {
      return res.sendStatus(404);
    }
    const prefix = match[1].toLowerCase();
    const handler = frontendAssetHandlers[prefix];
    if (!handler) return res.sendStatus(404);
    const originalUrl = req.url;
    req.url = match[2];
    return handler(req, res, (err) => {
      req.url = originalUrl;
      if (err) return next(err);
      return res.sendStatus(404);
    });
  });
  const serveDist = express.static(path.join(__dirname, "dist"), {
    index: false,
  });
  webApp.use((req, res, next) =>
    req.isProtectedTranscript || /\.html$/i.test(req.path || "")
      ? next()
      : serveDist(req, res, next),
  );
  // Jangan sajikan berkas di folder /transcripts secara statis publik.
  // Transkrip memuat percakapan privat tiket dan WAJIB melewati router terproteksi di tickets.js.
  webApp.use((req, res, next) => {
    if (req.path.startsWith("/transcripts/")) {
      return next();
    }
    return express.static(path.join(__dirname, "public"))(req, res, next);
  });
  webApp.use("/assets", express.static(path.join(__dirname, "public/assets")));
  webApp.use("/assets", express.static(path.join(__dirname, "../assets")));
  // Helper logika murni dari bot yang dipakai halaman dashboard.
  // Hanya satu berkas yang disajikan; seluruh src/utils tidak dibuka.
  webApp.use(
    "/shared/vitalPercent.js",
    express.static(path.join(__dirname, "../src/utils/vitalPercent.js"), {
      index: false,
      dotfiles: "deny",
    }),
  );
  webApp.use("/vendor", express.static(path.join(__dirname, "public/vendor")));
  // Hanya expose dependency files yang dipakai import map Three.js. Jangan
  // expose seluruh node_modules sebagai filesystem publik.
  webApp.use(
    "/vendor/three",
    express.static(path.join(__dirname, "../node_modules/three")),
  );
  webApp.use(
    "/vendor/three-vrm",
    express.static(path.join(__dirname, "../node_modules/@pixiv/three-vrm")),
  );
  webApp.get("/health", (req, res) => res.redirect("/api/health"));
  webApp.get("/health/detailed", (req, res) =>
    res.redirect("/api/health/detailed"),
  );

  // Sajikan berkas model 3D (VRM & GLB) dengan Content-Type model/gltf-binary yang valid
  const setModelMime = (res, filePath) => {
    if (/\.(vrm|glb)$/i.test(filePath)) {
      res.setHeader("Content-Type", "model/gltf-binary");
    }
  };
  webApp.use(
    "/models",
    express.static(path.join(__dirname, "public/models"), {
      setHeaders: setModelMime,
    }),
  );
  webApp.use(
    "/models",
    express.static(path.join(__dirname, "dist/models"), {
      setHeaders: setModelMime,
    }),
  );
  webApp.use(
    "/models",
    express.static(path.join(__dirname, "../assets/3D Model Naura"), {
      setHeaders: setModelMime,
    }),
  );

  // --- Webhook Routes Mounting ---
  // Pasang rute webhook ke webApp utama sebelum sesi agar tidak memicu pembuatan cookie sesi untuk external webhooks
  const donationWebhooksApp = require("./routes/donationWebhooks")(client);
  const webhookPort = opts.port ?? env.WEBHOOK_PORT;
  const webhookApp = require("./routes/webhooks")(client, {
    ...opts,
    listenWebhook:
      opts.listenWebhook !== false &&
      (webPort === 0 || webhookPort !== webPort),
  });
  const webhookServer = webhookApp?.webhookServer || null;
  webApp.use(donationWebhooksApp);
  if (webhookApp) {
    webApp.use(webhookApp);
  }

  // --- Sesi (harus lebih dulu dari seluruh rute) ---
  const sessionMiddleware = session({
    name: "naura.sid",
    store: opts.sessionStore || new RedisSessionStore({ redis: redisManager }),
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: "auto",
      maxAge: 1000 * 60 * 60 * 24,
    },
  });

  webApp.use(sessionMiddleware);
  webApp.use(passport.initialize());
  webApp.use(passport.session());
  webApp.use(setPrivateNoStoreWhenAuthenticated);
  // Mutasi bercookie wajib lolos verifikasi Origin / Fetch Metadata.
  // Webhook signature di-mount sebelum sesi dan tidak membawa cookie sesi.
  webApp.use(csrfProtection);
  passport.serializeUser((user, done) =>
    done(null, DiscordStrategy.sanitizeProfile(user)),
  );
  passport.deserializeUser((obj, done) =>
    done(null, DiscordStrategy.sanitizeProfile(obj)),
  );

  // --- Pembatas laju ---
  // Longgar untuk API & status sesi biasa, ketat untuk pintu login dan God Mode.
  const buildRateLimitOptions = (limit, extra = {}) => ({
    windowMs: 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    validate: {
      xForwardedForHeader: false,
      forwardedHeader: false,
      default: false,
    },
    ...extra,
  });
  const isReadOnlyAuthCheck = (req) =>
    req.method === "GET" &&
    (req.path === "/status" || req.path === "/dashboard-access");

  webApp.use("/api", rateLimit(buildRateLimitOptions(300)));
  webApp.use(
    ["/auth/status", "/auth/dashboard-access"],
    rateLimit(buildRateLimitOptions(300)),
  );
  webApp.use(
    "/auth",
    rateLimit(
      buildRateLimitOptions(20, {
        skip: isReadOnlyAuthCheck,
      }),
    ),
  );
  webApp.use("/api/owner", rateLimit(buildRateLimitOptions(30)));

  // --- Login Discord ---
  if (!env.CLIENT_ID || !env.CLIENT_SECRET) {
    logger.warn(
      "[DASHBOARD] DISCORD_CLIENT_ID / SECRET belum diatur. Login Web UI dimatikan.",
    );
  } else {
    passport.use(
      new DiscordStrategy(
        {
          clientID: env.CLIENT_ID,
          clientSecret: env.CLIENT_SECRET,
          callbackURL: env.CALLBACK_URL,
          scope: ["identify", "guilds"],
          state: true,
        },
        (accessToken, refreshToken, profile, done) => done(null, profile),
      ),
    );

    webApp.get("/auth/discord", (req, res, next) => {
      const returnTo = req.query.returnTo || req.query.redirect;
      if (returnTo && req.session) {
        req.session.returnTo = sanitizeRedirectUrl(String(returnTo), "/");
      }
      passport.authenticate("discord")(req, res, next);
    });
    webApp.get(
      "/auth/discord/callback",
      passport.authenticate("discord", { failureRedirect: "/login?failed=1" }),
      (req, res) => {
        const rawReturnTo = req.session?.returnTo || "/";
        const returnTo = sanitizeRedirectUrl(rawReturnTo, "/");
        if (req.session) {
          delete req.session.returnTo;
        }
        res.redirect(returnTo);
      },
    );
  }

  const destroySession = (req, res) => {
    // Sesi ikut dihancurkan, bukan hanya dilepas dari passport. Tanpa ini,
    // cookie lama masih menunjuk ke sesi yang hidup di penyimpanan.
    req.logout(() => {
      req.session?.destroy(() => {
        res.clearCookie("naura.sid", {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: Boolean(req.secure),
        });
        res.redirect("/");
      });
    });
  };
  webApp.post("/auth/logout", destroySession);
  webApp.all("/auth/logout", (req, res) => {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      success: false,
      error: "Logout hanya menerima POST.",
      code: "METHOD_NOT_ALLOWED",
    });
  });

  // --- Rute API ---
  webApp.get("/auth/dashboard-access", getDashboardAccess);
  webApp.use(require("./routes/auth")(client));
  webApp.use(require("./routes/public")(client));
  webApp.use(require("./routes/user")(client));
  webApp.use(require("./routes/guild")(client));
  webApp.use(require("./routes/owner")(client));
  webApp.use(require("./routes/tickets")(client));
  webApp.use("/api/analytics", require("./routes/analytics")(client));
  webApp.use(require("./routes/socialFeed")(client));
  webApp.use("/api/ai", require("./routes/ai")(client));
  webApp.use("/api/survival", require("./routes/survival")(client));
  webApp.use("/api", require("./routes/api")(client));

  // --- Prometheus / Grafana Metrics Telemetry Endpoint ---
  webApp.get("/metrics", (req, res) => {
    const { isOwner } = require("./middleware/auth");
    const bearerToken = readToken(req, ["authorization"]);
    const metricsSecret = String(env.METRICS_TOKEN || "").trim();
    const isAuthorizedToken =
      Boolean(metricsSecret) && safeCompare(bearerToken, metricsSecret);
    const isLocalhost =
      !isProduction &&
      (req.ip === "127.0.0.1" ||
        req.ip === "::1" ||
        req.ip === "::ffff:127.0.0.1" ||
        req.ip === "localhost");
    const isAuthenticated =
      typeof req.isAuthenticated === "function" && req.isAuthenticated();
    const isOwnerUser = Boolean(
      isAuthenticated && req.user?.id && isOwner(req.user.id),
    );

    if (!isLocalhost && !isAuthorizedToken && !isOwnerUser) {
      return res.status(403).json({
        error:
          "Akses telemetri metrics dibatasi hanya untuk internal dan owner.",
      });
    }

    const telemetryMetrics = require("../src/services/telemetryMetrics");
    res.set("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
    res.send(telemetryMetrics.generatePrometheusMetrics(client));
  });

  // --- Route Portfolio Member (Sprint 21) ---
  // Static: serve file 3D model langsung dari folder assets
  webApp.use(
    "/assets/3d",
    express.static(path.join(__dirname, "../assets/3D Model Naura")),
  );
  webApp.use(require("./routes/portfolio")(client));

  // --- Uji coba persona AI dari halaman pengaturan ---
  webApp.post("/api/settings/sandbox", requireApiLogin, async (req, res) => {
    const { message, customPersona, serverKnowledge } = req.body || {};
    if (!message)
      return res.status(400).json({ error: "Pesannya masih kosong." });

    const env = require("../src/config/env");
    const systemPrompt =
      "Kamu adalah Naura Hoshino, asisten virtual server Discord.\n" +
      `Sifat/Persona kamu: ${customPersona || "Ceria, perhatian, dan murah senyum."}\n` +
      `Pengetahuan server (FAQ): ${serverKnowledge || "Tidak ada aturan khusus."}\n\n` +
      "Balas pesan pengguna berikut sambil tetap setia pada sifat dan pengetahuan di atas.";

    try {
      const response = await fetch("https://api.verba.ink/v1/response", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.VERBA_API_KEY}`,
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0",
        },
        body: JSON.stringify({
          character: env.VERBA_CHARACTER_SLUG || "naura",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: String(message).slice(0, 2000) },
          ],
        }),
      }).catch(() => null);

      if (response && response.ok) {
        const data = await response.json();
        const reply =
          data?.choices?.[0]?.message?.content ||
          data?.message?.content ||
          data?.content;
        if (reply) return res.json({ reply });
      }
    } catch (e) {
      logger.warn(`[SANDBOX] Verba gagal: ${e.message}`);
    }

    // Mode demo lokal bila Verba tidak tersedia.
    let reply = `[Mode Demo] Persona kamu sudah aktif kok! Kamu bilang: "${message}". `;
    const persona = String(customPersona || "").toLowerCase();
    if (persona.includes("tsundere")) {
      reply +=
        "H-hmph! Jangan salah paham ya, Naura jawab bukan karena senang!";
    } else if (persona.includes("formal")) {
      reply +=
        "Baik, pesan Anda sudah kami terima. Ada lagi yang bisa dibantu?";
    } else {
      reply += "Naura siap menemani dengan sifat barunya!";
    }
    return res.json({ reply });
  });

  // --- Redirect legacy /v2 ke root dashboard utama ---
  webApp.use("/v2", (req, res) => res.redirect("/"));

  // ==================================================================
  // Unified Hybrid Dashboard: Redirect legacy /mobile ke rute hybrid utama
  // Seluruh halaman sekarang menggunakan Naura OS v2.5 yang 100% responsif
  // di Desktop, Laptop, Tablet, dan Mobile.
  // ==================================================================
  webApp.get("/mobile", (req, res) => res.redirect(301, "/"));
  webApp.get("/mobile/", (req, res) => res.redirect(301, "/"));
  webApp.get("/mobile/config", (req, res) => res.redirect(301, "/settings"));
  webApp.get("/mobile/:page", (req, res) => {
    const page = /^[a-z0-9-]+$/i.test(req.params.page || "")
      ? `/${req.params.page}`
      : "/";
    return res.redirect(301, page);
  });

  // --- Mobile: single responsive entry + opt-in /mobile ---
  // UA-sniffing 302 dihapus. Semua UA mendapat halaman responsif yang sama.
  // /mobile tetap tersedia sebagai app khusus; tautan keluar ditandai Vary.
  webApp.use((req, res, next) => {
    if (req.path.startsWith("/mobile")) res.setHeader("Vary", "User-Agent");
    next();
  });

  // --- Halaman Dashboard Utama (Dashboard Modern MPA) ---
  const distPages = path.join(__dirname, "dist/src/pages");
  const srcPages = path.join(__dirname, "src/pages");

  /**
   * Memilih berkas mana yang disajikan untuk sebuah halaman.
   *
   * @returns {string|null} Path absolut berkas, atau null bila tidak ada.
   */
  const watchedSharedAssets = [
    "src/css/bot-console.css",
    "src/css/naura-os.css",
    "src/js/consoleShell.js",
    "src/js/dashboardAccessNav.js",
    "src/js/homeSearch.js",
    "src/js/naura-os.js",
    "src/js/sharedNav.js",
    "src/js/pages/status.js",
  ].map((relPath) => path.join(__dirname, relPath));

  const pickPage = (name) => {
    const distFile = path.join(distPages, name);
    const srcFile = path.join(srcPages, name);

    const hasDist = fs.existsSync(distFile);
    const hasSrc = fs.existsSync(srcFile);

    if (hasDist && hasSrc) {
      try {
        const distMtime = fs.statSync(distFile).mtimeMs;
        let srcMtime = fs.statSync(srcFile).mtimeMs;
        for (const assetPath of watchedSharedAssets) {
          if (fs.existsSync(assetPath)) {
            srcMtime = Math.max(srcMtime, fs.statSync(assetPath).mtimeMs);
          }
        }
        // Serve src when source templates or shared shell assets are newer than dist.
        if (srcMtime > distMtime) {
          return srcFile;
        }
      } catch (_) {
        // Fallback to dist when stat fails.
      }
    }
    if (hasDist) return distFile;
    if (hasSrc) return srcFile;
    return null;
  };

  const view = (name) => (req, res) => {
    const file = pickPage(name);
    if (!file) return res.status(404).send("Page not found");
    const isProtected =
      name === "tickets.html" ||
      name === "music.html" ||
      name === "inventory.html" ||
      name === "profile.html" ||
      name === "portfolio.html";
    if (isProtected) res.setHeader("Cache-Control", "private, no-store");
    const deliver = (content) => {
      const body = injectCspNonce(content, res.locals.cspNonce);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.send(body);
    };
    if (String(file).endsWith(".html")) {
      return fs.readFile(file, "utf8", (err, content) => {
        if (err) return res.status(500).send("Page not found");
        return deliver(content);
      });
    }
    return res.sendFile(file);
  };

  registerPrivilegedPages(webApp, view);
  webApp.get("/", view("index.html"));
  webApp.get("/index.html", view("index.html"));
  webApp.get("/leaderboard", view("leaderboard.html"));
  webApp.get("/tickets", requireLogin, view("tickets.html"));
  webApp.get("/music", requireLogin, view("music.html"));
  webApp.get("/player", view("player.html"));
  webApp.get("/economy", view("economy.html"));
  webApp.get("/status", view("status.html"));
  webApp.get("/world", view("adisha-map.html"));
  webApp.get("/adisha-map", view("adisha-map.html"));
  webApp.get("/adisha", view("adisha-map.html"));
  webApp.get("/room", view("world.html"));
  webApp.get("/realm", view("world.html"));
  webApp.get("/karaoke", view("karaoke.html"));
  webApp.get("/feed", view("feed.html"));
  webApp.get("/portfolio", view("portfolio.html"));
  // /portfolio/me/edit, halaman edit portfolio (sama dengan portfolio.html, data diambil via API)
  webApp.get("/portfolio/me/edit", requireLogin, view("portfolio.html"));
  webApp.get("/builder", view("builder.html"));
  webApp.get("/survival-map", view("survival-map.html"));
  webApp.get("/soundboard", view("soundboard.html"));
  webApp.get("/jam", view("jam.html"));
  webApp.get("/lounge", view("lounge.html"));
  webApp.get("/chat", view("chat.html"));
  webApp.get("/war-room", view("war-room.html"));
  webApp.get("/treasury", view("treasury.html"));
  webApp.get("/clan", view("clan.html"));
  webApp.get("/marketplace", view("marketplace.html"));
  webApp.get("/inventory", requireLogin, view("inventory.html"));
  webApp.get("/arcade", view("arcade.html"));
  webApp.get("/achievements", view("achievements.html"));
  webApp.get("/login", (req, res, next) => {
    if (
      typeof req.isAuthenticated === "function" &&
      req.isAuthenticated() &&
      req.user
    ) {
      return res.redirect(
        sanitizeRedirectUrl(
          req.query.redirect || req.query.returnTo,
          "/profile",
        ),
      );
    }
    return view("login.html")(req, res, next);
  });
  webApp.get("/profile", requireLogin, view("profile.html"));

  // --- API Survival Realtime Map Data (Sprint 23) ---
  webApp.get("/api/survival/map-data", async (req, res) => {
    setPrivateNoStoreWhenAuthenticated(req, res, () => {});
    try {
      const UserSurvival = require("../src/models/UserSurvival");
      const {
        getTimeState,
        getWeather,
        getSeason,
      } = require("../src/survival/helpers/survivalTime");
      const {
        getActiveEvent,
      } = require("../src/survival/engines/worldEventEngine");

      const activeEvent = getActiveEvent();
      const now = new Date();
      const inGameHour = (now.getUTCHours() * 2) % 24;
      const inGameDay =
        (Math.floor(now.getTime() / (24 * 60 * 60 * 1000)) % 365) + 1;

      const { fn, col } = require("sequelize");
      const counts = await UserSurvival.findAll({
        attributes: ["currentLocation", [fn("COUNT", col("userId")), "count"]],
        group: ["currentLocation"],
        raw: true,
      });

      const locationCounts = {
        desa_sukamaju: 0,
        kota_pratama: 0,
        desa_khulkhas: 0,
        istana_draken: 0,
        // Legacy keys untuk kompatibilitas mundur
        desa: 0,
        kota: 0,
        hutan: 0,
        tambang: 0,
        laut: 0,
        academy: 0,
      };

      for (const row of counts) {
        const loc = String(row.currentLocation || "desa").toLowerCase();
        const countVal = parseInt(row.count, 10) || 0;
        if (
          [
            "desa",
            "village",
            "desa_sukamaju",
            "hutan",
            "tambang",
            "laut",
          ].includes(loc)
        ) {
          locationCounts.desa_sukamaju += countVal;
          locationCounts.desa += countVal;
        } else if (["kota", "city", "kota_pratama", "academy"].includes(loc)) {
          locationCounts.kota_pratama += countVal;
          locationCounts.kota += countVal;
        } else if (["khulkhas", "desa_khulkhas", "gurun"].includes(loc)) {
          locationCounts.desa_khulkhas += countVal;
        } else if (
          ["draken", "istana_draken", "dungeon", "abyss"].includes(loc)
        ) {
          locationCounts.istana_draken += countVal;
        } else if (locationCounts[loc] !== undefined) {
          locationCounts[loc] += countVal;
        }
      }

      let userCurrentLocation = null;
      const { isOwner } = require("./middleware/auth");
      const targetUserId =
        typeof req.isAuthenticated === "function" &&
        req.isAuthenticated() &&
        isOwner(req.user?.id) &&
        req.query.userId
          ? String(req.query.userId)
          : req.user?.id || null;
      if (targetUserId) {
        const userSurv = await UserSurvival.findOne({
          where: { userId: targetUserId },
          attributes: ["currentLocation"],
        });
        if (userSurv) {
          userCurrentLocation = userSurv.currentLocation || "desa_sukamaju";
        }
      }

      const weather = getWeather(inGameDay, inGameHour);
      const season = getSeason(inGameDay);
      const timeState = getTimeState(inGameHour);

      res.json({
        time: {
          day: inGameDay,
          hour: inGameHour,
          timeState,
          weather,
          season,
        },
        event: activeEvent,
        locations: locationCounts,
        userLocation: userCurrentLocation,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==================================================================
  // 4. Realtime
  // ==================================================================
  const webServer = http.createServer(webApp);
  const io = new Server(webServer, {
    // `origin: '*'` bersama `credentials: true` adalah kombinasi yang ditolak
    // browser dan, kalau pun lolos, membuka sesi ke domain mana pun.
    cors: { origin: originChecker, credentials: true },
  });

  const RealtimeBridge = require("./services/realtimeBridge");
  const CacheInvalidationService = require("./services/cacheInvalidation");

  const realtimeBridge = new RealtimeBridge(io, client);
  const cacheInvalidationService = new CacheInvalidationService({
    realtimeBridge,
  });
  const { createEconomyOutboxDispatcher } = require("./services/economyOutbox");
  const { sequelize } = require("../src/config/database");
  const EconomyEventOutbox = require("../src/models/EconomyEventOutbox");
  const economyOutbox = createEconomyOutboxDispatcher({
    sequelize,
    Outbox: EconomyEventOutbox,
    eventBus,
    logger,
  });

  const eventBusHandlers = [];
  const onEventBus = (eventName, handler) => {
    eventBusHandlers.push([eventName, handler]);
    eventBus.on(eventName, handler);
  };

  let cleanedUp = false;
  const cleanupResources = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    economyOutbox.stop();
    io.cleanupSockets?.();
    realtimeBridge.destroy?.();
    cacheInvalidationService.destroy?.();
    for (const [eventName, handler] of eventBusHandlers) {
      eventBus.removeListener(eventName, handler);
    }
    eventBusHandlers.length = 0;
  };
  webServer.once("close", cleanupResources);

  onEventBus("system:log", (data) => {
    for (const ownerId of env.OWNER_IDS || [])
      realtimeBridge.emitToUser(String(ownerId), "system_log", data);
  });
  onEventBus("system:broadcast", (data) => io.emit("system_broadcast", data));
  onEventBus("music:analytics", (data) =>
    io.emit("music_analytics_update", data),
  );
  onEventBus("music:state", (data) => {
    require("./services/guildEvents").emitGuildEvent(io, "music_state", data);
  });
  onEventBus("soundboard:played", (data) => {
    require("./services/guildEvents").emitGuildEvent(
      io,
      "soundboard_played",
      data,
    );
  });
  onEventBus("dashboard:feed", (data) => {
    io.emit("dashboard_feed_activity", data);
  });

  if (container && typeof container.value === "function") {
    container.value("dashboardIo", io);
  }

  require("./sockets")(client, io, { sessionMiddleware });

  webServer.on("error", (err) => {
    economyOutbox.stop();
    logger.error(
      `[DASHBOARD] Server error pada port ${webPort}: ${err.message}`,
    );
  });

  const closeHttpServer = (server) =>
    new Promise((resolve) => {
      if (!server) return resolve();
      server.closeAllConnections?.();
      if (!server.listening && !server._handle) return resolve();
      server.close(() => resolve());
    });

  let closePromise = null;
  const close = () => {
    if (closePromise) return closePromise;
    closePromise = (async () => {
      cleanupResources();
      webServer.closeAllConnections?.();
      await new Promise((resolve) => {
        io.close(() => resolve());
      });
      await closeHttpServer(webServer);
      await closeHttpServer(webhookServer);
    })();
    return closePromise;
  };

  if (opts.listen !== false) {
    webServer.listen(webPort, env.DASHBOARD_HOST || "0.0.0.0", () => {
      if (!webServer.listening) return;
      economyOutbox.start();
      const actualPort = webServer.address()?.port ?? webPort;
      // Tampilkan URL yang benar-benar bisa diakses:
      // - Jika DASHBOARD_ORIGIN diset (domain/subdomain publik), pakai itu.
      // - Jika tidak, tampilkan alamat loopback dengan port aktif.
      const publicOrigins = parseOrigins();
      const displayUrl =
        publicOrigins.length > 0
          ? publicOrigins[0]
          : `http://localhost:${actualPort}`;
      logger.info(
        `[DASHBOARD] Web UI berjalan di ${displayUrl}  (port ${actualPort})`,
      );
    });
  }

  return { webApp, webServer, io, webhookServer, close };
};
